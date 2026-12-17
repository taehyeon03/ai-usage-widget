import { readConfig } from "./config.js";
import { detectProviders } from "./detector.js";
import { findCodexAccount } from "./accounts.js";
import { getProviderActivity } from "./activity.js";

const loadCodexAdapter = () => import("./adapters/codex.js").then((module) => module.getCodexUsage);
const ADAPTERS = {
  codex: loadCodexAdapter,
  claude: () => import("./adapters/claude.js").then((module) => module.getClaudeUsage),
  gemini: () => import("./adapters/gemini.js").then((module) => module.getGeminiUsage)
};

export async function getDetectedProviders() {
  return detectProviders();
}

// One cheap call per refresh tick: which providers exist, and when each was
// last used locally. The UI uses it to decide which CLIs are worth querying.
export async function pollProviders() {
  const providers = await detectProviders();
  return {
    providers,
    activity: getProviderActivity(providers, { cliCwd: getCliCwd() })
  };
}

export function getRefreshIntervalSec(projectRoot = process.cwd()) {
  const config = readConfig(projectRoot);
  return config.refresh_interval_sec;
}

export async function getProviderUsage(provider) {
  const loadAdapter = ADAPTERS[provider] ?? (/^codex-[A-Za-z0-9_.-]+$/.test(provider) ? loadCodexAdapter : undefined);
  if (!loadAdapter) {
    return {
      provider,
      available: false,
      usage: null,
      status: "Unsupported provider"
    };
  }

  try {
    const adapter = await loadAdapter();
    const codexAccount = provider.startsWith("codex") ? findCodexAccount(provider) : null;
    const codexHome = codexAccount?.codexHome;
    const usage = await adapter({ cwd: getCliCwd(), provider, codexHome, account: codexAccount?.account });
    if (usage) {
      return usage;
    }

    return {
      provider,
      available: false,
      usage: null,
      status: "CLI detected; usage unavailable"
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      provider,
      available: false,
      usage: null,
      status: `Error: ${message}`
    };
  }
}

export async function getUsageSnapshot(projectRoot = process.cwd()) {
  const detected = await getDetectedProviders();
  const providers = await Promise.all(detected.map((provider) => getProviderUsage(provider)));

  return {
    providers,
    refresh_interval_sec: getRefreshIntervalSec(projectRoot),
    updated_at: new Date().toISOString()
  };
}

function getCliCwd() {
  return process.env.AI_USAGE_WIDGET_CLI_CWD || process.cwd();
}
