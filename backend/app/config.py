import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DB_FILE = BASE_DIR / "campus_cafe.db"

SECRET_KEY = os.getenv("SECRET_KEY", "campus_cafe_super_secret_jwt_key_2026_xyz")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days for campus ease of use

# Python's built-in SQLite database (stored locally, no external database server required)
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DB_FILE.as_posix()}")

