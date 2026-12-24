from fastapi import FastAPI

app = FastAPI()


@app.get("/")
def index():
    return {"message": "hello"}


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/claude")
def claude():
    return {"message": "Built in Claude"}
