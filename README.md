# DXD Playground Prototype Template

A small, static-first React and Skapa starter for prototypes in the `ingka-group-digital` organization. Each generated repository deploys to its own SSO-protected prototype URL and registers in the DXD Playground gallery.

## Before you start

You need Node.js 24, Git, GitHub Desktop, VS Code, and your Ingka GitHub account. Skapa installs from the configured `@ingka` registry without a token. Only connect to Placera if the designer approves; enter its key through VS Code's password-protected user input, never in chat or this repository.

## Create and set up a prototype

Create a repository from this template in `ingka-group-digital`, named `dxd-proto-<name>`. Clone it with GitHub Desktop, open the folder in VS Code, then run:

```sh
npm run setup
npm run doctor
npm run dev
```

Prefer to be guided? In Copilot Chat, type `/setup`. It runs the same steps, asks for your prototype details in the chat, and explains each step in plain language (skill: `.github/skills/setup/SKILL.md`).

`npm run setup` checks your Node.js version and installs dependencies with `npm ci` before asking for prototype details. No separate install step is needed on a fresh clone. It reads the slug from the Git remote and suggests a title from it (for example, `mattress-finder` → `Mattress Finder`); press Enter to accept or edit the title. It asks for a prototype name only when it cannot infer one from the Git remote, then asks for an optional description, an `@ingka.ikea.com` or `@ingka.com` owner email, and who should see it in the gallery. It writes these values to `dxd.yaml`, preserving existing visibility on reruns unless you choose otherwise. The setup script does not request or store the Placera key.

If setup reports an unsupported Node.js version, install Node.js 24 and reopen your terminal. If you use `nvm`, run `nvm install 24` and `nvm use 24` before retrying setup.

`npm run doctor` checks Node, Git, the `@ingka` registry, `dxd.yaml`, and whether the platform deploy workflow has been released and pinned. A warning about an unfilled platform workflow SHA means local development works, but deployment must wait for the platform owner to publish and pin a release.

## Set up Skapa MCP in VS Code

Skapa MCP lets you ask Copilot Chat which Skapa components, design patterns, or accessibility guidelines to use. It's optional for running your prototype and works without Figma MCP or Playwright. You don't need an npm token or a global install.

1. In VS Code, open **Terminal > New Terminal** and run this once to tell npm where to find Skapa:

   ```sh
   npm config set @ingka:registry https://npm.m2.blue.cdtapps.com/
   ```

2. Open Copilot Chat. In the Command Palette (`Cmd+Shift+P` on Mac or `Ctrl+Shift+P` on Windows), run **Chat: Open Customizations** and select **MCP Servers**. Look for **skapa**, which is already configured in the template's [`.mcp.json`](./.mcp.json).
3. If **skapa** isn't listed (for example, in an older prototype), select **Add Server**, choose a local command (stdio), and enter `npx --yes @ingka/skapa-design-system-mcp@latest`. Name it `skapa` and save it under **Global > Copilot Global** to use it across prototypes. If your version of VS Code doesn't have that menu, follow the [VS Code setup steps in the Skapa guide](https://skapa.ikea.net/developing/skapa-mcp-server/#getting-started). You only need the Skapa entry.
4. If prompted, review and trust the Skapa server. In Copilot Chat, try: **“Use Skapa to recommend a component for an empty search results page and explain its accessibility guidance.”** Check that the chat shows a Skapa tool call.

If VS Code can't find `npx`, check that `node --version` shows `v24` in the VS Code terminal, then fully quit and reopen VS Code after installing Node.js.

## Build, test, and run in a container

```sh
npm test
npm run lint
npm run build
npm run preview
```

The production build is static and writes to `dist/`, as required by the platform deploy workflow. Keep prototype data mocked or use public-range fixtures. Live IKEA catalogue product data and assets may be used through Placera after the designer explicitly approves the connection. Never bundle personal, customer, confidential, or restricted business data or credentials.

The optional Dockerfile builds the static site with a pinned Node image and serves it from a non-root Nginx image:

```sh
docker build -t dxd-prototype .
docker run --rm -p 8080:8080 dxd-prototype
```

Open `http://localhost:8080`. `.dockerignore` restricts the build context so local credentials and unrelated files are not copied into the image.

## Security

Use invented or public sample data, or live IKEA catalogue product data and assets through Placera after the designer explicitly approves the connection. Do not commit keys, passwords, tokens, personal, customer, confidential, or restricted business data. Ask the designer before adding a package or connecting to a real service. See [SECURITY.md](./SECURITY.md) to report a security problem.

## Ship

The deploy workflow calls the platform's reusable workflow pinned to a full release SHA. The reusable workflow validates `dxd.yaml`, builds the app, runs the share-safety check, and publishes the result. A first deploy registers the prototype in the gallery automatically.

The deploy workflow is pinned to a platform release. The current pin predates private access; the platform owner must update it to a released full commit SHA that supports private access before private prototypes deploy. The workflow is platform-managed: designers must not edit it or change its pinned reference. Do not replace it with a branch, tag, or guessed SHA. See [manual steps](./MANUAL-STEPS.md).

Each push to `main` deploys a new version. Ownership and access changes in `dxd.yaml` take effect on the next push to `main`.

| Access | Who finds it in the gallery | Who can open deployed URLs | External test links |
| --- | --- | --- | --- |
| `internal` | Everyone at Ingka | Coworkers with SSO | Allowed subject to platform safeguards |
| `private` | Owner and `allowedUsers` | Coworkers with SSO and the URL | Allowed subject to platform safeguards |
| `restricted` | Owner and `allowedUsers` | Owner and `allowedUsers` | Allowed subject to platform safeguards |

Private hides gallery discovery, not the repository or deployed URLs. Setup offers everyone, only the owner, or the owner and specific people; `restricted` is an advanced manual option and is preserved on reruns. External links follow the platform's sharing controls.

## Update managed files

`npm run setup` and `npm run doctor` check managed files against the template's current `main` and warn when they differ; differences may be intentional customizations. The check is read-only and requires Git, network access, and permission to read the template. If it cannot check, it warns without blocking the command.

Run `npm run agent:update` to fetch the latest template's managed files. The command lists the files that differ and asks before replacing them together; it does not change `dxd.yaml` or your prototype code. Replacements discard custom changes in those files, so commit your work first and review `git diff` afterward. The managed file list includes the security and deployment guardrails. Template `main` can change between the reminder and an update, so review the updater's list and changes each time.

Existing prototypes need to run the updater once to receive these reminders; older prototypes without the command need a one-time bootstrap. See [manual steps](./MANUAL-STEPS.md).

## Project files

- `dxd.yaml`: prototype title, description, owner, tags, access, and static build settings.
- `.npmrc`: public `@ingka` registry mapping; contains no credentials.
- `.mcp.json`: Skapa and Playwright MCP servers.
- `.vscode/mcp.json`: VS Code workspace MCP configuration for Placera.
- `Dockerfile` and `.dockerignore`: optional non-root container build and restricted build context.
- `SECURITY.md` and `CODEOWNERS`: security reporting and required platform review.
- `scripts/setup.mjs`: interactive local manifest setup.
- `scripts/doctor.mjs`: local prerequisite and readiness checks.
- `scripts/agent-update.mjs`: opt-in updates for managed files.
- `.github/workflows/deploy.yml`: platform-managed reusable workflow caller pinned to a release SHA.
