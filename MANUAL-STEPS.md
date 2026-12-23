# Manual steps

## Required

- Review and merge the pull request when ready; it is not merged automatically.
- For an existing prototype, first install the updater once (below), run `npm run agent:update`, then use the updated setup flow to choose gallery visibility and review `dxd.yaml`. Choose **Only me** or **Me and specific people** only after the compatible platform release is deployed and pinned.
- Private hides gallery discovery only: any coworker with SSO and the deployed URL can open it. External test links remain subject to platform safeguards.

## Release and deployment sequencing

1. The platform owner must release and deploy a platform version containing private access, and update the template's deploy workflow to that release's full commit SHA. The current v1.0.2 pin does not accept `private`. Do not replace the pin with a branch or tag.
2. After this PR and the compatible workflow pin are merged into the template, existing prototype owners can run `npm run agent:update`, approve the listed managed file replacements, and review and commit the diff. The command replaces all listed files together; save any customizations first.
3. Push each prototype's reviewed changes to `main` to apply visibility on its next deployment.

## Enabling update reminders in existing prototypes

After these changes reach template `main`, commit your work and run `npm run agent:update` in each existing prototype. Review the list carefully: differences can be intentional customizations, and approving replaces all listed managed files together. Decline if you need to preserve any of them. Review `git diff` before committing. Setup and doctor will then check for differences without applying updates.

Repositories without `npm run agent:update` need a one-time bootstrap. From the prototype's root, commit your work first. Fetch the current mutable template `main`, save the updater to a temporary file, and review it before installing it:

```sh
mkdir -p scripts
review_file="$(mktemp "${TMPDIR:-/tmp}/dxd-agent-update.XXXXXX")" &&
  git fetch https://github.com/ingka-group-digital/dxd-playground-template.git main &&
  git show FETCH_HEAD:scripts/agent-update.mjs > "$review_file" &&
  printf 'Review: %s\n' "$review_file"
```

If every command succeeded, inspect the printed temporary file and compare it with any existing `scripts/agent-update.mjs`. Keep the same terminal open. Only after saving any custom work and approving the downloaded script:

```sh
cp "$review_file" scripts/agent-update.mjs &&
  npm pkg set 'scripts.agent:update=node scripts/agent-update.mjs' &&
  rm "$review_file"
```

Review the installed script and `package.json` changes, then run `npm run agent:update` as above. Git must have access to the template repository. The updater fetches template `main` again, which can have changed since bootstrap; it never changes `dxd.yaml` and asks before replacing managed files.
