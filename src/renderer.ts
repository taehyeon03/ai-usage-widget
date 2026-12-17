import type { AppConfig, AppMetadata, AutostartStatus, ProviderUsage, UsageSnapshot, ViewMode } from "./types";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Locale, Messages } from "./i18n";
import { quitApp, readProviderLogFile, setAutostart } from "./tauri";
import { estimatePace, type LimitKey } from "./pace";

type ResizeDirection = "East" | "North" | "NorthEast" | "NorthWest" | "South" | "SouthEast" | "SouthWest" | "West";

const providerLabels: Record<string, string> = {
  codex: "Codex",
  claude: "Claude Code",
  gemini: "Gemini"
};

let autostartState: AutostartStatus | null = null;

export function setAutostartState(state: AutostartStatus | null): void {
  autostartState = state;
}

function providerBaseName(provider: string): string {
  if (providerLabels[provider]) {
    return providerLabels[provider];
  }
  return provider.startsWith("codex-") ? "Codex" : provider;
}

function providerKind(provider: string): string {
  return provider.startsWith("codex") ? "codex" : provider;
}

const LATEST_RELEASE_URL = "https://api.github.com/repos/odrasile/ai-usage-widget/releases/latest";

function defaultConfig(): AppConfig {
  return {
    refresh_interval_min: 2,
    view_mode: "consumed",
    transparency_percent: 66,
    always_on_top: true,
    provider_visibility: {}
  };
}

export function renderSnapshot(
  root: HTMLElement,
  snapshot: UsageSnapshot,
  text: Messages,
  appMetadata: AppMetadata,
  onRefresh: () => void,
  onConfigSave: (config: AppConfig) => void,
  currentConfig: AppConfig,
  isRefreshing = false,
  previousSnapshot?: UsageSnapshot | null
): void {
  root.innerHTML = "";

  const shell = createShell(text, appMetadata, onRefresh, onConfigSave, currentConfig, isRefreshing, snapshot.providers);
  const body = createBody(isRefreshing, text);
  const visibleProviders = filterVisibleProviders(snapshot.providers, currentConfig.provider_visibility);

  if (snapshot.providers.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty state-message";
    empty.innerHTML = `
      <span class="state-icon" aria-hidden="true"></span>
      <span>${escapeHtml(text.noProviders)}</span>
    `;
    body.appendChild(empty);
  } else if (visibleProviders.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty state-message";
    empty.innerHTML = `
      <span class="state-icon" aria-hidden="true"></span>
      <span>${escapeHtml(text.noVisibleProviders)}</span>
    `;
    body.appendChild(empty);
  } else {
    const list = document.createElement("div");
    list.className = "provider-list";
    const previousByProvider = new Map((previousSnapshot?.providers ?? []).map(p => [p.provider, p]));
    visibleProviders.forEach((provider) => {
      list.appendChild(renderProvider(provider, text, currentConfig.view_mode, previousByProvider.get(provider.provider)));
    });
    body.appendChild(list);
  }

  shell.appendChild(body);
  appendFooter(shell, isRefreshing ? text.refreshing : `${text.updated} ${formatUpdatedAt(snapshot.updated_at, text.locale)}`, isRefreshing);
  shell.dataset.providers = snapshot.providers.map((provider) => provider.provider).join("|");
  root.appendChild(shell);
}

// Provider list the current DOM was built for; lets a refresh update cards in
// place instead of rebuilding the whole widget.
export function renderedProviderKey(root: HTMLElement): string | null {
  return root.querySelector<HTMLElement>(".widget")?.dataset.providers ?? null;
}

// Subtle per-card "being read" marker; the data itself stays as it was.
export function markProvidersRefreshing(root: HTMLElement, providers: string[]): void {
  root.querySelectorAll<HTMLElement>(".provider[data-provider]").forEach((card) => {
    card.classList.toggle("provider--refreshing", providers.includes(card.dataset.provider ?? ""));
  });
}

export function updateProviderPanel(
  root: HTMLElement,
  provider: ProviderUsage,
  text: Messages,
  updatedAt: string,
  isRefreshing: boolean,
  viewMode: ViewMode,
  isVisible: boolean,
  previousProvider?: ProviderUsage
): void {
  updateProviderToggleLabel(root, provider);

  if (!isVisible) {
    updateFooterState(root, text, updatedAt, isRefreshing);
    return;
  }

  const list = root.querySelector<HTMLElement>(".provider-list");
  if (!list) {
    updateFooterState(root, text, updatedAt, isRefreshing);
    return;
  }

  const nextPanel = renderProvider(provider, text, viewMode, previousProvider);
  const currentPanel = list.querySelector<HTMLElement>(`.provider[data-provider="${escapeAttribute(provider.provider)}"]`);
  if (currentPanel) {
    currentPanel.replaceWith(nextPanel);
  } else {
    list.appendChild(nextPanel);
  }

  updateFooterState(root, text, updatedAt, isRefreshing);
}

export function setRefreshingState(root: HTMLElement, text: Messages, isRefreshing: boolean): void {
  const shell = root.querySelector<HTMLElement>(".widget");
  if (!shell) {
    return;
  }

  shell.classList.toggle("widget--refreshing", isRefreshing);

  const refreshButton = shell.querySelector<HTMLButtonElement>(".window-refresh");
  if (refreshButton) {
    refreshButton.classList.toggle("window-refresh--active", isRefreshing);
    refreshButton.disabled = isRefreshing;
    refreshButton.setAttribute("aria-label", isRefreshing ? text.refreshing : text.refresh);
    refreshButton.setAttribute("title", isRefreshing ? text.refreshing : text.refresh);
  }

  const body = shell.querySelector<HTMLElement>(".widget__body");
  if (body) {
    body.classList.toggle("widget__body--refreshing", isRefreshing);
  }

  updateFooterRefreshingState(shell, text, isRefreshing);
}

export function renderLoading(root: HTMLElement, text: Messages, appMetadata: AppMetadata, currentConfig?: AppConfig): void {
  root.innerHTML = "";
  const shell = createShell(text, appMetadata, () => {}, () => {}, currentConfig || defaultConfig(), true, []);
  const body = createBody(false, text);
  const loading = document.createElement("div");
  loading.className = "empty state-message";
  loading.innerHTML = `
    <span class="state-icon state-icon--spin" aria-hidden="true"></span>
    <span>${escapeHtml(text.detecting)}</span>
  `;
  body.appendChild(loading);
  shell.appendChild(body);
  root.appendChild(shell);
}

export function renderError(root: HTMLElement, message: string, text: Messages, appMetadata: AppMetadata, currentConfig?: AppConfig): void {
  root.innerHTML = "";
  const shell = createShell(text, appMetadata, () => {}, () => {}, currentConfig || defaultConfig(), false, []);
  const body = createBody(false, text);
  const error = document.createElement("p");
  error.className = "empty";
  error.textContent = message;
  body.appendChild(error);
  shell.appendChild(body);
  root.appendChild(shell);
}

export function renderTransparencyProbe(root: HTMLElement, mode: string): void {
  root.innerHTML = "";

  if (mode === "clear") {
    const probe = document.createElement("section");
    probe.className = "probe probe--clear";
    probe.innerHTML = `<div class="probe__label">clear</div>`;
    root.appendChild(probe);
    return;
  }

  if (mode === "solid") {
    const probe = document.createElement("section");
    probe.className = "probe probe--solid";
    probe.innerHTML = `<div class="probe__panel"><strong>solid</strong><span>Opaque control</span></div>`;
    root.appendChild(probe);
    return;
  }

  const probe = document.createElement("section");
  probe.className = "probe probe--panel";
  probe.innerHTML = `<div class="probe__panel"><strong>panel</strong><span>Translucent panel</span></div>`;
  root.appendChild(probe);
}

function createShell(
  text: Messages,
  appMetadata: AppMetadata,
  onRefresh: () => void,
  onConfigSave: (config: AppConfig) => void,
  currentConfig: AppConfig,
  isRefreshing: boolean,
  currentProviders: ProviderUsage[]
): HTMLElement {
  const shell = document.createElement("section");
  shell.className = `widget${isRefreshing ? " widget--refreshing" : ""}`;

  const header = document.createElement("header");
  header.className = "widget__header";
  header.setAttribute("data-tauri-drag-region", "");
  
  const displayTitle = text.appTitle;
  const modeLabel = currentConfig.view_mode === "consumed" ? text.modeConsumed : text.modeFree;

  header.innerHTML = `
    <span class="widget__title" data-tauri-drag-region="">${escapeHtml(displayTitle)}<small data-tauri-drag-region="">${escapeHtml(modeLabel)}</small></span>
    <div class="window-actions">
      <div class="window-config-wrap">
        <button class="window-config" type="button" aria-label="${escapeHtml(text.config)}" title="${escapeHtml(text.config)}" aria-expanded="false">⚙</button>
        <div class="window-config-popover" hidden>
          <div class="window-config-popover__title">${escapeHtml(text.config)}</div>
          <div class="config-section">
            <span class="config-section__title">${escapeHtml(text.general)}</span>
            ${autostartState?.supported ? `
              <label class="config-switch" title="${escapeHtml(text.startOnLoginHint)}">
                <span class="config-switch__text">
                  <span>${escapeHtml(text.startOnLogin)}</span>
                  <small class="config-autostart-status">${escapeHtml(text.startOnLoginHint)}</small>
                </span>
                <input class="config-autostart-input" type="checkbox" role="switch"${autostartState.enabled ? " checked" : ""}>
                <span class="config-switch__track" aria-hidden="true"></span>
              </label>
            ` : ""}
            <div class="window-config-popover__row">
              <span>${escapeHtml(text.refreshInterval)}</span>
              <label class="config-number">
                <input type="number" class="config-refresh-input" min="1" max="60" step="1" value="2">
                <span>${escapeHtml(text.minutes)}</span>
              </label>
            </div>
            <div class="window-config-popover__row">
              <span>${escapeHtml(text.language)}</span>
              <select class="config-language-select">
                <option value="ko">한국어</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </div>
          </div>
          <div class="config-section">
            <span class="config-section__title">${escapeHtml(text.appearance)}</span>
            <div class="config-segmented" role="radiogroup" aria-label="${escapeHtml(text.displayMode)}">
              <label><input type="radio" name="config-view-mode" value="consumed"><span>${escapeHtml(text.modeConsumed)}</span></label>
              <label><input type="radio" name="config-view-mode" value="free"><span>${escapeHtml(text.modeFree)}</span></label>
            </div>
            <div class="window-config-popover__row config-transparency-row">
              <span>${escapeHtml(text.transparency)}</span>
              <label class="config-transparency-control">
                <input type="range" class="config-transparency-input" min="20" max="90" step="1" value="${Math.round(currentConfig.transparency_percent)}">
                <strong class="config-transparency-value">${Math.round(currentConfig.transparency_percent)}%</strong>
              </label>
            </div>
            <label class="config-switch">
              <span class="config-switch__text"><span>${escapeHtml(text.soundAlerts)}</span></span>
              <input class="config-sound-alerts-input" type="checkbox" role="switch">
              <span class="config-switch__track" aria-hidden="true"></span>
            </label>
          </div>
          ${currentProviders.length > 0 ? `
            <div class="config-section">
              <span class="config-section__title">${escapeHtml(text.providerVisibility)}</span>
              <div class="config-provider-list">
                ${renderProviderVisibilityControls(currentConfig.provider_visibility, currentProviders)}
              </div>
            </div>
          ` : ""}
          <button class="config-save-button" type="button">${escapeHtml(text.save)}</button>
        </div>
      </div>
      <div class="window-info-wrap">
        <button class="window-info" type="button" aria-label="${escapeHtml(text.about)}" title="${escapeHtml(text.about)}" aria-expanded="false">i</button>
        <div class="window-info-popover" hidden>
          <div class="window-info-popover__title">${escapeHtml(text.about)}</div>
          <div class="window-info-popover__row"><span>${escapeHtml(text.author)}</span><strong>${escapeHtml(appMetadata.author)}</strong></div>
          <div class="window-info-popover__row"><span>${escapeHtml(text.version)}</span><strong>${escapeHtml(appMetadata.version)}</strong></div>
          <div class="window-info-popover__row"><span>${escapeHtml(text.build)}</span><strong>${escapeHtml(appMetadata.build)}</strong></div>
          <div class="window-info-popover__updates">
            <button class="update-check-button" type="button">${escapeHtml(text.checkForUpdates)}</button>
            <div class="update-check-status" aria-live="polite"></div>
          </div>
        </div>
      </div>
      <button class="window-pin${currentConfig.always_on_top ? " window-pin--active" : ""}" type="button" aria-pressed="${currentConfig.always_on_top}" aria-label="${escapeHtml(currentConfig.always_on_top ? text.unpinWindow : text.pinWindow)}" title="${escapeHtml(currentConfig.always_on_top ? text.unpinWindow : text.pinWindow)}"><span aria-hidden="true">&#128204;</span></button>
      <button class="window-refresh${isRefreshing ? " window-refresh--active" : ""}" type="button" aria-label="${escapeHtml(isRefreshing ? text.refreshing : text.refresh)}" title="${escapeHtml(isRefreshing ? text.refreshing : text.refresh)}"${isRefreshing ? " disabled" : ""}><span class=\"window-refresh__glyph\" aria-hidden=\"true\">&#8635;</span></button>
      <button class="window-hide" type="button" aria-label="${escapeHtml(text.hideToTray)}">_</button>
      <button class="window-close" type="button" aria-label="${escapeHtml(text.close)}">x</button>
    </div>
  `;
  shell.appendChild(header);
  header.addEventListener("pointerdown", (event) => {
    if ((event.target as HTMLElement).closest("button")) {
      return;
    }

    void getCurrentWindow().startDragging();
  });
  header.querySelector(".window-close")?.addEventListener("click", () => {
    void quitApp();
  });
  header.querySelector(".window-hide")?.addEventListener("click", () => {
    void getCurrentWindow().hide();
  });
  header.querySelector(".window-refresh")?.addEventListener("click", () => {
    onRefresh();
  });
  header.querySelector(".window-pin")?.addEventListener("click", async (event) => {
    const button = event.currentTarget as HTMLButtonElement;
    const nextPinned = button.getAttribute("aria-pressed") !== "true";
    try {
      await getCurrentWindow().setAlwaysOnTop(nextPinned);
      onConfigSave({ ...currentConfig, always_on_top: nextPinned });
    } catch (error) {
      console.error("Unable to update always-on-top setting", error);
    }
  });

  const configButton = header.querySelector<HTMLButtonElement>(".window-config");
  const configPopover = header.querySelector<HTMLElement>(".window-config-popover");
  const infoButton = header.querySelector<HTMLButtonElement>(".window-info");
  const infoPopover = header.querySelector<HTMLElement>(".window-info-popover");

  if (infoButton && infoPopover) {
    const updateButton = infoPopover.querySelector<HTMLButtonElement>(".update-check-button");
    const updateStatus = infoPopover.querySelector<HTMLElement>(".update-check-status");
    const closeInfo = () => {
      hideFloatingPopover(infoPopover);
      infoButton.setAttribute("aria-expanded", "false");
    };
    infoButton.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = infoPopover.hidden;
      if (willOpen) {
        openFloatingPopover(infoPopover, infoButton);
      } else {
        closeInfo();
      }
      infoButton.setAttribute("aria-expanded", willOpen ? "true" : "false");
      if (willOpen && configPopover) {
        hideFloatingPopover(configPopover);
        configButton?.setAttribute("aria-expanded", "false");
      }
    });
    shell.addEventListener("click", (event) => {
      if (!(event.target as HTMLElement).closest(".window-info-wrap")) {
        closeInfo();
      }
    });
    updateButton?.addEventListener("click", () => {
      void checkForUpdates(appMetadata.version, text, updateButton, updateStatus);
    });
  }

  if (configButton && configPopover) {
    const refreshInput = configPopover.querySelector<HTMLInputElement>(".config-refresh-input");
    const viewModeInputs = Array.from(configPopover.querySelectorAll<HTMLInputElement>('input[name="config-view-mode"]'));
    const autostartInput = configPopover.querySelector<HTMLInputElement>(".config-autostart-input");
    const autostartStatus = configPopover.querySelector<HTMLElement>(".config-autostart-status");
    const transparencyInput = configPopover.querySelector<HTMLInputElement>(".config-transparency-input");
    const transparencyValue = configPopover.querySelector<HTMLElement>(".config-transparency-value");
    const soundAlertsInput = configPopover.querySelector<HTMLInputElement>(".config-sound-alerts-input");
    const languageSelect = configPopover.querySelector<HTMLSelectElement>(".config-language-select");
    const saveButton = configPopover.querySelector<HTMLButtonElement>(".config-save-button");

    if (refreshInput) refreshInput.value = currentConfig.refresh_interval_min.toString();
    viewModeInputs.forEach((input) => {
      input.checked = input.value === currentConfig.view_mode;
    });
    if (transparencyInput) transparencyInput.value = Math.round(currentConfig.transparency_percent).toString();
    if (transparencyValue) transparencyValue.textContent = `${Math.round(currentConfig.transparency_percent)}%`;
    if (soundAlertsInput) soundAlertsInput.checked = currentConfig.sound_alerts?.enabled === true;
    if (languageSelect) languageSelect.value = currentConfig.locale || text.locale;

    autostartInput?.addEventListener("change", async () => {
      const requested = autostartInput.checked;
      autostartInput.disabled = true;
      try {
        autostartState = await setAutostart(requested);
        autostartInput.checked = autostartState.enabled;
        if (autostartStatus) {
          autostartStatus.textContent = text.startOnLoginHint;
          autostartStatus.classList.remove("config-autostart-status--error");
        }
      } catch (error) {
        autostartInput.checked = !requested;
        if (autostartStatus) {
          const message = error instanceof Error ? error.message : String(error);
          autostartStatus.textContent = `${text.startOnLoginFailed}: ${message}`;
          autostartStatus.classList.add("config-autostart-status--error");
        }
      } finally {
        autostartInput.disabled = false;
      }
    });

    transparencyInput?.addEventListener("input", () => {
      const value = Math.min(90, Math.max(20, parseInt(transparencyInput.value, 10) || 66));
      if (transparencyValue) {
        transparencyValue.textContent = `${value}%`;
      }
      document.documentElement.style.setProperty("--widget-bg-alpha", (value / 100).toString());
    });

    const closeConfig = () => {
      hideFloatingPopover(configPopover);
      configButton.setAttribute("aria-expanded", "false");
    };

    configButton.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = configPopover.hidden;
      if (willOpen) {
        openFloatingPopover(configPopover, configButton);
      } else {
        closeConfig();
      }
      configButton.setAttribute("aria-expanded", willOpen ? "true" : "false");
      if (willOpen && infoPopover) {
        hideFloatingPopover(infoPopover);
        infoButton?.setAttribute("aria-expanded", "false");
      }
    });

    saveButton?.addEventListener("click", () => {
      if (refreshInput && languageSelect) {
        const selectedMode = viewModeInputs.find((input) => input.checked)?.value === "free" ? "free" : "consumed";
        onConfigSave({
          refresh_interval_min: Math.min(60, Math.max(1, parseInt(refreshInput.value, 10) || 2)),
          view_mode: selectedMode,
          transparency_percent: Math.min(90, Math.max(20, parseInt(transparencyInput?.value ?? "", 10) || currentConfig.transparency_percent)),
          always_on_top: currentConfig.always_on_top,
          locale: languageSelect.value as Locale,
          sound_alerts: {
            enabled: soundAlertsInput?.checked === true,
            thresholds: currentConfig.sound_alerts?.thresholds ?? [75, 90]
          },
          provider_visibility: collectProviderVisibility(configPopover, currentConfig.provider_visibility)
        });
        closeConfig();
      }
    });

    shell.addEventListener("click", (event) => {
      if (!(event.target as HTMLElement).closest(".window-config-wrap")) {
        closeConfig();
      }
    });
  }

  const resizeDirections: ResizeDirection[] = [
    "North",
    "NorthEast",
    "East",
    "SouthEast",
    "South",
    "SouthWest",
    "West",
    "NorthWest"
  ];
  resizeDirections.forEach((direction) => {
    const resizeHandle = document.createElement("button");
    resizeHandle.className = `widget__resize widget__resize--${direction.toLowerCase()}`;
    resizeHandle.type = "button";
    resizeHandle.setAttribute("aria-label", text.resize);
    resizeHandle.setAttribute("title", text.resize);
    if (direction === "SouthEast") {
      resizeHandle.innerHTML = "<span></span>";
    }
    resizeHandle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void startResize(direction);
    });
    shell.appendChild(resizeHandle);
  });

  return shell;
}

function appendFooter(shell: HTMLElement, value: string, isRefreshing = false): void {
  const footer = document.createElement("footer");
  footer.className = `widget__footer${isRefreshing ? " widget__footer--refreshing" : ""}`;
  footer.dataset.updatedLabel = value;
  footer.textContent = value;
  shell.appendChild(footer);
}

function openFloatingPopover(popover: HTMLElement, anchor: HTMLElement): void {
  popover.hidden = false;
  popover.style.visibility = "hidden";
  popover.style.left = "0px";
  popover.style.top = "0px";
  positionFloatingPopover(popover, anchor);
  popover.style.visibility = "visible";
}

function hideFloatingPopover(popover: HTMLElement): void {
  popover.hidden = true;
  popover.style.visibility = "";
  popover.style.left = "";
  popover.style.top = "";
}

function positionFloatingPopover(popover: HTMLElement, anchor: HTMLElement): void {
  const viewportPadding = 12;
  const gap = 8;
  const anchorRect = anchor.getBoundingClientRect();
  const popoverRect = popover.getBoundingClientRect();

  const maxLeft = Math.max(viewportPadding, window.innerWidth - popoverRect.width - viewportPadding);
  let left = anchorRect.right - popoverRect.width;
  left = Math.min(Math.max(left, viewportPadding), maxLeft);

  let top = anchorRect.bottom + gap;
  if (top + popoverRect.height > window.innerHeight - viewportPadding) {
    top = anchorRect.top - popoverRect.height - gap;
  }

  const maxTop = Math.max(viewportPadding, window.innerHeight - popoverRect.height - viewportPadding);
  top = Math.min(Math.max(top, viewportPadding), maxTop);

  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
  popover.style.right = "auto";
  popover.style.bottom = "auto";
}

function filterVisibleProviders(providers: ProviderUsage[], providerVisibility: Record<string, boolean> | undefined): ProviderUsage[] {
  return providers.filter((provider) => providerVisibility?.[provider.provider] !== false);
}

function renderProviderVisibilityControls(
  providerVisibility: Record<string, boolean> | undefined,
  providers: ProviderUsage[]
): string {
  if (providers.length === 0) {
    return "";
  }

  return providers.map((provider) => {
    const checked = providerVisibility?.[provider.provider] !== false ? "checked" : "";
    return `
      <label class="config-provider-toggle">
        <input class="config-provider-toggle__input" type="checkbox" data-provider="${escapeHtml(provider.provider)}" ${checked}>
        <span class="config-provider-toggle__label">${providerToggleLabelHtml(provider)}</span>
      </label>
    `;
  }).join("");
}

function providerToggleLabelHtml(provider: ProviderUsage): string {
  return `
    <span>${escapeHtml(providerBaseName(provider.provider))}${provider.account?.plan ? ` <em>${escapeHtml(provider.account.plan)}</em>` : ""}</span>
    ${provider.account?.email ? `<small>${escapeHtml(provider.account.email)}</small>` : ""}
  `;
}

function updateProviderToggleLabel(root: HTMLElement, provider: ProviderUsage): void {
  if (!provider.account) {
    return;
  }
  const input = root.querySelector<HTMLInputElement>(`.config-provider-toggle__input[data-provider="${escapeAttribute(provider.provider)}"]`);
  const label = input?.parentElement?.querySelector<HTMLElement>(".config-provider-toggle__label");
  if (label) {
    label.innerHTML = providerToggleLabelHtml(provider);
  }
}

function collectProviderVisibility(
  root: HTMLElement,
  existingVisibility: Record<string, boolean> | undefined
): Record<string, boolean> {
  const nextVisibility: Record<string, boolean> = { ...(existingVisibility ?? {}) };
  root.querySelectorAll<HTMLInputElement>(".config-provider-toggle__input").forEach((input) => {
    const provider = input.dataset.provider;
    if (provider) {
      nextVisibility[provider] = input.checked;
    }
  });
  return nextVisibility;
}

async function checkForUpdates(
  currentVersion: string,
  text: Messages,
  button: HTMLButtonElement,
  status: HTMLElement | null
): Promise<void> {
  if (!status) {
    return;
  }

  button.disabled = true;
  status.className = "update-check-status update-check-status--checking";
  status.textContent = text.checkingUpdates;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8_000);
    const response = await fetch(LATEST_RELEASE_URL, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal
    });
    window.clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`GitHub returned ${response.status}`);
    }

    const release = await response.json() as { tag_name?: string; html_url?: string };
    const latestVersion = normalizeVersion(release.tag_name ?? "");
    const releaseUrl = release.html_url ?? "https://github.com/odrasile/ai-usage-widget/releases/latest";
    const comparison = compareVersions(latestVersion, normalizeVersion(currentVersion));

    if (comparison > 0) {
      status.className = "update-check-status update-check-status--available";
      status.textContent = "";
      const message = document.createElement("span");
      message.textContent = text.updateAvailable.replace("{version}", release.tag_name ?? latestVersion);
      const openButton = document.createElement("button");
      openButton.className = "update-release-button";
      openButton.type = "button";
      openButton.textContent = text.releasePage;
      openButton.addEventListener("click", () => {
        void openUrl(releaseUrl).catch((error: unknown) => {
          const errorMessage = error instanceof Error ? error.message : String(error);
          status.className = "update-check-status update-check-status--error";
          status.textContent = `${text.updateError}: ${errorMessage}. ${releaseUrl}`;
        });
      });
      status.append(message, openButton);
    } else {
      status.className = "update-check-status update-check-status--current";
      status.textContent = text.updateCurrent;
    }
  } catch (error) {
    const message = error instanceof Error && error.name !== "AbortError"
      ? `${text.updateError}: ${error.message}`
      : text.updateError;
    status.className = "update-check-status update-check-status--error";
    status.textContent = message;
  } finally {
    button.disabled = false;
  }
}

function normalizeVersion(value: string): string {
  return value.trim().replace(/^v/i, "");
}

function compareVersions(left: string, right: string): number {
  const leftParts = parseVersion(left);
  const rightParts = parseVersion(right);
  if (!leftParts || !rightParts) {
    return left === right ? 0 : -1;
  }

  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const leftPart = leftParts[index] ?? 0;
    const rightPart = rightParts[index] ?? 0;
    if (leftPart !== rightPart) {
      return leftPart > rightPart ? 1 : -1;
    }
  }

  return 0;
}

function parseVersion(value: string): number[] | null {
  const cleaned = value.split("-")[0];
  if (!/^\d+(?:\.\d+){0,2}$/.test(cleaned)) {
    return null;
  }

  return cleaned.split(".").map((part) => Number(part));
}

function createBody(isRefreshing: boolean, text: Messages): HTMLElement {
  const body = document.createElement("div");
  body.className = `widget__body${isRefreshing ? " widget__body--refreshing" : ""}`;

  return body;
}

function renderProvider(provider: ProviderUsage, text: Messages, viewMode: ViewMode, previousUsage?: ProviderUsage): HTMLElement {
  const item = document.createElement("article");
  const stateClass = provider.state ? ` provider--state-${provider.state}` : "";
  item.className = `provider provider--${providerKind(provider.provider)}${stateClass}${provider.stale ? " provider--stale" : ""}${provider.refreshing ? " provider--refreshing" : ""}`;
  item.dataset.provider = provider.provider;
  if (provider.state) {
    item.dataset.state = provider.state;
  }

  const header = renderProviderHeader(provider);

  if (!provider.usage) {
    item.innerHTML = `${header}${renderProviderMessage(provider, text)}`;
    attachLogCopyHandlers(item, text);
    attachCommandCopyHandlers(item, text);
    return item;
  }

  const isGemini = provider.provider === "gemini";
  // Keep colours while a refresh runs; only data we failed to read is greyed.
  const dim = Boolean(provider.stale);
  const gauges: string[] = [];
  const limits: Array<{ key: LimitKey; label: string; long: boolean }> = [
    { key: "primary", label: isGemini ? "24h" : text.limit5h, long: false },
    { key: "weekly", label: text.weekly, long: true },
    { key: "monthly", label: text.monthly, long: true }
  ];
  limits.forEach(({ key, label, long }) => {
    const limit = provider.usage?.[key];
    if (!limit) {
      return;
    }
    const used = clampPercent(100 - limit.percent_left);
    const reset = key === "primary" && isGemini ? "23:59" : limit.reset;
    gauges.push(renderGauge(provider.provider, key, label, used, reset, text, viewMode, dim, long));
  });

  const rows = gauges.length > 0
    ? [`<div class="gauges">${gauges.join("")}</div>`]
    : [`<div class="provider__message provider__message--muted">${escapeHtml(text.noLimitReported)}</div>`];

  const warning = provider.stale && provider.status
    ? `<div class="provider__warning" title="${escapeHtml(providerStatusTitle(provider, text))}"><span class="provider__warning-icon">!</span><span class="provider__warning-text">${renderProviderStatus(provider, text)}</span></div>`
    : "";
  const login = provider.state === "auth_required" ? renderLoginHelp(provider, text) : "";

  item.innerHTML = `${header}${rows.join("")}${login}${warning}`;
  attachLogCopyHandlers(item, text);
  attachCommandCopyHandlers(item, text);
  return item;
}

function renderProviderHeader(provider: ProviderUsage): string {
  const plan = provider.account?.plan;
  const email = provider.account?.email;
  return `
    <div class="provider__top">
      <span class="provider__dot" aria-hidden="true"></span>
      <strong class="provider__name">${escapeHtml(providerBaseName(provider.provider))}</strong>
      ${plan ? `<span class="provider__plan">${escapeHtml(plan)}</span>` : ""}
      ${email ? `<span class="provider__email" title="${escapeHtml(email)}">${escapeHtml(email)}</span>` : ""}
      ${provider.stale ? '<span class="provider__badge" aria-hidden="true">!</span>' : ""}
    </div>
  `;
}

function renderProviderMessage(provider: ProviderUsage, text: Messages): string {
  if (provider.refreshing && !provider.state) {
    return `
      <div class="provider__message provider__message--loading">
        <span class="state-icon state-icon--spin" aria-hidden="true"></span>
        <span>${escapeHtml(text.refreshingProviders)}</span>
      </div>
    `;
  }

  if (provider.state === "auth_required") {
    return renderLoginHelp(provider, text);
  }

  const title = provider.state === "update_required" ? text.updateCli : text.queryFailed;
  return `
    <div class="provider__message provider__message--error" title="${escapeHtml(providerStatusTitle(provider, text))}">
      <strong>${escapeHtml(title)}</strong>
      <span class="provider__message-detail">${renderProviderStatus(provider, text)}</span>
      <small>${escapeHtml(text.retrying)}</small>
    </div>
  `;
}

function renderLoginHelp(provider: ProviderUsage, text: Messages): string {
  const command = provider.login_command;
  return `
    <div class="provider__message provider__message--login">
      <strong>${escapeHtml(text.loginRequired)}</strong>
      ${command ? `
        <small>${escapeHtml(text.loginHint)}</small>
        <div class="provider__command">
          <code>${escapeHtml(command)}</code>
          <button class="provider-command-copy" type="button" data-command="${escapeHtml(command)}" title="${escapeHtml(text.copyCommand)}" aria-label="${escapeHtml(text.copyCommand)}">${escapeHtml(text.copyCommand)}</button>
        </div>
      ` : `<small>${escapeHtml(formatStatus(provider.status ?? ""))}</small>`}
    </div>
  `;
}

function attachCommandCopyHandlers(root: HTMLElement, text: Messages): void {
  root.querySelectorAll<HTMLButtonElement>(".provider-command-copy").forEach((button) => {
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const command = button.dataset.command;
      if (!command) {
        return;
      }
      try {
        await writeClipboardText(command);
        button.textContent = text.copied;
        window.setTimeout(() => {
          button.textContent = text.copyCommand;
        }, 1500);
      } catch {
        button.title = text.copyLogFailed;
      }
    });
  });
}

function renderUnavailableLimitRow(label: string, text: Messages): string {
  return `
    <div class="limit-row limit-row--unavailable">
      <div class="limit-row__meta limit-row__meta--status">
        <span class="limit-row__label">${escapeHtml(label)}</span>
        <span class="limit-row__reset limit-row__reset--status">${escapeHtml(text.unavailable)}</span>
      </div>
      <div class="meter meter--empty" aria-label="Usage unavailable">
        <span class="meter__solid" style="width: 0%"></span>
      </div>
    </div>
  `;
}

function renderProviderStatus(provider: ProviderUsage, text: Messages): string {
  const parts: string[] = [];
  if (provider.stale) {
    parts.push(`<span class="provider-status__segment provider-status__segment--cache">${escapeHtml(text.usingCachedData)}</span>`);
  }

  const status = formatStatus(provider.status ?? text.unavailable);
  if (status) {
    parts.push(`<span class="provider-status__segment provider-status__segment--state">${escapeHtml(status)}</span>`);
  }

  if (provider.log_path) {
    const logPath = formatStatus(provider.log_path);
    parts.push(`
      <span class="provider-status__segment provider-status__segment--log">
        <span>Log: ${escapeHtml(logPath)}</span>
        <button class="provider-log-copy" type="button" data-log-path="${escapeAttribute(logPath)}" aria-label="${escapeAttribute(text.copyLog)}" title="${escapeAttribute(text.copyLog)}">⧉</button>
      </span>
    `);
  }

  return `<span class="provider-status">${parts.join('<span class="provider-status__separator"> · </span>')}</span>`;
}

function providerStatusTitle(provider: ProviderUsage, text: Messages): string {
  const parts = [];
  if (provider.stale) {
    parts.push(text.usingCachedData);
  }
  if (provider.status) {
    parts.push(formatStatus(provider.status));
  }
  if (provider.log_path) {
    parts.push(`Log: ${formatStatus(provider.log_path)}`);
  }
  return parts.join(" · ") || text.unavailable;
}

function attachLogCopyHandlers(root: HTMLElement, text: Messages): void {
  root.querySelectorAll<HTMLButtonElement>(".provider-log-copy").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void copyProviderLog(button, text);
    });
  });
}

async function copyProviderLog(button: HTMLButtonElement, text: Messages): Promise<void> {
  const logPath = button.dataset.logPath;
  if (!logPath) {
    return;
  }

  const originalText = button.textContent ?? "";
  const originalTitle = button.title;
  try {
    const content = await readProviderLogFile(logPath);
    await writeClipboardText(content);
    button.textContent = "OK";
    button.title = text.copiedLog;
    window.setTimeout(() => {
      button.textContent = originalText;
      button.title = originalTitle;
    }, 1500);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    button.title = `${text.copyLogFailed}: ${message}`;
  }
}

async function writeClipboardText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) {
    throw new Error("Clipboard API unavailable");
  }
}

function updateFooterState(root: HTMLElement, text: Messages, updatedAt: string, isRefreshing: boolean): void {
  const footer = root.querySelector<HTMLElement>(".widget__footer");
  if (!footer) {
    return;
  }

  footer.dataset.updatedLabel = `${text.updated} ${formatUpdatedAt(updatedAt, text.locale)}`;
  updateFooterRefreshingState(root.querySelector<HTMLElement>(".widget"), text, isRefreshing);
}

function updateFooterRefreshingState(shell: HTMLElement | null, text: Messages, isRefreshing: boolean): void {
  const footer = shell?.querySelector<HTMLElement>(".widget__footer");
  if (!footer) {
    return;
  }

  footer.classList.toggle("widget__footer--refreshing", isRefreshing);
  const fallbackLabel = footer.dataset.updatedLabel ?? footer.textContent ?? "";
  footer.textContent = isRefreshing ? text.refreshing : fallbackLabel;
}

// ---- Dashboard gauge ------------------------------------------------------
const GAUGE_START = 150;
const GAUGE_SWEEP = 240;

function gaugePoint(cx: number, cy: number, r: number, angle: number): [number, number] {
  const rad = (angle * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function gaugeArc(cx: number, cy: number, r: number, fromPercent: number, toPercent: number): string {
  const from = GAUGE_START + (GAUGE_SWEEP * clampPercent(fromPercent)) / 100;
  const to = GAUGE_START + (GAUGE_SWEEP * clampPercent(toPercent)) / 100;
  if (to - from < 0.01) {
    return "";
  }
  const [x0, y0] = gaugePoint(cx, cy, r, from);
  const [x1, y1] = gaugePoint(cx, cy, r, to);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function renderGauge(
  providerName: string,
  key: LimitKey,
  label: string,
  used: number,
  reset: string,
  text: Messages,
  viewMode: ViewMode,
  dim: boolean,
  isLong: boolean
): string {
  const resetAt = parseResetDate(reset);
  const pace = estimatePace(providerName, key, used, resetAt);
  const color = dim ? "rgb(126, 132, 144)" : usageColor(used);
  const display = viewMode === "consumed" ? used : 100 - used;
  const cx = 60;
  const cy = 58;
  const r = 46;

  // Coloured zones on the dial, like the red line on a tachometer.
  const zones = [
    { from: 0, to: 60, cls: "gauge__zone--ok" },
    { from: 60, to: 85, cls: "gauge__zone--warn" },
    { from: 85, to: 100, cls: "gauge__zone--hot" }
  ].map((zone) => `<path class="gauge__zone ${zone.cls}" d="${gaugeArc(cx, cy, r + 7, zone.from, zone.to)}"/>`).join("");

  const ticks = [0, 25, 50, 75, 100].map((value) => {
    const angle = GAUGE_START + (GAUGE_SWEEP * value) / 100;
    const [x0, y0] = gaugePoint(cx, cy, r - 9, angle);
    const [x1, y1] = gaugePoint(cx, cy, r - 5, angle);
    return `<line class="gauge__tick" x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}"/>`;
  }).join("");

  let evenMark = "";
  if (pace.evenPacePercent !== null) {
    const angle = GAUGE_START + (GAUGE_SWEEP * clampPercent(pace.evenPacePercent)) / 100;
    const [x0, y0] = gaugePoint(cx, cy, r - 6, angle);
    const [x1, y1] = gaugePoint(cx, cy, r + 10, angle);
    evenMark = `<line class="gauge__even" x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}"><title>${escapeHtml(text.evenPace)} ${Math.round(pace.evenPacePercent)}%</title></line>`;
  }

  const needleAngle = GAUGE_START + (GAUGE_SWEEP * used) / 100;
  const [nx, ny] = gaugePoint(cx, cy, r - 12, needleAngle);

  const svg = `
    <svg class="gauge__dial" viewBox="0 0 120 117" role="img" aria-label="${escapeHtml(label)} ${Math.round(display)}%">
      ${zones}
      <path class="gauge__track" d="${gaugeArc(cx, cy, r, 0, 100)}"/>
      <path class="gauge__value" d="${gaugeArc(cx, cy, r, 0, used)}" style="stroke: ${color}"/>
      ${ticks}
      ${evenMark}
      <line class="gauge__needle" x1="${cx}" y1="${cy}" x2="${nx.toFixed(2)}" y2="${ny.toFixed(2)}"/>
      <circle class="gauge__hub" cx="${cx}" cy="${cy}" r="3.5"/>
      <text class="gauge__value-text" x="${cx}" y="${cy + 26}" style="fill: ${color}">${Math.round(display)}<tspan dx="1">%</tspan></text>
      <text class="gauge__label-text" x="${cx}" y="${cy + 40}">${escapeHtml(label)}</text>
      <text class="gauge__reset-text" x="${cx}" y="${cy + 55}">↻ ${escapeHtml(formatResetShort(reset, resetAt, text.locale, isLong))}</text>
    </svg>
  `;

  return `
    <div class="gauge${dim ? " gauge--dim" : ""}">
      ${svg}
      <div class="gauge__info">
        ${renderPaceLine(pace, used, text, isLong)}
        ${resetAt ? `<span class="gauge__reset">${escapeHtml(text.resetsIn.replace("{when}", formatRelative(resetAt, text.locale)))}</span>` : ""}
      </div>
    </div>
  `;
}

function renderPaceLine(
  pace: ReturnType<typeof estimatePace>,
  used: number,
  text: Messages,
  isLong: boolean
): string {
  if (used >= 100) {
    return `<span class="gauge__pace gauge__pace--hot">${escapeHtml(text.limitExhausted)}</span>`;
  }
  if (pace.ratePerHour === null) {
    return `<span class="gauge__pace gauge__pace--muted">${escapeHtml(text.paceCalculating)}</span>`;
  }

  const rate = isLong
    ? text.paceRateDay.replace("{r}", formatRate(pace.ratePerHour * 24))
    : text.paceRateHour.replace("{r}", formatRate(pace.ratePerHour));

  if (pace.exhaustAt) {
    const when = formatWhen(pace.exhaustAt, text.locale, isLong);
    const before = pace.resetAt
      ? ` · ${text.paceBeforeReset.replace("{diff}", formatDuration(pace.resetAt.getTime() - pace.exhaustAt.getTime(), text.locale))}`
      : "";
    return `<span class="gauge__pace gauge__pace--hot">${escapeHtml(text.paceRunOut.replace("{when}", when))}</span>
      <span class="gauge__rate">${escapeHtml(rate)}${escapeHtml(before)}</span>`;
  }

  const projected = pace.projectedAtReset ?? used;
  const tone = projected >= 85 ? "warn" : "ok";
  return `<span class="gauge__pace gauge__pace--${tone}">${escapeHtml(text.paceSafe.replace("{p}", String(Math.round(projected))))}</span>
    <span class="gauge__rate">${escapeHtml(rate)}</span>`;
}

function formatRate(value: number): string {
  if (value >= 10) {
    return Math.round(value).toString();
  }
  return value.toFixed(1).replace(/\.0$/, "");
}

function formatWhen(date: Date, locale: Locale, includeDate: boolean): string {
  const intl = localeForIntl(locale);
  const time = date.toLocaleTimeString(intl, { hour: "2-digit", minute: "2-digit", hour12: false });
  const sameDay = new Date().toDateString() === date.toDateString();
  const absolute = includeDate && !sameDay
    ? `${date.toLocaleDateString(intl, { month: "short", day: "numeric" })} ${time}`
    : time;
  return `${absolute} (${formatRelative(date, locale)})`;
}

function formatDuration(ms: number, locale: Locale): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  const unit = (value: number, kind: "day" | "hour" | "minute") => new Intl.NumberFormat(localeForIntl(locale), {
    style: "unit",
    unit: kind,
    unitDisplay: "short"
  }).format(value);
  if (minutes >= 36 * 60) {
    return unit(Math.round(minutes / 1440), "day");
  }
  if (minutes >= 60) {
    return unit(Math.round(minutes / 60), "hour");
  }
  return unit(minutes, "minute");
}

function usageColor(percent: number): string {
  // Invertido: 0% es verde, 100% es rojo
  if (percent <= 45) {
    return interpolateColor("#4fc978", "#e5d85c", percent / 45);
  }

  if (percent <= 75) {
    return interpolateColor("#e5d85c", "#f2a33a", (percent - 45) / 30);
  }

  return interpolateColor("#f2a33a", "#df3f3f", (percent - 75) / 25);
}

function interpolateColor(from: string, to: string, amount: number): string {
  const start = hexToRgb(from);
  const end = hexToRgb(to);
  const ratio = Math.min(1, Math.max(0, amount));

  const rgb = start.map((channel, index) => {
    return Math.round(channel + (end[index] - channel) * ratio);
  });

  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

function hexToRgb(value: string): [number, number, number] {
  const normalized = value.replace("#", "");
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16)
  ];
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(100, Math.max(0, value));
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "--:--";
  }

  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatUpdatedAt(value: string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "--:--";
  }

  const time = date.toLocaleTimeString(localeForIntl(locale), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const day = date.toLocaleDateString(localeForIntl(locale), {
    day: "numeric",
    month: "short"
  });

  return `${time}, ${day}`;
}

function formatStatus(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };
    return map[char];
  });
}

function escapeAttribute(value: string): string {
  return window.CSS?.escape ? window.CSS.escape(value) : value.replace(/["\\]/g, "\\$&");
}

async function startResize(direction: ResizeDirection): Promise<void> {
  try {
    await getCurrentWindow().startResizeDragging(direction);
  } catch (error) {
    console.error("Unable to start resize drag", error);
  }
}


function formatResetText(value: string, locale: Locale, isWeekly: boolean): string {
  const parsed = parseResetDate(value);
  if (parsed) {
    return formatParsedReset(parsed, locale, isWeekly);
  }

  const normalized = sanitizeResetText(value);

  return (isWeekly
    ? formatWeekReset(normalized, locale)
    : formatDayReset(normalized, locale))
    ?? normalized;
}

function sanitizeResetText(value: string): string {
  return value
    .replace(/([A-Za-z]{3})(\d{1,2})(?=,|\s|\()/g, "$1 $2")
    .replace(/(\d)(am|pm)(\ করণ)/gi, "$1 $2 $3")
    .replace(/(\d)(am|pm)$/gi, "$1 $2")
    .replace(/,\s*(\d{1,2})(am|pm)(\s*\(|$)/gi, ", $1 $2$3")
    .replace(/\s*\([^)]+\)?$/g, "")
    .replace(/[)|]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDayReset(value: string, locale: Locale): string | null {
  return formatTimeOnly(value, locale)
    ?? formatWithZone(value, locale, false)
    ?? extractTimeFromDateTime(value, locale);
}

function formatWeekReset(value: string, locale: Locale): string | null {
  return formatWithZone(value, locale, true)
    ?? formatTimeAndMonthDay(value, locale)
    ?? extractTimeAndDate(value, locale);
}

function formatWithZone(value: string, locale: Locale, includeDate: boolean): string | null {
  const match = value.match(/^([A-Za-z]{3})\s*(\d{1,2}),?\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*(?:\(([^)]+)\))?$/i)
    ?? value.match(/^(\d{1,2}(?::\d{2})?)\s*(am|pm)?\s*(?:\(([^)]+)\))?$/i);

  if (!match) {
    return null;
  }

  if (match.length === 6) {
    const [, month, day, time, meridiem] = match;
    const formattedDate = formatMonthDay(month, Number(day), locale);
    const normalizedTime = time.includes(":") ? time : `${time}:00`;
    const formattedTime = formatClock(normalizedTime, meridiem ?? null, locale);
    if (!formattedTime) {
      return value;
    }

    if (!includeDate) {
      return formattedTime;
    }

    return formattedDate ? `${formattedTime}, ${formattedDate}` : value;
  }

  const [, time, meridiem] = match;
  const normalizedTime = time.includes(":") ? time : `${time}:00`;
  const formattedTime = formatClock(normalizedTime, meridiem ?? null, locale);
  return formattedTime ?? value;
}

function formatTimeAndMonthDay(value: string, locale: Locale): string | null {
  const cleaned = value.replace(/\s+on\s+/i, " ").replace(/\s*,\s*/g, " ").trim();

  const dayMonthMatch = cleaned.match(/^(\d{1,2}:\d{2})\s+(\d{1,2})\s+([A-Za-z]{3})$/i);
  if (dayMonthMatch) {
    const [, time, day, month] = dayMonthMatch;
    return formatTimeAndDate(time, month, Number(day), locale, value);
  }

  const monthDayMatch = cleaned.match(/^(\d{1,2}:\d{2})\s+([A-Za-z]{3})\s+(\d{1,2})$/i);
  if (monthDayMatch) {
    const [, time, month, day] = monthDayMatch;
    return formatTimeAndDate(time, month, Number(day), locale, value);
  }

  return null;
}

function formatTimeAndDate(time: string, month: string, day: number, locale: Locale, fallback: string): string {
  const formattedTime = formatClock(time, null, locale);
  const formattedDate = formatMonthDay(month, day, locale);
  return formattedTime && formattedDate ? `${formattedTime}, ${formattedDate}` : fallback;
}

function formatTimeOnly(value: string, locale: Locale): string | null {
  const match = value.match(/^(\d{1,2}:\d{2})$/);
  if (!match) {
    return null;
  }

  return formatClock(match[1], null, locale);
}

function extractTimeFromDateTime(value: string, locale: Locale): string | null {
  const match = value.match(/(\d{1,2}(?::\d{2})?)\s*(am|pm)?/i);
  if (!match) {
    return null;
  }

  const [, time, meridiem] = match;
  const normalizedTime = time.includes(":") ? time : `${time}:00`;
  return formatClock(normalizedTime, meridiem ?? null, locale);
}

function extractTimeAndDate(value: string, locale: Locale): string | null {
  const timeMatch = value.match(/(\d{1,2}(?::\d{2})?)\s*(am|pm)?/i);
  const monthDayMatch = value.match(/([A-Za-z]{3})\s*(\d{1,2})/i)
    ?? value.match(/(\d{1,2})\s+([A-Za-z]{3})/i);

  if (!timeMatch || !monthDayMatch) {
    return null;
  }

  const [, time, meridiem] = timeMatch;
  const normalizedTime = time.includes(":") ? time : `${time}:00`;
  const formattedTime = formatClock(normalizedTime, meridiem ?? null, locale);
  if (!formattedTime) {
    return null;
  }

  let month = "";
  let day = 0;
  if (Number.isFinite(Number(monthDayMatch[1]))) {
    day = Number(monthDayMatch[1]);
    month = monthDayMatch[2];
  } else {
    month = monthDayMatch[1];
    day = Number(monthDayMatch[2]);
  }

  const formattedDate = formatMonthDay(month, day, locale);
  return formattedDate ? `${formattedTime}, ${formattedDate}` : null;
}

function formatClock(time: string, meridiem: string | null, locale: Locale): string | null {
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    return null;
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return null;
  }

  if (meridiem) {
    const lower = meridiem.toLowerCase();
    if (lower === "pm" && hours < 12) {
      hours += 12;
    } else if (lower === "am" && hours === 12) {
      hours = 0;
    }
  }

  const date = new Date(Date.UTC(2026, 0, 1, hours, minutes));
  return new Intl.DateTimeFormat(localeForIntl(locale), {
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC"
  }).format(date);
}

function formatMonthDay(month: string, day: number, locale: Locale): string | null {
  const monthIndex = monthToIndex(month);
  if (monthIndex === null || !Number.isFinite(day)) {
    return null;
  }

  const date = new Date(Date.UTC(2026, monthIndex, day));
  return new Intl.DateTimeFormat(localeForIntl(locale), {
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  }).format(date);
}

function monthToIndex(month: string): number | null {
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const index = months.indexOf(month.toLowerCase());
  return index === -1 ? null : index;
}

function localeForIntl(locale: Locale): string {
  if (locale === "ko") {
    return "ko-KR";
  }
  return locale === "es" ? "es-ES" : "en-US";
}

// Turns CLI reset strings ("5:14 PM on 12 Dec", "Dec 12, 5pm (Asia/Seoul)",
// "17:30") into a local Date. Returns null when the format is unknown.
export function parseResetDate(value: string, now = new Date()): Date | null {
  const text = value.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim();
  let hour: number | null = null;
  let minute = 0;
  let meridiem: string | undefined;
  let month: number | null = null;
  let day: number | null = null;

  const timeThenDay = text.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:on\s+)?(\d{1,2})\s+([A-Za-z]{3})/i);
  const dayThenTime = text.match(/([A-Za-z]{3})\s*(\d{1,2}),?\s*(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  const timeOnly = text.match(/^(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);

  if (timeThenDay && monthToIndex(timeThenDay[5]) !== null) {
    hour = Number(timeThenDay[1]);
    minute = Number(timeThenDay[2] ?? 0);
    meridiem = timeThenDay[3];
    day = Number(timeThenDay[4]);
    month = monthToIndex(timeThenDay[5]);
  } else if (dayThenTime && monthToIndex(dayThenTime[1]) !== null) {
    month = monthToIndex(dayThenTime[1]);
    day = Number(dayThenTime[2]);
    hour = Number(dayThenTime[3]);
    minute = Number(dayThenTime[4] ?? 0);
    meridiem = dayThenTime[5];
  } else if (timeOnly && (timeOnly[2] !== undefined || timeOnly[3] !== undefined)) {
    hour = Number(timeOnly[1]);
    minute = Number(timeOnly[2] ?? 0);
    meridiem = timeOnly[3];
  } else {
    return null;
  }

  if (meridiem) {
    const lower = meridiem.toLowerCase();
    if (lower === "pm" && hour < 12) hour += 12;
    if (lower === "am" && hour === 12) hour = 0;
  }
  if (hour > 23 || minute > 59) {
    return null;
  }

  if (month === null || day === null) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);
    if (candidate.getTime() < now.getTime() - 60_000) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate;
  }

  const candidate = new Date(now.getFullYear(), month, day, hour, minute);
  // A reset is always in the future; "8 Jan" seen in December means next year.
  if (candidate.getTime() < now.getTime() - 24 * 3_600_000) {
    candidate.setFullYear(candidate.getFullYear() + 1);
  }
  return candidate;
}

function formatRelative(target: Date, locale: Locale, now = new Date()): string {
  const diffMinutes = Math.round((target.getTime() - now.getTime()) / 60_000);
  const formatter = new Intl.RelativeTimeFormat(localeForIntl(locale), { numeric: "auto" });
  if (Math.abs(diffMinutes) < 60) {
    return formatter.format(Math.max(diffMinutes, 0), "minute");
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 36) {
    return formatter.format(diffHours, "hour");
  }
  return formatter.format(Math.round(diffHours / 24), "day");
}

// Absolute reset moment, short enough to sit inside the dial.
function formatResetShort(raw: string, date: Date | null, locale: Locale, isLong: boolean): string {
  if (!date) {
    return formatResetText(raw, locale, isLong);
  }
  const intl = localeForIntl(locale);
  const time = date.toLocaleTimeString(intl, { hour: "2-digit", minute: "2-digit", hour12: false });
  const sameDay = date.toDateString() === new Date().toDateString();
  return isLong || !sameDay
    ? `${date.toLocaleDateString(intl, { month: "numeric", day: "numeric", weekday: "short" })} ${time}`
    : time;
}

function formatParsedReset(date: Date, locale: Locale, isLong: boolean): string {
  const intl = localeForIntl(locale);
  const time = date.toLocaleTimeString(intl, { hour: "2-digit", minute: "2-digit", hour12: false });
  const absolute = isLong
    ? `${date.toLocaleDateString(intl, { month: "short", day: "numeric" })} ${time}`
    : time;
  return `${absolute} · ${formatRelative(date, locale)}`;
}
