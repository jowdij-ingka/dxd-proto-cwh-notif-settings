import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (file) =>
  readFile(new URL(`../${file}`, import.meta.url), "utf8");

test("security and deployment guardrails are managed for prototypes", async () => {
  const { managedFiles } = JSON.parse(await read("agent-files.json"));
  for (const file of [
    "agent-files.json",
    ".gitignore",
    ".dockerignore",
    "Dockerfile",
    "SECURITY.md",
    "CODEOWNERS",
    ".github/dependabot.yml",
    ".github/workflows/deploy.yml",
    ".github/copilot-instructions.md",
    ".github/skills/security-guardrails/SKILL.md",
    "scripts/agent-update.mjs",
  ]) {
    assert.ok(managedFiles.includes(file), `${file} should be managed`);
    await read(file);
  }

  const { scripts } = JSON.parse(await read("package.json"));
  assert.equal(scripts["agent:update"], "node scripts/agent-update.mjs");
});

test("credentials are ignored and the Docker build context is allowlisted", async () => {
  const gitignore = await read(".gitignore");
  for (const pattern of [".env", "*.pem", "*.key", "credentials.json"]) {
    assert.ok(gitignore.split("\n").includes(pattern), `${pattern} is ignored`);
  }
  const dockerignore = await read(".dockerignore");
  assert.match(dockerignore, /^\*$/m);
  assert.match(dockerignore, /^!\.npmrc$/m);
  assert.doesNotMatch(dockerignore, /^!\.env/m);
  const dockerPatterns = dockerignore.split("\n");
  const allowlistEnd = dockerPatterns.indexOf("!public/**");
  for (const pattern of [
    "**/.env",
    "**/.env.*",
    "**/*.pem",
    "**/*.key",
    "**/*.p12",
    "**/*.pfx",
    "**/*.keystore",
    "**/credentials.json",
    "**/secrets.json",
  ]) {
    assert.ok(
      dockerPatterns.indexOf(pattern) > allowlistEnd,
      `${pattern} should override the source and public allowlist`,
    );
  }
});

test("container uses pinned slim images and an unprivileged runtime", async () => {
  const dockerfile = await read("Dockerfile");
  assert.match(
    dockerfile,
    /^FROM node:\d+\.\d+\.\d+-bookworm-slim@sha256:[a-f0-9]{64} AS build$/m,
  );
  assert.match(
    dockerfile,
    /^FROM nginxinc\/nginx-unprivileged:\d+\.\d+\.\d+-alpine@sha256:[a-f0-9]{64}$/m,
  );
  assert.match(dockerfile, /^RUN chown node:node \/app$/m);
  assert.match(dockerfile, /^USER node$/m);
  assert.match(dockerfile, /^USER 101$/m);
  assert.match(dockerfile, /^EXPOSE 8080$/m);
});

test("security reporting and agent policies have required safeguards", async () => {
  const security = await read("SECURITY.md");
  assert.match(security, /elliot\.nolten@ingka\.ikea\.com/);
  assert.match(security, /public issue/i);

  const instructions = await read(".github/copilot-instructions.md");
  assert.match(instructions, /live IKEA catalogue product data and assets/i);
  assert.match(instructions, /explicitly approves the connection/i);
  assert.match(instructions, /never use personal, customer, confidential/i);
  assert.match(instructions, /ask the designer before adding a package/i);
  assert.match(instructions, /ask the designer.*real service/i);
  assert.match(instructions, /must not edit workflow/i);

  const securityGuardrails = await read(
    ".github/skills/security-guardrails/SKILL.md",
  );
  assert.match(securityGuardrails, /live IKEA catalogue product data and assets/i);
  assert.match(securityGuardrails, /explicitly approves the connection/i);

  const codeowners = await read("CODEOWNERS");
  assert.match(codeowners, /^\/\.github\/ @ingka-group-digital\/dxd-playground-platform$/m);
  assert.match(codeowners, /^\/Dockerfile @ingka-group-digital\/dxd-playground-platform$/m);
  assert.match(codeowners, /^\/dxd\.yaml @ingka-group-digital\/dxd-playground-platform$/m);

  const workflow = await read(".github/workflows/deploy.yml");
  assert.match(
    workflow,
    /uses:\s*['"]?ingka-group-digital\/dxd-playground-platform\/\.github\/workflows\/deploy\.yml@[a-f0-9]{40}/i,
  );
});
