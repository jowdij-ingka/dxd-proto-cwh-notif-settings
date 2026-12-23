---
name: security-guardrails
description: Keep prototype work safe by using fake data, protecting credentials, and asking before adding dependencies or connecting to real services.
---

# Security guardrails

- Use invented or public sample data. Live IKEA catalogue product data and assets may be used through Placera after the designer explicitly approves the connection. Do not use personal, customer, confidential, or restricted business data.
- Never ask for, store, print, or commit API keys, passwords, tokens, or other credentials. Never put secrets in source files, screenshots, logs, or build output.
- Before adding a package, explain why the existing tools are not enough and ask the designer for approval.
- Before using or adding a real service, ask the designer for explicit approval. Continue with invented or public sample data if they decline.
- Never ask the designer to paste a credential into chat. If an approved service requires a key, use its existing password-protected user input and keep the key outside the repository.
- Do not edit `.github/workflows/` or change the platform deploy workflow pin. Those files are platform-managed.
- Use the project's security reporting instructions in `SECURITY.md` if a vulnerability is found.
