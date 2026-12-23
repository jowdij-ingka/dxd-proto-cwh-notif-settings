import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFile,
  chmod,
  mkdtemp,
  mkdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("doctor reports invalid access and allowed user emails", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "dxd-doctor-test-"));
  const source = fileURLToPath(new URL("..", import.meta.url));
  try {
    await mkdir(path.join(root, "scripts"));
    await mkdir(path.join(root, ".github", "workflows"), { recursive: true });
    for (const file of ["doctor.mjs", "manifest.mjs", "agent-update.mjs"]) {
      await copyFile(
        path.join(source, "scripts", file),
        path.join(root, "scripts", file),
      );
    }
    await copyFile(path.join(source, ".npmrc"), path.join(root, ".npmrc"));
    await writeFile(
      path.join(root, ".github", "workflows", "deploy.yml"),
      "uses: ingka-group-digital/dxd-playground-platform/.github/workflows/deploy.yml@197079b616b9565213713697a6b17f5107631a93\n",
    );
    await symlink(
      path.join(source, "node_modules"),
      path.join(root, "node_modules"),
      "dir",
    );
    const bin = path.join(root, "bin");
    await mkdir(bin);
    await writeFile(path.join(bin, "git"), "#!/bin/sh\nif [ \"$1\" = --version ]; then exit 0; fi\nexit 1\n");
    await chmod(path.join(bin, "git"), 0o755);
    const check = async (access, users) => {
      await writeFile(
        path.join(root, "dxd.yaml"),
        `title: Test\nowner: owner@ingka.com\naccess: ${access}\nallowedUsers: ${JSON.stringify(users)}\n`,
      );
      return spawnSync(
        process.execPath,
        [path.join(root, "scripts", "doctor.mjs")],
        { encoding: "utf8", env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` } },
      );
    };
    const valid = await check("private", ["person@ingka.com"]);
    assert.equal(valid.status, 0, valid.stderr);
    assert.match(valid.stderr, /newer compatible platform release/);
    assert.match(valid.stderr, /Could not check managed files/);
    assert.match(valid.stdout, /Local checks passed/);
    const invalidAccess = await check("public", []);
    assert.equal(invalidAccess.status, 1);
    assert.match(invalidAccess.stderr, /Access must be/);
    const invalidEmail = await check("private", ["person@example.com"]);
    assert.equal(invalidEmail.status, 1);
    assert.match(invalidEmail.stderr, /Ingka email/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
