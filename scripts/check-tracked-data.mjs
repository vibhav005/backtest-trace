import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

export function forbiddenTrackedFiles(files) {
  const forbiddenNames = new Set([".npmrc", ".yarnrc.yml"]);
  const forbiddenExtensions = /\.(?:cer|crt|der|key|p12|pem|pfx)$/iu;
  return files.filter((file) => {
    const normalized = file.replaceAll("\\", "/");
    const name = basename(normalized).toLowerCase();
    return (
      /(?:^|\/)data\/(?:imported|private)(?:\/|$)/iu.test(normalized) ||
      name === ".env" ||
      name.startsWith(".env.") ||
      forbiddenNames.has(name) ||
      forbiddenExtensions.test(name)
    );
  });
}

const credentialPatterns = [
  ["private key", /-----BEGIN (?:OPENSSH |RSA |EC )?PRIVATE KEY-----/u],
  ["GitHub token", /(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,})/u],
  ["AWS access key", /AKIA[0-9A-Z]{16}/u],
  ["npm token", /npm_[A-Za-z0-9]{20,}/u],
  ["OpenAI API key", /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/u],
];

export function forbiddenTrackedContent(entries) {
  const failures = [];
  for (const [file, content] of entries) {
    if (content.includes("\0")) continue;
    for (const [label, pattern] of credentialPatterns) {
      if (pattern.test(content)) failures.push(`${file}: ${label}`);
    }
  }
  return failures;
}

function main() {
  const trackedFiles = readFileSync(0, "utf8");
  if (!trackedFiles.includes("\0")) {
    console.error("Tracked-data privacy check received no Git file list.");
    process.exit(1);
  }
  const files = trackedFiles.split("\0").filter(Boolean);
  const failures = [
    ...forbiddenTrackedFiles(files),
    ...forbiddenTrackedContent(
      files.map((file) => {
        const bytes = readFileSync(file);
        return [file, bytes.includes(0) ? "\0" : bytes.toString("utf8")];
      }),
    ),
  ];
  if (failures.length > 0) {
    console.error(`Private or credential-shaped files are tracked:\n${failures.join("\n")}`);
    process.exitCode = 1;
  } else {
    console.log("Tracked-data privacy check passed.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
