const GITHUB_PAGES_BASE_PATH = "/intelligent-learning-platform";
const RENDER_CANONICAL_ORIGIN = "https://ran97der-dev.github.io";
const LEGACY_GITHUB_PAGES_HOSTNAME = "ran97der.github.io";
const CANONICAL_GITHUB_PAGES_HOSTNAME = "ran97der-dev.github.io";

export function getRanderAppOrigin(origin: string): string {
  try {
    const parsed = new URL(origin);
    if (
      parsed.hostname.toLowerCase() === LEGACY_GITHUB_PAGES_HOSTNAME ||
      parsed.hostname.toLowerCase() === CANONICAL_GITHUB_PAGES_HOSTNAME
    ) {
      return RENDER_CANONICAL_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return origin.endsWith("/") ? origin.slice(0, -1) : origin;
  }
}

export function isRanderLegacyAppOrigin(origin: string): boolean {
  try {
    return new URL(origin).hostname.toLowerCase() === LEGACY_GITHUB_PAGES_HOSTNAME;
  } catch {
    return false;
  }
}

export function getRanderAppBasePath(pathname: string): string {
  return pathname === GITHUB_PAGES_BASE_PATH || pathname.startsWith(GITHUB_PAGES_BASE_PATH + "/")
    ? GITHUB_PAGES_BASE_PATH
    : "";
}

export function getRanderAppRootUrl(origin: string, pathname: string): string {
  return getRanderAppOrigin(origin) + getRanderAppBasePath(pathname) + "/";
}

/** Build the explicit static callback route while preserving the Pages base path. */
export function getRanderAuthCallbackRouteUrl(origin: string, pathname: string): string {
  return getRanderAppRootUrl(origin, pathname) + "auth/callback/";
}

export function getRanderCanonicalAppUrl(
  origin: string,
  pathname: string,
  search = "",
  hash = "",
): string {
  const normalizedPath = pathname.startsWith("/") ? pathname : "/" + pathname;
  return getRanderAppOrigin(origin) + normalizedPath + search + hash;
}

export function isRanderAuthCallbackPath(pathname: string): boolean {
  const normalized = (pathname.endsWith("/") ? pathname.slice(0, -1) : pathname) || "/";
  return normalized === "/auth/callback" ||
    normalized === GITHUB_PAGES_BASE_PATH + "/auth/callback";
}

export function getRanderAuthCallbackParams(search: string, hash: string): {
  code: string | null;
  error: string | null;
} {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  return {
    code: query.get("code") ?? fragment.get("code"),
    error:
      query.get("error_description") ??
      query.get("error") ??
      fragment.get("error_description") ??
      fragment.get("error"),
  };
}

export function getRanderAuthErrorMessage(error: unknown): string {
  const details = error && typeof error === "object"
    ? error as { code?: unknown; message?: unknown }
    : null;
  const code = typeof details?.code === "string" ? details.code : "";
  const message = typeof details?.message === "string"
    ? details.message
    : typeof error === "string"
      ? error
      : "";
  const normalized = (code + " " + message).toLowerCase();

  if (normalized.includes("auth_callback_timeout")) {
    return "استغرق إكمال تسجيل الدخول وقتاً أطول من المتوقع. تحقق من اتصال الإنترنت ثم أعد المحاولة.";
  }
  if (
    normalized.includes("code verifier") ||
    normalized.includes("code_verifier") ||
    normalized.includes("flow_state_not_found") ||
    normalized.includes("pkce")
  ) {
    return "تعذر استعادة مفتاح التحقق الخاص بمحاولة تسجيل الدخول. ابدأ تسجيل الدخول مجدداً من هذا المتصفح نفسه، ولا تفتح رابط العودة في نافذة أو متصفح مختلف.";
  }
  if (normalized.includes("provider is not enabled") || normalized.includes("unsupported provider")) {
    return "تسجيل الدخول باستخدام Google غير مفعّل في إعدادات المصادقة بعد. يلزم تفعيل مزوّد Google في Supabase وإضافة بيانات OAuth الخاصة بالمشروع.";
  }
  if (
    normalized.includes("redirect") &&
    (normalized.includes("not allowed") || normalized.includes("allow list") ||
      normalized.includes("allowlist") || normalized.includes("uri_mismatch"))
  ) {
    return "عنوان الرجوع بعد تسجيل الدخول غير مضاف إلى قائمة العناوين المسموح بها في Supabase. أضف رابط التطبيق الرئيسي وجرّب مجدداً.";
  }
  if (normalized.includes("access_denied") || normalized.includes("user_cancelled")) {
    return "تم إلغاء تسجيل الدخول عبر Google. يمكنك المحاولة مجدداً متى شئت.";
  }
  if (normalized.includes("failed to fetch") || normalized.includes("networkerror") ||
      normalized.includes("network request failed")) {
    return "تعذر الاتصال بخدمة الحسابات. تحقق من اتصال الإنترنت ثم أعد المحاولة.";
  }
  return message.trim() || "تعذر إكمال تسجيل الدخول. حاول مرة أخرى.";
}
