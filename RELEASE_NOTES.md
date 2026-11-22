# SimRig Ready v0.2.1 alpha

This is the first public tester build. Its purpose is to validate detection on real iRacing and SimHub systems.

## Included

- Hardware-independent Demo rig scenarios.
- Read-only discovery of common devices, applications, processes, and configuration files.
- Configuration-drift detection and sanitized local diagnostic export.
- Demo Fix Center with confirmed Ignore, Accept, Restore, automatic recheck, and Undo.
- Privacy, security, testing, and contribution documentation.

## Safety restriction

Accept as known-good and Restore previous are disabled for **This PC**. They remain available in Demo rig so testers can evaluate the interaction without editing real simulator files.

## Known limitations

- Windows builds are unsigned and may trigger SmartScreen.
- Installation paths, process names, and hardware matching are starter heuristics awaiting real-device feedback.
- The starter iRacing profile checks `app.ini` and an optional `controls.cfg` placeholder; authoritative control-file coverage remains to be validated.

Verify downloads against `CHECKSUMS.txt` before running them.
