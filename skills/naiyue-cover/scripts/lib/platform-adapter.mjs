import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { backgroundSvg } from "./whiteboard-svg.mjs";
import { CoverError, sha256File } from "./spec-validator.mjs";
import { ratiosEqual, readApprovedReview } from "./v3-spec-validator.mjs";

function fail(code, message) {
  throw new CoverError(code, message);
}

function exactKeys(value, allowed, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("INVALID_CALIBRATION", `${label} must be an object`);
  }
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  const missing = allowed.filter((key) => !(key in value));
  if (unknown.length) fail("INVALID_CALIBRATION", `${label} has unknown field(s): ${unknown.join(", ")}`);
  if (missing.length) fail("INVALID_CALIBRATION", `${label} is missing field(s): ${missing.join(", ")}`);
}

function within(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function validateNormalizedCrop(crop) {
  exactKeys(crop, ["left", "top", "right", "bottom"], "visible_crop");
  for (const key of ["left", "top", "right", "bottom"]) {
    if (typeof crop[key] !== "number" || crop[key] < 0 || crop[key] > 1) {
      fail("INVALID_CALIBRATION", `visible_crop.${key} must be between 0 and 1`);
    }
  }
  if (crop.left >= crop.right || crop.top >= crop.bottom) {
    fail("INVALID_CALIBRATION", "visible_crop must have positive width and height");
  }
}

export function normalizedCropToPixels(crop, width, height) {
  validateNormalizedCrop(crop);
  const left = Math.round(crop.left * width);
  const top = Math.round(crop.top * height);
  const right = Math.round(crop.right * width);
  const bottom = Math.round(crop.bottom * height);
  const result = { x: left, y: top, width: right - left, height: bottom - top };
  if (
    result.width < 1 ||
    result.height < 1 ||
    result.x < 0 ||
    result.y < 0 ||
    result.x + result.width > width ||
    result.y + result.height > height
  ) {
    fail("INVALID_CALIBRATION", "visible_crop resolves outside the output");
  }
  return result;
}

export async function loadApprovedCalibration({ calibrationPath, projectRoot, runDir, output }) {
  const absolute = await realpath(path.join(projectRoot, calibrationPath));
  const calibrationRoot = path.join(runDir, "calibrations");
  if (!within(absolute, calibrationRoot) || path.basename(absolute) !== "calibration.json") {
    fail("INVALID_PATH", "calibration_path escapes the current run calibration directory");
  }
  let calibration;
  try {
    calibration = JSON.parse(await readFile(absolute, "utf8"));
  } catch (error) {
    fail("INVALID_CALIBRATION", `calibration could not be read: ${error.message}`);
  }
  exactKeys(
    calibration,
    ["version", "id", "platform_id", "surface_id", "source", "sample_upload", "visible_crop", "basis", "notes"],
    "calibration"
  );
  if (calibration.version !== 1) fail("INVALID_CALIBRATION", "calibration.version must be 1");
  if (calibration.platform_id !== output.platform_id) {
    fail("INVALID_CALIBRATION", "calibration platform does not match output");
  }
  if (typeof calibration.id !== "string" || path.basename(path.dirname(absolute)) !== calibration.id) {
    fail("INVALID_CALIBRATION", "calibration id must match its directory");
  }
  if (typeof calibration.surface_id !== "string" || !calibration.surface_id.trim()) {
    fail("INVALID_CALIBRATION", "calibration surface_id is required");
  }
  exactKeys(calibration.sample_upload, ["width", "height"], "calibration.sample_upload");
  if (
    !Number.isInteger(calibration.sample_upload.width) ||
    !Number.isInteger(calibration.sample_upload.height) ||
    !ratiosEqual(calibration.sample_upload, output)
  ) {
    fail("INVALID_CALIBRATION", "calibration sample_upload must have exactly the output aspect ratio");
  }
  validateNormalizedCrop(calibration.visible_crop);
  if (calibration.basis !== "visual-analysis-of-user-platform-screenshot") {
    fail("INVALID_CALIBRATION", "calibration basis must identify user screenshot analysis");
  }
  if (typeof calibration.notes !== "string" || !calibration.notes.trim()) {
    fail("INVALID_CALIBRATION", "calibration notes are required");
  }
  exactKeys(calibration.source, ["path", "sha256", "width", "height"], "calibration.source");
  const sourcePath = await realpath(path.join(projectRoot, calibration.source.path));
  if (!within(sourcePath, path.dirname(absolute)) || path.basename(sourcePath) !== "source.png") {
    fail("INVALID_PATH", "calibration source must be the canonical source.png");
  }
  if (await sha256File(sourcePath) !== calibration.source.sha256) {
    fail("INVALID_CALIBRATION", "calibration source hash does not match");
  }
  const sourceMeta = await sharp(sourcePath).metadata();
  if (
    sourceMeta.format !== "png" ||
    sourceMeta.width !== calibration.source.width ||
    sourceMeta.height !== calibration.source.height
  ) {
    fail("INVALID_CALIBRATION", "calibration source metadata does not match");
  }
  const calibrationSha256 = await sha256File(absolute);
  await readApprovedReview(path.join(path.dirname(absolute), "review.json"), {
    checkpoint: "platform-calibration-review",
    subjectPath: path.relative(projectRoot, absolute),
    subjectSha256: calibrationSha256
  });
  return {
    calibration,
    calibrationPath: path.relative(projectRoot, absolute),
    calibrationSha256,
    visibleCrop: normalizedCropToPixels(calibration.visible_crop, output.width, output.height)
  };
}

function cropOverlaySvg(width, height, crop, color) {
  const right = crop.x + crop.width;
  const bottom = crop.y + crop.height;
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <path d="M0 0H${width}V${height}H0z M${crop.x} ${crop.y}V${bottom}H${right}V${crop.y}z"
      fill="#1D1A17" fill-opacity="0.42" fill-rule="evenodd"/>
    <rect x="${crop.x}" y="${crop.y}" width="${crop.width}" height="${crop.height}"
      fill="none" stroke="${color}" stroke-width="5" stroke-dasharray="18 12"/>
  </svg>`);
}

async function exactSameRatioResize(masterBuffer, metadata, output) {
  if (!ratiosEqual(metadata, output)) {
    fail("OUTPUT_VALIDATION_FAILED", `${output.id} ratio differs from its approved master`);
  }
  const resized = await sharp(masterBuffer)
    .resize({ width: output.width, height: output.height, fit: "inside" })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toBuffer({ resolveWithObject: true });
  if (resized.info.width !== output.width || resized.info.height !== output.height) {
    fail("OUTPUT_VALIDATION_FAILED", `${output.id} exact same-ratio resize did not fill the target`);
  }
  return resized.data;
}

export async function renderV3Output({ masterBuffer, output, profile, visibleCrop = null }) {
  const masterMeta = await sharp(masterBuffer).metadata();
  if (masterMeta.format !== "png" || !masterMeta.width || !masterMeta.height) {
    fail("OUTPUT_VALIDATION_FAILED", `${output.id} master must be a valid PNG`);
  }
  const baseBuffer = await exactSameRatioResize(masterBuffer, masterMeta, output);
  const baseScale = output.width / masterMeta.width;
  if (output.adaptation.mode === "none") {
    return {
      outputBuffer: baseBuffer,
      overlayBuffer: baseBuffer,
      visibleBuffer: baseBuffer,
      artifact: {
        version: 3,
        output_id: output.id,
        adaptation_mode: "none",
        visible_crop: { x: 0, y: 0, width: output.width, height: output.height },
        inserted_cover: { x: 0, y: 0, width: output.width, height: output.height },
        transform: { scale_x: baseScale, scale_y: baseScale, direct_stretch: false },
        outer_background: null
      }
    };
  }
  if (output.adaptation.mode !== "evidence-safe-padding" || !visibleCrop) {
    fail("INVALID_CALIBRATION", `${output.id} requires an approved visible crop`);
  }
  const insetScale = Math.min(visibleCrop.width / output.width, visibleCrop.height / output.height);
  const fitted = await sharp(baseBuffer)
    .resize({ width: visibleCrop.width, height: visibleCrop.height, fit: "inside" })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toBuffer({ resolveWithObject: true });
  const inserted = {
    x: visibleCrop.x + Math.round((visibleCrop.width - fitted.info.width) / 2),
    y: visibleCrop.y + Math.round((visibleCrop.height - fitted.info.height) / 2),
    width: fitted.info.width,
    height: fitted.info.height
  };
  if (
    inserted.x < visibleCrop.x ||
    inserted.y < visibleCrop.y ||
    inserted.x + inserted.width > visibleCrop.x + visibleCrop.width ||
    inserted.y + inserted.height > visibleCrop.y + visibleCrop.height
  ) {
    fail("OUTPUT_VALIDATION_FAILED", `${output.id} inserted cover leaves the visible crop`);
  }
  const outputBuffer = await sharp(backgroundSvg(output.width, output.height, profile))
    .composite([{ input: fitted.data, left: inserted.x, top: inserted.y }])
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toBuffer();
  const overlayBuffer = await sharp(outputBuffer)
    .composite([{
      input: cropOverlaySvg(output.width, output.height, visibleCrop, profile.colors.coral),
      left: 0,
      top: 0
    }])
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toBuffer();
  const visibleBuffer = await sharp(outputBuffer)
    .extract({
      left: visibleCrop.x,
      top: visibleCrop.y,
      width: visibleCrop.width,
      height: visibleCrop.height
    })
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toBuffer();
  const totalScale = baseScale * insetScale;
  return {
    outputBuffer,
    overlayBuffer,
    visibleBuffer,
    artifact: {
      version: 3,
      output_id: output.id,
      adaptation_mode: "evidence-safe-padding",
      visible_crop: visibleCrop,
      inserted_cover: inserted,
      transform: { scale_x: totalScale, scale_y: totalScale, direct_stretch: false },
      outer_background: {
        style: "profile-paper-only",
        outer_border: false,
        decorations: false,
        semantic_content: false
      }
    }
  };
}
