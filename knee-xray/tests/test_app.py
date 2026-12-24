import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from knee_xray.app import app
from knee_xray.images import MAX_BYTES

client = TestClient(app)


def test_page_and_its_files_are_served_with_safe_headers():
    page = client.get("/")
    assert "not for medical use" in page.text
    assert "default-src 'self'" in page.headers["content-security-policy"]
    for name in ("brand.css", "brand.js", "xray.css", "xray.js", "knee.css", "knee.js", "art.svg", "logo.svg"):
        assert client.get(f"/{name}").status_code == 200


def test_reading_a_drawing():
    drawing = client.get("/api/drawings", params={"count": 3}).json()[2]
    picture = client.get(f"/api/drawings/{drawing['number']}.png")
    assert picture.headers["content-type"] == "image/png"
    reading = client.post("/api/read", content=picture.content).json()
    assert reading["grade"] in range(5) and reading["familiar"]
    assert [model["name"] for model in reading["models"]] == ["EfficientNet-B0", "DenseNet-121"]
    assert np.shape(reading["heatmap"]) == (48, 48)


@pytest.mark.parametrize("body, status", [(b"", 422), (b"hello", 422), (b"x" * (MAX_BYTES + 1), 413)])
def test_bad_uploads_get_a_plain_message(body, status):
    reply = client.post("/api/read", content=body)
    assert reply.status_code == status
    assert reply.json()["detail"].endswith(".")


def test_an_unlike_picture_is_flagged():
    file = io.BytesIO()
    Image.effect_noise((300, 200), 90).save(file, "PNG")
    assert client.post("/api/read", content=file.getvalue()).json()["familiar"] is False


@pytest.mark.parametrize("query", ["start=-1", "count=0", "count=21", "start=abc"])
def test_drawing_numbers_are_checked(query):
    assert client.get(f"/api/drawings?{query}").status_code == 422
    assert client.get("/api/drawings/-5.png").status_code == 422


def test_metrics_say_what_they_were_measured_on():
    report = client.get("/api/metrics").json()
    assert report["trained_on"] == "drawings"
    assert np.sum(report["average"]["confusion_matrix"]) == report["pictures"]["test"]
