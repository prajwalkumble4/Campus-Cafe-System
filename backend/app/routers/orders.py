import secrets
from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from ..database import get_db
from ..models import Order, OrderItem, Item, User, OrderStatus, PaymentMethod, UserRole
from ..schemas import (
    OrderCreate, OrderResponse, OrderStatusUpdate,
    VerifyOtpRequest, VerifyOtpResponse
)
from ..auth import get_current_user, get_admin_user

router = APIRouter(prefix="/orders", tags=["Orders"])


def generate_otp() -> str:
    """Generate a secure 4-digit numeric OTP (e.g., '0492')"""
    return f"{secrets.randbelow(10000):04d}"


@router.post("/", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
def create_order(
    order_in: OrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    STRICT SERVER-SIDE MATH:
    Frontend ONLY provides item_id and quantity.
    Backend queries the database for active prices and computes the exact total.
    """
    if not order_in.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Order must contain at least one item"
        )

    # Collect item IDs and query DB
    item_ids = [item.item_id for item in order_in.items]
    db_items = db.query(Item).filter(Item.id.in_(item_ids)).all()
    items_by_id = {item.id: item for item in db_items}

    # Verify all items exist and are currently available
    calculated_total = 0.0
    order_items_to_create = []

    for item_input in order_in.items:
        db_item = items_by_id.get(item_input.item_id)
        if not db_item:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Item with ID {item_input.item_id} does not exist"
            )
        if not db_item.is_available:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"'{db_item.name}' is currently sold out or unavailable"
            )
        if item_input.quantity <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid quantity {item_input.quantity} for item '{db_item.name}'"
            )

        line_total = db_item.price * item_input.quantity
        calculated_total += line_total

        # Decrement stock quantity
        db_item.stock_quantity = max(0, (db_item.stock_quantity or 0) - item_input.quantity)
        if db_item.stock_quantity <= 0:
            db_item.is_available = False

        order_items_to_create.append({
            "item_id": db_item.id,
            "quantity": item_input.quantity,
            "price_at_time": db_item.price
        })

    # Generate random 4-digit OTP
    otp_code = generate_otp()

    new_order = Order(
        user_id=current_user.id,
        total_amount=round(calculated_total, 2),
        payment_method=order_in.payment_method,
        status=OrderStatus.PREPARING,
        otp=otp_code,
        order_type=order_in.order_type or "STANDARD",
        event_title=order_in.event_title,
        department=order_in.department,
        event_time=order_in.event_time,
        packaging_type=order_in.packaging_type,
        special_instructions=order_in.special_instructions,
        created_at=datetime.now(timezone.utc)
    )
    db.add(new_order)
    db.flush()  # To obtain new_order.id

    for item_data in order_items_to_create:
        order_item = OrderItem(
            order_id=new_order.id,
            item_id=item_data["item_id"],
            quantity=item_data["quantity"],
            price_at_time=item_data["price_at_time"]
        )
        db.add(order_item)

    db.commit()

    # Re-fetch with eager loads for full response serialization
    created_order = db.query(Order).options(
        joinedload(Order.items).joinedload(OrderItem.item),
        joinedload(Order.user)
    ).filter(Order.id == new_order.id).first()

    return created_order


@router.get("/my-orders", response_model=List[OrderResponse])
def get_my_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Students fetch their order history and active orders"""
    orders = db.query(Order).options(
        joinedload(Order.items).joinedload(OrderItem.item),
        joinedload(Order.user)
    ).filter(
        Order.user_id == current_user.id
    ).order_by(Order.created_at.desc()).all()
    return orders


@router.get("/all", response_model=List[OrderResponse])
def get_all_orders_admin(
    db: Session = Depends(get_db),
    admin_user: User = Depends(get_admin_user)
):
    """Admin Kanban board fetching all orders (sorted descending by creation time)"""
    orders = db.query(Order).options(
        joinedload(Order.items).joinedload(OrderItem.item),
        joinedload(Order.user)
    ).order_by(Order.created_at.desc()).all()
    return orders


@router.get("/{order_id}", response_model=OrderResponse)
def get_order_by_id(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    order = db.query(Order).options(
        joinedload(Order.items).joinedload(OrderItem.item),
        joinedload(Order.user)
    ).filter(Order.id == order_id).first()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    # If student, ensure order belongs to them
    if current_user.role != UserRole.ADMIN and order.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this order")

    return order


@router.put("/{order_id}/status", response_model=OrderResponse)
def update_order_status(
    order_id: int,
    status_update: OrderStatusUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(get_admin_user)
):
    """Admin updates state e.g. PREPARING -> READY_FOR_PICKUP"""
    order = db.query(Order).options(
        joinedload(Order.items).joinedload(OrderItem.item),
        joinedload(Order.user)
    ).filter(Order.id == order_id).first()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order.status = status_update.status
    db.commit()
    db.refresh(order)
    return order


@router.post("/verify-otp", response_model=VerifyOtpResponse)
def verify_pickup_otp(
    verify_req: VerifyOtpRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(get_admin_user)
):
    """
    Admin verifies 4-digit OTP entered via Numpad modal.
    Matches strictly against orders in 'READY_FOR_PICKUP' state.
    """
    clean_otp = verify_req.otp.strip()
    
    # Check if there is an order with this OTP in READY_FOR_PICKUP status
    order = db.query(Order).options(
        joinedload(Order.items).joinedload(OrderItem.item),
        joinedload(Order.user)
    ).filter(
        Order.otp == clean_otp,
        Order.status == OrderStatus.READY_FOR_PICKUP
    ).first()

    if not order:
        # Check if the OTP exists in another state to provide helpful feedback
        other_order = db.query(Order).filter(Order.otp == clean_otp).first()
        if other_order:
            if other_order.status == OrderStatus.PREPARING:
                return VerifyOtpResponse(
                    valid=False,
                    message="Order is still PREPARING! It is not ready for pickup yet.",
                    order=None,
                    collect_cash=False
                )
            elif other_order.status == OrderStatus.COMPLETED:
                return VerifyOtpResponse(
                    valid=False,
                    message="This order has already been COMPLETED and picked up.",
                    order=None,
                    collect_cash=False
                )
            elif other_order.status == OrderStatus.CANCELLED:
                return VerifyOtpResponse(
                    valid=False,
                    message="This order was CANCELLED.",
                    order=None,
                    collect_cash=False
                )

        return VerifyOtpResponse(
            valid=False,
            message="Invalid OTP! No ready order found with this code.",
            order=None,
            collect_cash=False
        )

    is_cash = order.payment_method == PaymentMethod.CASH
    return VerifyOtpResponse(
        valid=True,
        message="OTP Verified! Order ready for handover.",
        order=order,
        collect_cash=is_cash,
        cash_amount=order.total_amount if is_cash else None
    )


@router.post("/{order_id}/complete-handover", response_model=OrderResponse)
def complete_order_handover(
    order_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(get_admin_user)
):
    """Admin confirms handover after OTP check and cash collection"""
    order = db.query(Order).options(
        joinedload(Order.items).joinedload(OrderItem.item),
        joinedload(Order.user)
    ).filter(Order.id == order_id).first()

    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order.status = OrderStatus.COMPLETED
    db.commit()
    db.refresh(order)
    return order
