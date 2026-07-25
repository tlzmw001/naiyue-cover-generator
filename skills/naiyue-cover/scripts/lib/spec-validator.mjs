import { createHash } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const RUN_ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const HEX_64 = /^[a-f0-9]{64}$/;
const SAFE_ID = RUN_ID;
const CONTROL_TEXT = /[\u0000-\u001f\u007f]/;

export class CoverError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "CoverError";
    this.code = code;
  }
}

function fail(code, message) {
  throw new CoverError(code, message);
}

function object(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("INVALID_SPEC", `${label} must be an object`);
  }
}

function exactKeys(value, allowed, label) {
  object(value, label);
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  const missing = allowed.filter((key) => !(key in value));
  if (unknown.length) fail("INVALID_SPEC", `${label} has unknown field(s): ${unknown.join(", ")}`);
  if (missing.length) fail("INVALID_SPEC", `${label} is missing field(s): ${missing.join(", ")}`);
}

function safeId(value, label) {
  if (typeof value !== "string" || !SAFE_ID.test(value)) {
    fail("INVALID_SPEC", `${label} must be a lowercase hyphenated identifier`);
  }
}

function text(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    fail("INVALID_SPEC", `${label} must be non-empty text`);
  }
  if (CONTROL_TEXT.test(value)) fail("INVALID_SPEC", `${label} contains a control character`);
}

function validateTitle(title, config) {
  exactKeys(title, ["lines"], "title");
  if (!Array.isArray(title.lines) || title.lines.length < 1 || title.lines.length > config.title.max_lines) {
    fail("INVALID_SPEC", `title.lines must contain 1 to ${config.title.max_lines} lines`);
  }
  let emphasized = false;
  title.lines.forEach((line, lineIndex) => {
    exactKeys(line, ["segments"], `title.lines[${lineIndex}]`);
    if (!Array.isArray(line.segments) || line.segments.length < 1 || line.segments.length > config.title.max_segments_per_line) {
      fail("INVALID_SPEC", `title.lines[${lineIndex}].segments is out of range`);
    }
    line.segments.forEach((segment, segmentIndex) => {
      exactKeys(segment, ["text", "emphasis"], `title segment ${lineIndex}:${segmentIndex}`);
      text(segment.text, `title segment ${lineIndex}:${segmentIndex}.text`);
      if (typeof segment.emphasis !== "boolean") fail("INVALID_SPEC", "title emphasis must be boolean");
      emphasized ||= segment.emphasis;
    });
  });
  if (!emphasized) fail("INVALID_SPEC", "title must contain at least one emphasis segment");
}

function validateFlow(flow, config) {
  exactKeys(flow, ["items"], "flow");
  if (!Array.isArray(flow.items) || flow.items.length < 3 || flow.items.length > 4) {
    fail("INVALID_SPEC", "flow.items must contain 3 to 4 items");
  }
  const ids = new Set();
  for (const [index, item] of flow.items.entries()) {
    exactKeys(item, ["id", "icon_id", "label"], `flow.items[${index}]`);
    safeId(item.id, `flow.items[${index}].id`);
    safeId(item.icon_id, `flow.items[${index}].icon_id`);
    text(item.label, `flow.items[${index}].label`);
    if (!config.diagram.icon_ids.includes(item.icon_id)) fail("INVALID_SPEC", `unknown icon_id: ${item.icon_id}`);
    if (ids.has(item.id)) fail("INVALID_SPEC", `duplicate flow id: ${item.id}`);
    ids.add(item.id);
  }
}

function findVariant(manifest, poseId, variantId) {
  const pose = manifest.poses.find((entry) => entry.pose_id === poseId);
  return pose?.variants.find((entry) => entry.variant_id === variantId);
}

function validateManifest(manifest) {
  if (manifest.version !== 2 || !Array.isArray(manifest.poses)) fail("INVALID_SPEC", "IP manifest must use version 2");
  if (!HEX_64.test(manifest.identity?.sha256) || manifest.identity.reviewed !== true) {
    fail("BLOCKED_CHARACTER_ASSET", "IP identity must be reviewed and hash-pinned");
  }
  for (const pose of manifest.poses) {
    safeId(pose.pose_id, "pose_id");
    if (!Array.isArray(pose.variants)) fail("INVALID_SPEC", "pose variants must be an array");
    for (const variant of pose.variants) {
      safeId(variant.variant_id, "pose variant_id");
      if (!HEX_64.test(variant.sha256)) fail("INVALID_SPEC", "pose sha256 must be lowercase hex");
      if (variant.reviewed !== true) fail("BLOCKED_CHARACTER_ASSET", `${variant.variant_id} is not reviewed`);
      if (!Array.isArray(variant.layout_families) || variant.layout_families.length === 0) {
        fail("INVALID_SPEC", `${variant.variant_id} has no layout families`);
      }
      for (const key of ["face_box", "gesture_anchor"]) object(variant[key], `${variant.variant_id}.${key}`);
      for (const [key, value] of Object.entries(variant.face_box)) {
        if (!["x", "y", "width", "height"].includes(key) || typeof value !== "number" || value < 0 || value > 1) {
          fail("INVALID_SPEC", `${variant.variant_id}.face_box must use normalized x/y/width/height`);
        }
      }
      if (variant.face_box.x + variant.face_box.width > 1 || variant.face_box.y + variant.face_box.height > 1) {
        fail("INVALID_SPEC", `${variant.variant_id}.face_box leaves the source image`);
      }
      for (const key of ["x", "y"]) {
        if (typeof variant.gesture_anchor[key] !== "number" || variant.gesture_anchor[key] < 0 || variant.gesture_anchor[key] > 1) {
          fail("INVALID_SPEC", `${variant.variant_id}.gesture_anchor must be normalized`);
        }
      }
      object(variant.provenance, `${variant.variant_id}.provenance`);
      if (variant.provenance.reference_sha256 !== manifest.identity.sha256) {
        fail("BLOCKED_CHARACTER_ASSET", `${variant.variant_id} does not trace to the current identity reference`);
      }
      if (variant.provenance.kind === "image-gen") {
        if (!HEX_64.test(variant.provenance.prompt_sha256) || typeof variant.provenance.raw_artifact !== "string") {
          fail("BLOCKED_CHARACTER_ASSET", `${variant.variant_id} is missing image_gen prompt or raw artifact provenance`);
        }
      } else if (variant.provenance.kind !== "promoted-approved-legacy" && variant.provenance.kind !== "test") {
        fail("INVALID_SPEC", `${variant.variant_id} has unsupported provenance kind`);
      }
    }
  }
}

function validateOutput(output, index, config, platforms, manifest, character) {
  exactKeys(output, ["id", "platform_id", "width", "height", "pose_variant_id"], `outputs[${index}]`);
  safeId(output.id, `outputs[${index}].id`);
  safeId(output.platform_id, `outputs[${index}].platform_id`);
  safeId(output.pose_variant_id, `outputs[${index}].pose_variant_id`);
  if (!platforms.presets[output.platform_id]) fail("INVALID_SPEC", `unknown platform_id: ${output.platform_id}`);
  for (const dimension of ["width", "height"]) {
    if (!Number.isInteger(output[dimension]) || output[dimension] < config.limits.min_dimension || output[dimension] > config.limits.max_dimension) {
      fail("INVALID_SPEC", `outputs[${index}].${dimension} is outside configured limits`);
    }
  }
  if (output.width * output.height > config.limits.max_pixels) fail("INVALID_SPEC", `outputs[${index}] exceeds max pixel count`);
  const ratio = output.width / output.height;
  if (ratio < config.limits.min_aspect_ratio || ratio > config.limits.max_aspect_ratio) {
    fail("INVALID_SPEC", `outputs[${index}] aspect ratio is unsupported`);
  }
  const variant = findVariant(manifest, character.pose_id, output.pose_variant_id);
  if (!variant) fail("BLOCKED_CHARACTER_ASSET", `approved pose variant not found: ${output.pose_variant_id}`);
  if (variant.reviewed !== true) fail("BLOCKED_CHARACTER_ASSET", `${output.pose_variant_id} is not approved`);
  const layout = Object.entries(config.layouts).find(([, settings]) => {
    const upper = settings.max_ratio === config.limits.max_aspect_ratio ? ratio <= settings.max_ratio : ratio < settings.max_ratio;
    return ratio >= settings.min_ratio && upper;
  })?.[0];
  if (!layout || !variant.layout_families.includes(layout)) {
    fail("BLOCKED_CHARACTER_ASSET", `${output.pose_variant_id} does not support ${layout ?? "unknown"} layout`);
  }
}

export function validateSpecShape(spec, config, platforms, manifest) {
  exactKeys(spec, ["version", "run_id", "source", "profile_id", "title", "core_concept", "flow", "character", "outputs"], "spec");
  if (spec.version !== 2) fail("INVALID_SPEC", "spec.version must be 2");
  if (typeof spec.run_id !== "string" || !RUN_ID.test(spec.run_id)) fail("INVALID_SPEC", "run_id is invalid");
  exactKeys(spec.source, ["article_path", "article_sha256"], "source");
  text(spec.source.article_path, "source.article_path");
  if (!HEX_64.test(spec.source.article_sha256)) fail("INVALID_SPEC", "article_sha256 must be 64 lowercase hex");
  if (spec.profile_id !== "naiyue-whiteboard") fail("INVALID_SPEC", `unknown profile_id: ${spec.profile_id}`);
  validateTitle(spec.title, config);
  exactKeys(spec.core_concept, ["summary", "metaphor_id"], "core_concept");
  text(spec.core_concept.summary, "core_concept.summary");
  if (!config.diagram.metaphor_ids.includes(spec.core_concept.metaphor_id)) {
    fail("INVALID_SPEC", `unknown metaphor_id: ${spec.core_concept.metaphor_id}`);
  }
  validateFlow(spec.flow, config);
  exactKeys(spec.character, ["identity_id", "pose_id"], "character");
  if (spec.character.identity_id !== manifest.identity.id) fail("INVALID_SPEC", "character identity_id does not match manifest");
  safeId(spec.character.pose_id, "character.pose_id");
  validateManifest(manifest);
  if (!Array.isArray(spec.outputs) || spec.outputs.length < 1 || spec.outputs.length > config.limits.max_outputs) {
    fail("INVALID_SPEC", `outputs must contain 1 to ${config.limits.max_outputs} entries`);
  }
  const ids = new Set();
  spec.outputs.forEach((output, index) => {
    validateOutput(output, index, config, platforms, manifest, spec.character);
    if (ids.has(output.id)) fail("INVALID_SPEC", `duplicate output id: ${output.id}`);
    ids.add(output.id);
  });
}

export async function sha256File(filePath) {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

function within(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

export async function validateTransparentPng(filePath, config, label = "character asset") {
  const image = sharp(filePath, { limitInputPixels: config.limits.max_input_pixels });
  const metadata = await image.metadata();
  if (metadata.format !== "png" || metadata.hasAlpha !== true) fail("BLOCKED_CHARACTER_ASSET", `${label} must be a PNG with alpha`);
  const alpha = await image.clone().ensureAlpha().extractChannel(3).stats();
  if (alpha.channels[0].max === 0) fail("BLOCKED_CHARACTER_ASSET", `${label} is fully transparent`);
  const border = Math.max(1, Math.round(Math.min(metadata.width, metadata.height) * 0.02));
  const bands = [
    { left: 0, top: 0, width: metadata.width, height: border },
    { left: 0, top: metadata.height - border, width: metadata.width, height: border },
    { left: 0, top: 0, width: border, height: metadata.height },
    { left: metadata.width - border, top: 0, width: border, height: metadata.height }
  ];
  for (const band of bands) {
    const stats = await sharp(filePath, { limitInputPixels: config.limits.max_input_pixels })
      .ensureAlpha().extract(band).extractChannel(3).stats();
    if (stats.channels[0].mean / 255 > 0.85) fail("BLOCKED_CHARACTER_ASSET", `${label} has a mostly opaque canvas edge`);
  }
  return metadata;
}

export async function resolveProjectInputs(spec, projectRoot, manifest, config, platforms) {
  validateSpecShape(spec, config, platforms, manifest);
  const expectedArticle = `runs/${spec.run_id}/article.md`;
  if (spec.source.article_path !== expectedArticle) fail("INVALID_PATH", `source.article_path must equal ${expectedArticle}`);
  const runRoot = await realpath(path.join(projectRoot, "runs", spec.run_id));
  const articlePath = await realpath(path.join(projectRoot, spec.source.article_path));
  if (!within(articlePath, runRoot)) fail("INVALID_PATH", "article_path escapes the run directory");
  if ((await sha256File(articlePath)) !== spec.source.article_sha256) fail("INVALID_SPEC", "article SHA-256 does not match");
  const assetsRoot = await realpath(path.join(projectRoot, "skills/naiyue-cover/assets"));
  const identityPath = await realpath(path.join(assetsRoot, manifest.identity.file));
  if (!within(identityPath, path.join(assetsRoot, "ip"))) fail("INVALID_PATH", "identity asset escapes assets/ip");
  if ((await sha256File(identityPath)) !== manifest.identity.sha256) {
    fail("BLOCKED_CHARACTER_ASSET", "identity reference SHA-256 does not match");
  }
  await validateTransparentPng(identityPath, config, "identity reference");
  const paths = new Map();
  const variants = new Map();
  for (const output of spec.outputs) {
    const variant = findVariant(manifest, spec.character.pose_id, output.pose_variant_id);
    const posePath = await realpath(path.join(assetsRoot, variant.file));
    if (!within(posePath, path.join(assetsRoot, "ip", "poses"))) fail("INVALID_PATH", "pose asset escapes ip/poses");
    if ((await sha256File(posePath)) !== variant.sha256) fail("BLOCKED_CHARACTER_ASSET", `${variant.variant_id} SHA-256 does not match`);
    await validateTransparentPng(posePath, config, variant.variant_id);
    paths.set(variant.variant_id, posePath);
    variants.set(variant.variant_id, variant);
  }
  return { articlePath, identityPath, posePaths: paths, poseVariants: variants };
}

export async function readJson(filePath, label) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    fail("INVALID_SPEC", `${label} could not be read as JSON: ${error.message}`);
  }
}
