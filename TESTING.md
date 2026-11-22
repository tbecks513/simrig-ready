# Alpha testing guide

Thank you for helping validate SimRig Ready. The goal of this round is to learn whether the app correctly recognizes real installations, devices, processes, and file locations. It is not a performance benchmark.

## Ideal testers

- Windows 10 or 11.
- iRacing and SimHub installed.
- A wheel or wheelbase and pedals connected.
- Comfortable reviewing a local JSON file before sharing it.

We especially need variety across Fanatec, Moza, Simagic, Logitech, Thrustmaster, Asetek, and Heusinkveld equipment.

## Safety first

- Download only from this repository's Releases page.
- Verify the SHA-256 checksum.
- The public alpha is unsigned and may trigger SmartScreen.
- Live Accept and Restore are disabled.
- Never send passwords, account cookies, or remote-computer access.
- Review every diagnostic file before attaching it to an issue.

## Test procedure

1. Record the app version, Windows version, wheelbase, pedals, and companion apps.
2. In **Demo rig**, run Healthy rig and Configuration drift.
3. Open Review fix, inspect the value comparison, and exercise one confirmed action plus Undo.
4. In **This PC**, run the read-only preflight.
5. Record false positives, missing devices, incorrect app status, and unclear wording.
6. Export diagnostics, open the JSON in a text editor, and confirm that it contains no personal information before sharing.
7. Submit the Alpha Tester Feedback issue template.

## Success criteria

The first round is successful when five independent systems complete the scan and we can accurately identify installation paths, process names, device naming patterns, and the authoritative iRacing configuration files without unsafe repair behavior.
