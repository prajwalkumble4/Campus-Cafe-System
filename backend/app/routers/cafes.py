from typing import List, Optional
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

router = APIRouter(tags=["Cafes & Settings"])

DEFAULT_CAFES: List[dict] = []

current_cafe_name = {"name": "Campus Cafe"}


class CafeNameUpdate(BaseModel):
    name: str


@router.get("/cafes/")
def get_cafes():
    return DEFAULT_CAFES


@router.post("/cafes/")
def create_cafe(cafe_data: dict):
    new_cafe = {
        "id": len(DEFAULT_CAFES) + 1,
        "name": cafe_data.get("name", "New Campus Outlet"),
        "ownerName": cafe_data.get("ownerName", "Cafe Owner"),
        "location": cafe_data.get("location", "Campus Grounds"),
        "timing": cafe_data.get("timing", "9:00 AM – 8:00 PM"),
        "tagline": cafe_data.get("tagline", "Fresh Campus Dining"),
        "rating": 4.8,
        "image": cafe_data.get("image", "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"),
        "badge": "Outlet",
        "itemCount": 28,
    }
    DEFAULT_CAFES.append(new_cafe)
    return new_cafe


@router.get("/settings/cafe-name")
def get_cafe_name():
    return current_cafe_name


@router.put("/settings/cafe-name")
def update_cafe_name(data: CafeNameUpdate):
    current_cafe_name["name"] = data.name.strip()
    return current_cafe_name

