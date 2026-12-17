// Cheap "has anything happened?" check. The CLIs append to their session
// transcripts while they work, so the newest transcript mtime tells the widget
// whether usage can have moved since the last query. Only file timestamps are
// read: no contents, no network, no CLI spawn.
import fs from "node:fs";
import path from "node:path";
import { findCodexAccount, homeDir } from "./accounts.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// Returns { [provider]: newestActivityMs | null }. null means "can't tell",
// and the widget then falls back to querying on every refresh.
export function getProviderActivity(providers, options = {}) {
  const home = options.home ?? homeDir();
  const now = options.now ?? new Date();
  const activity = {};

  for (const provider of providers) {
    if (provider.startsWith("codex")) {
      const codexHome = findCodexAccount(provider, home)?.codexHome ?? path.join(home, ".codex");
      activity[provider] = codexActivity(codexHome, now);
    } else if (provider === "claude") {
      activity[provider] = claudeActivity(options.claudeDir ?? claudeConfigDir(home), options.cliCwd);
    } else {
      activity[provider] = null;
    }
  }

  return activity;
}

// Codex keeps one rollout file per session under sessions/YYYY/MM/DD.
// A session that is still running keeps appending to it, so today's and
// yesterday's folders are enough.
export function codexActivity(codexHome, now = new Date()) {
  let newest = 0;
  for (const day of [now, new Date(now.getTime() - DAY_MS)]) {
    const dir = path.join(
      codexHome,
      "sessions",
      String(day.getFullYear()),
      String(day.getMonth() + 1).padStart(2, "0"),
      String(day.getDate()).padStart(2, "0")
    );
    newest = Math.max(newest, newestFileMtime(dir));
  }

  return newest;
}

// Claude Code writes one transcript per session under projects/<cwd>/.
// The widget's own /usage runs happen in its private workspace; skip it.
export function claudeActivity(claudeDir, cliCwd) {
  const projectsDir = path.join(claudeDir, "projects");
  const ownProject = cliCwd ? claudeProjectDirName(cliCwd) : null;
  let entries = [];
  try {
    entries = fs.readdirSync(projectsDir, { withFileTypes: true });
  } catch {
    return 0;
  }

  let newest = 0;
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name !== ownProject) {
      newest = Math.max(newest, newestFileMtime(path.join(projectsDir, entry.name), ".jsonl"));
    }
  }

  return newest;
}

export function claudeProjectDirName(cwd) {
  return cwd.replace(/[^A-Za-z0-9]/g, "-");
}

function claudeConfigDir(home) {
  return process.env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
}

function newestFileMtime(dir, extension) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }

  let newest = 0;
  for (const entry of entries) {
    if (!entry.isFile() || (extension && !entry.name.endsWith(extension))) {
      continue;
    }

    try {
      newest = Math.max(newest, fs.statSync(path.join(dir, entry.name)).mtimeMs);
    } catch {
      // File vanished between readdir and stat.
    }
  }

  return Math.floor(newest);
}
