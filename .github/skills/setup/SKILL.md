---
name: setup
description: Set up this prototype from scratch (check tools, install, fill in prototype details, check readiness, start the preview) and explain each step in plain language. Use when the user types /setup, or asks to set up, get started with, or prepare this prototype.
---

# /setup

Set up this prototype for a designer. Run the steps below in order. Before each step, tell the user in one or two plain sentences what you are about to do and why. After each step, say in plain words whether it worked.

## Voice

- Write for a designer, not an engineer. Avoid jargon such as "dependencies", "manifest", "registry", "npm", "TTY", "SHA", "workflow".
- Use everyday comparisons where they help (for example: "installing the building blocks the prototype is made from").
- Keep each explanation short. Do not paste raw terminal output; summarise it.
- If something fails, explain what it means in simple terms, what to do next, and offer to do it. Never leave the user with only an error message.

## Steps

1. **Check the right version of Node is installed.**
   Say: "First I'm checking that your computer has the tool that runs the prototype, and that it's the right version."
   Run `node --version`. Version 24 is required (see `.nvmrc`).
   If it is not 24: explain that the wrong version is installed, and tell them to install Node.js 24 (if they use `nvm`: `nvm install 24` then `nvm use 24`), then reopen the terminal and run /setup again. Stop here.

2. **Install the building blocks.**
   Say: "Now I'm downloading the pieces the prototype is built from, including the Ingka design system (Skapa). This can take a minute or two."
   Run `npm ci`.

3. **Confirm the prototype title and slug.**
   Check the Git remote with `git remote get-url origin`. If the repository is named `dxd-proto-<slug>`, use that slug as the prototype name; do not ask the user to type it again. Validate that it has 3-40 lowercase letters, numbers, or single hyphens and is not reserved. Read `dxd.yaml`. If its title is still the template placeholder (`Your prototype title`), suggest a title by replacing slug hyphens with spaces and capitalizing each word (for example, `mattress-finder` → `Mattress Finder`). If it already has a meaningful title, preserve it as the suggestion. Tell the user the detected slug and suggested title, then ask them to confirm the title or provide an edit. If the remote does not match `dxd-proto-<slug>`, explain that setup will not rename the repository; use a valid slug from a non-template repo name if one exists, otherwise follow the title-based fallback below.

   If there is no usable prototype repository slug (for example, the user is still in the template repository), ask for one prototype title in chat. Use it as the gallery title and create the slug automatically by trimming whitespace, converting to lowercase, replacing each run of spaces or punctuation with a single hyphen, and removing hyphens from the start and end. For example, `Mattress Finder` becomes `mattress-finder`. Check the result against the same 3-40 character rules and ask for a different title if it is invalid. Never ask the user to type a separate slug into a terminal prompt.

4. **Ask for the remaining details, in the chat.** Ask these one short question at a time. Do not ask the user to run any terminal prompts.
   - Short description: optional, one sentence on what the prototype shows.
   - Owner email: their `@ingka.ikea.com` or `@ingka.com` address. Explain that this is how the gallery knows who to contact about the prototype.
   Read the current `dxd.yaml` first and reuse existing description and owner values as defaults if they are already filled in.
   - Gallery visibility: "Who should see this prototype in the gallery?" Offer **Everyone at Ingka** (default for a new prototype), **Only me**, or **Me and specific people**. Map these to `internal` with an empty list, `private` with an empty list, and `private` with a list, respectively. For the last choice ask for comma-separated `@ingka.ikea.com` or `@ingka.com` emails; explain invalid addresses and ask again. Normalize case and whitespace; remove duplicates and the owner.
   - On a rerun, show the existing access and list as the default and preserve both if the user accepts it. If access is `restricted`, keep it and its list without asking; do not offer restricted as a normal choice. Do not silently reset invalid values.

5. **Save the details.**
   Say: "I'm saving those details in the prototype's info file (`dxd.yaml`)."
   Do not edit `dxd.yaml` by hand. Write it through the project's own validation so a bad email is rejected. Pass the answers as environment variables, never interpolated into the command:

   ```sh
   DXD_TITLE='…' DXD_DESCRIPTION='…' DXD_OWNER='…' DXD_ACCESS='…' DXD_ALLOWED_USERS='["…"]' node --input-type=module -e '
   import { readFile, writeFile } from "node:fs/promises";
   import { createManifest, parseManifest, serializeManifest } from "./scripts/manifest.mjs";
   const existing = parseManifest(await readFile("dxd.yaml", "utf8")) ?? {};
   const manifest = createManifest({
     title: process.env.DXD_TITLE,
     description: process.env.DXD_DESCRIPTION,
     owner: process.env.DXD_OWNER,
     tags: existing.tags ?? [],
     access: process.env.DXD_ACCESS,
     allowedUsers: JSON.parse(process.env.DXD_ALLOWED_USERS),
   });
   await writeFile("dxd.yaml", serializeManifest(manifest), "utf8");
   '
   ```

   Supply the confirmed access and a JSON array of allowed emails through the environment, using `[]` for an empty list. The confirmed repository slug is the prototype's short, web-friendly name; use it when describing the setup result. If saving reports an invalid owner or allowed email, explain that it must be an `@ingka.ikea.com` or `@ingka.com` address, ask again, and retry. After saving a private prototype, say: "Only you and the people listed can find this in the gallery. Coworkers with SSO and the link can still open the prototype." Changes take effect on the next push to `main`.

6. **Check everything is ready.**
   Say: "Now I'm running a health check to make sure everything is in place."
   Run `npm run doctor`. Summarise the result. If it warns that deployment is not ready because the platform release has not been published yet, explain: "You can build and preview locally as normal. Publishing to the gallery has to wait until the platform team switches it on." This is expected, not a problem with their setup.

7. **Optional product-data connection.**
   Ask whether the designer wants to connect to the real Placera service before using it. If they approve, explain: "VS Code can ask for your Placera key in a password-style box. It is kept private and is never saved in this project." Never ask the user to paste the key into chat or a file. If they do not approve, continue with invented or public sample data.

8. **Start the preview.**
   Say: "Finally, I'm starting a live preview, so you can see the prototype in your browser. It updates as you make changes."
   Run `npm run dev` as a background process, read its output for the local address (usually `http://localhost:5173`), and give the user that link.

## Finish

End with a short, friendly summary of what is now ready (tools checked, building blocks installed, details saved, health check result, preview link) and suggest a first thing to try, such as asking Copilot to change the headline on the page.
