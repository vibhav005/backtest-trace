import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { checkDocumentationLinks, githubSlug, markdownTargets } from "./check-doc-links.mjs";
import { forbiddenTrackedContent, forbiddenTrackedFiles } from "./check-tracked-data.mjs";

const fixtureRoot = mkdtempSync(join(tmpdir(), "backtest-trace-release-scripts-"));
after(() => rmSync(fixtureRoot, { recursive: true, force: true }));

test("uses rendered heading text for GitHub-style anchors", () => {
  assert.equal(
    githubSlug("[B11 — Complete release quality](https://example.test/issues/11)"),
    "b11-complete-release-quality",
  );
});

test("resolves inline and reference links and reports missing definitions", () => {
  assert.deepEqual(
    markdownTargets("[Inline](target.md) [Ref][guide] [Missing][nope]\n[guide]: guide.md"),
    {
      targets: ["target.md", "guide.md"],
      missingReferences: ["nope"],
    },
  );
});

test("requires local link targets to be tracked", () => {
  mkdirSync(join(fixtureRoot, "docs"), { recursive: true });
  writeFileSync(join(fixtureRoot, "README.md"), "[Guide](docs/guide.md)\n", "utf8");
  writeFileSync(join(fixtureRoot, "docs", "guide.md"), "# Guide\n", "utf8");
  assert.deepEqual(checkDocumentationLinks(fixtureRoot, ["README.md"]), [
    "README.md: missing or untracked target docs/guide.md",
  ]);
  assert.deepEqual(checkDocumentationLinks(fixtureRoot, ["README.md", "docs/guide.md"]), []);
});

test("rejects credential-shaped filenames case-insensitively", () => {
  assert.deepEqual(forbiddenTrackedFiles(["safe.md", ".NPMRC", ".ENV.local", "certs/CLIENT.PEM"]), [
    ".NPMRC",
    ".ENV.local",
    "certs/CLIENT.PEM",
  ]);
});

test("rejects high-confidence credential content without flagging ordinary prose", () => {
  assert.deepEqual(
    forbiddenTrackedContent([
      ["safe.md", "Document API keys without embedding their values."],
      ["leaked.txt", "github_pat_" + "1234567890abcdefghijklmnopqrstuvwxyz"],
      ["identity.pem.txt", "-----BEGIN " + "PRIVATE KEY-----\nsynthetic-test-value"],
    ]),
    ["leaked.txt: GitHub token", "identity.pem.txt: private key"],
  );
});
