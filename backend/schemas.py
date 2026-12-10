# backend/schemas.py
import re
from decimal import Decimal
from datetime import datetime
from typing import Literal, Optional, Dict, Any, List
from pydantic import BaseModel, EmailStr, Field, field_validator, ConfigDict

# ==========================================
# 1. TENANT SCHEMAS
# ==========================================

class TenantCreate(BaseModel):
    company_name: str
    password: str
    tenant_type: Literal["general", "insurance", "legal"] = "general"

class TenantLoginRequest(BaseModel):
    company_name: str
    password: str

class TenantStatusUpdate(BaseModel):
    # Restrict status options to allowed values
    status: Literal["active", "frozen", "deleted"]

class TenantResponse(BaseModel):
    id: int
    company_name: str
    tenant_type: str
    status: str
    created_at: datetime
    subscription_status: Optional[str] = None
    stripe_customer_id: Optional[str] = None
    stripe_subscription_id: Optional[str] = None
    current_period_end: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# 2. ADMIN AUTH SCHEMAS
# ==========================================

class AdminLogin(BaseModel):
    username: str
    password: str

class RoleInfo(BaseModel):
    id: int
    name: str
    permissions: List[Any]

class AdminUserResponse(BaseModel):
    id: int
    tenant_id: int
    email: str
    full_name: str
    is_active: bool
    roles: List[RoleInfo]

class AdminToken(BaseModel):
    access_token: str
    token_type: str
    user: Optional[AdminUserResponse] = None


# ==========================================
# 3. CORE CLIENT SCHEMAS
# ==========================================

class ClientBase(BaseModel):
    name: str = Field(
        ..., 
        min_length=2, 
        max_length=100, 
        pattern=r"^[A-Za-z\s'-]+$",
        examples=["John Doe"]
    )
    phone: str = Field(
        ..., 
        pattern=r"^\+?[\d\s\-()]{7,20}$",
        examples=["+1234567890", "0501234567", "050-123-4567"]
    )
    email: EmailStr
    address: Optional[str] = Field(
        default=None, 
        max_length=250,
        examples=["123 Main St, Apt 4B"]
    )
    status: Optional[str] = "active"
    custom_fields: Optional[Dict[str, Any]] = {}

    @field_validator("name")
    @classmethod
    def name_must_not_be_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Name cannot be empty or whitespace only")
        return v.title()

class ClientCreate(ClientBase):
    pass

class ClientResponse(ClientBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# 4. UNIFIED SUB-RESOURCE SCHEMAS
# ==========================================

# --- NOTES ---
class NoteBase(BaseModel):
    content: str
    note_type: Optional[str] = "General"
    is_pinned: Optional[bool] = False

class NoteCreate(NoteBase):
    author_name: Optional[str] = "System User"
    # client_id: Optional[int] = None
    # case_id: Optional[int] = None
    # policy_id: Optional[int] = None

# Insurance specific
class InsuranceNoteCreate(NoteBase):
    author_name: Optional[str] = "System User"
    policy_id: Optional[int] = None

# Legal specific
class LegalNoteCreate(NoteBase):
    author_name: Optional[str] = "System User"
    case_id: Optional[int] = None

class NoteResponse(NoteBase):
    id: int
    author_name: str
    client_id: Optional[int] = None
    case_id: Optional[int] = None
    policy_id: Optional[int] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- DOCUMENTS ---
class DocumentBase(BaseModel):
    file_category: Optional[str] = "General"
    file_type: Optional[str] = None
    is_archived: Optional[bool] = False

class DocumentCreate(DocumentBase):
    file_name: str
    file_path: str
    file_size_bytes: Optional[int] = None
    client_id: Optional[int] = None
    case_id: Optional[int] = None
    policy_id: Optional[int] = None

class DocumentResponse(DocumentBase):
    id: int
    file_name: str
    file_path: str
    file_size_bytes: Optional[int] = None
    client_id: Optional[int] = None
    case_id: Optional[int] = None
    policy_id: Optional[int] = None
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- BILLING ENTRIES ---
class BillingEntryBase(BaseModel):
    description: str
    hours: Optional[Decimal] = None
    rate: Optional[Decimal] = None
    total_amount: Decimal
    is_paid: Optional[bool] = False

class BillingEntryCreate(BillingEntryBase):
    client_id: Optional[int] = None
    case_id: Optional[int] = None
    policy_id: Optional[int] = None

class BillingEntryResponse(BillingEntryBase):
    id: int
    client_id: Optional[int] = None
    case_id: Optional[int] = None
    policy_id: Optional[int] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- GENERAL CLIENT DETAIL RESPONSE ---
class ClientDetailResponse(ClientResponse):
    notes: List[NoteResponse] = []
    documents: List[DocumentResponse] = []
    billing_entries: List[BillingEntryResponse] = []

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# 5. INSURANCE VERTICAL SCHEMAS
# ==========================================

class InsurancePolicyBase(BaseModel):
    policy_number: str
    policy_type: Optional[str] = "General"
    coverage_amount: Optional[Decimal] = None
    deductible: Optional[Decimal] = Decimal("0.00")
    status: Optional[str] = "Active"
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None

class InsurancePolicyCreate(InsurancePolicyBase):
    client_id: int

class InsurancePolicyResponse(InsurancePolicyBase):
    id: int
    client_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class InsurancePolicyDetailResponse(InsurancePolicyResponse):
    notes: List[NoteResponse] = []
    documents: List[DocumentResponse] = []
    billing_entries: List[BillingEntryResponse] = []

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# 6. LEGAL VERTICAL SCHEMAS
# ==========================================

class LegalCaseBase(BaseModel):
    case_number: str
    case_type: str
    court: Optional[str] = None
    status: Optional[str] = "Open"

class LegalCaseCreate(LegalCaseBase):
    client_id: int

class LegalCaseResponse(LegalCaseBase):
    id: int
    client_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class LegalCaseDetailResponse(LegalCaseResponse):
    notes: List[NoteResponse] = []
    documents: List[DocumentResponse] = []
    billing_entries: List[BillingEntryResponse] = []

    model_config = ConfigDict(from_attributes=True)

# --- VEHICLE SCHEMAS ---
class VehicleBase(BaseModel):
    manufacturer: str = Field(..., min_length=1, max_length=100)
    model: str = Field(..., min_length=1, max_length=100)
    year: int = Field(..., ge=1970, le=2027)
    plate_no: str

class VehicleCreate(VehicleBase):
    pass

class VehicleResponse(VehicleBase):
    id: str
    client_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- PROPERTY SCHEMAS ---
class PropertyBase(BaseModel):
    property_type: str = Field(..., min_length=1, max_length=100, description="e.g. Apartment, House, Warehouse")
    area: float = Field(..., gt=0, description="Area in sq meters or sq feet")
    address: Optional[str] = None

class PropertyCreate(PropertyBase):
    pass

class PropertyResponse(PropertyBase):
    id: str
    client_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

# --- Evidencee SCHEMAS ---
class EvidenceBase(BaseModel):
    evidence_type: str = Field(..., min_length=1, max_length=100)
    evidence_detail: str = Field(..., min_length=1, max_length=1000)

class EvidenceCreate(EvidenceBase):
    pass

class EvidenceResponse(EvidenceBase):
    id: str
    client_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- WITNESS SCHEMAS ---
class WitnessBase(BaseModel):
    name: str = Field(..., min_length=3, max_length=100, description="Full Name")
    age: float = Field(..., gt=0)
    phone: str = Field(...,min_length=9, max_length=10)
    email: str = Field(...,min_length=5, max_length=100)
    address: Optional[str] = None

class WitnessCreate(WitnessBase):
    pass

class WitnessResponse(WitnessBase):
    id: str
    client_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# 7. BACKWARD COMPATIBILITY ALIASES
# (Prevents breakage if legacy code imports old names)
# ==========================================

CaseNoteCreate = NoteCreate
CaseNoteResponse = NoteResponse
CaseDocumentCreate = DocumentCreate
CaseDocumentResponse = DocumentResponse
CaseBillingCreate = BillingEntryCreate
CaseBillingResponse = BillingEntryResponse

# ==========================================
# 8. RBAC & AUDIT LOG SCHEMAS
# ==========================================

class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    is_active: Optional[bool] = True

class UserCreate(UserBase):
    password: str
    role_ids: List[int] = []

# class UserResponse(UserBase):
#     id: int
#     tenant_id: int
#     created_at: datetime
#     last_active: 
#     model_config = ConfigDict(from_attributes=True)

class UserResponse(BaseModel):
    id: int
    tenant_id: int
    email: str
    full_name: str
    is_active: bool
    created_at: Optional[datetime] = None
    last_active: Optional[datetime] = None  # <-- Add this field

    class Config:
        from_attributes = True

class RoleBase(BaseModel):
    name: str
    permissions: List[str]

class RoleCreate(RoleBase):
    pass

class RoleResponse(RoleBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


class AuditLogResponse(BaseModel):
    id: int
    tenant_id: Optional[int] = None
    user_id: Optional[int] = None
    user_email: Optional[str] = None
    action: str
    resource: str
    details: Optional[Dict[str, Any]]
    ip_address: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)