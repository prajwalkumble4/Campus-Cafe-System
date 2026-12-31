import json
import sqlite3
import os
from pathlib import Path
from sqlalchemy.orm import Session
from .models import User, UserRole, Item
from .auth import hash_password

CURRENT_DIR = Path(__file__).resolve().parent
SEED_JSON = CURRENT_DIR.parent / "extracted_seed.json"

def migrate_columns(db: Session):
    """Ensure newly added columns exist in the SQLite database without crashing."""
    try:
        bind = db.get_bind()
        with bind.connect() as conn:
            user_cols = [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(users)").fetchall()]
            if "username" not in user_cols:
                conn.exec_driver_sql("ALTER TABLE users ADD COLUMN username VARCHAR(100)")
            if "phone" not in user_cols:
                conn.exec_driver_sql("ALTER TABLE users ADD COLUMN phone VARCHAR(50)")
            if "cafe_name" not in user_cols:
                conn.exec_driver_sql("ALTER TABLE users ADD COLUMN cafe_name VARCHAR(150)")
            if "owner_names" not in user_cols:
                conn.exec_driver_sql("ALTER TABLE users ADD COLUMN owner_names VARCHAR(200)")
            if "user_type" not in user_cols:
                conn.exec_driver_sql("ALTER TABLE users ADD COLUMN user_type VARCHAR(100)")
            if "avatar" not in user_cols:
                conn.exec_driver_sql("ALTER TABLE users ADD COLUMN avatar VARCHAR(500)")

            item_cols = [r[1] for r in conn.exec_driver_sql("PRAGMA table_info(items)").fetchall()]
            if "cafes" not in item_cols:
                conn.exec_driver_sql("ALTER TABLE items ADD COLUMN cafes VARCHAR(500)")
            if "is_freshly_prepared" not in item_cols:
                conn.exec_driver_sql("ALTER TABLE items ADD COLUMN is_freshly_prepared BOOLEAN DEFAULT 0")
            if "stock_quantity" not in item_cols:
                conn.exec_driver_sql("ALTER TABLE items ADD COLUMN stock_quantity INTEGER DEFAULT 50")
    except Exception as e:
        print(f"Migration notice: {e}")

def seed_database(db: Session):
    migrate_columns(db)

    # 1. Seed legacy fallback accounts
    if not db.query(User).filter(User.email == "admin@cafe.edu").first():
        db.add(User(
            name="Cafe Manager",
            username="cafe_manager",
            email="admin@cafe.edu",
            password_hash=hash_password("admin123"),
            role=UserRole.ADMIN,
            user_type="Dean Administration"
        ))

    # 2. Seed legitimate accounts from seed JSON
    if SEED_JSON.exists():
        with open(SEED_JSON, "r", encoding="utf-8") as f:
            seed_data = json.load(f)

        for u in seed_data.get("users", []):
            existing = db.query(User).filter(User.email == u["email"]).first()
            role_enum = UserRole[u["role"]] if u["role"] in UserRole.__members__ else UserRole.USER
            if not existing:
                db.add(User(
                    name=u["name"],
                    username=u.get("username"),
                    email=u["email"],
                    phone=u.get("phone"),
                    password_hash=hash_password(u["password"]),
                    role=role_enum,
                    cafe_name=u.get("cafeName"),
                    owner_names=u.get("ownerNames"),
                    user_type=u.get("userType"),
                    avatar=u.get("avatar")
                ))
            else:
                existing.username = u.get("username")
                existing.role = role_enum
                existing.cafe_name = u.get("cafeName") or existing.cafe_name
                existing.user_type = u.get("userType") or existing.user_type

        db.commit()

        db.commit()
    else:
        db.commit()
