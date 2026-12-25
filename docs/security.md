# Security and privacy

Facetta runs on your own Mac for one person. This is the threat model for version 1.

## What we protect

- Your model API key.
- The credentials your tools use (they belong to the gateway).
- Your data, which is shown but not changed.

## Measures

- **Local only.** Facetta and the gateway listen on `127.0.0.1`. agentgateway listens on all interfaces by default, so Facetta sets its bind address explicitly. Requests whose Host or Origin is not Facetta's own are rejected, which blocks other websites (DNS rebinding and cross-site requests).
- **Gateway key.** The bundled gateway requires a new random access key at every start, and its config file is readable only by you.
- **Keys.** The model key is kept in the macOS Keychain. Service credentials stay with the gateway. Neither goes to the browser page or into a saved canvas.
- **No generated code.** The agent writes a program in OpenUI Lang, which can only use Facetta's fixed pieces. No agent-written code runs in the page.
- **Untrusted data.** Tool results are data. Text in them must never cause a tool call; tools are called only by saved queries or on a request from the person.
- **Read-only.** Only tools marked read-only are offered to the agent, and the backend refuses a direct call to any other tool. Page size is capped at 100 rows.
- **Failures stay local.** One failing tool affects only its part of a canvas.

## What leaves your machine

- Your prompts, tool descriptions, and one small sample result per tool, if you approved it, go to the model provider: Anthropic, or OpenRouter and the provider it selects.
- Canvas data does not leave. Facetta shows each sample and asks first.
- Facetta collects no usage data.
- MCP servers and APIs you connect see the requests they would see from any client.

## What we do not protect against

- Someone with access to your Mac account.
- A malicious MCP server or a tool that wrongly labels itself read-only. Only connect servers you trust.
- A model provider misusing data you approved sending. Do not approve samples with data you would not send them.
- Local builds are unsigned until releases are signed and notarized.

Report a vulnerability privately: see [SECURITY.md](../SECURITY.md).
