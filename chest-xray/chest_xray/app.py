"""The web app: a static page and a small JSON API. Uploads stay in memory and are never saved."""
import io
import json
from functools import lru_cache
from pathlib import Path
from threading import Lock
from typing import Annotated

from fastapi import FastAPI, HTTPException, Path as InPath, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.staticfiles import StaticFiles

from .images import MAX_BYTES, BadImage, read_image
from .phantoms import CLASSES, phantom
from .predict import ChestReader

HERE = Path(__file__).resolve().parent.parent
LAST_DRAWING = 999_999
HEADERS = {
    "Content-Security-Policy": "default-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; "
    "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}

app = FastAPI(title="Chest X-ray", docs_url=None, redoc_url=None)
reader = ChestReader(HERE / "models")
one_at_a_time = Lock()  # a reading already uses every core, so two at once would only slow both down


@app.middleware("http")
async def add_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.update(HEADERS)
    response.headers.setdefault("Cache-Control", "no-cache")  # ask again, but reuse the copy if nothing changed
    return response


@app.get("/api/metrics")
def metrics() -> dict:
    return json.loads((HERE / "models" / "metrics.json").read_text())


@app.get("/api/drawings")
def drawings(
    start: Annotated[int, Query(ge=0, le=LAST_DRAWING)] = 0,
    count: Annotated[int, Query(ge=1, le=20)] = 10,
) -> list[dict]:
    """Drawings by number. These come from a random stream that training never used."""
    return [{"number": number, "drawn_as": CLASSES[_drawing(number)[1]]} for number in range(start, start + count)]


@app.get("/api/drawings/{number}.png")
def drawing(number: Annotated[int, InPath(ge=0, le=LAST_DRAWING + 20)]) -> Response:
    return Response(_drawing(number)[0], media_type="image/png", headers={"Cache-Control": "max-age=3600"})


@app.post("/api/read")
async def read(request: Request) -> dict:
    """The picture is the raw request body. A form upload would be spooled to a temporary file."""
    data = await _body(request)
    try:
        return await run_in_threadpool(_read, data)
    except BadImage as problem:
        raise HTTPException(422, str(problem)) from None


async def _body(request: Request) -> bytes:
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "That file is over 8 MB. Try a smaller copy.")
    return bytes(data)


def _read(data: bytes) -> dict:
    image = read_image(data)
    with one_at_a_time:
        return reader.read(image)


@lru_cache(maxsize=128)
def _drawing(number: int) -> tuple[bytes, int]:
    image, label = phantom("app", number)
    file = io.BytesIO()
    image.save(file, "PNG")
    return file.getvalue(), label


app.mount("/", StaticFiles(directory=HERE / "static", html=True))
