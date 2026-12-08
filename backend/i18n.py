from fastapi import Request, HTTPException, status

MESSAGES = {
    "en": {
        "INVALID_CREDENTIALS": "Invalid email or password",
        "USER_INACTIVE": "User account is deactivated",
        "TENANT_INACTIVE": "Tenant workspace is inactive or suspended",
        "SUBSCRIPTION_EXPIRED": "Tenant subscription is inactive or expired. Please contact your manager.",
    },
    "he": {
        "INVALID_CREDENTIALS": "אימייל או סיסמה שגויים",
        "USER_INACTIVE": "חשבון המשתמש מושבת",
        "TENANT_INACTIVE": "סביבת העבודה של הארגון אינה פעילה או מושהית",
        "SUBSCRIPTION_EXPIRED": "המנוי של הארגון אינו פעיל או שפג תוקפו. יש לפנות למנהל המערכת.",
    },
    "ar": {
        "INVALID_CREDENTIALS": "البريد الإلكتروني أو كلمة المرور غير صحيحة",
        "USER_INACTIVE": "حساب المستخدم معطّل",
        "TENANT_INACTIVE": "مساحة عمل الحساب غير نشطة أو معلّقة",
        "SUBSCRIPTION_EXPIRED": "اشتراك الحساب غير نشط أو منتهٍ. يرجى التواصل مع المدير.",
    },
}

SUPPORTED_LOCALES = {"en", "he", "ar"}


def get_locale(request: Request | None) -> str:
    if not request:
        return "en"
    raw = (
        request.headers.get("X-Lang")
        or request.headers.get("Accept-Language")
        or "en"
    ).lower()
    # Handle values like "he-IL,he;q=0.9,en;q=0.8" or "ar"
    primary = raw.split(",")[0].split(";")[0].split("-")[0].strip()
    return primary if primary in SUPPORTED_LOCALES else "en"


def raise_i18n_http_error(
    request: Request | None,
    status_code: int,
    code: str,
):
    lang = get_locale(request)
    message = MESSAGES.get(lang, MESSAGES["en"]).get(code, MESSAGES["en"].get(code, code))
    raise HTTPException(
        status_code=status_code,
        detail={"code": code, "message": message},
    )