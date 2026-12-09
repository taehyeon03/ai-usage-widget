import { runCodexStatusPty } from "../codexPty.js";
import { classifyCliFailure } from "../cliFailure.js";
import { execFileWithTimeout } from "../executor.js";
import { parseCodexStatus } from "../parser.js";
import { parseCodexStatusAccount } from "../accounts.js";
import { readyProvider, stateFromFailureKind, unavailableProvider } from "../providerState.js";

export async function getCodexUsage(options = {}) {
  const provider = options.provider ?? "codex";
  const codexEnv = options.codexHome ? { CODEX_HOME: options.codexHome } : undefined;
  const result = await runCodexStatusPty({
    timeoutMs: 35_000,
    cwd: options.cwd,
    env: codexEnv,
    provider
  });

  // /status reports the account the server sees; fall back to auth.json.
  const statusAccount = parseCodexStatusAccount(result.stdout);
  const known = statusAccount ?? options.account ?? null;
  const account = known ? { email: known.email ?? null, plan: known.plan ?? null } : null;
  const loginCommand = options.codexHome
    ? `CODEX_HOME="${options.codexHome}" codex login`
    : "codex login";
  const withAccount = (value) => ({
    ...value,
    ...(account ? { account } : {}),
    ...(value.state === "auth_required" ? { login_command: loginCommand } : {})
  });

  const parsedFromOutput = parseCodexStatus(result.stdout);
  if (parsedFromOutput) {
    return withAccount(readyProvider(provider, parsedFromOutput));
  }

  const logPath = result.debugLogPath;
  const failure = classifyCliFailure("codex", `${result.stderr}\n${result.stdout}`);
  if (failure.kind !== "unavailable") {
    return withAccount(unavailableProvider(provider, stateFromFailureKind(failure.kind), {
      status: failure.status,
      logPath
    }));
  }

  if (!result.ok) {
    const login = await execFileWithTimeout("codex", ["login", "status"], {
      timeoutMs: 8000,
      cwd: options.cwd,
      env: codexEnv ? { ...process.env, ...codexEnv } : undefined
    });
    const loginOutput = (login.ok ? login.stdout : `${login.stderr}\n${login.stdout}`).trim();
    const loginFailure = classifyCliFailure("codex", loginOutput);
    if (loginFailure.kind !== "unavailable") {
      return withAccount(unavailableProvider(provider, stateFromFailureKind(loginFailure.kind), {
        status: loginFailure.status,
        logPath
      }));
    }

    return withAccount(unavailableProvider(provider, "no_output", {
      status: `${login.ok ? loginOutput : "Codex CLI detected"}; /status unavailable`,
      logPath
    }));
  }

  return withAccount(unavailableProvider(provider, "parse_error", { logPath }));
}
