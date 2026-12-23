import { parse, stringify } from "yaml";

const NAME_PATTERN = /^[a-z][a-z0-9-]{2,39}$/;
const RESERVED_NAMES = new Set([
  "share",
  "api",
  "gallery",
  "www",
  "admin",
  "status",
  "ci",
  "docs",
  "static",
  "assets",
]);

export function isValidPrototypeName(name) {
  return (
    NAME_PATTERN.test(name) && !name.includes("--") && !RESERVED_NAMES.has(name)
  );
}

export function prototypeNameFromRemote(remoteUrl) {
  if (typeof remoteUrl !== "string") return null;
  const repository = remoteUrl
    .trim()
    .replace(/\.git$/, "")
    .split(/[/:]/)
    .at(-1);
  if (!repository?.startsWith("dxd-proto-")) return null;
  const name = repository.slice("dxd-proto-".length);
  return isValidPrototypeName(name) ? name : null;
}

export function titleFromPrototypeName(name) {
  return name
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function defaultPrototypeTitle(name, existingTitle) {
  const title = String(existingTitle ?? "").trim();
  return title && !/^your prototype title$/i.test(title)
    ? title
    : titleFromPrototypeName(name);
}

export function validateOwnerEmail(email) {
  if (
    typeof email !== "string" ||
    !/^[^\s@]+@(?:ingka\.ikea\.com|ingka\.com)$/i.test(email.trim())
  ) {
    throw new Error(
      "Enter your Ingka email address ending in @ingka.ikea.com or @ingka.com.",
    );
  }
  return email.trim().toLowerCase();
}

export function validateAccess(access) {
  if (!["internal", "private", "restricted"].includes(access)) {
    throw new Error("Access must be internal, private, or restricted.");
  }
  return access;
}

export function validateAllowedUsers(allowedUsers, owner) {
  if (!Array.isArray(allowedUsers)) {
    throw new Error("allowedUsers must be a list of approved Ingka emails.");
  }
  const normalizedOwner = validateOwnerEmail(owner);
  return [
    ...new Set(allowedUsers.map((email) => validateOwnerEmail(email))),
  ].filter((email) => email !== normalizedOwner);
}

export function createManifest({
  title,
  description = "",
  owner,
  tags = [],
  access = "internal",
  allowedUsers = [],
}) {
  const normalizedTitle = String(title ?? "").trim();
  const normalizedDescription = String(description ?? "").trim();
  if (!normalizedTitle || normalizedTitle.length > 60) {
    throw new Error("Title is required and must be 60 characters or fewer.");
  }
  if (normalizedDescription.length > 160) {
    throw new Error("Description must be 160 characters or fewer.");
  }
  if (
    !Array.isArray(tags) ||
    tags.length > 6 ||
    tags.some((tag) => !/^[a-z0-9-]+$/.test(tag))
  ) {
    throw new Error(
      "Use up to 6 lowercase tags containing only letters, numbers, and hyphens.",
    );
  }

  const normalizedOwner = validateOwnerEmail(owner);
  return {
    title: normalizedTitle,
    description: normalizedDescription,
    owner: normalizedOwner,
    tags,
    access: validateAccess(access),
    allowedUsers: validateAllowedUsers(allowedUsers, normalizedOwner),
    build: { command: "npm run build", output: "dist" },
  };
}

export function parseManifest(source) {
  return parse(source);
}

export function serializeManifest(manifest) {
  return `${stringify(manifest).trimEnd()}\n`;
}
