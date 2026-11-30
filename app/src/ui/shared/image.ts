// Browser image helpers: downscale to <= 1024 px long side, mask header regions, JPEG out.

/** Rectangle in relative coordinates (0..1) of the image. */
export interface RelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PreparedImage {
  base64: string; // JPEG, no data: prefix
  dataUrl: string;
  width: number;
  height: number;
}

export async function prepareImage(
  source: Blob,
  opts: { maxSide?: number; masks?: RelRect[]; quality?: number } = {},
): Promise<PreparedImage> {
  const maxSide = opts.maxSide ?? 1024;
  const bmp = await createImageBitmap(source);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  for (const m of opts.masks ?? []) {
    ctx.fillStyle = '#000';
    ctx.fillRect(m.x * width, m.y * height, m.w * width, m.h * height);
  }
  const dataUrl = canvas.toDataURL('image/jpeg', opts.quality ?? 0.85);
  return { base64: dataUrl.slice(dataUrl.indexOf(',') + 1), dataUrl, width, height };
}
