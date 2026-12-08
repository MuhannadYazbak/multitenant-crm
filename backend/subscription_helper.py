from datetime import datetime, timezone
from sqlalchemy.orm import Session
from models import TenantAccount


def sync_tenant_expiration(db: Session, tenant: TenantAccount) -> TenantAccount:
    """
    If a tenant is marked ACTIVE (or TRIALING) but current_period_end is in the past,
    downgrade subscription_status in the database so Supabase stays accurate.
    """
    if (
        tenant.current_period_end is not None
        and (tenant.subscription_status or "").upper() in ("ACTIVE", "TRIALING")
    ):
        now = datetime.now(timezone.utc)
        period_end = tenant.current_period_end
        if period_end.tzinfo is None:
            period_end = period_end.replace(tzinfo=timezone.utc)

        if period_end <= now:
            tenant.subscription_status = "EXPIRED"  # or "INACTIVE" if you prefer
            db.add(tenant)
            db.commit()
            db.refresh(tenant)

    return tenant