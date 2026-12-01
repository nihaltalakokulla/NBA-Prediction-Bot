"""Courtside Lab API and production static frontend host."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.api.routes import router
from backend.config import FRONTEND_DIST
from backend.database.sync import bootstrap_database

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    seed_history = os.environ.get("NBA_SEED_HISTORY", "1") != "0"
    try:
        bootstrap_database(seed_history=seed_history)
    except Exception:
        log.exception("Database bootstrap failed; API will start with existing data")
    yield


def create_app(*, bootstrap: bool = True) -> FastAPI:
    lifespan_context = lifespan if bootstrap else None
    app = FastAPI(
        title="Courtside Lab API",
        description="NBA matchup predictions from a calibrated, chronologically validated model.",
        version="1.0.0",
        docs_url="/api/docs",
        redoc_url="/api/redoc",
        openapi_url="/api/openapi.json",
        lifespan=lifespan_context,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173", "http://127.0.0.1:5173",
            "http://localhost:4173", "http://127.0.0.1:4173",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)

    if FRONTEND_DIST.exists():
        assets = FRONTEND_DIST / "assets"
        if assets.exists():
            app.mount("/assets", StaticFiles(directory=assets), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith(("api/", "docs", "redoc")):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (FRONTEND_DIST / full_path).resolve()
            if full_path and candidate.is_file() and FRONTEND_DIST.resolve() in candidate.parents:
                return FileResponse(candidate)
            index = FRONTEND_DIST / "index.html"
            if index.exists():
                return FileResponse(index)
            raise HTTPException(status_code=404, detail="Frontend build not found")
    else:
        @app.get("/", include_in_schema=False)
        def api_root() -> JSONResponse:
            return JSONResponse({
                "name": "Courtside Lab API",
                "docs": "/api/docs",
                "frontend": "Run `npm run dev` in frontend/ or build it with `npm run build`.",
            })

    return app


app = create_app()
