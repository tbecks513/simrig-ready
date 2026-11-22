# Privacy

SimRig Ready v0.2.1 is designed to operate locally.

## Data the app reads

- Names and identifiers reported by Windows for currently connected devices.
- Running process names.
- Existence and metadata of supported simulator and companion-app installations.
- Supported configuration files selected by the built-in profile.

## Data the app stores

- Known-good configuration fingerprints and optional local backup copies under the app's Windows user-data directory.
- No data is stored remotely by SimRig Ready.

## Network behavior

The alpha has no account system, analytics, telemetry, advertising, crash-reporting service, updater, or application network calls.

## Diagnostic export

Export is always initiated by the user and saved locally. The sanitizer removes absolute path fields, replaces home-directory and username occurrences, and redacts email fields. Testers should still open the JSON file and review it before sharing.

## Deleting local data

Uninstalling the app does not necessarily remove its Windows user-data directory. Until an in-app reset is available, testers who want complete removal should report an issue for platform-specific instructions rather than deleting unfamiliar folders.
