"""Turns untrusted bytes into a small greyscale array. Training and the web app share this code."""
import io

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_BYTES = 8 * 1024 * 1024
MAX_PIXELS = 25_000_000
MIN_SIDE = 64
FORMATS = ("PNG", "JPEG", "WEBP")
TOO_MANY_PIXELS = "That picture has too many pixels. The limit is 25 million."


class BadImage(ValueError):
    """The message is written for the person who chose the picture."""


def read_image(data: bytes) -> Image.Image:
    """Decode a picture to 8 bit grey, or raise BadImage."""
    if not data:
        raise BadImage("That file is empty.")
    if len(data) > MAX_BYTES:
        raise BadImage("That file is over 8 MB. Try a smaller copy.")
    try:
        with Image.open(io.BytesIO(data), formats=FORMATS) as image:
            # Only the header has been read so far. Check the size before unpacking the pixels,
            # because a tiny file can unpack to gigabytes.
            width, height = image.size
            if width * height > MAX_PIXELS:
                raise BadImage(TOO_MANY_PIXELS)
            if min(width, height) < MIN_SIDE:
                raise BadImage("That picture is too small. It needs at least 64 pixels on each side.")
            return _to_grey(ImageOps.exif_transpose(image))
    except BadImage:
        raise
    except Image.DecompressionBombError:
        raise BadImage(TOO_MANY_PIXELS) from None
    except UnidentifiedImageError:
        raise BadImage("That is not a PNG, JPEG or WebP picture.") from None
    except (OSError, ValueError, SyntaxError):
        raise BadImage("That picture is damaged and could not be read.") from None


def _to_grey(image):
    if image.mode.startswith("I"):  # 16 bit scans, which a plain convert would clip to white
        values = np.asarray(image, np.float32)
        values = (values - values.min()) / max(float(np.ptp(values)), 1.0)
        return Image.fromarray((values * 255).astype(np.uint8))
    return image.convert("L")


def to_square(image: Image.Image, size: int) -> np.ndarray:
    """Fit the whole picture in a black square, so nothing is cropped or stretched."""
    fitted = ImageOps.pad(image, (size, size), Image.Resampling.BILINEAR, color=0)
    return np.array(fitted, np.uint8)
