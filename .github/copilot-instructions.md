# DXD prototype instructions

- Keep the app static: `npm run build` must produce `dist/index.html`.
- Use Skapa components and tokens for interface work. Invented or public sample data is fine. Live IKEA catalogue product data and assets may be used through Placera after the designer explicitly approves the connection. Never use personal, customer, confidential, or restricted business data.
- Never ask for, store, or commit API keys, passwords, tokens, or other credentials. Keep secrets out of source, logs, screenshots, and build output.
- Use existing dependencies first. Ask the designer before adding a package or connecting to any real service, including a configured MCP.
- Prototype ownership and access live in `dxd.yaml`; set the `owner` field to the designer's approved Ingka email.
- Use the configured Playwright MCP to inspect the running prototype. Use Placera only after the designer explicitly approves the real-service connection; never request its key in chat or save it in the repository.
- Before shipping, run `npm run setup`, `npm run doctor`, `npm test`, and `npm run build`.
- The deploy workflow is pinned to a platform release SHA and is platform-managed. Designers must not edit workflow files or replace the pin with a branch, tag, or unpinned reference.

Gallery and URL access in `dxd.yaml` (changes take effect on the next push to `main`):

| Access | Gallery | Deployed URLs | External test links |
| --- | --- | --- | --- |
| `internal` | Everyone at Ingka | Coworkers with SSO | Allowed subject to platform safeguards |
| `private` | Owner and `allowedUsers` | Coworkers with SSO and the URL | Allowed subject to platform safeguards |
| `restricted` | Owner and `allowedUsers` | Owner and `allowedUsers` | Allowed subject to platform safeguards |
`private` hides gallery discovery, not the repository or deployed URLs. `restricted` is an advanced manual option; setup must preserve it. External links remain subject to the platform's sharing controls.
