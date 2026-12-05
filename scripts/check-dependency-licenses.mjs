import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const packageStore = join(process.cwd(), "node_modules", ".pnpm");
if (!existsSync(packageStore)) {
  console.error("Dependency licence check requires pnpm install --frozen-lockfile first.");
  process.exit(1);
}

const allowedLicenses = new Set([
  "Apache-2.0",
  "BSD-3-Clause",
  "ISC",
  "MIT",
  "MIT OR Apache-2.0",
  "MPL-2.0",
]);
const packages = new Map();

function inspectModules(directory) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith("@")) {
      inspectModules(join(directory, entry.name));
      continue;
    }
    const manifestPath = join(directory, entry.name, "package.json");
    if (!existsSync(manifestPath)) continue;
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    if (typeof manifest.name !== "string" || typeof manifest.version !== "string") continue;
    const licence = typeof manifest.license === "string" ? manifest.license : "MISSING";
    packages.set(`${manifest.name}@${manifest.version}`, licence);
  }
}

for (const entry of readdirSync(packageStore, { withFileTypes: true })) {
  if (entry.isDirectory()) inspectModules(join(packageStore, entry.name, "node_modules"));
}

const failures = [...packages]
  .filter(([, licence]) => !allowedLicenses.has(licence))
  .map(([name, licence]) => `${name}: ${licence}`);

if (packages.size === 0) failures.push("No installed package manifests were found.");
if (failures.length > 0) {
  console.error(`Dependency licence check failed:\n${failures.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(
    `Dependency manifest-licence check passed for ${packages.size} installed packages; bundled notices require the documented review.`,
  );
}
