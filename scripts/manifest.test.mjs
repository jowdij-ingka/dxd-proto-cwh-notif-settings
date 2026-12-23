import assert from "node:assert/strict";
import test from "node:test";
import {
  createManifest,
  defaultPrototypeTitle,
  isValidPrototypeName,
  parseManifest,
  prototypeNameFromRemote,
  serializeManifest,
  titleFromPrototypeName,
  validateOwnerEmail,
  validateAccess,
  validateAllowedUsers,
} from "./manifest.mjs";

test("prototype names match platform rules", () => {
  assert.equal(isValidPrototypeName("mattress-finder"), true);
  assert.equal(isValidPrototypeName("gallery"), false);
  assert.equal(isValidPrototypeName("name--with-double-hyphen"), false);
  assert.equal(
    prototypeNameFromRemote(
      "https://github.com/ingka-group-digital/dxd-proto-mattress-finder.git",
    ),
    "mattress-finder",
  );
  assert.equal(
    prototypeNameFromRemote(
      "git@github.com:ingka-group-digital/dxd-playground-template.git",
    ),
    null,
  );
});

test("manifest validates and normalizes gallery access and allowed users", () => {
  const base = { title: "Test", owner: " Owner@Ingka.com " };
  assert.deepEqual(
    { ...createManifest(base), build: undefined },
    {
      title: "Test", description: "", owner: "owner@ingka.com", tags: [],
      access: "internal", allowedUsers: [], build: undefined,
    },
  );
  for (const access of ["private", "restricted"]) {
    const manifest = createManifest({
      ...base,
      access,
      allowedUsers: ["OWNER@INGKA.COM", " Person@Ingka.Ikea.com ", "person@ingka.ikea.com"],
    });
    assert.equal(manifest.access, access);
    assert.deepEqual(manifest.allowedUsers, ["person@ingka.ikea.com"]);
  }
  assert.throws(() => validateAccess("public"), /Access must be/);
  assert.throws(() => validateAllowedUsers(["person@example.com"], base.owner), /Ingka email/);
  assert.throws(() => validateAllowedUsers("person@ingka.com", base.owner), /must be a list/);
  assert.throws(() => createManifest({ ...base, access: "public" }), /Access must be/);
  assert.throws(() => createManifest({ ...base, allowedUsers: ["bad@example.com"] }), /Ingka email/);
});

test("prototype title defaults to a readable repository slug", () => {
  assert.equal(titleFromPrototypeName("mattress-finder"), "Mattress Finder");
  assert.equal(
    defaultPrototypeTitle("mattress-finder", "Your prototype title"),
    "Mattress Finder",
  );
  assert.equal(
    defaultPrototypeTitle("mattress-finder", "Custom Title"),
    "Custom Title",
  );
});

test("owner email must use an approved Ingka domain", () => {
  assert.equal(
    validateOwnerEmail("Designer@ingka.ikea.com"),
    "designer@ingka.ikea.com",
  );
  assert.equal(
    validateOwnerEmail(" Designer@Ingka.com "),
    "designer@ingka.com",
  );
  for (const email of [
    "designer@example.com",
    "designer@notingka.com",
    "designer@sub.ingka.com",
    "designer@ingka.com.example.com",
    "@ingka.com",
  ]) {
    assert.throws(
      () => validateOwnerEmail(email),
      /@ingka\.ikea\.com or @ingka\.com/,
    );
  }
});

test("manifest round-trips through YAML with the static build defaults", () => {
  const manifest = createManifest({
    title: "A prototype",
    description: "A short experiment",
    owner: "designer@ingka.com",
    tags: ["home-furnishing"],
  });
  const parsed = parseManifest(serializeManifest(manifest));
  assert.deepEqual(parsed, manifest);
});

test("manifest validates title, description, and tags", () => {
  assert.throws(
    () => createManifest({ title: "", owner: "designer@ingka.ikea.com" }),
    /Title is required/,
  );
  assert.throws(
    () =>
      createManifest({
        title: "ok",
        description: "x".repeat(161),
        owner: "designer@ingka.ikea.com",
      }),
    /Description must be/,
  );
  assert.throws(
    () =>
      createManifest({
        title: "ok",
        owner: "designer@ingka.ikea.com",
        tags: ["Bad Tag"],
      }),
    /lowercase tags/,
  );
});
