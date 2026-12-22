/* EdgeTable image helpers (browser only): custom map images and token portraits. © 2026 Superdooperman
 * Everything happens in the browser: decode, resize on a canvas, re-encode as WebP (JPEG fallback),
 * stepping quality down until the file is reasonably small. Nothing is uploaded anywhere. */

export const MAP_IMAGE_MAX_SIDE = 1280;
export const MAP_IMAGE_TARGET_BYTES = 300 * 1024;
export const PORTRAIT_SIZE = 96;
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export const dataUrlBytes = (url) => { const i = url.indexOf(','); const b64 = i >= 0 ? url.length - i - 1 : url.length; return Math.floor(b64 * 3 / 4); };

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode that image'));
    img.src = src;
  });
}

async function decode(file) {
  if (!file || (file.type && !ACCEPTED_IMAGE_TYPES.includes(file.type))) throw new Error('Use a PNG, JPG or WebP image');
  const url = URL.createObjectURL(file);
  try { return await loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

function encode(canvas, quality) {
  let url = canvas.toDataURL('image/webp', quality);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality);
  return url;
}

/** Resize to <= maxSide on the long side, encode WebP/JPEG with quality stepped down to fit targetBytes. */
export async function processMapImage(file, { maxSide = MAP_IMAGE_MAX_SIDE, targetBytes = MAP_IMAGE_TARGET_BYTES } = {}) {
  const img = await decode(file);
  let scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  let best = null;
  for (let pass = 0; pass < 4; pass++) {
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    for (let q = 0.86; q >= 0.4; q -= 0.08) {
      const url = encode(c, q);
      const bytes = dataUrlBytes(url);
      best = { dataUrl: url, w, h, bytes, quality: Math.round(q * 100) / 100, mime: url.slice(5, url.indexOf(';')) };
      if (bytes <= targetBytes) return best;
    }
    scale *= 0.75; // still too big at low quality: shrink and retry
  }
  return best;
}

/** Center-crop to a square and resize to PORTRAIT_SIZE: a few KB, so it syncs fast. */
export async function processPortrait(file, size = PORTRAIT_SIZE) {
  const img = await decode(file);
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
  let url = encode(c, 0.82);
  if (url.length > 22000) url = encode(c, 0.6);
  return url;
}
