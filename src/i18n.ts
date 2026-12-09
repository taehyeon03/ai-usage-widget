export type Locale = "en" | "es" | "ko";

export type Messages = {
  locale: Locale;
  appTitle: string;
  close: string;
  hideToTray: string;
  refresh: string;
  about: string;
  author: string;
  version: string;
  build: string;
  checkForUpdates: string;
  checkingUpdates: string;
  copiedLog: string;
  copyLog: string;
  copyLogFailed: string;
  updateAvailable: string;
  updateCurrent: string;
  updateError: string;
  releasePage: string;
  resize: string;
  pinWindow: string;
  unpinWindow: string;
  developedBy: string;
  detecting: string;
  refreshing: string;
  refreshingProviders: string;
  noProviders: string;
  updated: string;
  reset: string;
  unavailable: string;
  usingCachedData: string;
  unableToRefresh: string;
  limit5h: string;
  weekly: string;
  config: string;
  refreshInterval: string;
  minutes: string;
  displayMode: string;
  transparency: string;
  providerVisibility: string;
  soundAlerts: string;
  language: string;
  modeConsumed: string;
  modeFree: string;
  appTitleConsumed: string;
  appTitleFree: string;
  save: string;
  noVisibleProviders: string;
  usage5h: string;
  free5h: string;
  usageWeekly: string;
  freeWeekly: string;
  monthly: string;
  startOnLogin: string;
  startOnLoginHint: string;
  startOnLoginFailed: string;
  general: string;
  appearance: string;
  loginRequired: string;
  loginHint: string;
  copyCommand: string;
  copied: string;
  queryFailed: string;
  retrying: string;
  updateCli: string;
  noLimitReported: string;
  paceCalculating: string;
  paceRunOut: string;
  paceBeforeReset: string;
  paceSafe: string;
  paceRateHour: string;
  paceRateDay: string;
  limitExhausted: string;
  resetsIn: string;
  evenPace: string;
};

const messages: Record<Locale, Messages> = {
  en: {
    locale: "en",
    appTitle: "AI Usage",
    close: "Close",
    hideToTray: "Hide to tray",
    refresh: "Refresh now",
    about: "About",
    author: "Author",
    version: "Version",
    build: "Build",
    checkForUpdates: "Check for updates",
    checkingUpdates: "Checking...",
    copiedLog: "Copied",
    copyLog: "Copy log",
    copyLogFailed: "Unable to copy log",
    updateAvailable: "Version {version} available",
    updateCurrent: "You are up to date",
    updateError: "Unable to check updates",
    releasePage: "Release page",
    resize: "Resize widget",
    pinWindow: "Keep window on top",
    unpinWindow: "Stop keeping window on top",
    developedBy: "Developed by Elisardo González Agulla",
    detecting: "Detecting CLIs",
    refreshing: "Refreshing...",
    refreshingProviders: "Querying local CLIs...",
    noProviders: "No providers detected",
    updated: "Updated",
    reset: "Reset",
    unavailable: "Usage unavailable",
    usingCachedData: "Showing last known usage",
    unableToRefresh: "Unable to refresh usage",
    limit5h: "5h",
    weekly: "Weekly",
    config: "Settings",
    refreshInterval: "Refresh Interval",
    minutes: "min",
    displayMode: "Display Mode",
    transparency: "Transparency",
    providerVisibility: "Visible providers",
    soundAlerts: "Sound alerts",
    language: "Language",
    modeConsumed: "Consumed Usage",
    modeFree: "Free Resources",
    appTitleConsumed: "AI Usage (Consumed)",
    appTitleFree: "AI Usage (Free)",
    save: "Save",
    noVisibleProviders: "No visible providers",
    usage5h: "5h Usage",
    free5h: "5h Free",
    usageWeekly: "Weekly Usage",
    freeWeekly: "Weekly Free",
    monthly: "Monthly",
    startOnLogin: "Start on login",
    startOnLoginHint: "Launch the widget when you sign in to this computer",
    startOnLoginFailed: "Unable to change start-on-login",
    general: "General",
    appearance: "Appearance",
    loginRequired: "Login required",
    loginHint: "Run this in a terminal, then refresh",
    copyCommand: "Copy command",
    copied: "Copied",
    queryFailed: "Could not read usage",
    retrying: "Will retry on next refresh",
    updateCli: "CLI update required",
    paceCalculating: "Measuring pace...",
    paceRunOut: "At this pace, runs out {when}",
    paceBeforeReset: "{diff} before reset",
    paceSafe: "On pace for ~{p}% at reset",
    paceRateHour: "{r}%/h",
    paceRateDay: "{r}%/day",
    limitExhausted: "Limit reached",
    resetsIn: "Resets {when}",
    evenPace: "Even-pace mark",
    noLimitReported: "No limits reported"
  },
  es: {
    locale: "es",
    appTitle: "Uso AI",
    close: "Cerrar",
    hideToTray: "Ocultar a bandeja",
    refresh: "Actualizar ahora",
    about: "Informacion",
    author: "Autor",
    version: "Version",
    build: "Compilacion",
    checkForUpdates: "Buscar actualizaciones",
    checkingUpdates: "Comprobando...",
    copiedLog: "Copiado",
    copyLog: "Copiar log",
    copyLogFailed: "No se pudo copiar el log",
    updateAvailable: "Version {version} disponible",
    updateCurrent: "Ya tienes la ultima version",
    updateError: "No se pudieron comprobar actualizaciones",
    releasePage: "Pagina de la release",
    resize: "Redimensionar widget",
    pinWindow: "Mantener ventana siempre visible",
    unpinWindow: "Dejar de mantener la ventana siempre visible",
    developedBy: "Desarrollado por Elisardo González Agulla",
    detecting: "Detectando CLIs",
    refreshing: "Actualizando...",
    refreshingProviders: "Consultando CLIs locales...",
    noProviders: "No se detectaron proveedores",
    updated: "Actualizado",
    reset: "Reinicio",
    unavailable: "Uso no disponible",
    usingCachedData: "Mostrando ultimo uso conocido",
    unableToRefresh: "No se pudo actualizar el uso",
    limit5h: "5h",
    weekly: "Semanal",
    config: "Ajustes",
    refreshInterval: "Intervalo de Refresco",
    minutes: "min",
    displayMode: "Modo de Visualización",
    transparency: "Transparencia",
    providerVisibility: "Proveedores visibles",
    soundAlerts: "Alertas sonoras",
    language: "Idioma",
    modeConsumed: "Uso Consumido",
    modeFree: "Recursos Libres",
    appTitleConsumed: "Uso AI (Consumo)",
    appTitleFree: "Uso AI (Libre)",
    save: "Guardar",
    noVisibleProviders: "No hay proveedores visibles",
    usage5h: "Uso 5h",
    free5h: "Libre 5h",
    usageWeekly: "Uso Semanal",
    freeWeekly: "Libre Semanal",
    monthly: "Mensual",
    startOnLogin: "Iniciar al arrancar",
    startOnLoginHint: "Abrir el widget al iniciar sesion en este equipo",
    startOnLoginFailed: "No se pudo cambiar el inicio automatico",
    general: "General",
    appearance: "Apariencia",
    loginRequired: "Inicio de sesion necesario",
    loginHint: "Ejecuta esto en una terminal y actualiza",
    copyCommand: "Copiar comando",
    copied: "Copiado",
    queryFailed: "No se pudo leer el uso",
    retrying: "Se reintentara en la proxima actualizacion",
    updateCli: "Actualiza la CLI",
    paceCalculating: "Calculando ritmo...",
    paceRunOut: "A este ritmo se agota {when}",
    paceBeforeReset: "{diff} antes del reinicio",
    paceSafe: "Ritmo para ~{p}% al reinicio",
    paceRateHour: "{r}%/h",
    paceRateDay: "{r}%/dia",
    limitExhausted: "Limite agotado",
    resetsIn: "Reinicio {when}",
    evenPace: "Marca de ritmo uniforme",
    noLimitReported: "Sin limites informados"
  },
  ko: {
    locale: "ko",
    appTitle: "AI 사용량",
    close: "종료",
    hideToTray: "트레이로 숨기기",
    refresh: "지금 새로고침",
    about: "정보",
    author: "제작자",
    version: "버전",
    build: "빌드",
    checkForUpdates: "업데이트 확인",
    checkingUpdates: "확인 중...",
    copiedLog: "복사됨",
    copyLog: "로그 복사",
    copyLogFailed: "로그를 복사할 수 없음",
    updateAvailable: "{version} 버전 사용 가능",
    updateCurrent: "최신 버전입니다",
    updateError: "업데이트를 확인할 수 없음",
    releasePage: "릴리스 페이지",
    resize: "크기 조절",
    pinWindow: "항상 위에 표시",
    unpinWindow: "항상 위에 표시 해제",
    developedBy: "Elisardo González Agulla 제작",
    detecting: "CLI 찾는 중",
    refreshing: "새로고침 중...",
    refreshingProviders: "로컬 CLI 조회 중...",
    noProviders: "감지된 CLI 없음",
    updated: "업데이트",
    reset: "초기화",
    unavailable: "사용량 정보 없음",
    usingCachedData: "마지막으로 확인한 값",
    unableToRefresh: "사용량을 새로고침할 수 없음",
    limit5h: "5시간",
    weekly: "주간",
    config: "설정",
    refreshInterval: "새로고침 간격",
    minutes: "분",
    displayMode: "표시 방식",
    transparency: "불투명도",
    providerVisibility: "표시할 계정",
    soundAlerts: "한도 알림음",
    language: "언어",
    modeConsumed: "사용한 양",
    modeFree: "남은 양",
    appTitleConsumed: "AI 사용량",
    appTitleFree: "AI 남은 사용량",
    save: "저장",
    noVisibleProviders: "표시할 계정이 없음",
    usage5h: "5시간 사용",
    free5h: "5시간 남음",
    usageWeekly: "주간 사용",
    freeWeekly: "주간 남음",
    monthly: "월간",
    startOnLogin: "컴퓨터 켤 때 자동 실행",
    startOnLoginHint: "로그인하면 위젯이 자동으로 열립니다",
    startOnLoginFailed: "자동 실행 설정을 바꿀 수 없음",
    general: "일반",
    appearance: "화면",
    loginRequired: "로그인 필요",
    loginHint: "터미널에서 실행한 뒤 새로고침하세요",
    copyCommand: "명령 복사",
    copied: "복사됨",
    queryFailed: "사용량을 읽지 못함",
    retrying: "다음 새로고침 때 다시 시도",
    updateCli: "CLI 업데이트 필요",
    paceCalculating: "사용 속도 계산 중...",
    paceRunOut: "이 속도면 {when} 소진",
    paceBeforeReset: "초기화 {diff} 전",
    paceSafe: "이 속도면 초기화 때 약 {p}%",
    paceRateHour: "시간당 {r}%",
    paceRateDay: "하루 {r}%",
    limitExhausted: "한도 소진",
    resetsIn: "초기화 {when}",
    evenPace: "균등 사용 기준선",
    noLimitReported: "보고된 한도 없음"
  }
};

export function detectLocale(): Locale {
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  const language = languages.find(Boolean)?.toLowerCase() ?? "en";
  if (language.startsWith("ko")) {
    return "ko";
  }
  return language.startsWith("es") ? "es" : "en";
}

export function getMessages(locale: Locale): Messages {
  return messages[locale] ?? messages.en;
}
