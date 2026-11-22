# SimRig Ready

![SimRig Ready dashboard](assets/simrig-ready-dashboard.png)

SimRig Ready is an experimental, local-first Windows preflight tool for sim-racing rigs. It checks common devices, companion applications, and configuration drift before a session so users can diagnose setup trouble without hunting through several programs.

> **Alpha status:** this project needs validation on real iRacing and SimHub systems. The public tester build never edits live simulator files. Do not treat its results as authoritative yet.

## What the alpha includes

- Five simulated iRacing + SimHub scenarios that work without racing hardware.
- Read-only Windows discovery for common iRacing, SimHub, and Crew Chief installations.
- Running-process and connected-device checks.
- SHA-256 known-good snapshots and configuration-drift detection.
- Demo Fix Center with human-readable INI differences.
- Confirmed Ignore, Accept, Restore, automatic recheck, and Undo flows in Demo mode.
- Sanitized JSON diagnostic export that removes absolute paths and usernames.
- No account, analytics, telemetry, updater, advertising, or network calls.

## Tester safety boundary

In **Demo rig**, all guided-fix actions operate on simulated data.

In **This PC**, the v0.2.1 alpha can scan, explain findings, save a local diagnostic, and ignore a warning once. **Accept as known-good and Restore previous are disabled for live simulator files** until real-hardware detection has been validated.

The Windows builds are currently unsigned, so SmartScreen may display a warning. Source is published for inspection, and release checksums should be verified before running a downloaded build.

## Quick test

1. Download the portable Windows build from Releases.
2. Open **Demo rig** and run **Configuration drift**.
3. Select **Review fix →** to inspect the known-good and current values.
4. Exercise the confirmation, recheck, and Undo experience.
5. Open **This PC**, run the read-only scan, and review the diagnostic before sharing it.

See [TESTING.md](TESTING.md) for eligibility, privacy checks, and the exact feedback requested.

## Development

Requirements: Windows, Node.js 24+, and npm.

```powershell
npm install
npm test
npm start
```

Create the installer and portable executable:

```powershell
npm run dist
```

Build artifacts are written to `dist/` and are intentionally excluded from Git.

## Architecture and security

- Local packaged content only.
- Electron context isolation and renderer sandboxing enabled.
- Node.js disabled in the renderer.
- Restrictive Content Security Policy.
- Narrow IPC bridge with sender validation.
- Fixed PowerShell hardware-inventory query with no user-controlled command input.

See [PRIVACY.md](PRIVACY.md), [SECURITY.md](SECURITY.md), and [CONTRIBUTING.md](CONTRIBUTING.md).

## AI-assisted development disclosure

This prototype was designed and implemented with substantial assistance from OpenAI Codex under human direction. Product decisions, tester feedback, safety boundaries, and release approval remain human responsibilities. AI-generated code is reviewed through tests and manual inspection, but that does not replace real-device validation or an independent security review.

## License

[MIT](LICENSE)
