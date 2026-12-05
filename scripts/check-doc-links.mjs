import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

export function githubSlug(value) {
  return value
    .replace(/!?\[([^\]]*)\]\([^)]+\)/gu, "$1")
    .replace(/!?\[([^\]]*)\]\[[^\]]*\]/gu, "$1")
    .replace(/`([^`]*)`/gu, "$1")
    .replace(/<[^>]+>/gu, "")
    .replace(/[*~]/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s+/gu, "-");
}

function destination(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith("<") && trimmed.endsWith(">")) return trimmed.slice(1, -1);
  return trimmed.split(/\s+["']/u, 1)[0] ?? "";
}

export function markdownTargets(source) {
  const references = new Map();
  for (const match of source.matchAll(/^ {0,3}\[([^\]]+)\]:\s*(\S.*)$/gmu)) {
    references.set((match[1] ?? "").trim().toLowerCase(), destination(match[2] ?? ""));
  }
  const targets = [...source.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/gu)].map((match) =>
    destination(match[1] ?? ""),
  );
  const missingReferences = [];
  for (const match of source.matchAll(/!?\[([^\]]+)\]\[([^\]]*)\]/gu)) {
    const label = (match[2] || match[1] || "").trim().toLowerCase();
    const target = references.get(label);
    if (target) targets.push(target);
    else missingReferences.push(label);
  }
  return { targets, missingReferences };
}

function headings(file) {
  const counts = new Map();
  const anchors = new Set();
  for (const line of readFileSync(file, "utf8").split(/\r?\n/u)) {
    const match = /^(?: {0,3})#{1,6}\s+(.+?)\s*#*$/u.exec(line);
    if (!match?.[1]) continue;
    const base = githubSlug(match[1]);
    const occurrence = counts.get(base) ?? 0;
    counts.set(base, occurrence + 1);
    anchors.add(occurrence === 0 ? base : `${base}-${occurrence}`);
  }
  return anchors;
}

function repositoryPath(root, absolutePath) {
  return relative(root, absolutePath).split(sep).join("/");
}

function isTrackedTarget(root, targetPath, trackedFiles) {
  const path = repositoryPath(root, targetPath);
  if (trackedFiles.has(path)) return true;
  return existsSync(targetPath) && statSync(targetPath).isDirectory()
    ? [...trackedFiles].some((file) => file.startsWith(`${path}/`))
    : false;
}

export function checkDocumentationLinks(root, trackedFileNames) {
  const trackedFiles = new Set(trackedFileNames.map((file) => file.replaceAll("\\", "/")));
  const markdownFiles = [...trackedFiles].filter((file) => extname(file).toLowerCase() === ".md");
  const failures = [];
  const anchorCache = new Map();
  for (const trackedFile of markdownFiles) {
    const file = resolve(root, trackedFile);
    const parsed = markdownTargets(readFileSync(file, "utf8"));
    for (const label of parsed.missingReferences) {
      failures.push(`${trackedFile}: missing reference definition [${label}]`);
    }
    for (const target of parsed.targets) {
      if (!target || /^(?:https?:|mailto:|tel:|data:)/iu.test(target)) continue;
      const [encodedPath = "", encodedAnchor] = target.split("#", 2);
      let decodedPath;
      let decodedAnchor;
      try {
        decodedPath = decodeURIComponent(encodedPath);
        decodedAnchor = encodedAnchor === undefined ? undefined : decodeURIComponent(encodedAnchor);
      } catch {
        failures.push(`${trackedFile}: invalid URL encoding in ${target}`);
        continue;
      }
      const targetPath = resolve(dirname(file), decodedPath || file);
      if (!isTrackedTarget(root, targetPath, trackedFiles)) {
        failures.push(`${trackedFile}: missing or untracked target ${target}`);
        continue;
      }
      if (decodedAnchor && existsSync(targetPath) && !statSync(targetPath).isDirectory()) {
        const available = anchorCache.get(targetPath) ?? headings(targetPath);
        anchorCache.set(targetPath, available);
        if (!available.has(decodedAnchor.toLowerCase())) {
          failures.push(`${trackedFile}: missing anchor ${target}`);
        }
      }
    }
  }
  return failures;
}

function main() {
  const trackedInput = readFileSync(0, "utf8");
  if (!trackedInput.includes("\0")) {
    console.error("Documentation link check received no Git file list.");
    process.exitCode = 1;
    return;
  }
  const failures = checkDocumentationLinks(process.cwd(), trackedInput.split("\0").filter(Boolean));
  if (failures.length > 0) {
    console.error(`Documentation link check failed (${failures.length}):\n${failures.join("\n")}`);
    process.exitCode = 1;
  } else {
    console.log("Documentation link check passed for tracked Markdown.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
