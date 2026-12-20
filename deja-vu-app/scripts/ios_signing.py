"""Renew the existing personal-team installation without uninstalling it."""
import argparse
from contextlib import contextmanager
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile
import time

APP = Path(__file__).resolve().parents[1]
HOME = Path.home()
STATE = HOME / "Library/Application Support/DejaVuSigning"
TARGET = STATE / "target.json"
PROFILES = HOME / "Library/Developer/Xcode/UserData/Provisioning Profiles"
LABEL = "local.dejavu.ios.renew"
AGENT = HOME / "Library/LaunchAgents" / (LABEL + ".plist")
BUNDLE = "com.dejavu.endurance"
WINDOW = dt.timedelta(hours=24)
UTC = dt.timezone.utc


class Pending(Exception):
    pass


def run(*args, timeout=30):
    return subprocess.check_output(args, cwd=APP, stderr=subprocess.DEVNULL, timeout=timeout)


def profile(app):
    return plistlib.loads(run("security", "cms", "-D", "-i", app / "embedded.mobileprovision"))


def validate(p, target):
    rights = p["Entitlements"]
    team = target["team"]
    if (p["TeamIdentifier"] != [team] or
            rights["application-identifier"] != team + "." + BUNDLE or
            not rights.get("com.apple.developer.healthkit") or
            not rights.get("get-task-allow") or
            target["device"] not in p["ProvisionedDevices"]):
        raise Pending("Signing team, app, HealthKit or device mismatch. Installation blocked.")
    return p["ExpirationDate"].replace(tzinfo=UTC)


def save(target):
    temp = TARGET.with_suffix(".tmp")
    temp.write_text(json.dumps(target))
    temp.replace(TARGET)


def setup():
    builds = list(HOME.glob("Library/Developer/Xcode/DerivedData/DejaVu-*/Build/Products/Debug-iphoneos/DejaVu.app"))
    if len(builds) != 1:
        raise Pending("Expected one existing DejaVu Debug build in Xcode DerivedData.")
    app = builds[0]
    p = profile(app)
    if len(p["ProvisionedDevices"]) != 1:
        raise Pending("Expected one device in the existing personal profile.")
    target = dict(device=p["ProvisionedDevices"][0], team=p["TeamIdentifier"][0], app=str(app))
    target["expires"] = validate(p, target).isoformat()
    save(target)


def device(target, *args):
    with tempfile.TemporaryDirectory() as tmp:
        result = Path(tmp) / "result.json"
        try:
            run("xcrun", "devicectl", "device", *args, "--device", target["device"],
                "--json-output", result, "--timeout", "60", timeout=75)
            return json.loads(result.read_text())["result"]
        except (subprocess.SubprocessError, OSError) as exc:
            raise Pending("Connect the paired iPhone, unlock it and retry.") from exc


@contextmanager
def refresh_profile(target, app):
    # Xcode can reuse a still-valid seven-day profile even with
    # -allowProvisioningUpdates. Hold only the exact cached copy temporarily.
    embedded = app / "embedded.mobileprovision"
    if not embedded.exists():
        yield
        return
    p = profile(app)
    expires = validate(p, target)
    cached = PROFILES / (p["UUID"] + ".mobileprovision")
    if (p.get("TimeToLive") != 7 or len(p["ProvisionedDevices"]) != 1 or
            expires > dt.datetime.now(UTC) + WINDOW or cached.parent != PROFILES or
            not cached.is_file() or cached.is_symlink() or cached.read_bytes() != embedded.read_bytes()):
        yield
        return
    held = STATE / cached.name
    if held.exists():
        raise Pending("Resolve the interrupted local profile backup before retrying.")
    cached.rename(held)
    try:
        yield
    finally:
        if not cached.exists():
            held.rename(cached)
        elif cached.read_bytes() == held.read_bytes():
            held.unlink()


def build(target):
    # Keep build diagnostics on the Mac. They can contain environment details.
    with (STATE / "build.log").open("w") as log:
        proc = subprocess.run([
            "xcodebuild", "-workspace", "ios/DejaVu.xcworkspace", "-scheme", "DejaVu",
            "-configuration", target.get("configuration", "Debug"), "-destination", "platform=iOS,id=" + target["device"],
            "-destination-timeout", "30", "-allowProvisioningUpdates",
            "DEVELOPMENT_TEAM=" + target["team"], "build",
        ], cwd=APP, stdout=log, stderr=subprocess.STDOUT, timeout=1800)
    if proc.returncode:
        raise Pending("Xcode build failed. Check Xcode Accounts and the local build.log.")


def expiry(target):
    return dt.datetime.fromisoformat(target["expires"].replace("Z", "+00:00"))


def display(date):
    return date.astimezone().strftime("%Y-%m-%d %H:%M %Z")


def renew(target, automatic, configuration=None):
    now = dt.datetime.now(UTC)
    previous = expiry(target)
    if automatic and previous - now > WINDOW:
        return
    app = Path(target["app"])
    if configuration:
        if automatic or configuration not in ("Debug", "Release"):
            raise Pending("Changing builds requires an explicit install.")
        app = app.parents[1] / (configuration + "-iphoneos") / "DejaVu.app"
        # Commit the new renewal preference only after installation succeeds.
        target = dict(target, app=str(app), configuration=configuration)
    apps = device(target, "info", "apps", "--bundle-id", BUNDLE)["apps"]
    if not any(a["bundleIdentifier"] == BUNDLE and a.get("builtByDeveloper") for a in apps):
        raise Pending("Expected an existing development install. Refusing to replace another build.")
    # Reuse a completed build if the phone was locked during the last attempt.
    candidate = validate(profile(app), target) if (app / "embedded.mobileprovision").exists() else None
    if configuration:
        build(target)
        candidate = validate(profile(app), target)
    elif not candidate or candidate <= max(previous, now):
        if automatic and time.time() - target.get("attempt", 0) < 3 * 3600:
            return
        if automatic and run("git", "branch", "--show-current").strip() != b"main":
            raise Pending("Automatic builds only run on main.")
        target["attempt"] = time.time()
        save(target)
        with refresh_profile(target, app):
            build(target)
        candidate = validate(profile(app), target)
    # An explicit install can reuse today's signature, never shorten it.
    if candidate < previous or candidate <= dt.datetime.now(UTC) or (not configuration and candidate == previous):
        raise Pending("Xcode did not extend the profile. No install. Last expiry " + display(previous))
    if target.get("configuration") == "Release":
        bundle = app / "main.jsbundle"
        if not bundle.is_file() or not bundle.stat().st_size:
            raise Pending("Release is missing the embedded JavaScript bundle.")
    run("codesign", "--verify", "--deep", "--strict", app, timeout=90)
    info = plistlib.loads((app / "Info.plist").read_bytes())
    if info["CFBundleIdentifier"] != BUNDLE:
        raise Pending("Unexpected application identifier.")
    if device(target, "info", "lockState")["passcodeRequired"]:
        raise Pending("Build ready. Unlock the iPhone for installation.")
    result = device(target, "install", "app", str(app))
    if not any(a.get("bundleIdentifier", a.get("bundleID")) == BUNDLE for a in result.get("installedApplications", [])):
        raise Pending("Could not confirm installation. Expiry unchanged.")
    target.update(expires=candidate.isoformat(), installed=True, attempt=0)
    save(target)
    message = "Installed Déjà Vu. Profile expires " + display(candidate)
    print(message)
    if automatic:
        subprocess.run(["osascript", "-e", 'display notification "' + message + '" with title "Déjà Vu"'],
                       capture_output=True)


def configure(enable):
    domain = "gui/" + str(os.getuid())
    if AGENT.exists():
        subprocess.run(["launchctl", "bootout", domain, str(AGENT)], capture_output=True)
        AGENT.unlink()
    if not enable:
        print("Automatic renewal disabled.")
        return
    if not TARGET.exists():
        setup()
    paths = [str(Path(shutil.which(name)).parent) for name in ("bun", "node")]
    paths.extend(["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"])
    config = dict(Label=LABEL, ProgramArguments=[sys.executable, "-B", str(Path(__file__).resolve()), "auto"],
                  StartInterval=900, RunAtLoad=True, ProcessType="Background",
                  EnvironmentVariables={"PATH": ":".join(paths)},
                  StandardOutPath=str(STATE / "renew.log"), StandardErrorPath=str(STATE / "renew.log"))
    AGENT.parent.mkdir(parents=True, exist_ok=True)
    AGENT.write_bytes(plistlib.dumps(config))
    run("launchctl", "bootstrap", domain, AGENT)
    print("Automatic renewal enabled. Checks every 15 minutes within 24 hours of expiry.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", nargs="?", default="renew",
                        choices=["enable", "disable", "status", "renew", "auto", "release", "debug"])
    command = parser.parse_args().command
    os.umask(0o077)
    STATE.mkdir(parents=True, exist_ok=True)
    with (STATE / "lock").open("w") as lock:
        if command in ("enable", "disable"):
            configure(command == "enable")
            return
        target = json.loads(TARGET.read_text()) if TARGET.exists() else None
        if not target:
            raise Pending("Run bun run ios:renew enable first.")
        if command == "status":
            print("Scheduler configured:", AGENT.exists())
            print("Renewal build:", target.get("configuration", "Debug"))
            print("Last installed expiry:" if target.get("installed") else "Initial local profile expiry:",
                  display(expiry(target)))
            log = STATE / "renew.log"
            if log.exists() and log.stat().st_size:
                print("Last scheduled result:", log.read_text().splitlines()[-1])
            return
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        install = command.capitalize() if command in ("debug", "release") else None
        renew(json.loads(TARGET.read_text()), command == "auto", install)


if __name__ == "__main__":
    try:
        main()
    except BlockingIOError:
        print("Renewal already running.")
    except (Pending, subprocess.SubprocessError, OSError, ValueError, KeyError) as exc:
        print(display(dt.datetime.now(UTC)), str(exc) if isinstance(exc, Pending) else
              "Renewal incomplete. Check Xcode, the device and local signing state.")
        sys.exit(1)
