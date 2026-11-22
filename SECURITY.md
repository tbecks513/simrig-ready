# Security policy

## Supported version

Only the newest alpha release is supported. This is experimental software and has not received an independent security audit.

## Reporting a vulnerability

Please use GitHub's private vulnerability-reporting feature when it is available for this repository. Do not publish secrets, personal diagnostic data, or an exploitable vulnerability in a public issue.

For ordinary bugs that do not involve sensitive information, use the Bug Report issue template.

## Current safety controls

- Renderer sandboxing and context isolation.
- Node.js disabled in the renderer.
- Local content and a restrictive Content Security Policy.
- Validated IPC senders and a small exposed API surface.
- No application network calls or automatic updates.
- Live Accept and Restore disabled in the public tester build.

## Release limitations

Windows artifacts are currently unsigned. Verify the published SHA-256 checksums and download only from this repository's Releases page.
