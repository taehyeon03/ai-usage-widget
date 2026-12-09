import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { discoverCodexAccounts, parseCodexStatusAccount, readClaudeAccount } from "./accounts.js";

function jwt(claims) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "none" })}.${encode(claims)}.sig`;
}

function writeCodexHome(home, name, email, plan, accountId) {
  const dir = path.join(home, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "auth.json"), JSON.stringify({
    auth_mode: "chatgpt",
    tokens: {
      id_token: jwt({
        email,
        "https://api.openai.com/auth": { chatgpt_plan_type: plan, chatgpt_account_id: accountId }
      })
    }
  }));
}

test("discovers Codex homes and merges duplicates of the same account", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aiw-accounts-"));
  writeCodexHome(home, ".codex", "a@example.com", "prolite", "acct-a");
  writeCodexHome(home, ".codex-account1", "a@example.com", "prolite", "acct-a");
  writeCodexHome(home, ".codex-account2", "b@example.com", "free", "acct-b");
  fs.mkdirSync(path.join(home, ".codex-empty"));

  const accounts = discoverCodexAccounts(home);
  assert.deepEqual(accounts.map((account) => account.provider), ["codex-account1", "codex-account2"]);
  assert.deepEqual(accounts[0].account, { email: "a@example.com", plan: "Pro", id: "acct-a" });
  assert.equal(accounts[1].account.plan, "Free");
});

test("keeps the default Codex home when it is the only login", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aiw-accounts-"));
  writeCodexHome(home, ".codex", "a@example.com", "plus", "acct-a");
  assert.deepEqual(discoverCodexAccounts(home).map((account) => account.provider), ["codex"]);
});

test("reads Claude account and detects a logged-out credentials file", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "aiw-claude-"));
  fs.mkdirSync(path.join(home, ".claude"));
  fs.writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "c@example.com" } }));
  fs.writeFileSync(path.join(home, ".claude", ".credentials.json"), JSON.stringify({
    claudeAiOauth: { accessToken: "", refreshToken: "", subscriptionType: "max" }
  }));
  const previous = process.env.CLAUDE_CONFIG_DIR;
  delete process.env.CLAUDE_CONFIG_DIR;
  try {
    assert.deepEqual(readClaudeAccount(home), { email: "c@example.com", plan: "Max", id: null, logged_in: false });
  } finally {
    if (previous !== undefined) process.env.CLAUDE_CONFIG_DIR = previous;
  }
});

test("parses the account line from Codex /status", () => {
  assert.deepEqual(parseCodexStatusAccount("Account:             x@example.com (Pro 100)\nSession: 1"), {
    email: "x@example.com",
    plan: "Pro 100"
  });
  assert.equal(parseCodexStatusAccount("no account here"), null);
});
