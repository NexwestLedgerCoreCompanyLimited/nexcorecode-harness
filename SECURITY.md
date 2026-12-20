# Security Policy

## Project status

NexCoreCode Harness is experimental developer-preview software. It has not undergone a security audit and must not be treated as secure or production-ready. Read [SAFETY.md](SAFETY.md) before running it with sensitive files, credentials, or untrusted plugins.

## Supported versions

Only the latest commit on `master` and the most recent developer-preview tag receive fixes during developer preview.

| Version | Supported |
|---|---|
| `master` / latest `nexcorecode-v0.2.2-rc.*` | Best-effort fixes |
| Earlier tags | Not supported |

## Reporting a vulnerability

Do **not** report security vulnerabilities in public GitHub Issues or Discussions.

Use GitHub's **private vulnerability reporting** on this repository:

- Open the **Security** tab at `https://github.com/NexwestLedgerCoreCompanyLimited/nexcorecode-harness/security/advisories/new` and submit a private advisory.

Include, where available:

- The affected commit or tag, platform, and runtime mode (`cli`, `web`, `desktop`, or Python SDK).
- Minimal steps to reproduce and expected vs. actual behavior.
- Potential impact (for example, unintended command execution, path escape, or credential disclosure).

Because this repository is in developer preview, there is no published SLA or bug bounty program at this time. Reports are reviewed on a best-effort basis by the repository maintainers.
