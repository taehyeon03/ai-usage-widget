import type { Locale } from "./i18n";

export type ProviderName = string;

export type AutostartStatus = {
  supported: boolean;
  enabled: boolean;
};

export type AppMetadata = {
  author: string;
  version: string;
  build: string;
};

export type ProviderUsage = {
  provider: ProviderName;
  available: boolean;
  state?: string;
  message_key?: string;
  action?: string;
  detail?: string;
  log_path?: string;
  status?: string;
  stale?: boolean;
  refreshing?: boolean;
  account?: {
    email?: string | null;
    plan?: string | null;
  };
  login_command?: string;
  usage: {
    primary?: {
      percent_left: number;
      reset: string;
    };
    weekly?: {
      percent_left: number;
      reset: string;
    };
    monthly?: {
      percent_left: number;
      reset: string;
    };
  } | null;
};

export type ViewMode = "consumed" | "free";

export type AppConfig = {
  refresh_interval_min: number;
  view_mode: ViewMode;
  transparency_percent: number;
  always_on_top: boolean;
  locale?: Locale;
  provider_visibility: Record<string, boolean>;
  sound_alerts?: {
    enabled: boolean;
    thresholds?: number[];
  };
};

export type UsageSnapshot = {
  providers: ProviderUsage[];
  refresh_interval_sec: number; // Keep for backward compatibility or internal scheduling
  updated_at: string;
};
