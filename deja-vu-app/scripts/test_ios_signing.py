import datetime as dt
import plistlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import ios_signing as sign


class RenewalTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        app = Path(tmp.name)
        (app / "embedded.mobileprovision").touch()
        (app / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": sign.BUNDLE}))
        self.now = dt.datetime.now(sign.UTC)
        self.target = dict(app=str(app), team="team", device="phone",
                           expires=(self.now + dt.timedelta(hours=8)).isoformat())
        self.profile_data = {
            "Entitlements": {"application-identifier": "team." + sign.BUNDLE,
                             "com.apple.developer.healthkit": True, "get-task-allow": True},
            "UUID": "profile", "TimeToLive": 7, "TeamIdentifier": ["team"], "ProvisionedDevices": ["phone"],
            "ExpirationDate": (self.now + dt.timedelta(days=7)).replace(tzinfo=None),
        }
        for name in ("run", "build", "save", "profile", "device"):
            mocked = patch.object(sign, name)
            setattr(self, name, mocked.start())
            self.addCleanup(mocked.stop)
        snap = patch.object(sign, "snapshot", return_value=app / "approved.app")
        self.snapshot = snap.start()
        self.addCleanup(snap.stop)
        self.profile.return_value = self.profile_data
        self.run.return_value = b"main"
        self.device.side_effect = [
            {"apps": [{"bundleIdentifier": sign.BUNDLE, "builtByDeveloper": True}]},
            {"passcodeRequired": False},
            {"installedApplications": [{"bundleIdentifier": sign.BUNDLE}]},
        ]

    def test_only_exact_profile_is_held_and_restored_on_failure(self):
        app = Path(self.target["app"])
        folder = app / "profiles"
        folder.mkdir()
        cached = folder / "profile.mobileprovision"
        cached.touch()
        self.profile_data["ExpirationDate"] = sign.expiry(self.target).replace(tzinfo=None)
        with patch.object(sign, "PROFILES", folder), patch.object(sign, "STATE", app):
            with self.assertRaises(RuntimeError):
                with sign.refresh_profile(self.target, app):
                    self.assertFalse(cached.exists())
                    raise RuntimeError()
            self.assertTrue(cached.exists())
            cached.write_bytes(b"other")
            with sign.refresh_profile(self.target, app):
                self.assertEqual(cached.read_bytes(), b"other")

    def release_fixture(self):
        products = Path(self.target["app"])
        self.target["app"] = str(products / "Debug-iphoneos/DejaVu.app")
        release = products / "Release-iphoneos/DejaVu.app"
        release.mkdir(parents=True)
        (release / "Info.plist").write_bytes((products / "Info.plist").read_bytes())
        self.profile_data["ExpirationDate"] = sign.expiry(self.target).replace(tzinfo=None)
        return release

    def test_explicit_release_keeps_expiry_and_switches_renewals(self):
        release = self.release_fixture()
        (release / "main.jsbundle").write_bytes(b"fixture")
        with patch("builtins.print"):
            sign.renew(self.target, False, "Release")
        self.build.assert_called_once()
        saved = self.save.call_args.args[0]
        self.assertEqual(saved["configuration"], "Release")
        self.assertEqual(saved["app"], str(release))
        self.assertEqual(sign.expiry(saved), sign.expiry(self.target))

    def test_missing_bundle_keeps_debug_installation(self):
        self.release_fixture()
        with self.assertRaisesRegex(sign.Pending, "embedded"):
            sign.renew(self.target, False, "Release")
        self.save.assert_not_called()
        self.assertEqual(self.device.call_count, 1)

    def test_automatic_switch_is_blocked(self):
        self.release_fixture()
        with self.assertRaisesRegex(sign.Pending, "explicit"):
            sign.renew(self.target, True, "Release")
        self.device.assert_not_called()

    def test_debug_cannot_overwrite_stable(self):
        with self.assertRaisesRegex(sign.Pending, "separate Dev"):
            sign.renew(self.target, False, "Debug")
        self.device.assert_not_called()

    def test_dev_can_be_installed_alongside_existing_release(self):
        debug = self.release_fixture().parents[1] / "Debug-iphoneos/DejaVu.app"
        debug.mkdir(parents=True)
        (debug / "embedded.mobileprovision").touch()
        (debug / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": sign.DEV}))
        self.profile_data["Entitlements"]["application-identifier"] = "team." + sign.DEV
        self.device.side_effect = [
            {"apps": []}, {"passcodeRequired": False},
            {"installedApplications": [{"bundleID": sign.DEV}]},
        ]
        with patch("builtins.print"):
            sign.renew(dict(self.target, bundle=sign.DEV), False, "Debug")
        self.assertEqual(self.save.call_args.args[0]["bundle"], sign.DEV)
        self.snapshot.assert_not_called()

    def test_dev_profile_cannot_replace_stable_app(self):
        self.profile_data["Entitlements"]["application-identifier"] = "team." + sign.DEV
        with self.assertRaisesRegex(sign.Pending, "mismatch"):
            sign.renew(self.target, True)
        self.save.assert_not_called()

    def test_weekly_release_reuses_only_approved_payload(self):
        self.target.update(configuration="Release", approved="stable.app")
        with patch.object(sign, "resign") as resign, patch("builtins.print"):
            sign.renew(self.target, False)
        self.assertEqual(resign.call_args.args[0], "stable.app")
        self.snapshot.assert_not_called()

    def test_not_due(self):
        self.target["expires"] = (self.now + dt.timedelta(days=2)).isoformat()
        sign.renew(self.target, True)
        self.device.assert_not_called()
        self.build.assert_not_called()

    def test_unchanged_expiry(self):
        self.profile_data["ExpirationDate"] = sign.expiry(self.target).replace(tzinfo=None)
        with self.assertRaisesRegex(sign.Pending, "did not extend"):
            sign.renew(self.target, True)
        self.build.assert_called_once()
        self.assertEqual(self.device.call_count, 1)
        self.assertNotIn("installed", self.target)

    def test_wrong_device_or_team(self):
        for key in ["team", "device"]:
            with self.assertRaisesRegex(sign.Pending, "mismatch"):
                sign.validate(self.profile_data, {**self.target, key: "other"})

    def test_locked(self):
        self.device.side_effect = [
            {"apps": [{"bundleIdentifier": sign.BUNDLE, "builtByDeveloper": True}]},
            {"passcodeRequired": True},
        ]
        with self.assertRaisesRegex(sign.Pending, "Unlock"):
            sign.renew(self.target, True)
        self.save.assert_not_called()

    def test_missing_installation(self):
        self.device.side_effect = [{"apps": []}]
        with self.assertRaisesRegex(sign.Pending, "Refusing"):
            sign.renew(self.target, True)
        self.save.assert_not_called()

    def test_reuse_ready_candidate(self):
        with patch("builtins.print"):
            sign.renew(self.target, False)
        self.assertTrue(self.target["installed"])
        self.assertEqual(sign.expiry(self.target), self.now + dt.timedelta(days=7))
        self.build.assert_not_called()
        self.assertEqual(self.device.call_args.args[1:3], ("install", "app"))


if __name__ == "__main__":
    unittest.main()
