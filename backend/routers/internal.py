# backend/routers/internal.py
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from sqlalchemy import func

from database import get_db
from models import TenantAccount, User
from rbac import require_permission
from audit import log_activity
import hmac
import os
from fastapi import Depends, HTTPException, Request, status, Header
from auth_utils import get_current_user, get_db_for_tenant
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

router = APIRouter(prefix="/api/internal", tags=["Internal"])

optional_bearer = HTTPBearer(auto_error=False)

def verify_internal_or_billing_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_bearer),
    db: Session = Depends(get_db_for_tenant),
):
    expected_key = os.getenv("INTERNAL_API_KEY")
    provided_key = request.headers.get("x-internal-api-key")

    if expected_key and provided_key and hmac.compare_digest(provided_key, expected_key):
        return None  # Authenticated via internal service key
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not Authenticated",
        )

    # Otherwise fall back to standard user + permission check
    user = get_current_user(request=request, credentials=credentials, db=db)
    if not Depends(require_permission("billing:write")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing 'tenants:billing' permission",
        )
    return user


@router.post("/tenants/{tenant_identifier}/activate-subscription")
def activate_subscription(
    tenant_identifier: str,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = None | Depends(require_permission("tenants:billing"))
):
    """
    Activates or updates a tenant's subscription plan.
    Requires 'tenants:billing' permission.
    """
    if tenant_identifier.isdigit():
        tenant = db.query(TenantAccount).filter(TenantAccount.id == int(tenant_identifier)).first()
    else:
        tenant = db.query(TenantAccount).filter(
            func.lower(TenantAccount.company_name) == tenant_identifier.lower()
        ).first()

    if not tenant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tenant '{tenant_identifier}' not found")

    cust_id = payload.get("customer_id") or payload.get("customer")
    sub_id = payload.get("subscription_id") or payload.get("subscription")

    period_end = payload.get("period_end")
    if period_end and isinstance(period_end, (int, float)):
        end_date = datetime.fromtimestamp(period_end, tz=timezone.utc)
    else:
        end_date = datetime.now(timezone.utc) + timedelta(days=30)

    db.query(TenantAccount).filter(TenantAccount.id == tenant.id).update(
        {
            TenantAccount.subscription_status: "ACTIVE",
            TenantAccount.stripe_customer_id: cust_id,
            TenantAccount.stripe_subscription_id: sub_id,
            TenantAccount.current_period_end: end_date,
        },
        synchronize_session="fetch"
    )

    log_activity(
        db=db,
        action="TENANT_SUBSCRIPTION_ACTIVATED",
        resource="tenant_accounts",
        tenant_id=tenant.id,
        user_id=current_user.id,
        user_email=current_user.email,
        details={
            "tenant_id": tenant.id,
            "stripe_customer_id": cust_id,
            "stripe_subscription_id": sub_id,
            "current_period_end": end_date.isoformat()
        },
        request=request
    )

    db.commit()

    return {
        "status": "success",
        "tenant_id": tenant.id,
        "subscription_status": "ACTIVE",
        "stripe_customer_id": cust_id,
        "stripe_subscription_id": sub_id
    }


@router.post("/tenants/{tenant_identifier}/deactivate-subscription")
def deactivate_subscription(
    tenant_identifier: str,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("tenants:billing"))
):
    """
    Deactivates a tenant's subscription.
    Requires 'tenants:billing' permission.
    """
    if tenant_identifier.isdigit():
        tenant = db.query(TenantAccount).filter(TenantAccount.id == int(tenant_identifier)).first()
    else:
        tenant = db.query(TenantAccount).filter(
            func.lower(TenantAccount.company_name) == tenant_identifier.lower()
        ).first()

    if not tenant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tenant '{tenant_identifier}' not found")

    status_to_set = payload.get("status", "PAST_DUE")

    db.query(TenantAccount).filter(TenantAccount.id == tenant.id).update(
        {
            TenantAccount.subscription_status: status_to_set,
        },
        synchronize_session="fetch"
    )

    log_activity(
        db=db,
        action="TENANT_SUBSCRIPTION_DEACTIVATED",
        resource="tenant_accounts",
        tenant_id=tenant.id,
        user_id=current_user.id,
        user_email=current_user.email,
        details={"tenant_id": tenant.id, "new_status": status_to_set},
        request=request
    )

    db.commit()

    return {"status": "success", "tenant_id": tenant.id, "subscription_status": status_to_set}