import os, threading
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from pipeline import Job, run

TOKEN = os.environ.get("WORKER_TOKEN", "")
app = FastAPI(title="Voxa dubbing worker")
jobs: dict[str, Job] = {}
gate = threading.Semaphore(int(os.environ.get("MAX_PARALLEL_JOBS", "1")))  # one GPU job at a time by default


def auth(tok: str | None):
    if TOKEN and tok != TOKEN:
        raise HTTPException(401, "bad token")


class NewJob(BaseModel):
    job_id: str
    url: str
    source_lang: str = "auto"
    target_lang: str
    voice_gender: str = "male"


@app.get("/health")
def health():
    return {"ok": True, "jobs": len(jobs)}


@app.post("/jobs")
def create(body: NewJob, x_worker_token: str | None = Header(default=None)):
    auth(x_worker_token)
    job = Job(body.job_id, body.url, body.source_lang, body.target_lang, body.voice_gender)
    jobs[job.job_id] = job

    def work():
        with gate:
            run(job)
    threading.Thread(target=work, daemon=True).start()
    return {"ok": True}


@app.get("/jobs/{job_id}")
def status(job_id: str, x_worker_token: str | None = Header(default=None)):
    auth(x_worker_token)
    j = jobs.get(job_id)
    if not j:
        raise HTTPException(404, "unknown job")
    return {"status": j.status, "stage": j.stage, "progress": j.progress, "message": j.message,
            "detected_lang": j.detected_lang, "title": j.title, "speakers": j.speakers}


@app.get("/jobs/{job_id}/download")
def download(job_id: str, x_worker_token: str | None = Header(default=None)):
    auth(x_worker_token)
    j = jobs.get(job_id)
    if not j or not j.output or not os.path.exists(j.output):
        raise HTTPException(404, "not ready")
    return FileResponse(j.output, media_type="video/mp4", filename="dubbed.mp4")
