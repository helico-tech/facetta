# Security policy

## Report a vulnerability

Use GitHub private vulnerability reporting: on the repository page open **Security**, then **Report a vulnerability**. Please do not open a public issue for security problems. Include the version, what you did, and what happened.

You can expect a first reply within a week. Facetta has no paid support, so fix times are best effort.

## Supported versions

Only the latest release gets fixes. Facetta is pre-1.0 and under active development.

## In scope

- Facetta's local server being reachable or controllable from another machine or from a website
- API keys leaking to the browser, a saved canvas, logs or disk outside the macOS Keychain
- A tool that is not read-only being offered to the agent or called
- Text in tool results causing a tool call
- Problems in the release files (checksums, signing)

## Out of scope

- Vulnerabilities in MCP servers or APIs you connect, or in agentgateway itself (report those upstream)
- Attacks that need an already compromised Mac or user account
- What a model provider does with data you chose to send it (see docs/security.md)
