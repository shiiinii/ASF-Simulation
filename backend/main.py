"""Start: python -m uvicorn backend.main:app --reload"""
from dataclasses import asdict
import os
from pathlib import Path
from uuid import uuid4
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from fastapi.middleware.cors import CORSMiddleware
from .model import Config, FarmModel, STEPS_PER_DAY, experiment

ROOT = Path(__file__).resolve().parent.parent
app = FastAPI(title="ASF Brick Farm · Research Prototype", version="0.1.0")
sessions = {}
cleared_record_ids = set()
cors_origins = [origin.strip() for origin in os.getenv(
    "ASF_CORS_ORIGINS",
    "http://127.0.0.1:8000,http://localhost:8000,http://127.0.0.1:8501,http://localhost:8501,http://127.0.0.1:3000,http://localhost:3000",
).split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=cors_origins, allow_methods=["*"], allow_headers=["*"])


def build_session_record(session_id, model):
    record = model.record()
    record["run_id"] = session_id
    return record


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    population: int = Field(120, ge=20, le=360)
    pens: int = Field(10, ge=2, le=18)
    initially_infectious: int = Field(2, ge=1, le=360)
    days: int = Field(60, ge=1, le=120)
    pathway: str = "direct"
    timing: str = "early"
    seed: int = 42
    latent_days: float = Field(3.0, ge=0, le=30)
    infectious_days: float = Field(6.0, ge=0, le=60)
    mortality: float = Field(.93, ge=0, le=1)
    direct_beta: float = Field(1.55, ge=0, le=20)
    indirect_beta: float = Field(1.55, ge=0, le=20)
    vector_beta: float = Field(1.65, ge=0, le=20)
    direct_effectiveness: float = Field(.78, ge=0, le=1)
    indirect_effectiveness: float = Field(.84, ge=0, le=1)
    vector_effectiveness: float = Field(.84, ge=0, le=1)

    def config(self):
        try:
            return Config(**self.model_dump()).validate()
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))


class ExperimentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    settings: Settings = Field(default_factory=Settings)
    repetitions: int = Field(30, ge=1, le=50)


@app.get("/api/health")
def health():
    return {"ok": True, "engine": "Python stochastic pig-level / four-hour steps", "version": "0.1.0"}


@app.get("/api/defaults")
def defaults():
    return asdict(Config())


@app.post("/api/session")
def create_session(settings: Settings):
    cfg = settings.config()
    session_id = uuid4().hex
    # Local prototype; sessions in memory. Capped to avoid unbounded memory.
    if len(sessions) >= 50:
        expired_id = next(iter(sessions))
        sessions.pop(expired_id)
        cleared_record_ids.discard(expired_id)
    sessions[session_id] = FarmModel(cfg)
    model = sessions[session_id]
    return {"session_id": session_id, "data": model.snapshot(), "record": build_session_record(session_id, model)}


@app.post("/api/session/{session_id}/step")
def step(session_id: str, steps: int = 1):
    model = sessions.get(session_id)
    if model is None: raise HTTPException(status_code=404, detail="Session not found; create a new session")
    if not 1 <= steps <= 6: raise HTTPException(status_code=422, detail="steps must be 1–6")
    model.advance(steps)
    record = None if session_id in cleared_record_ids else build_session_record(session_id, model)
    return {"session_id": session_id, "data": model.snapshot(), "record": record}


@app.post("/api/session/{session_id}/run")
def run_to_completion(session_id: str):
    model = sessions.get(session_id)
    if model is None: raise HTTPException(status_code=404, detail="Session not found; create a new session")
    model.advance(model.cfg.days * STEPS_PER_DAY - model.step_number)
    record = None if session_id in cleared_record_ids else build_session_record(session_id, model)
    return {"session_id": session_id, "data": model.snapshot(), "record": record}


@app.get("/api/session/{session_id}/record")
def get_session_record(session_id: str):
    model = sessions.get(session_id)
    if model is None: raise HTTPException(status_code=404, detail="Session not found")
    if session_id in cleared_record_ids:
        raise HTTPException(status_code=404, detail="This run record was cleared; the simulation session remains available")
    return {"session_id": session_id, "record": build_session_record(session_id, model)}


@app.get("/api/records")
def list_run_records():
    """List recorder entries without removing or mutating simulation sessions."""
    result = []
    for session_id, model in sessions.items():
        if session_id in cleared_record_ids:
            continue
        record = build_session_record(session_id, model)
        latest = record["history"][-1] if record["history"] else {}
        result.append({
            "run_id": session_id,
            "settings": record["settings"],
            "day": latest.get("day", 1),
            "hour": latest.get("hour", 0),
            "step": latest.get("step", 0),
            "finished": bool(model.snapshot().get("finished")),
        })
    return {"records": result}


@app.delete("/api/session/{session_id}/record")
def clear_run_record(session_id: str):
    """Hide a run from recorder history while retaining its simulation model."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    cleared_record_ids.add(session_id)
    return {"cleared": True, "run_id": session_id, "simulation_retained": True}


@app.delete("/api/records")
def clear_all_run_records():
    """Clear recorder entries while leaving every simulation session intact."""
    cleared_count = sum(session_id not in cleared_record_ids for session_id in sessions)
    cleared_record_ids.update(sessions)
    return {"cleared": cleared_count, "simulation_sessions_retained": len(sessions)}


@app.post("/api/experiment")
def run_experiment(request: ExperimentRequest):
    cfg = request.settings.config()
    return experiment(cfg, request.repetitions)


@app.get("/")
def index():
    return FileResponse(ROOT / "frontend" / "index.html")


app.mount("/assets", StaticFiles(directory=str(ROOT / "frontend")), name="assets")
