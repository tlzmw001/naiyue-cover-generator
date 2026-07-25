import sharp from "sharp";
import { normalizedBox } from "./layout.mjs";

function overlaySvg(width, height, safe, color) {
  const right = safe.x + safe.width;
  const bottom = safe.y + safe.height;
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <path d="M0 0H${width}V${height}H0z M${safe.x} ${safe.y}V${bottom}H${right}V${safe.y}z" fill="#1D1A17" fill-opacity="0.40" fill-rule="evenodd"/>
    <rect x="${safe.x}" y="${safe.y}" width="${safe.width}" height="${safe.height}" fill="none" stroke="${color}" stroke-width="4" stroke-dasharray="14 10"/>
  </svg>`);
}

export async function createPreviews(buffer, output, preset, profile) {
  const crop = normalizedBox(preset.preview_crop, output.width, output.height);
  const safe = normalizedBox(preset.safe_area, output.width, output.height);
  const cropBuffer = await sharp(buffer).extract({
    left: crop.x,
    top: crop.y,
    width: crop.width,
    height: crop.height
  }).png({ compressionLevel: 9 }).toBuffer();
  const safeBuffer = await sharp(buffer).composite([
    { input: overlaySvg(output.width, output.height, safe, profile.colors.coral), left: 0, top: 0 }
  ]).png({ compressionLevel: 9 }).toBuffer();
  return { cropBuffer, safeBuffer, cropBox: crop, safeBox: safe };
}
