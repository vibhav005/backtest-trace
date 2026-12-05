import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

const output = join(process.cwd(), "dist");
if (!existsSync(output)) {
  console.error("Bundle budget check requires pnpm build first.");
  process.exit(1);
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}

const assets = files(output).map((file) => ({ file, bytes: statSync(file).size }));
const totalBytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
const failures = [];
const maximumJavascriptBytes = 350 * 1024;
const maximumTotalBytes = 500 * 1024;

for (const asset of assets) {
  if (extname(asset.file) === ".js" && asset.bytes > maximumJavascriptBytes) {
    failures.push(
      `${relative(output, asset.file)} is ${asset.bytes} bytes (limit ${maximumJavascriptBytes})`,
    );
  }
  if (extname(asset.file) === ".map")
    failures.push(`${relative(output, asset.file)} is a source map`);
  if (
    [".css", ".js"].includes(extname(asset.file)) &&
    /[#@]\s*sourceMappingURL\s*=\s*data:/u.test(readFileSync(asset.file, "utf8"))
  ) {
    failures.push(`${relative(output, asset.file)} contains an inline source map`);
  }
}
if (totalBytes > maximumTotalBytes) {
  failures.push(`total output is ${totalBytes} bytes (limit ${maximumTotalBytes})`);
}

if (failures.length > 0) {
  console.error(`Bundle budget check failed:\n${failures.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(
    `Bundle budget check passed: ${assets.length} files, ${totalBytes} bytes total, no source maps.`,
  );
}
