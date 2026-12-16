from fastapi import FastAPI

app = FastAPI(title="App Web")


@app.get("/api/health")
def health():
    return {"status": "ok"}
