#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function validateNodeVersion(version) {
  const [major] = version.split(".").map(Number);
  if (major !== 24) {
    throw new Error(
      `Node.js 24 is required; found ${version}. Install Node.js 24, reopen your terminal, and run npm run setup again.`,
    );
  }
}

function readRemote() {
  try {
    return execFileSync("git", ["remote", "get-url", "origin"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

export async function askVisibility(prompt, existing) {
  const access = existing.access === undefined ? "internal" : existing.access;
  const allowedUsers =
    existing.allowedUsers === undefined ? [] : existing.allowedUsers;
  if (
    !["internal", "private", "restricted"].includes(access) ||
    !Array.isArray(allowedUsers)
  ) {
    throw new Error(
      "Fix the existing access and allowedUsers in dxd.yaml before setup.",
    );
  }
  if (access === "restricted") {
    console.log("Keeping the existing restricted access setting.");
    return { access, allowedUsers };
  }
  const defaultChoice =
    access === "internal" ? "1" : allowedUsers.length ? "3" : "2";
  const answer = (
    await prompt.question(
      `Who should see this prototype in the gallery?\n1. Everyone at Ingka\n2. Only me\n3. Me and specific people\nChoice [${defaultChoice}]: `,
    )
  ).trim();
  if (!answer) return { access, allowedUsers };
  if (answer === "1") return { access: "internal", allowedUsers: [] };
  if (answer === "2") return { access: "private", allowedUsers: [] };
  if (answer !== "3")
    throw new Error("Choose 1, 2, or 3 for gallery visibility.");
  const defaultUsers = access === "private" ? allowedUsers : [];
  const usersInput = await prompt.question(
    `Ingka emails, comma-separated${defaultUsers.length ? ` [${defaultUsers.join(", ")}]` : ""}: `,
  );
  const users = usersInput.trim()
    ? usersInput.split(",").map((email) => email.trim())
    : defaultUsers;
  if (!users.length) {
    throw new Error("Enter at least one Ingka email, or choose Only me.");
  }
  return { access: "private", allowedUsers: users };
}

async function main() {
  validateNodeVersion(process.versions.node);
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("Run npm run setup in an interactive terminal.");
  }

  try {
    const { remindManagedFiles } = await import("./agent-update.mjs");
    await remindManagedFiles({ root });
  } catch {
    console.warn("Could not check managed files against template main. Run npm run agent:update when ready.");
  }

  console.log("Installing dependencies with npm ci...");
  execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["ci"], {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  const {
    createManifest,
    defaultPrototypeTitle,
    parseManifest,
    prototypeNameFromRemote,
    serializeManifest,
  } = await import("./manifest.mjs");

  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    const existingSource = await readFile(path.join(root, "dxd.yaml"), "utf8");
    const existing = parseManifest(existingSource) ?? {};
    const inferredName = prototypeNameFromRemote(readRemote());
    const nameInput = inferredName
      ? inferredName
      : await prompt.question(
          "Prototype name (lowercase, e.g. mattress-finder): ",
        );
    const name = String(nameInput).trim();
    if (
      !prototypeNameFromRemote(
        `https://github.com/ingka-group-digital/dxd-proto-${name}.git`,
      )
    ) {
      throw new Error(
        "Use a valid prototype name: 3-40 lowercase letters, numbers, or hyphens.",
      );
    }

    if (inferredName) {
      console.log(`Found repository slug: ${name}.`);
    }
    const defaultTitle = defaultPrototypeTitle(name, existing.title);
    const titleInput = await prompt.question(
      `Prototype title [${defaultTitle}]: `,
    );
    const title = titleInput.trim() || defaultTitle;
    const descriptionInput = await prompt.question(
      "Short description (optional): ",
    );
    const description =
      descriptionInput.trim() || String(existing.description ?? "");
    const ownerInput = await prompt.question(
      "Owner email (@ingka.ikea.com or @ingka.com): ",
    );
    const owner = ownerInput.trim() || String(existing.owner ?? "");
    const visibility = await askVisibility(prompt, existing);
    const manifest = createManifest({
      title,
      description,
      owner,
      tags: existing.tags ?? [],
      ...visibility,
    });

    await writeFile(
      path.join(root, "dxd.yaml"),
      serializeManifest(manifest),
      "utf8",
    );
    console.log(`Updated dxd.yaml for ${name}.`);
    if (manifest.access === "private") {
      console.log(
        "Only you and the people listed can find this in the gallery. Coworkers with SSO and the link can still open the prototype.",
      );
    }
    console.log(
      "Your Placera key is requested securely by VS Code when its MCP server starts; it is not written to this repository.",
    );

    const deployWorkflow = await readFile(
      path.join(root, ".github/workflows/deploy.yml"),
      "utf8",
    );
    if (
      manifest.access === "private" &&
      deployWorkflow.includes("@197079b616b9565213713697a6b17f5107631a93")
    ) {
      console.warn(
        "Private access cannot deploy with the current platform release. The platform owner must first pin a compatible released workflow.",
      );
    }
    if (deployWorkflow.includes("<<FILL:")) {
      console.warn(
        "Deploy is not ready yet: the platform release SHA must be filled in by the platform owner.",
      );
    }
  } finally {
    prompt.close();
  }
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Setup failed.");
    process.exitCode = 1;
  });
}
