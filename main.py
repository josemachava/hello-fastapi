from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app import accounts, api, pages

app = FastAPI(title="Hello API")
app.mount("/static", StaticFiles(directory=pages.BASE / "static"), name="static")
app.include_router(api.router)
app.include_router(accounts.router)
app.include_router(pages.router)


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/claude")
def claude():
    return {"message": "Built in Claude"}
