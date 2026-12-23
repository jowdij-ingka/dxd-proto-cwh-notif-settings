#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  parseManifest,
  validateAccess,
  validateAllowedUsers,
  validateOwnerEmail,
} from "./manifest.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
let manifestAccess;

function pass(message) {
  console.log(`PASS  ${message}`);
}

function fail(message) {
  failures += 1;
  console.error(`FAIL  ${message}`);
}

function warn(message) {
  console.warn(`WARN  ${message}`);
}

function commandExists(command, args = ["--version"]) {
  try {
    execFileSync(command, args, { cwd: root, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const [nodeMajor] = process.versions.node.split(".").map(Number);
  if (nodeMajor === 24) pass(`Node.js ${process.versions.node}`);
  else fail(`Node.js 24 is required; found ${process.versions.node}`);

  if (commandExists("git")) pass("Git is installed");
  else fail("Git is not installed or is not on PATH");

  if (commandExists("npm")) pass("npm is installed");
  else fail("npm is not installed or is not on PATH");

  const npmrc = await readFile(path.join(root, ".npmrc"), "utf8").catch(
    () => "",
  );
  if (npmrc.includes("@ingka:registry=https://npm.m2.blue.cdtapps.com")) {
    pass("Skapa package registry is configured without a committed token");
  } else {
    fail(
      "The committed .npmrc must configure the @ingka registry and contain no credentials",
    );
  }

  const manifestSource = await readFile(
    path.join(root, "dxd.yaml"),
    "utf8",
  ).catch(() => null);
  if (!manifestSource) {
    fail("dxd.yaml is missing; run npm run setup");
  } else {
    try {
      const manifest = parseManifest(manifestSource);
      validateOwnerEmail(manifest?.owner);
      validateAccess(manifest?.access);
      validateAllowedUsers(manifest?.allowedUsers, manifest?.owner);
      manifestAccess = manifest.access;
      if (!manifest?.title || manifest.title.length > 60)
        throw new Error("Set a title of 60 characters or fewer in dxd.yaml.");
      pass("dxd.yaml has a title, approved emails, and valid access");
    } catch (error) {
      fail(
        error instanceof Error
          ? error.message
          : "dxd.yaml is invalid; run npm run setup",
      );
    }
  }

  const deployWorkflow = await readFile(
    path.join(root, ".github/workflows/deploy.yml"),
    "utf8",
  ).catch(() => "");
  const pinnedWorkflow =
    /uses:\s*['"]?ingka-group-digital\/dxd-playground-platform\/\.github\/workflows\/deploy\.yml@([a-f0-9]{40})/i.exec(
      deployWorkflow,
    );
  if (!deployWorkflow)
    fail("Deploy workflow is missing from .github/workflows/deploy.yml");
  else if (!pinnedWorkflow)
    warn(
      "The platform owner must install a released, full-SHA deploy workflow before shipping.",
    );
  else {
    pass("Deploy workflow references a pinned platform release");
    if (
      manifestAccess === "private" &&
      pinnedWorkflow[1].toLowerCase() ===
        "197079b616b9565213713697a6b17f5107631a93"
    ) {
      warn(
        "Private access needs a newer compatible platform release before deployment.",
      );
    }
  }

  try {
    const { remindManagedFiles } = await import("./agent-update.mjs");
    await remindManagedFiles({ root, warn });
  } catch {
    warn("Could not check managed files against template main. Run npm run agent:update when ready.");
  }

  if (failures > 0) process.exitCode = 1;
  else
    console.log(
      "Local checks passed. Warnings above identify platform release prerequisites.",
    );
}

main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Doctor check failed.",
  );
  process.exitCode = 1;
});
