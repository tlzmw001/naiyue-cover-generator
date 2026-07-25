import { createHash } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { inside } from "./layout.mjs";
import { CoverError } from "./spec-validator.mjs";
import { titleText } from "./text-layer.mjs";

function sameValues(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export async function validateOutputBuffer(buffer, output, report, spec, profile, poseVariant) {
  const metadata = await sharp(buffer).metadata();
  if (metadata.format !== "png") throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} is not PNG`);
  if (metadata.width !== output.width || metadata.height !== output.height) {
    throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} dimensions do not match requested final size`);
  }
  for (const required of ["title", "core_concept", "character_face", ...spec.flow.items.map((item) => `flow:${item.id}`)]) {
    if (!inside(report.logical_boxes[required], report.safe_area)) {
      throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} ${required} leaves platform safe area`);
    }
  }
  if (report.rendered_text.join("\n") !== titleText(spec.title).join("\n") || report.extra_text.length !== 0) {
    throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} rendered text differs from approved title`);
  }
  if (!sameValues(report.node_ids, spec.flow.items.map((item) => item.id))) {
    throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} flow node IDs are incomplete`);
  }
  if (!sameValues(report.icon_ids, spec.flow.items.map((item) => item.icon_id))) {
    throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} icon IDs changed`);
  }
  if (report.pose_variant_id !== output.pose_variant_id || poseVariant.reviewed !== true) {
    throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} pose variant is not approved`);
  }
  for (const transform of report.raster_transforms) {
    if (Math.abs(transform.scale_x - transform.scale_y) > 1e-12) {
      throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} contains a stretched raster layer`);
    }
  }
  if (!sameValues(report.palette, profile.allowed_colors)) {
    throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} palette differs from visual profile`);
  }
  const characterRatio = report.logical_boxes.character.width / output.width;
  if (characterRatio < profile.composition.character_width_min || characterRatio > profile.composition.character_width_max) {
    throw new CoverError("OUTPUT_VALIDATION_FAILED", `${output.id} character width is outside profile range`);
  }
  return {
    ...report,
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    mechanical_status: "passed",
    human_status: "pending"
  };
}

export async function atomicWrite(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.tmp`;
  await writeFile(temporary, data);
  await rename(temporary, filePath);
}
