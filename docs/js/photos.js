// Shrinks photos before upload. Drawing onto a canvas applies the photo's
// rotation and leaves behind all hidden details, such as where it was taken.

const MAX_SIDE = 2048;
const THUMB_SIDE = 400;
const KEEPABLE = ['image/jpeg', 'image/png', 'image/webp'];
// Markers of hidden details (EXIF, XMP, Photoshop, PNG text) in image files.
const HIDDEN_DETAILS = ['Exif', 'EXIF', 'eXIf', 'XMP ', 'ns.adobe.com', 'Photoshop', 'tEXt', 'iTXt', 'zTXt'];

async function resize(image, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', quality); });
  if (!blob) throw new Error('This photo is too large for the browser to process.');
  return { blob, w: canvas.width, h: canvas.height };
}

async function hasHiddenDetails(file) {
  const text = new TextDecoder('latin1').decode(await file.arrayBuffer());
  return HIDDEN_DETAILS.some((marker) => text.includes(marker));
}

// Files from a zip don't say what they are, and the old app's labels can be wrong.
export async function withImageType(blob) {
  const start = new TextDecoder('latin1').decode(await blob.slice(0, 12).arrayBuffer());
  const type = start.startsWith('\u00ff\u00d8') ? 'image/jpeg' : start.startsWith('\u0089PNG') ? 'image/png'
    : start.startsWith('RIFF') && start.endsWith('WEBP') ? 'image/webp' : '';
  return blob.slice(0, blob.size, type);
}

async function openImage(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`"${file.name}" can't be opened as a photo in this browser.`);
  }
}

// For checking an old backup: does the photo open, and how small would it get?
export const photoTools = {
  async measure(blob) {
    const image = await openImage(blob);
    const size = { w: image.width, h: image.height };
    image.close();
    return size;
  },
  async shrink(blob) {
    const { blob: small, thumb } = await preparePhoto(await withImageType(blob));
    return { size: small.size, thumbSize: thumb.size };
  },
};

export async function preparePhoto(file) {
  const image = await openImage(file);
  try {
    const small = await resize(image, MAX_SIDE, 0.8);
    const { blob: thumb } = await resize(image, THUMB_SIDE, 0.75);
    // Keep the original only if shrinking didn't help and it carries nothing hidden.
    const keepOriginal = file.size <= small.blob.size && KEEPABLE.includes(file.type)
      && small.w === image.width && !(await hasHiddenDetails(file));
    return { ...small, blob: keepOriginal ? file : small.blob, thumb };
  } finally {
    image.close();
  }
}
