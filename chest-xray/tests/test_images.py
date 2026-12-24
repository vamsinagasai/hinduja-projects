import io
import struct
import zlib

import numpy as np
import pytest
from PIL import Image

from chest_xray import images
from chest_xray.images import BadImage, read_image, to_square


def encode(image, kind="PNG", **options):
    file = io.BytesIO()
    image.save(file, kind, **options)
    return file.getvalue()


def png_claiming(width, height):
    """A tiny file whose header promises a huge picture."""
    def chunk(name, body):
        return struct.pack(">I", len(body)) + name + body + struct.pack(">I", zlib.crc32(name + body))
    header = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(b"\0")) + chunk(b"IEND", b"")


@pytest.mark.parametrize("kind", ["PNG", "JPEG", "WEBP"])
def test_reads_the_formats_we_promise_as_grey(kind):
    image = read_image(encode(Image.new("RGB", (120, 90), (200, 200, 200)), kind))
    assert image.mode == "L" and image.size == (120, 90)


@pytest.mark.parametrize("data, reason", [
    (b"", "empty"),
    (b"%PDF-1.7 not a picture", "not a PNG"),
    (b"<svg xmlns='http://www.w3.org/2000/svg'/>", "not a PNG"),
    (encode(Image.new("L", (100, 100)), "GIF"), "not a PNG"),
    (encode(Image.new("L", (30, 200))), "too small"),
    (png_claiming(5001, 5000), "too many pixels"),
    (png_claiming(60000, 60000), "too many pixels"),
])
def test_refuses_what_it_should(data, reason):
    with pytest.raises(BadImage, match=reason):
        read_image(data)


def test_refuses_a_file_cut_short():
    whole = encode(Image.fromarray(np.random.default_rng(0).integers(0, 255, (200, 200), np.uint8)))
    with pytest.raises(BadImage, match="damaged"):
        read_image(whole[: len(whole) // 2])


def test_refuses_too_many_bytes(monkeypatch):
    monkeypatch.setattr(images, "MAX_BYTES", 10)
    with pytest.raises(BadImage, match="8 MB"):
        read_image(b"x" * 11)


def test_a_16_bit_scan_keeps_its_shades():
    ramp = np.tile(np.linspace(1000, 40000, 100).astype(np.uint16), (100, 1))
    grey = np.asarray(read_image(encode(Image.fromarray(ramp))))
    assert grey[0, 0] == 0 and grey[0, -1] == 255 and 100 < grey[0, 50] < 155


def test_square_fits_the_whole_picture():
    square = to_square(Image.new("L", (200, 100), 255), 64)
    assert square.shape == (64, 64)
    assert square[0].max() == 0 and square[32].min() == 255
