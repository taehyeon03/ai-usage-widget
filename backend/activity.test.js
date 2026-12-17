import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { claudeActivity, claudeProjectDirName, codexActivity } from "./activity.js";

function touch(file, mtimeMs) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "{}\n");
  const when = new Date(mtimeMs);
  fs.utimesSync(file, when, when);
}

test("codex activity reads today's and yesterday's rollout files", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "codex-activity-"));
  const now = new Date(2026, 11, 17, 9, 0);
  touch(path.join(home, "sessions/2026/12/16/rollout-a.jsonl"), now.getTime() - 3_600_000);
  touch(path.join(home, "sessions/2026/12/17/rollout-b.jsonl"), now.getTime() - 60_000);
  touch(path.join(home, "sessions/2026/12/01/rollout-old.jsonl"), now.getTime());

  assert.equal(codexActivity(home, now), now.getTime() - 60_000);
  assert.equal(codexActivity(path.join(home, "missing"), now), 0);
});

test("claude activity ignores the widget's own workspace", () => {
  const claudeDir = fs.mkdtempSync(path.join(os.tmpdir(), "claude-activity-"));
  const cliCwd = "/home/me/.local/share/com.monitorai.usagewidget/cli-workspace";
  touch(path.join(claudeDir, "projects/-home-me-work/session.jsonl"), 1_000_000);
  touch(path.join(claudeDir, "projects", claudeProjectDirName(cliCwd), "probe.jsonl"), 9_000_000);

  assert.equal(claudeProjectDirName(cliCwd), "-home-me--local-share-com-monitorai-usagewidget-cli-workspace");
  assert.equal(claudeActivity(claudeDir, cliCwd), 1_000_000);
  assert.equal(claudeActivity(path.join(claudeDir, "missing"), cliCwd), 0);
});
