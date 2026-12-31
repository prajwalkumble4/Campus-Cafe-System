import enum
from datetime import datetime, timezone
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Enum as SqlEnum
)
from sqlalchemy.orm import relationship
from .database import Base


class UserRole(str, enum.Enum):
    STUDENT = "STUDENT"
    USER = "USER"
    ADMIN = "ADMIN"
    OWNER = "OWNER"


class PaymentMethod(str, enum.Enum):
    CASH = "CASH"
    UPI = "UPI"


class OrderStatus(str, enum.Enum):
    PENDING_PAYMENT = "PENDING_PAYMENT"
    PREPARING = "PREPARING"
    READY_FOR_PICKUP = "READY_FOR_PICKUP"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    username = Column(String(100), unique=True, index=True, nullable=True)
    email = Column(String(150), unique=True, index=True, nullable=False)
    phone = Column(String(50), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(SqlEnum(UserRole), default=UserRole.STUDENT, nullable=False)
    cafe_name = Column(String(150), nullable=True)
    owner_names = Column(String(200), nullable=True)
    user_type = Column(String(100), nullable=True)
    avatar = Column(String(500), nullable=True)

    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")


class Item(Base):
    __tablename__ = "items"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    price = Column(Float, nullable=False)
    image_url = Column(String(500), nullable=True)
    category = Column(String(100), nullable=False, default="Snacks")
    is_available = Column(Boolean, default=True, nullable=False)
    is_freshly_prepared = Column(Boolean, default=False, nullable=False)
    stock_quantity = Column(Integer, default=50, nullable=False)
    cafes = Column(String(500), nullable=True)

    order_items = relationship("OrderItem", back_populates="item")


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    total_amount = Column(Float, nullable=False)
    payment_method = Column(SqlEnum(PaymentMethod), nullable=False, default=PaymentMethod.CASH)
    status = Column(SqlEnum(OrderStatus), nullable=False, default=OrderStatus.PREPARING)
    otp = Column(String(4), nullable=False, index=True)
    order_type = Column(String(50), default="STANDARD", nullable=False)
    event_title = Column(String(200), nullable=True)
    department = Column(String(100), nullable=True)
    event_time = Column(String(50), nullable=True)
    packaging_type = Column(String(100), nullable=True)
    special_instructions = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    user = relationship("User", back_populates="orders")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    item_id = Column(Integer, ForeignKey("items.id"), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)
    price_at_time = Column(Float, nullable=False)

    order = relationship("Order", back_populates="items")
    item = relationship("Item", back_populates="order_items")
