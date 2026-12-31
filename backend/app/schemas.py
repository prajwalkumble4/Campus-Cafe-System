import json
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator
from .models import UserRole, PaymentMethod, OrderStatus


# --- User Schemas ---
class UserBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr


class UserRegister(UserBase):
    password: str = Field(..., min_length=6)
    username: Optional[str] = None
    phone: Optional[str] = None
    role: Optional[UserRole] = UserRole.STUDENT
    cafeName: Optional[str] = None
    cafe_name: Optional[str] = None
    ownerNames: Optional[str] = None
    owner_names: Optional[str] = None
    userType: Optional[str] = None
    user_type: Optional[str] = None


class UserLogin(BaseModel):
    email: Optional[str] = None
    username: Optional[str] = None
    identifier: Optional[str] = None
    password: str


class UserResponse(UserBase):
    id: int
    role: UserRole
    username: Optional[str] = None
    phone: Optional[str] = None
    cafe_name: Optional[str] = None
    cafe: Optional[str] = None
    owner_names: Optional[str] = None
    user_type: Optional[str] = None
    avatar: Optional[str] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# --- Item Schemas ---
class ItemBase(BaseModel):
    name: str
    price: float
    image_url: Optional[str] = None
    category: str = "Snacks"
    is_available: bool = True
    is_freshly_prepared: bool = False
    stock_quantity: int = 50
    cafes: Optional[List[str]] = None


class ItemCreate(ItemBase):
    pass


class ItemUpdate(BaseModel):
    name: Optional[str] = None
    price: Optional[float] = None
    image_url: Optional[str] = None
    category: Optional[str] = None
    is_available: Optional[bool] = None
    is_freshly_prepared: Optional[bool] = None
    stock_quantity: Optional[int] = None
    cafes: Optional[List[str]] = None


class ItemResponse(ItemBase):
    id: int

    class Config:
        from_attributes = True

    @field_validator("cafes", mode="before")
    @classmethod
    def parse_cafes(cls, v):
        if isinstance(v, str):
            try:
                return json.loads(v)
            except Exception:
                return [c.strip() for c in v.split(",") if c.strip()]
        return v


# --- Order Schemas ---
class OrderItemInput(BaseModel):
    item_id: int
    quantity: int = Field(..., gt=0, description="Quantity must be at least 1")


class OrderCreate(BaseModel):
    items: List[OrderItemInput] = Field(..., min_length=1, description="At least one item required")
    payment_method: PaymentMethod = PaymentMethod.CASH
    order_type: Optional[str] = "STANDARD"
    event_title: Optional[str] = None
    department: Optional[str] = None
    event_time: Optional[str] = None
    packaging_type: Optional[str] = None
    special_instructions: Optional[str] = None


class OrderItemResponse(BaseModel):
    id: int
    item_id: int
    quantity: int
    price_at_time: float
    item: Optional[ItemResponse] = None

    class Config:
        from_attributes = True


class OrderResponse(BaseModel):
    id: int
    user_id: int
    total_amount: float
    payment_method: PaymentMethod
    status: OrderStatus
    otp: str
    order_type: Optional[str] = "STANDARD"
    event_title: Optional[str] = None
    department: Optional[str] = None
    event_time: Optional[str] = None
    packaging_type: Optional[str] = None
    special_instructions: Optional[str] = None
    created_at: datetime
    items: List[OrderItemResponse] = []
    user: Optional[UserResponse] = None

    class Config:
        from_attributes = True


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class VerifyOtpRequest(BaseModel):
    otp: str = Field(..., min_length=4, max_length=4, description="4-digit OTP")


class VerifyOtpResponse(BaseModel):
    valid: bool
    message: str
    order: Optional[OrderResponse] = None
    collect_cash: bool = False
    cash_amount: Optional[float] = None
