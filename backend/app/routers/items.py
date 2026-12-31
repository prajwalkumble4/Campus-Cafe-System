import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Item, OrderItem
from ..schemas import ItemResponse, ItemCreate, ItemUpdate
from ..auth import get_admin_user

router = APIRouter(prefix="/items", tags=["Items"])


@router.get("/", response_model=List[ItemResponse])
def get_items(
    available_only: bool = Query(True, description="Filter only available items for students"),
    category: Optional[str] = Query(None, description="Optional category filter"),
    cafe: Optional[str] = Query(None, description="Optional cafe filter"),
    db: Session = Depends(get_db)
):
    query = db.query(Item)
    if available_only:
        query = query.filter(Item.is_available == True)
    if category and category != "All":
        query = query.filter(Item.category.ilike(category))
    items = query.all()

    if cafe and cafe != "All":
        filtered = []
        for it in items:
            cafe_list = []
            if it.cafes:
                try:
                    cafe_list = json.loads(it.cafes) if isinstance(it.cafes, str) else it.cafes
                except Exception:
                    cafe_list = [c.strip() for c in it.cafes.split(",") if c.strip()]
            else:
                cafe_list = []
            if cafe in cafe_list:
                filtered.append(it)
        return filtered

    return items


@router.get("/all", response_model=List[ItemResponse])
def get_all_items_admin(
    db: Session = Depends(get_db),
    admin_user=Depends(get_admin_user)
):
    """Admin endpoint to see all items including unavailable ones"""
    return db.query(Item).all()


@router.post("/", response_model=ItemResponse, status_code=status.HTTP_201_CREATED)
def create_item(
    item_in: ItemCreate,
    db: Session = Depends(get_db),
    admin_user=Depends(get_admin_user)
):
    item = Item(
        name=item_in.name.strip(),
        price=float(item_in.price),
        image_url=item_in.image_url,
        category=item_in.category.strip(),
        is_available=item_in.is_available,
        is_freshly_prepared=item_in.is_freshly_prepared,
        stock_quantity=item_in.stock_quantity
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.put("/{item_id}/toggle-availability", response_model=ItemResponse)
def toggle_item_availability(
    item_id: int,
    db: Session = Depends(get_db),
    admin_user=Depends(get_admin_user)
):
    item = db.query(Item).filter(Item.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    item.is_available = not item.is_available
    db.commit()
    db.refresh(item)
    return item


@router.post("/{item_id}/restock", response_model=ItemResponse)
def restock_item(
    item_id: int,
    quantity: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    admin_user=Depends(get_admin_user)
):
    item = db.query(Item).filter(Item.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    item.stock_quantity = (item.stock_quantity or 0) + quantity
    if item.stock_quantity > 0:
        item.is_available = True
    db.commit()
    db.refresh(item)
    return item


@router.put("/{item_id}", response_model=ItemResponse)
def update_item(
    item_id: int,
    item_in: ItemUpdate,
    db: Session = Depends(get_db),
    admin_user=Depends(get_admin_user)
):
    item = db.query(Item).filter(Item.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    if item_in.name is not None:
        item.name = item_in.name.strip()
    if item_in.price is not None:
        item.price = float(item_in.price)
    if item_in.image_url is not None:
        item.image_url = item_in.image_url
    if item_in.category is not None:
        item.category = item_in.category.strip()
    if item_in.is_available is not None:
        item.is_available = item_in.is_available
    if item_in.is_freshly_prepared is not None:
        item.is_freshly_prepared = item_in.is_freshly_prepared
    if item_in.stock_quantity is not None:
        item.stock_quantity = item_in.stock_quantity
        if item.stock_quantity > 0:
            item.is_available = True

    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}")
def delete_item(
    item_id: int,
    db: Session = Depends(get_db),
    admin_user=Depends(get_admin_user)
):
    item = db.query(Item).filter(Item.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    # Check if item is linked to past orders
    has_orders = db.query(OrderItem).filter(OrderItem.item_id == item_id).first()
    if has_orders:
        item.is_available = False
        db.commit()
        return {
            "message": f"'{item.name}' is recorded in existing orders and was safely marked unavailable.",
            "archived": True,
            "id": item_id
        }

    db.delete(item)
    db.commit()
    return {
        "message": f"'{item.name}' was permanently deleted.",
        "archived": False,
        "id": item_id
    }

