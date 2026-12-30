#!/usr/bin/env node
// Puts the vision and the current milestone in front of Claude when a session
// starts, after /clear, and after compaction. Claude Code cuts hook output at
// 10,000 characters, so this stays below that and says so when it shortens a file.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const LIMIT = 9000;
const NOW_LIMIT = 4000;

function read(path) {
  try {
    return readFileSync(path, "utf8").trim();
  } catch {
    return "";
  }
}

function shorten(text, limit, name) {
  if (text.length <= limit) return text;
  const note = `\n\n[Shortened. Read ${name} in full before starting work.]`;
  const cut = text.slice(0, limit - note.length);
  return cut.slice(0, Math.max(cut.lastIndexOf("\n"), 0)) + note;
}

function section(markdown, heading) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start === -1) return "";
  const length = lines.slice(start + 1).findIndex((line) => /^## /.test(line));
  return lines.slice(start, length === -1 ? undefined : start + 1 + length).join("\n").trim();
}

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  // Run by hand, or with no input: carry on with the defaults.
}

// A resumed or forked session still has these in its history.
if (["resume", "fork"].includes(input.source)) process.exit(0);

const project = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const plan = read(join(project, "docs/plan.md"));
const vision = read(join(project, "docs/vision.md"));
if (!plan && !vision) process.exit(0);

const now = shorten(section(plan, "Now") || plan, NOW_LIMIT, "docs/plan.md");
const intro =
  input.source === "compact"
    ? "The conversation was just compacted. These are the current goals, read fresh from the project's files:"
    : "Current goals, read from the project's files:";

const parts = [intro];
if (now) parts.push(`# From docs/plan.md\n\n${now}`);
const room = LIMIT - parts.join("\n\n").length - 40;
if (vision) parts.push(`# From docs/vision.md\n\n${shorten(vision, room, "docs/vision.md")}`);
process.stdout.write(parts.join("\n\n") + "\n");
