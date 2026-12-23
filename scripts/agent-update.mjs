#!/usr/bin/env node
import { isUtf8 } from "node:buffer";
import { execFile, execFileSync } from "node:child_process";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const templateUrl =
  "https://github.com/ingka-group-digital/dxd-playground-template.git";
const workflow = ".github/workflows/deploy.yml";
const workflowPin =
  /^[ \t]*uses:[ \t]*['"]?ingka-group-digital\/dxd-playground-platform\/\.github\/workflows\/deploy\.yml@[a-f0-9]{40}(?=[\s'"#]|$)/im;
const rootFiles = new Set([
  "agent-files.json",
  ".gitignore",
  ".dockerignore",
  "Dockerfile",
  "SECURITY.md",
  "CODEOWNERS",
  ".mcp.json",
]);
const requiredFiles = [
  ...rootFiles,
  workflow,
  ".github/copilot-instructions.md",
  ".github/skills/setup/SKILL.md",
  ".github/skills/security-guardrails/SKILL.md",
  ".github/dependabot.yml",
  "scripts/manifest.mjs",
  "scripts/setup.mjs",
  "scripts/doctor.mjs",
  "scripts/agent-update.mjs",
  ".vscode/mcp.json",
];

function validateManagedPath(file) {
  if (
    typeof file !== "string" ||
    (!/^(?:\.github|\.vscode|scripts)\/[a-zA-Z0-9._/-]+$/.test(file) &&
      !rootFiles.has(file)) ||
    file.split("/").some((part) => part === "." || part === ".." || !part)
  ) {
    throw new Error(`Invalid managed file path: ${String(file)}`);
  }
}

async function assertNoSymlinks(root, file) {
  let current = root;
  for (const part of file.split("/")) {
    current = path.join(current, part);
    try {
      if ((await lstat(current)).isSymbolicLink()) {
        throw new Error(`Refusing to update through a symlink: ${file}`);
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return;
    }
  }
}

async function readOptional(file) {
  try {
    return await readFile(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function sameContent(source, target) {
  if (source.equals(target)) return true;
  if (source.includes(0) || target.includes(0) || !isUtf8(source) || !isUtf8(target)) {
    return false;
  }
  return source.toString("utf8").replace(/\r\n/g, "\n") ===
    target.toString("utf8").replace(/\r\n/g, "\n");
}

export async function compareManagedFiles({ root, templateRoot }) {
  await assertNoSymlinks(templateRoot, "agent-files.json");
  const config = JSON.parse(
    await readFile(path.join(templateRoot, "agent-files.json"), "utf8"),
  );
  if (
    config.version !== 1 ||
    !Array.isArray(config.managedFiles) ||
    new Set(config.managedFiles).size !== config.managedFiles.length ||
    requiredFiles.some((file) => !config.managedFiles.includes(file))
  ) {
    throw new Error("The template's managed file list is invalid.");
  }

  const updates = [];
  for (const file of config.managedFiles) {
    validateManagedPath(file);
    await assertNoSymlinks(templateRoot, file);
    await assertNoSymlinks(root, file);
    const source = await readFile(path.join(templateRoot, file));
    if (file === workflow && !workflowPin.test(source.toString("utf8"))) {
      throw new Error(
        "The template deploy workflow is not pinned to a full platform release SHA.",
      );
    }
    const target = await readOptional(path.join(root, file));
    if (!target || !sameContent(source, target)) updates.push({ file, source });
  }

  return updates;
}

export async function updateManagedFiles({ root, templateRoot, confirm }) {
  const updates = await compareManagedFiles({ root, templateRoot });
  if (!updates.length) {
    console.log("Managed files are already up to date.");
    return;
  }
  if (!(await confirm(updates.map(({ file }) => file)))) {
    console.log("No files changed.");
    return;
  }
  for (const { file, source } of updates) {
    await assertNoSymlinks(root, file);
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), source);
    console.log(`Updated ${file}.`);
  }
}

export async function remindManagedFiles({
  root,
  runGit = execFileAsync,
  warn = console.warn,
}) {
  let temp;
  try {
    temp = await mkdtemp(path.join(tmpdir(), "dxd-agent-check-"));
    const templateRoot = path.join(temp, "template");
    const options = {
      timeout: 10000,
      windowsHide: true,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_ASKPASS: "",
        GCM_INTERACTIVE: "Never",
      },
    };
    await runGit(
      "git",
      [
        "clone", "--quiet", "--no-checkout", "--depth", "1",
        "--single-branch", "--branch", "main", "--", templateUrl, templateRoot,
      ],
      options,
    );
    await runGit(
      "git",
      ["-C", templateRoot, "-c", `core.hooksPath=${path.join(temp, "no-hooks")}`, "checkout", "--quiet", "main"],
      {
        ...options,
        env: {
          ...options.env,
          GIT_CONFIG_GLOBAL: path.resolve(temp, "no-global-config"),
          GIT_CONFIG_NOSYSTEM: "1",
        },
      },
    );
    const updates = await compareManagedFiles({ root, templateRoot });
    if (updates.length) {
      warn(
        "Managed files differ from template main. Differences may be intentional customizations. Run npm run agent:update to review them; nothing has been changed.",
      );
    }
  } catch {
    warn(
      "Could not check managed files against template main. Check Git, network access and template permissions, then run npm run agent:update when ready.",
    );
  } finally {
    if (temp) {
      try {
        await rm(temp, { recursive: true, force: true });
      } catch {
        warn("Could not remove the temporary template check directory.");
      }
    }
  }
}

async function main() {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("Run npm run agent:update in an interactive terminal.");
  }
  const root = process.cwd();
  await readFile(path.join(root, "package.json"));
  const temp = await mkdtemp(path.join(tmpdir(), "dxd-agent-update-"));
  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    console.log(
      "Fetching the latest template. Your prototype files and dxd.yaml are not managed.",
    );
    execFileSync(
      "git",
      [
        "clone",
        "--quiet",
        "--depth",
        "1",
        "--single-branch",
        "--branch",
        "main",
        "--",
        templateUrl,
        path.join(temp, "template"),
      ],
      { stdio: "inherit" },
    );
    await updateManagedFiles({
      root,
      templateRoot: path.join(temp, "template"),
      confirm: async (files) => {
        console.log(
          `These files differ:\n${files.map((file) => `  ${file}`).join("\n")}`,
        );
        console.log(
          "Replacing them discards local customizations in those files. Commit your work first.",
        );
        return /^(y|yes)$/i.test(
          (
            await prompt.question(
              "Replace these files with the template versions? [y/N] ",
            )
          ).trim(),
        );
      },
    });
    console.log("Review changes with git diff before committing.");
  } finally {
    prompt.close();
    await rm(temp, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Agent update failed.");
    process.exitCode = 1;
  });
}
