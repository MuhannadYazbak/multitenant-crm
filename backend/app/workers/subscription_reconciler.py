from __future__ import annotations

import argparse
import logging
import os
import sys
import json
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Protocol
from urllib.parse import urlparse, urlunparse

logger = logging.getLogger("subscription_reconciler")




def _load_env_if_available() -> None:
    try:
        from dotenv import load_dotenv  # type: ignore

        load_dotenv()
    except ImportError:
        pass


def _normalize_dsn(raw_url: str) -> str:
    if raw_url.startswith("postgresql+psycopg2://"):
        return "postgresql://" + raw_url.removeprefix("postgresql+psycopg2://")
    if raw_url.startswith("postgresql+psycopg://"):
        return "postgresql://" + raw_url.removeprefix("postgresql+psycopg://")
    if raw_url.startswith("postgresql+asyncpg://"):
        return "postgresql://" + raw_url.removeprefix("postgresql+asyncpg://")
    return raw_url


def _get_psycopg_connection():
    dsn = os.getenv("DATABASE_URL", "").strip()
    if not dsn:
        raise RuntimeError("DATABASE_URL is not set")
    clean_dsn = _normalize_dsn(dsn)

    try:
        import psycopg  # type: ignore[import-not-found]

        return psycopg.connect(clean_dsn)
    except ImportError:
        import psycopg2

        return psycopg2.connect(clean_dsn)


class DbAuditLogger:
    """Writes structured reconciliation events to public.audit_logs."""

    def __init__(self, conn) -> None:
        self.conn = conn

    def record(
        self,
        *,
        tenant_id: str,
        action: str,
        metadata: dict,
        resource: str = "subscription",
        user_id: int | None = None,
        user_email: str = "system@reconciler.local",
        ip_address: str | None = None,
    ) -> None:
        with self.conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.audit_logs (
                    tenant_id,
                    user_id,
                    user_email,
                    action,
                    resource,
                    details,
                    ip_address,
                    created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s, NOW())
                """,
                (
                    int(tenant_id),
                    user_id,
                    user_email,
                    action,
                    resource,
                    json.dumps(metadata),
                    ip_address,
                ),
            )


class DryRunMailer:
    """Placeholder mailer used only when --dry-run is active."""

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
        return (os.getenv("RESEND_TEST_TO_EMAIL", manager_email), None)


class MailerProtocol(Protocol):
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
        """Returns (delivered_to, provider_message_id)."""
        ...


class AuditLoggerProtocol(Protocol):
    def record(
        self,
        *,
        tenant_id: str,
        action: str,
        metadata: dict,
    ) -> None:
        ...


@dataclass(frozen=True)
class ReconcilerConfig:
    reminder_days: int = 3
    reminder_window_hours: int = 24
    frontend_base_url: str = "http://localhost:3000"
    dry_run: bool = False
    batch_size: int = 200


@dataclass(frozen=True)
class TenantSubscriptionRow:
    tenant_id: str
    slug: str
    name: str
    manager_email: str
    subscription_status: str
    current_period_end: datetime | None


@dataclass
class ReconcileSummary:
    reminders_found: int = 0
    reminders_sent: int = 0
    reminders_skipped: int = 0
    reminders_failed: int = 0
    expired_found: int = 0
    expired_updated: int = 0
    expired_failed: int = 0


def parse_now(raw: str | None) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    return dt.astimezone(timezone.utc) if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def build_renewal_url(base_url: str, tenant_slug: str) -> str:
    return f"{base_url.rstrip('/')}/{tenant_slug}/mypage/subscription"


class SubscriptionReconciler:
    """
    Daily reconciliation worker over public.tenant_accounts.

    1. Sends 3-day expiration reminders (idempotent via public.subscription_expiration_notices).
    2. Transitions past-due subscriptions to EXPIRED and writes an audit log entry.
    """

    def __init__(
        self,
        db_conn,
        mailer: MailerProtocol,
        audit_logger: AuditLoggerProtocol | None = None,
        config: ReconcilerConfig | None = None,
    ) -> None:
        self.db = db_conn
        self.mailer = mailer
        self.audit = audit_logger
        self.config = config or ReconcilerConfig()

    def run(self, now: datetime | None = None) -> ReconcileSummary:
        now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        summary = ReconcileSummary()

        if not self._try_acquire_lock():
            logger.warning("Another reconciler instance holds the advisory lock; exiting.")
            return summary

        try:
            self._process_reminders(now_utc, summary)
            self._process_expirations(now_utc, summary)
            if not self.config.dry_run:
                self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        finally:
            self._release_lock()

        logger.info(
            "Reconciliation finished (dry_run=%s): reminders=%s/%s (skipped=%s, failed=%s), expired=%s/%s (failed=%s)",
            self.config.dry_run,
            summary.reminders_sent,
            summary.reminders_found,
            summary.reminders_skipped,
            summary.reminders_failed,
            summary.expired_updated,
            summary.expired_found,
            summary.expired_failed,
        )
        return summary

    def _try_acquire_lock(self) -> bool:
        if self.config.dry_run:
            return True
        with self.db.cursor() as cur:
            cur.execute("SELECT pg_try_advisory_lock(%s)", (9041003,))
            row = cur.fetchone()
            return bool(row and row[0])

    def _release_lock(self) -> None:
        if self.config.dry_run:
            return
        with self.db.cursor() as cur:
            cur.execute("SELECT pg_advisory_unlock(%s)", (9041003,))

    def _process_reminders(self, now_utc: datetime, summary: ReconcileSummary) -> None:
        window_start = now_utc + timedelta(days=self.config.reminder_days)
        window_end = window_start + timedelta(hours=self.config.reminder_window_hours)

        sql = """
            SELECT DISTINCT ON (t.id)
            t.id::text,
            t.company_name,
            t.company_name,
            u.email AS manager_email,
            t.subscription_status,
            t.current_period_end
            FROM public.tenant_accounts t
            JOIN public.users u
            ON u.tenant_id = t.id
            JOIN public.user_roles ur
            ON ur.user_id = u.id
            WHERE t.subscription_status = 'ACTIVE'
            AND t.current_period_end IS NOT NULL
            AND t.current_period_end >= %s
            AND t.current_period_end < %s
            AND ur.role_id = 2
            AND u.is_active IS TRUE
            AND u.email IS NOT NULL
            AND btrim(u.email) <> ''
            ORDER BY t.id, u.id ASC, t.current_period_end ASC
            LIMIT %s
        """
        with self.db.cursor() as cur:
            cur.execute(sql, (window_start, window_end, self.config.batch_size))
            rows = [TenantSubscriptionRow(*r) for r in cur.fetchall()]

        summary.reminders_found = len(rows)

        for tenant in rows:
            assert tenant.current_period_end is not None
            if self._notice_already_sent(tenant.tenant_id, "EXPIRING_3D", tenant.current_period_end):
                summary.reminders_skipped += 1
                continue

            renewal_url = build_renewal_url(self.config.frontend_base_url, tenant.slug)

            if self.config.dry_run:
                logger.info(
                    "[DRY-RUN] Would send EXPIRING_3D notice for tenant=%s (%s) period_end=%s",
                    tenant.slug,
                    tenant.manager_email,
                    tenant.current_period_end.isoformat(),
                )
                continue

            try:
                delivered_to, msg_id = self.mailer.send_expiration_notice(
                    tenant_id=tenant.tenant_id,
                    tenant_slug=tenant.slug,
                    manager_email=tenant.manager_email,
                    notice_type="EXPIRING_3D",
                    period_end=tenant.current_period_end,
                    renewal_url=renewal_url,
                )
                self._record_notice(
                    tenant_id=tenant.tenant_id,
                    notice_type="EXPIRING_3D",
                    period_end=tenant.current_period_end,
                    intended_recipient=tenant.manager_email,
                    delivered_to=delivered_to,
                    status="SENT",
                    provider_message_id=msg_id,
                    error_message=None,
                )
                if self.audit:
                    self.audit.record(
                        tenant_id=tenant.tenant_id,
                        action="SUBSCRIPTION_EXPIRATION_REMINDER_SENT",
                        metadata={
                            "notice_type": "EXPIRING_3D",
                            "intended_recipient": tenant.manager_email,
                            "delivered_to": delivered_to,
                            "period_end": tenant.current_period_end.isoformat(),
                        },
                    )
                self.db.commit()
                summary.reminders_sent += 1
            except Exception as exc:
                self.db.rollback()
                summary.reminders_failed += 1
                logger.exception("Failed sending EXPIRING_3D notice for tenant=%s", tenant.slug)
                self._record_notice_safe(
                    tenant_id=tenant.tenant_id,
                    notice_type="EXPIRING_3D",
                    period_end=tenant.current_period_end,
                    intended_recipient=tenant.manager_email,
                    delivered_to=os.getenv("RESEND_TEST_TO_EMAIL", tenant.manager_email),
                    status="FAILED",
                    provider_message_id=None,
                    error_message=str(exc)[:1000],
                )

    def _process_expirations(self, now_utc: datetime, summary: ReconcileSummary) -> None:
        sql = """
            SELECT
                t.id::text,
                t.company_name,
                t.company_name,
                '' AS manager_email,
                t.subscription_status,
                t.current_period_end
            FROM public.tenant_accounts t
            WHERE t.subscription_status <> 'EXPIRED'
              AND t.current_period_end IS NOT NULL
              AND t.current_period_end <= %s
            ORDER BY t.current_period_end ASC
            LIMIT %s
        """
        with self.db.cursor() as cur:
            cur.execute(sql, (now_utc, self.config.batch_size))
            rows = [TenantSubscriptionRow(*r) for r in cur.fetchall()]

        summary.expired_found = len(rows)

        for tenant in rows:
            assert tenant.current_period_end is not None
            if self.config.dry_run:
                logger.info(
                    "[DRY-RUN] Would expire tenant=%s (was=%s, period_end=%s)",
                    tenant.slug,
                    tenant.subscription_status,
                    tenant.current_period_end.isoformat(),
                )
                continue

            try:
                with self.db.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE public.tenant_accounts
                        SET subscription_status = 'EXPIRED',
                            updated_at = %s
                        WHERE id::text = %s
                          AND subscription_status <> 'EXPIRED'
                          AND current_period_end <= %s
                        """,
                        (now_utc, tenant.tenant_id, now_utc),
                    )
                    updated = cur.rowcount

                if updated == 0:
                    continue

                if self.audit:
                    self.audit.record(
                        tenant_id=tenant.tenant_id,
                        action="SUBSCRIPTION_EXPIRED",
                        metadata={
                            "previous_status": tenant.subscription_status,
                            "new_status": "EXPIRED",
                            "period_end": tenant.current_period_end.isoformat(),
                        },
                    )
                self.db.commit()
                summary.expired_updated += 1
            except Exception:
                self.db.rollback()
                summary.expired_failed += 1
                logger.exception("Failed expiring tenant=%s", tenant.slug)

    def _notice_already_sent(self, tenant_id: str, notice_type: str, period_end: datetime) -> bool:
        with self.db.cursor() as cur:
            cur.execute(
                """
                SELECT 1
                FROM public.subscription_expiration_notices
                WHERE tenant_id::text = %s
                  AND notice_type = %s
                  AND period_end = %s
                  AND status = 'SENT'
                LIMIT 1
                """,
                (tenant_id, notice_type, period_end),
            )
            return cur.fetchone() is not None

    def _record_notice(
        self,
        *,
        tenant_id: str,
        notice_type: str,
        period_end: datetime,
        intended_recipient: str,
        delivered_to: str,
        status: str,
        provider_message_id: str | None,
        error_message: str | None,
    ) -> None:
        with self.db.cursor() as cur:
            cur.execute(
                """
                INSERT INTO public.subscription_expiration_notices (
                    tenant_id,
                    notice_type,
                    period_end,
                    intended_recipient,
                    delivered_to,
                    status,
                    provider_message_id,
                    error_message,
                    sent_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, CASE WHEN %s = 'SENT' THEN NOW() ELSE NULL END)
                ON CONFLICT (tenant_id, notice_type, period_end)
                DO UPDATE SET
                    intended_recipient = EXCLUDED.intended_recipient,
                    delivered_to = EXCLUDED.delivered_to,
                    status = EXCLUDED.status,
                    provider_message_id = COALESCE(EXCLUDED.provider_message_id, public.subscription_expiration_notices.provider_message_id),
                    error_message = EXCLUDED.error_message,
                    sent_at = COALESCE(EXCLUDED.sent_at, public.subscription_expiration_notices.sent_at)
                """,
                (
                    tenant_id,
                    notice_type,
                    period_end,
                    intended_recipient,
                    delivered_to,
                    status,
                    provider_message_id,
                    error_message,
                    status,
                ),
            )

    def _record_notice_safe(self, **kwargs) -> None:
        try:
            self._record_notice(**kwargs)
            self.db.commit()
        except Exception:
            self.db.rollback()
            logger.exception("Failed recording notice audit row for tenant=%s", kwargs.get("tenant_id"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Daily subscription expiration reconciler")
    parser.add_argument("--dry-run", action="store_true", help="Log actions without sending mail or updating DB")
    parser.add_argument("--now", type=str, default=None, help="ISO-8601 UTC override for deterministic testing")
    parser.add_argument("--batch-size", type=int, default=200)
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    # Wire these to your existing FastAPI DB connection + Resend mailer + AuditLog service:
    # conn = get_psycopg_connection()
    # mailer = ResendExpirationMailer(override_to=os.getenv("RESEND_TEST_TO_EMAIL"))
    # audit = DbAuditLogger(conn)
    #raise NotImplementedError("Connect get_psycopg_connection(), ResendExpirationMailer, and DbAuditLogger.")
    _load_env_if_available()

    conn = _get_psycopg_connection()
    try:
        if args.dry_run:
            mailer: MailerProtocol = DryRunMailer()
        else:
            from app.services.resend_mailer import ResendExpirationMailer

            mailer = ResendExpirationMailer()

        audit = DbAuditLogger(conn)
        config = ReconcilerConfig(
            frontend_base_url=os.getenv("FRONTEND_BASE_URL", "http://localhost:3000"),
            dry_run=args.dry_run,
            batch_size=args.batch_size,
        )
        reconciler = SubscriptionReconciler(
            db_conn=conn,
            mailer=mailer,
            audit_logger=audit,
            config=config,
        )
        reconciler.run(now=parse_now(args.now))
        return 0
    finally:
        conn.close()


# if __name__ == "__main__":
#     sys.exit(main())