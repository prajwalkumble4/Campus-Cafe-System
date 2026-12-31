import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from .database import engine, Base, SessionLocal
from .models import *
from .seed import seed_database
from .routers import auth, items, orders, cafes


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: create tables and seed default accounts & cafe items
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield
    # Shutdown logic if any


app = FastAPI(
    title="Campus Cafe Pre-Ordering & Instant Pickup System",
    description="Backend API for Campus Cafe remote ordering, queue skipping, and OTP-based pickup.",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for local Vite dev server and tablet/mobile LAN access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API Routers
app.include_router(auth.router)
app.include_router(items.router)
app.include_router(orders.router)
app.include_router(cafes.router)


# Health check endpoint
@app.get("/health")
def health_check():
    return {"status": "ok"}


# Mount Frontend SPA Build (Unified Full-Stack Web App)
frontend_dist = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist")
)

if os.path.isdir(frontend_dist):
    assets_dir = os.path.join(frontend_dist, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str = ""):
        # Prevent intercepting API routes or Swagger docs
        if full_path.startswith(("auth", "items", "orders", "docs", "openapi.json", "redoc")):
            raise HTTPException(status_code=404, detail="Not Found")

        potential_file = os.path.join(frontend_dist, full_path)
        if full_path and os.path.isfile(potential_file):
            return FileResponse(potential_file)

        index_file = os.path.join(frontend_dist, "index.html")
        if os.path.isfile(index_file):
            return FileResponse(index_file)

        return {"error": "Frontend build index.html not found"}
else:
    @app.get("/")
    def root():
        return {
            "system": "Campus Cafe Pre-Ordering & Instant Pickup System",
            "status": "Online",
            "docs": "/docs"
        }
