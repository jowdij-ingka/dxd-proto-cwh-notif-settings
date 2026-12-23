import assert from "node:assert/strict";
import {
  copyFile,
  cp,
  lstat,
  mkdtemp,
  mkdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { compareManagedFiles, remindManagedFiles, updateManagedFiles } from "./agent-update.mjs";

const sourceRoot = fileURLToPath(new URL("..", import.meta.url));

async function fixture() {
  const temp = await mkdtemp(path.join(tmpdir(), "dxd-update-test-"));
  const templateRoot = path.join(temp, "template");
  const root = path.join(temp, "prototype");
  await mkdir(templateRoot);
  await mkdir(root);
  const config = JSON.parse(
    await readFile(path.join(sourceRoot, "agent-files.json"), "utf8"),
  );
  for (const file of config.managedFiles) {
    await mkdir(path.dirname(path.join(templateRoot, file)), {
      recursive: true,
    });
    await copyFile(path.join(sourceRoot, file), path.join(templateRoot, file));
  }
  return { temp, templateRoot, root, config };
}

test("updater asks before replacing managed files and leaves prototype content alone", async () => {
  const { temp, templateRoot, root, config } = await fixture();
  try {
    await mkdir(path.join(root, "scripts"));
    await writeFile(
      path.join(root, "scripts/manifest.mjs"),
      "local customization",
    );
    await writeFile(path.join(root, "dxd.yaml"), "access: private\n");
    let proposed = [];
    await updateManagedFiles({
      root,
      templateRoot,
      confirm: async (files) => {
        proposed = files;
        return false;
      },
    });
    assert.ok(proposed.includes("scripts/manifest.mjs"));
    assert.ok(proposed.includes(".github/skills/setup/SKILL.md"));
    assert.ok(proposed.includes("SECURITY.md"));
    assert.equal(
      await readFile(path.join(root, "scripts/manifest.mjs"), "utf8"),
      "local customization",
    );

    await updateManagedFiles({
      root,
      templateRoot,
      confirm: async () => true,
    });
    for (const file of config.managedFiles) {
      assert.deepEqual(
        await readFile(path.join(root, file)),
        await readFile(path.join(templateRoot, file)),
      );
    }
    assert.equal(await readFile(path.join(root, "dxd.yaml"), "utf8"), "access: private\n");
    await updateManagedFiles({
      root,
      templateRoot,
      confirm: async () => {
        throw new Error("Already current files should not prompt");
      },
    });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("updater rejects unsafe paths, symlinks, and unpinned workflows before writing", async () => {
  const { temp, templateRoot, root, config } = await fixture();
  try {
    const configPath = path.join(templateRoot, "agent-files.json");
    await writeFile(
      configPath,
      JSON.stringify({
        ...config,
        managedFiles: [...config.managedFiles, "../dxd.yaml"],
      }),
    );
    await assert.rejects(
      updateManagedFiles({
        root,
        templateRoot,
        confirm: async () => true,
      }),
      /Invalid managed file path/,
    );
    await writeFile(configPath, JSON.stringify(config));
    await symlink(temp, path.join(root, ".github"), "dir");
    await assert.rejects(
      updateManagedFiles({
        root,
        templateRoot,
        confirm: async () => true,
      }),
      /symlink/,
    );
    await rm(path.join(root, ".github"));
    await writeFile(
      path.join(templateRoot, ".github/workflows/deploy.yml"),
      "uses: ingka-group-digital/dxd-playground-platform/.github/workflows/deploy.yml@main\n",
    );
    await assert.rejects(
      updateManagedFiles({
        root,
        templateRoot,
        confirm: async () => true,
      }),
      /full platform release SHA/,
    );
    await assert.rejects(lstat(path.join(root, "scripts")), { code: "ENOENT" });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("reminders and updater ignore text line endings but detect content and binary changes", async () => {
  const { temp, templateRoot, root, config } = await fixture();
  try {
    await cp(templateRoot, root, { recursive: true });
    const target = path.join(root, "scripts/manifest.mjs");
    const source = path.join(templateRoot, "scripts/manifest.mjs");
    const original = await readFile(source, "utf8");
    const crlf = original.replace(/\r?\n/g, "\r\n");
    await writeFile(target, crlf);
    const warnings = [];
    let checkoutPath;
    const runGit = async (_command, args) => {
      if (args[0] === "clone") checkoutPath = args.at(-1);
      else await cp(templateRoot, checkoutPath, { recursive: true });
    };
    const check = () => remindManagedFiles({ root, runGit, warn: (message) => warnings.push(message) });
    await check();
    assert.deepEqual(warnings, []);
    await updateManagedFiles({
      root,
      templateRoot,
      confirm: async () => { throw new Error("Line endings alone should not prompt"); },
    });
    assert.equal(await readFile(target, "utf8"), crlf);

    await writeFile(source, crlf);
    await writeFile(target, original);
    assert.deepEqual(await compareManagedFiles({ root, templateRoot }), []);
    await writeFile(target, `${original}customization\n`);
    await check();
    assert.match(warnings[0], /Managed files differ/);
    assert.deepEqual((await compareManagedFiles({ root, templateRoot })).map(({ file }) => file), ["scripts/manifest.mjs"]);

    await writeFile(target, original);
    const binary = "scripts/binary.dat";
    config.managedFiles.push(binary);
    await writeFile(path.join(templateRoot, "agent-files.json"), JSON.stringify(config));
    await writeFile(path.join(root, "agent-files.json"), JSON.stringify(config));
    await writeFile(path.join(templateRoot, binary), Buffer.from([0, 13, 10]));
    await writeFile(path.join(root, binary), Buffer.from([0, 10]));
    assert.deepEqual((await compareManagedFiles({ root, templateRoot })).map(({ file }) => file), [binary]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("reminders are read-only and report missing files and intentional customizations neutrally", async () => {
  const { temp, templateRoot, root } = await fixture();
  try {
    await cp(templateRoot, root, { recursive: true });
    await writeFile(path.join(root, "dxd.yaml"), "access: private\n");
    const warnings = [];
    let checkoutPath;
    let calls = 0;
    const runGit = async (_command, args, options) => {
      calls += 1;
      assert.equal(options.timeout, 10000);
      assert.equal(options.env.GIT_TERMINAL_PROMPT, "0");
      if (args[0] === "clone") {
        assert.ok(args.includes("--no-checkout"));
        checkoutPath = args.at(-1);
      } else {
        assert.equal(options.env.GIT_CONFIG_NOSYSTEM, "1");
        await cp(templateRoot, checkoutPath, { recursive: true });
      }
    };
    const check = () => remindManagedFiles({ root, runGit, warn: (message) => warnings.push(message) });
    await check();
    assert.deepEqual(warnings, []);
    assert.equal(calls, 2);
    await assert.rejects(lstat(checkoutPath), { code: "ENOENT" });

    await writeFile(path.join(root, "scripts/manifest.mjs"), "intentional customization");
    await rm(path.join(root, "SECURITY.md"));
    await check();
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /differ.*intentional customizations.*npm run agent:update/);
    assert.equal(await readFile(path.join(root, "scripts/manifest.mjs"), "utf8"), "intentional customization");
    await assert.rejects(lstat(path.join(root, "SECURITY.md")), { code: "ENOENT" });
    assert.equal(await readFile(path.join(root, "dxd.yaml"), "utf8"), "access: private\n");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("reminders warn without exposing errors when Git, network or authentication fails", async () => {
  for (const error of [
    Object.assign(new Error("git missing"), { code: "ENOENT" }),
    new Error("network timeout"),
    new Error("authentication failed: sensitive details"),
  ]) {
    const warnings = [];
    let checkoutPath;
    await remindManagedFiles({
      root: sourceRoot,
      runGit: async (_command, args) => {
        checkoutPath = args.at(-1);
        throw error;
      },
      warn: (message) => warnings.push(message),
    });
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Could not check.*Git, network access and template permissions/);
    assert.doesNotMatch(warnings[0], /sensitive details/);
    await assert.rejects(lstat(path.dirname(checkoutPath)), { code: "ENOENT" });
  }
});

test("reminders reject invalid template data, unpinned workflows and symlinks", async () => {
  const { temp, templateRoot, root, config } = await fixture();
  try {
    const warnings = [];
    let checkoutPath;
    const runGit = async (_command, args) => {
      if (args[0] === "clone") checkoutPath = args.at(-1);
      else await cp(templateRoot, checkoutPath, { recursive: true, dereference: false });
    };
    const check = async () => {
      warnings.length = 0;
      await remindManagedFiles({ root, runGit, warn: (message) => warnings.push(message) });
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], /Could not check/);
    };
    const configPath = path.join(templateRoot, "agent-files.json");
    await writeFile(configPath, "{invalid");
    await check();
    await writeFile(configPath, JSON.stringify({ ...config, managedFiles: [...config.managedFiles, "../dxd.yaml"] }));
    await check();
    await writeFile(configPath, JSON.stringify({ ...config, managedFiles: [...config.managedFiles, config.managedFiles[0]] }));
    await check();
    await writeFile(configPath, JSON.stringify({ ...config, managedFiles: config.managedFiles.filter((file) => file !== "SECURITY.md") }));
    await check();
    await writeFile(configPath, JSON.stringify(config));
    const workflow = path.join(templateRoot, ".github/workflows/deploy.yml");
    const originalWorkflow = await readFile(workflow);
    await writeFile(workflow, "uses: ingka-group-digital/dxd-playground-platform/.github/workflows/deploy.yml@main\n");
    await check();
    await writeFile(workflow, originalWorkflow);
    await symlink(temp, path.join(root, ".github"), "dir");
    await check();
    await rm(path.join(root, ".github"));
    await rm(workflow);
    await symlink(path.join(temp, "outside"), workflow);
    await check();
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
