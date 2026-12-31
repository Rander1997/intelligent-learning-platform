export const LOCAL_ACCOUNT_BINDING_KEY = "rander.local-account-binding.v1";

export class LocalAccountBindingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocalAccountBindingError";
  }
}

/**
 * A browser's existing local-first workspace may contain years of private
 * notes. Bind it to the first authenticated account before cloud sync so a
 * second Google account cannot accidentally upload the first person's data.
 *
 * Use separate browser profiles/devices for separate people until the app's
 * local IndexedDB stores are fully namespaced per account.
 */
export function assertLocalWorkspaceAccountBinding(
  storage: Pick<Storage, "getItem" | "setItem">,
  accountId: string,
): void {
  if (typeof accountId !== "string" || !accountId.trim() || accountId.length > 200) {
    throw new LocalAccountBindingError("معرّف حساب الطالب غير صالح؛ أوقفنا المزامنة لحماية البيانات.");
  }
  let current: string | null;
  try {
    current = storage.getItem(LOCAL_ACCOUNT_BINDING_KEY);
    if (current === null) {
      storage.setItem(LOCAL_ACCOUNT_BINDING_KEY, accountId);
      current = storage.getItem(LOCAL_ACCOUNT_BINDING_KEY);
    }
  } catch {
    throw new LocalAccountBindingError("تعذر التحقق من ملكية مساحة الحفظ المحلية؛ لم نرفع أي بيانات إلى الحساب.");
  }
  if (current !== accountId) {
    throw new LocalAccountBindingError(
      "هذه المساحة المحلية مرتبطة بحساب Google آخر على هذا المتصفح. لحماية الخصوصية لم نخلط بيانات الحسابين؛ استخدم الحساب الأصلي أو ملف متصفح منفصلاً لهذا الشخص."
    );
  }
}
