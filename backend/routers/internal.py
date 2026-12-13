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
    provided_key = request.headers.get("X-Internal-Api-Key")

    if expected_key and provided_key and hmac.compare_digest(provided_key, expected_key):
        return None  # Authenticated via internal service key

    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not Authenticated",
        )

    user = get_current_user(request=request, credentials=credentials, db=db)
    user_perms = getattr(user, "permissions", None) or []
    if "billing:write" not in user_perms and getattr(user, "role", None) != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing 'billing:write' permission",
        )
    return user


@router.post("/tenants/{tenant_identifier}/activate-subscription")
def activate_subscription(
    tenant_identifier: str,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(verify_internal_or_billing_user),
    ALLOWED_DURATIONS = {1,3,6,12}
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

    cust_id = payload.get("customer_id") or payload.get("customer") or tenant.stripe_customer_id
    sub_id = payload.get("subscription_id") or payload.get("subscription") or tenant.stripe_subscription_id
    raw_duration = payload.get("duration_months", 1)
    try:
        parsed_duration = int(raw_duration)
    except (TypeError, ValueError):
        parsed_duration = 1
    duration_months = parsed_duration if parsed_duration in ALLOWED_DURATIONS else 1

    now_utc = datetime.now(timezone.utc)
    duration_end_date = now_utc + timedelta(days=30 * duration_months)

    period_end = payload.get("period_end")
    if period_end and isinstance(period_end, (int, float)):
        stripe_end_date = datetime.fromtimestamp(period_end, tz=timezone.utc)
        end_date = max(stripe_end_date, duration_end_date)
    else:
        end_date = duration_end_date

    # period_end = payload.get("period_end")
    # if period_end and isinstance(period_end, (int, float)):
    #     end_date = datetime.fromtimestamp(period_end, tz=timezone.utc)
    # else:
    #     end_date = datetime.now(timezone.utc) + timedelta(days=30)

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
        user_id=current_user.id if current_user else None,
        user_email=current_user.email if current_user else "systems: payments-microservice",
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


# @router.post("/tenants/{tenant_identifier}/deactivate-subscription")
# def deactivate_subscription(
#     tenant_identifier: str,
#     payload: dict,
#     request: Request,
#     db: Session = Depends(get_db),
#     current_user: User | None = Depends(verify_internal_or_billing_user)
# ):
#     """
#     Deactivates a tenant's subscription.
#     Requires 'tenants:billing' permission.
#     """
#     if tenant_identifier.isdigit():
#         tenant = db.query(TenantAccount).filter(TenantAccount.id == int(tenant_identifier)).first()
#     else:
#         tenant = db.query(TenantAccount).filter(
#             func.lower(TenantAccount.company_name) == tenant_identifier.lower()
#         ).first()

#     if not tenant:
#         raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tenant '{tenant_identifier}' not found")

#     status_to_set = payload.get("status", "PAST_DUE")

#     db.query(TenantAccount).filter(TenantAccount.id == tenant.id).update(
#         {
#             TenantAccount.subscription_status: status_to_set,
#         },
#         synchronize_session="fetch"
#     )

#     log_activity(
#         db=db,
#         action="TENANT_SUBSCRIPTION_DEACTIVATED",
#         resource="tenant_accounts",
#         tenant_id=tenant.id,
#         user_id=current_user.id if current_user else None,
#         user_email=current_user.email if current_user else "system: payments-microservice",
#         details={"tenant_id": tenant.id, "new_status": status_to_set},
#         request=request
#     )

#     db.commit()

#     return {"status": "success", "tenant_id": tenant.id, "subscription_status": status_to_set}

@router.post("/tenants/{tenant_identifier}/deactivate-subscription")
def deactivate_subscription(
    tenant_identifier: str,
    payload: dict,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(verify_internal_or_billing_user),
):
    """
    Deactivates or updates status (e.g., PAST_DUE, CANCELED, INACTIVE) of a tenant's subscription.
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
        synchronize_session="fetch",
    )

    log_activity(
        db=db,
        action="TENANT_SUBSCRIPTION_DEACTIVATED",
        resource="tenant_accounts",
        tenant_id=tenant.id,
        user_id=current_user.id if current_user else None,
        user_email=current_user.email if current_user else "system: payments-microservice",
        details={"tenant_id": tenant.id, "new_status": status_to_set},
        request=request,
    )

    db.commit()

    return {"status": "success", "tenant_id": tenant.id, "subscription_status": status_to_set}