"""Renew the existing personal-team installation without uninstalling it."""
import argparse
from contextlib import contextmanager
import datetime as dt
import fcntl
import hashlib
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
DEV = BUNDLE + ".dev"
DEV_TARGET = STATE / "dev.json"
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
            rights["application-identifier"] != team + "." + target.get("bundle", BUNDLE) or
            not rights.get("com.apple.developer.healthkit") or
            not rights.get("get-task-allow") or
            target["device"] not in p["ProvisionedDevices"]):
        raise Pending("Signing team, app, HealthKit or device mismatch. Installation blocked.")
    return p["ExpirationDate"].replace(tzinfo=UTC)


def save(target):
    path = DEV_TARGET if target.get("bundle") == DEV else TARGET
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(target))
    temp.replace(path)


def setup():
    builds = list(HOME.glob("Library/Developer/Xcode/DerivedData/DejaVu-*/Build/Products/Release-iphoneos/DejaVu.app"))
    if len(builds) != 1:
        raise Pending("Expected one existing DejaVu Release build in Xcode DerivedData.")
    app = builds[0]
    p = profile(app)
    if len(p["ProvisionedDevices"]) != 1:
        raise Pending("Expected one device in the existing personal profile.")
    target = dict(configuration="Release", device=p["ProvisionedDevices"][0], team=p["TeamIdentifier"][0], app=str(app))
    target["expires"] = validate(p, target).isoformat()
    save(target)
    print("Run bun run ios:renew release to install and pin the stable build.")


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
    run("ruby", "scripts/ios_variants.rb")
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


def snapshot(app):
    # Keep only verified Release payloads outside DerivedData. An automatic
    # renewal must never promote a development change into the stable app.
    directory = Path(tempfile.mkdtemp(dir=STATE, prefix="release-"))
    copy = directory / "DejaVu.app"
    run("ditto", app, copy, timeout=120)
    run("codesign", "--verify", "--deep", "--strict", copy, timeout=90)
    return copy


def resign(approved, fresh, target):
    old = Path(approved)
    validate(profile(old), target)
    run("codesign", "--verify", "--deep", "--strict", old, timeout=90)
    new = profile(fresh)
    validate(new, target)
    cert, = new["DeveloperCertificates"]
    with tempfile.TemporaryDirectory(dir=STATE) as folder:
        copy = Path(folder) / "DejaVu.app"
        run("ditto", old, copy, timeout=120)
        shutil.copyfile(fresh / "embedded.mobileprovision", copy / "embedded.mobileprovision")
        run("codesign", "--force", "--sign", hashlib.sha1(cert).hexdigest(),
            "--preserve-metadata=identifier,entitlements,flags,runtime", copy, timeout=90)
        install(copy, target)


def install(app, target, approve=False):
    bundle = target.get("bundle", BUNDLE)
    if target.get("configuration") == "Release":
        js = app / "main.jsbundle"
        if not js.is_file() or not js.stat().st_size:
            raise Pending("Release is missing the embedded JavaScript bundle.")
    run("codesign", "--verify", "--deep", "--strict", app, timeout=90)
    info = plistlib.loads((app / "Info.plist").read_bytes())
    if info["CFBundleIdentifier"] != bundle:
        raise Pending("Unexpected application identifier.")
    if device(target, "info", "lockState")["passcodeRequired"]:
        raise Pending("Build ready. Unlock the iPhone for installation.")
    if approve:
        target["approved"] = str(snapshot(app))
    result = device(target, "install", "app", str(app))
    if not any(a.get("bundleIdentifier", a.get("bundleID")) == bundle for a in result.get("installedApplications", [])):
        raise Pending("Could not confirm installation. Expiry unchanged.")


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
    bundle = target.get("bundle", BUNDLE)
    if configuration and (configuration == "Debug") != (bundle == DEV):
        raise Pending("Use the separate Dev identifier for Debug builds.")
    apps = device(target, "info", "apps", "--bundle-id", bundle)["apps"]
    first_dev = bundle == DEV and configuration == "Debug" and not apps
    if not first_dev and not any(a["bundleIdentifier"] == bundle and a.get("builtByDeveloper") for a in apps):
        raise Pending("Expected an existing development install. Refusing to replace another build.")
    if configuration:
        build(target)
    # Reuse a completed build if the phone was locked during the last attempt.
    candidate = validate(profile(app), target) if configuration or (app / "embedded.mobileprovision").exists() else None
    if not configuration and (not candidate or candidate <= max(previous, now)):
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
    if not candidate or candidate < previous or candidate <= dt.datetime.now(UTC) or (not configuration and candidate == previous):
        raise Pending("Xcode did not extend the profile. No install. Last expiry " + display(previous))
    if not configuration and target.get("configuration") == "Release":
        if not target.get("approved"):
            raise Pending("Install the stable build explicitly before renewing.")
        resign(target["approved"], app, target)
    else:
        install(app, target, approve=configuration == "Release")
    target.update(expires=candidate.isoformat(), installed=True, attempt=0)
    save(target)
    message = "Installed " + bundle + ". Profile expires " + display(candidate)
    print(message)
    if automatic:
        subprocess.run(["osascript", "-e", 'display notification "' + message + '" with title "Deja Vu"'],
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
            if DEV_TARGET.exists():
                print("Dev expiry:", display(expiry(json.loads(DEV_TARGET.read_text()))))
            log = STATE / "renew.log"
            if log.exists() and log.stat().st_size:
                print("Last scheduled result:", log.read_text().splitlines()[-1])
            return
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        target = json.loads(TARGET.read_text())
        dev = json.loads(DEV_TARGET.read_text()) if DEV_TARGET.exists() else None
        if command == "debug":
            dev = dev or dict(team=target["team"], device=target["device"], app=target["app"],
                              bundle=DEV, expires="1970-01-01T00:00:00Z")
            renew(dev, False, "Debug")
        elif command == "release":
            renew(target, False, "Release")
        else:
            failed = []
            for item in (target, dev):
                if item:
                    try:
                        renew(item, command == "auto")
                    except (Pending, subprocess.SubprocessError, OSError) as exc:
                        failed.append(str(exc) if isinstance(exc, Pending) else "Signing failed")
            if failed:
                raise Pending(" / ".join(failed))


if __name__ == "__main__":
    try:
        main()
    except BlockingIOError:
        print("Renewal already running.")
    except (Pending, subprocess.SubprocessError, OSError, ValueError, KeyError) as exc:
        print(display(dt.datetime.now(UTC)), str(exc) if isinstance(exc, Pending) else
              "Renewal incomplete. Check Xcode, the device and local signing state.")
        sys.exit(1)
