// The picture steps from images.py and familiar.py. The resizing follows Pillow, which the
// networks were trained with. A canvas would smooth differently and shift the answers a little.

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS = 25_000_000;
const MIN_SIDE = 64;

export class BadImage extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

/** Decodes a picture to 8 bit grey. */
export async function readImage(blob) {
  if (!blob?.size) throw new BadImage('That file is empty.');
  if (blob.size > MAX_BYTES) throw new BadImage('That file is over 8 MB. Try a smaller copy.', 413);
  const start = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const type = typeOf(start);
  if (!type) throw new BadImage('That is not a PNG, JPEG or WebP picture.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([blob], { type }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch {
    throw new BadImage('That picture is damaged and could not be read.');
  }
  const { width, height } = bitmap;
  if (width * height > MAX_PIXELS) throw new BadImage('That picture has too many pixels. The limit is 25 million.');
  if (Math.min(width, height) < MIN_SIDE) {
    throw new BadImage('That picture is too small. It needs at least 64 pixels on each side.');
  }
  const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = context.getImageData(0, 0, width, height);
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i += 1) {
    grey[i] = (data[i * 4] * 19595 + data[i * 4 + 1] * 38470 + data[i * 4 + 2] * 7471 + 0x8000) >> 16;
  }
  return { grey, width, height };
}

function typeOf(bytes) {
  const text = String.fromCharCode(...bytes);
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (text.startsWith('RIFF') && text.endsWith('WEBP')) return 'image/webp';
  return '';
}

/** Fits the whole picture in a black square, so nothing is cropped or stretched. */
export function toSquare({ grey, width, height }, size) {
  const wide = width >= height;
  const w = wide ? size : Math.round((width / height) * size);
  const h = wide ? Math.round((height / width) * size) : size;
  const small = resize(grey, width, height, w, h, triangle, 1);
  const square = new Uint8Array(size * size);
  const left = Math.round((size - w) / 2);
  const top = Math.round((size - h) / 2);
  for (let y = 0; y < h; y += 1) square.set(small.subarray(y * w, (y + 1) * w), (top + y) * size + left);
  return square;
}

const triangle = (x) => Math.max(0, 1 - Math.abs(x));
const box = (x) => (x > -0.5 && x <= 0.5 ? 1 : 0);

function resize(pixels, width, height, newWidth, newHeight, filter, reach) {
  const across = weights(width, newWidth, filter, reach);
  const rows = new Uint8ClampedArray(newWidth * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < newWidth; x += 1) {
      const { first, share } = across[x];
      let sum = 0;
      for (let i = 0; i < share.length; i += 1) sum += pixels[y * width + first + i] * share[i];
      rows[y * newWidth + x] = Math.floor(sum + 0.5);
    }
  }
  const down = weights(height, newHeight, filter, reach);
  const result = new Uint8ClampedArray(newWidth * newHeight);
  for (let y = 0; y < newHeight; y += 1) {
    const { first, share } = down[y];
    for (let x = 0; x < newWidth; x += 1) {
      let sum = 0;
      for (let i = 0; i < share.length; i += 1) sum += rows[(first + i) * newWidth + x] * share[i];
      result[y * newWidth + x] = Math.floor(sum + 0.5);
    }
  }
  return result;
}

/** Which old pixels each new pixel is made from, and how much of each. */
function weights(from, to, filter, reach) {
  const scale = from / to;
  const spread = Math.max(1, scale);
  return Array.from({ length: to }, (_, index) => {
    const centre = (index + 0.5) * scale;
    const first = Math.max(0, Math.trunc(centre - reach * spread + 0.5));
    const end = Math.min(from, Math.trunc(centre + reach * spread + 0.5));
    const share = Array.from({ length: end - first }, (__, i) => filter((first + i + 0.5 - centre) / spread));
    const total = share.reduce((sum, value) => sum + value, 0);
    return { first, share: share.map((value) => value / total) };
  });
}

const SIDE = 24;

/** How badly the picture can be rebuilt from the patterns in the training drawings. */
export function familiar(square, size, numbers) {
  const small = Float64Array.from(resize(square, size, size, SIDE, SIDE, box, 0.5));
  const count = small.length;
  const mean = small.reduce((sum, value) => sum + value, 0) / count;
  const spread = Math.sqrt(small.reduce((sum, value) => sum + (value - mean) ** 2, 0) / count);
  const left = small.map((value, i) => (value - mean) / Math.max(spread, 1) - numbers[i]);
  const rebuilt = new Float64Array(count);
  for (let start = count; start < numbers.length; start += count) {
    let amount = 0;
    for (let i = 0; i < count; i += 1) amount += numbers[start + i] * left[i];
    for (let i = 0; i < count; i += 1) rebuilt[i] += numbers[start + i] * amount;
  }
  return left.reduce((sum, value, i) => sum + (value - rebuilt[i]) ** 2, 0) / count;
}
