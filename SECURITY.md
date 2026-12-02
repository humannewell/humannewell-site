# Security Policy

## Supported versions

Only the latest release receives security updates.

| Version | Supported |
| ------- | --------- |
| latest  | ✅        |
| older   | ❌        |

## Reporting a vulnerability

Email **security@jordannewell.com** with:

- A description of the issue and its impact
- Reproduction steps (a minimal example is ideal)
- Affected version or URL

**Do not open a public GitHub issue** for security reports.

## Response timeline

- **Acknowledgment:** within 72 hours
- **Assessment:** within 7 days
- **Fix or mitigation:** within 30 days for high-severity issues

## Scope

**In scope:**

- The site code in this repository and its deployed Workers (`humannewell.org`, `/api/*` endpoints)
- The Discord interactions endpoint (`/api/discord/interactions`)

**Out of scope:**

- Findings in dependencies — report upstream
- Denial of Service
- Social engineering of volunteers or Discord members
- Automated scanner output without a demonstrated impact

## Disclosure policy

We will credit reporters in release notes unless anonymity is requested.
