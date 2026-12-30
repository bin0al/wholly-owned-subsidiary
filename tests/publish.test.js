// Catches what would break or bloat the published game. The game-web skill
// explains each rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MB = 1024 * 1024;
// This project's own limits, chosen for quick loading and a light git history.
// GitHub's are far higher: 100 MB a file, 1 GB a site.
const MAX_FILE = 10 * MB;
const MAX_TOTAL = 25 * MB;

const root = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) =>
  execFileSync("git", ["ls-files", "-z", ...args], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter((path) => path && existsSync(join(root, path)));
// Everything git would publish: committed files, and new ones it doesn't ignore.
const files = git("--cached", "--others", "--exclude-standard");

test("files stay small", () => {
  const sizes = files.map((path) => ({ path, size: statSync(join(root, path)).size }));
  const large = sizes.filter(({ size }) => size > MAX_FILE).map(({ path, size }) => `${path}: ${(size / MB).toFixed(1)} MB`);
  assert.deepEqual(large, [], `Over ${MAX_FILE / MB} MB each`);
  const total = sizes.reduce((sum, { size }) => sum + size, 0);
  assert.ok(total <= MAX_TOTAL, `The project is ${(total / MB).toFixed(1)} MB, over ${MAX_TOTAL / MB} MB`);
});

test("nothing uses Git LFS", () => {
  const using = files.filter((path) => path.endsWith(".gitattributes") && /filter=lfs/.test(readFileSync(join(root, path), "utf8")));
  assert.deepEqual(using, [], "GitHub Pages can't serve LFS files");
});

test("private files aren't committed", () => {
  const committed = git("--cached").filter((path) => /^(private|playtest)\/|(^|\/)\.env/.test(path));
  assert.deepEqual(committed, []);
});

test("addresses are relative", () => {
  const fromRoot = /(?:\b(?:src|href)\s*=\s*["'`]|\b(?:from|import)\s*["'`]|\b(?:import|fetch|URL)\s*\(\s*["'`]|\burl\(\s*["']?)\/(?!\/)/;
  const found = files
    .filter((path) => [".html", ".css", ".js", ".mjs"].includes(extname(path)) && !/^(tools|tests|vendor)\//.test(path))
    .flatMap((path) =>
      readFileSync(join(root, path), "utf8")
        .split("\n")
        .flatMap((line, index) => (fromRoot.test(line) ? [`${path}:${index + 1}: ${line.trim()}`] : []))
    );
  assert.deepEqual(found, [], "These start with / and won't be found on GitHub Pages");
});
