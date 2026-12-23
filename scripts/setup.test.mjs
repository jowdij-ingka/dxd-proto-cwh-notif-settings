import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmod, copyFile, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { askVisibility, validateNodeVersion } from "./setup.mjs";

function answers(...values) {
  return {
    question: async () => {
      assert.ok(values.length, "Unexpected question");
      return values.shift();
    },
  };
}

test("setup maps visibility choices and preserves existing defaults", async () => {
  assert.deepEqual(await askVisibility(answers("1"), {}), { access: "internal", allowedUsers: [] });
  assert.deepEqual(await askVisibility(answers("2"), {}), { access: "private", allowedUsers: [] });
  assert.deepEqual(await askVisibility(answers("3", "a@ingka.com, b@ingka.ikea.com"), {}), {
    access: "private", allowedUsers: ["a@ingka.com", "b@ingka.ikea.com"],
  });
  const existing = { access: "private", allowedUsers: ["a@ingka.com"] };
  assert.deepEqual(await askVisibility(answers(""), existing), existing);
  assert.deepEqual(await askVisibility(answers("3", ""), existing), existing);
  const restricted = { access: "restricted", allowedUsers: ["a@ingka.com"] };
  assert.deepEqual(await askVisibility(answers(), restricted), restricted);
  const internal = { access: "internal", allowedUsers: ["a@ingka.com"] };
  assert.deepEqual(await askVisibility(answers(""), internal), internal);
  await assert.rejects(askVisibility(answers("4"), {}), /Choose 1, 2, or 3/);
  await assert.rejects(askVisibility(answers("3", ""), {}), /at least one/);
  await assert.rejects(askVisibility(answers(), { access: "public" }), /Fix the existing access/);
});

test("setup accepts only Node 24", () => {
  for (const version of ["24.0.0", "24.9.0"]) {
    assert.doesNotThrow(() => validateNodeVersion(version));
  }
  for (const version of ["20.19.0", "22.23.0", "23.3.0", "25.0.0"]) {
    assert.throws(() => validateNodeVersion(version), /Install Node.js 24/);
  }
});

test("setup reports prerequisites without installed dependencies", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "dxd-setup-test-"));
  try {
    await mkdir(path.join(root, "scripts"));
    for (const file of ["setup.mjs", "manifest.mjs"]) {
      await copyFile(
        new URL(file, import.meta.url),
        path.join(root, "scripts", file),
      );
    }
    const result = spawnSync(
      process.execPath,
      [path.join(root, "scripts/setup.mjs")],
      {
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 1);
    const [major] = process.versions.node.split(".").map(Number);
    assert.match(
      result.stderr,
      major === 24
        ? /Run npm run setup in an interactive terminal/
        : /Install Node.js 24/,
    );
    assert.doesNotMatch(result.stderr, /ERR_MODULE_NOT_FOUND/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("setup continues interactively when the reminder cannot check", { skip: process.platform === "win32", timeout: 20000 }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), "dxd-setup-interactive-"));
  const source = new URL("..", import.meta.url);
  try {
    await mkdir(path.join(root, "scripts"));
    await mkdir(path.join(root, "bin"));
    await mkdir(path.join(root, ".github/workflows"), { recursive: true });
    for (const file of ["setup.mjs", "manifest.mjs", "agent-update.mjs"]) {
      await copyFile(new URL(`scripts/${file}`, source), path.join(root, "scripts", file));
    }
    await copyFile(new URL(".github/workflows/deploy.yml", source), path.join(root, ".github/workflows/deploy.yml"));
    await symlink(decodeURIComponent(new URL("node_modules", source).pathname), path.join(root, "node_modules"), "dir");
    await writeFile(path.join(root, "dxd.yaml"), "title: Test\nowner: owner@ingka.com\naccess: internal\nallowedUsers: []\n");
    for (const [command, contents] of [
      ["git", "#!/bin/sh\nexit 1\n"],
      ["npm", "#!/bin/sh\nexit 0\n"],
    ]) {
      await writeFile(path.join(root, "bin", command), contents);
      await chmod(path.join(root, "bin", command), 0o755);
    }
    const shim = path.join(root, "tty.mjs");
    await writeFile(shim, "Object.defineProperty(process.stdin, 'isTTY', { value: true });\nObject.defineProperty(process.stdout, 'isTTY', { value: true });\n");
    const child = spawn(process.execPath, ["--import", shim, path.join(root, "scripts/setup.mjs")], {
      cwd: root,
      env: { ...process.env, PATH: `${path.join(root, "bin")}${path.delimiter}${process.env.PATH}` },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const questions = [
      ["Prototype name", "sample-prototype\n"],
      ["Prototype title", "\n"],
      ["Short description", "\n"],
      ["Owner email", "\n"],
      ["Choice [", "\n"],
    ];
    let output = "";
    let index = 0;
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
      while (index < questions.length && output.includes(questions[index][0])) {
        child.stdin.write(questions[index][1]);
        index += 1;
      }
    });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    const exit = await new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("close", resolve);
    });
    assert.equal(exit, 0, output);
    assert.equal(index, questions.length, output);
    assert.match(output, /Could not check managed files/);
    assert.match(output, /Updated dxd.yaml/);
    assert.match(await readFile(path.join(root, "dxd.yaml"), "utf8"), /owner: owner@ingka.com/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
