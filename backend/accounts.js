// Local account discovery. Reads only files the CLIs already keep on disk;
// never sends anything over the network and never returns tokens.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CODEX_DIR_PATTERN = /^\.codex(?:-([A-Za-z0-9_.-]+))?$/;

export function homeDir() {
  return process.env.HOME || os.homedir();
}

// Every ~/.codex or ~/.codex-<name> directory with a ChatGPT login becomes a
// widget row. Directories logged into the same ChatGPT account are merged, and
// a named directory (.codex-account1) wins over the plain default (.codex).
export function discoverCodexAccounts(home = homeDir()) {
  let entries = [];
  try {
    entries = fs.readdirSync(home, { withFileTypes: true });
  } catch {
    return [];
  }

  const candidates = [];
  for (const entry of entries) {
    const match = entry.isDirectory() ? CODEX_DIR_PATTERN.exec(entry.name) : null;
    if (!match) {
      continue;
    }

    const codexHome = path.join(home, entry.name);
    const account = readCodexAccount(codexHome);
    if (!account) {
      continue;
    }

    candidates.push({
      provider: match[1] ? `codex-${match[1]}` : "codex",
      codexHome,
      isDefault: !match[1],
      account
    });
  }

  candidates.sort((left, right) => {
    if (left.isDefault !== right.isDefault) {
      return left.isDefault ? 1 : -1;
    }
    return left.provider.localeCompare(right.provider, undefined, { numeric: true });
  });

  const seen = new Set();
  const accounts = [];
  for (const candidate of candidates) {
    const key = candidate.account.id || candidate.account.email || candidate.codexHome;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    accounts.push(candidate);
  }

  return accounts;
}

export function findCodexAccount(provider, home = homeDir()) {
  return discoverCodexAccounts(home).find((account) => account.provider === provider) ?? null;
}

export function readCodexAccount(codexHome) {
  let auth;
  try {
    auth = JSON.parse(fs.readFileSync(path.join(codexHome, "auth.json"), "utf8"));
  } catch {
    return null;
  }

  const claims = decodeJwtPayload(auth?.tokens?.id_token);
  if (!claims) {
    return auth?.OPENAI_API_KEY ? { email: null, plan: "API key", id: null } : null;
  }

  const openai = claims["https://api.openai.com/auth"] ?? {};
  return {
    email: typeof claims.email === "string" ? claims.email : null,
    plan: formatPlan(openai.chatgpt_plan_type),
    id: typeof openai.chatgpt_account_id === "string" ? openai.chatgpt_account_id : null
  };
}

export function readClaudeAccount(home = homeDir()) {
  const configDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, ".claude");
  let email = null;
  try {
    const config = JSON.parse(fs.readFileSync(path.join(home, ".claude.json"), "utf8"));
    email = config?.oauthAccount?.emailAddress ?? null;
  } catch {
    // Missing config only means we cannot label the account.
  }

  let plan = null;
  // null = unknown (no credentials file, e.g. macOS keychain storage).
  let loggedIn = null;
  try {
    const credentials = JSON.parse(fs.readFileSync(path.join(configDir, ".credentials.json"), "utf8"));
    const oauth = credentials?.claudeAiOauth ?? {};
    plan = formatPlan(oauth.subscriptionType);
    loggedIn = Boolean(oauth.accessToken || oauth.refreshToken);
  } catch {
    // Same as above.
  }

  if (!email && !plan) {
    return null;
  }

  return { email, plan, id: null, logged_in: loggedIn };
}

// Codex prints "Account: name@example.com (Pro 100)" in /status. Prefer that
// over auth.json because it reflects what the server currently reports.
export function parseCodexStatusAccount(output) {
  const match = /Account:\s*([^\s()]+@[^\s()]+)\s*(?:\(([^)]+)\))?/i.exec(output ?? "");
  if (!match) {
    return null;
  }

  return { email: match[1], plan: match[2]?.trim() || null };
}

function formatPlan(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  const known = {
    free: "Free",
    plus: "Plus",
    pro: "Pro",
    prolite: "Pro",
    team: "Team",
    business: "Business",
    enterprise: "Enterprise",
    edu: "Edu",
    max: "Max"
  };
  return known[normalized] ?? value.charAt(0).toUpperCase() + value.slice(1);
}

function decodeJwtPayload(token) {
  if (typeof token !== "string") {
    return null;
  }

  const payload = token.split(".")[1];
  if (!payload) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
