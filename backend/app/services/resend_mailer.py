from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone

logger = logging.getLogger("resend_mailer")

RESEND_API_URL = "https://api.resend.com/emails"


@dataclass(frozen=True)
class ResendConfig:
    api_key: str
    from_email: str
    override_to_email: str | None = None  # Set to your inbox in dev/sandbox
    frontend_base_url: str = "http://localhost:3000"
    timeout_seconds: float = 15.0
    max_retries: int = 2

    @classmethod
    def from_env(cls) -> "ResendConfig":
        api_key = os.getenv("RESEND_API_KEY", "").strip()
        if not api_key:
            raise ValueError("RESEND_API_KEY is required")

        from_email = os.getenv("RESEND_FROM_EMAIL", "").strip()
        if not from_email:
            raise ValueError("RESEND_FROM_EMAIL is required")

        override_to = os.getenv("RESEND_TEST_TO_EMAIL", "").strip() or None
        base_url = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000").strip()
        return cls(
            api_key=api_key,
            from_email=from_email,
            override_to_email=override_to,
            frontend_base_url=base_url,
        )


class ResendMailerError(RuntimeError):
    """Raised when Resend rejects a request or retries are exhausted."""


class ResendExpirationMailer:
    """Implements MailerProtocol using Resend's HTTP API with sandbox recipient override."""

    def __init__(self, config: ResendConfig | None = None) -> None:
        self.config = config or ResendConfig.from_env()

    def send_expiration_notice(
        self,
        *,
        tenant_id: str,
        tenant_slug: str,
        manager_email: str,
        notice_type: str,
        period_end: datetime,
        renewal_url: str,
    ) -> tuple[str, str | None]:
        delivered_to = self.config.override_to_email or manager_email
        is_sandbox_override = bool(
            self.config.override_to_email
            and self.config.override_to_email.lower() != manager_email.lower()
        )

        period_end_utc = period_end.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
        subject = self._build_subject(
            notice_type=notice_type,
            tenant_slug=tenant_slug,
            manager_email=manager_email,
            sandbox=is_sandbox_override,
        )
        html, text = self._build_body(
            tenant_id=tenant_id,
            tenant_slug=tenant_slug,
            manager_email=manager_email,
            delivered_to=delivered_to,
            notice_type=notice_type,
            period_end_utc=period_end_utc,
            renewal_url=renewal_url,
            sandbox=is_sandbox_override,
        )

        payload = {
            "from": self.config.from_email,
            "to": [delivered_to],
            "subject": subject,
            "html": html,
            "text": text,
            "headers": {
                "X-Intended-Recipient": manager_email,
                "X-Tenant-Id": str(tenant_id),
                "X-Notice-Type": notice_type,
            },
        }

        message_id = self._post_with_retry(payload)
        logger.info(
            "Resend notice sent: type=%s tenant=%s intended=%s delivered_to=%s id=%s",
            notice_type,
            tenant_slug,
            manager_email,
            delivered_to,
            message_id,
        )
        return delivered_to, message_id

    @staticmethod
    def _build_subject(
        *,
        notice_type: str,
        tenant_slug: str,
        manager_email: str,
        sandbox: bool,
    ) -> str:
        prefix = f"[SANDBOX -> {manager_email}] " if sandbox else ""
        if notice_type == "EXPIRING_3D":
            return f"{prefix}Subscription expiring in 3 days: {tenant_slug}"
        if notice_type == "EXPIRED":
            return f"{prefix}Subscription expired: {tenant_slug}"
        return f"{prefix}Subscription notice ({notice_type}): {tenant_slug}"

    @staticmethod
    def _build_body(
        *,
        tenant_id: str,
        tenant_slug: str,
        manager_email: str,
        delivered_to: str,
        notice_type: str,
        period_end_utc: str,
        renewal_url: str,
        sandbox: bool,
    ) -> tuple[str, str]:
        headline = (
            "Your CRM subscription expires in 3 days."
            if notice_type == "EXPIRING_3D"
            else f"Subscription status update ({notice_type})."
        )
        sandbox_note = (
            f"\n[Sandbox Override] Intended recipient: {manager_email} | Delivered to: {delivered_to}\n"
            if sandbox
            else ""
        )

        text = (
            f"{headline}\n"
            f"{sandbox_note}\n"
            f"Tenant: {tenant_slug} (ID: {tenant_id})\n"
            f"Intended Manager Email: {manager_email}\n"
            f"Current Period End: {period_end_utc}\n"
            f"Renew here: {renewal_url}\n"
        )

        sandbox_banner = (
            f"<p><strong>Sandbox override:</strong> Intended for "
            f"<code>{manager_email}</code>; delivered to <code>{delivered_to}</code>.</p>"
            if sandbox
            else ""
        )
        html = (
            f"<p>{headline}</p>"
            f"{sandbox_banner}"
            f"<ul>"
            f"<li><strong>Tenant:</strong> {tenant_slug} (ID: {tenant_id})</li>"
            f"<li><strong>Intended Manager:</strong> {manager_email}</li>"
            f"<li><strong>Period End:</strong> {period_end_utc}</li>"
            f"</ul>"
            f'<p><a href="{renewal_url}">Manage &amp; Renew Subscription</a></p>'
        )
        return html, text

    def _post_with_retry(self, payload: dict) -> str | None:
        body = json.dumps(payload).encode("utf-8")
        headers = {
            "Authorization": f"Bearer {self.config.api_key}",
            "Content-Type": "application/json",
            "User-Agent": "MultiTenantCRM-Reconciler/1.0",
        }

        for attempt in range(self.config.max_retries + 1):
            req = urllib.request.Request(RESEND_API_URL, data=body, headers=headers, method="POST")
            try:
                with urllib.request.urlopen(req, timeout=self.config.timeout_seconds) as resp:
                    raw = resp.read().decode("utf-8")
                    data = json.loads(raw) if raw else {}
                    return data.get("id")
            except urllib.error.HTTPError as exc:
                err_body = exc.read().decode("utf-8", errors="replace")
                retryable = exc.code in (429, 500, 502, 503, 504)
                if retryable and attempt < self.config.max_retries:
                    time.sleep(0.5 * (2**attempt))
                    continue
                raise ResendMailerError(f"Resend HTTP {exc.code}: {err_body}") from exc
            except (urllib.error.URLError, TimeoutError) as exc:
                if attempt < self.config.max_retries:
                    time.sleep(0.5 * (2**attempt))
                    continue
                raise ResendMailerError(f"Resend network error: {exc}") from exc

        return None