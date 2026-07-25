import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import { createContactSheet } from "../skills/naiyue-cover/scripts/lib/contact-sheet.mjs";
import { createPreviews } from "../skills/naiyue-cover/scripts/lib/crop-preview.mjs";
import { renderCover } from "../skills/naiyue-cover/scripts/lib/renderer.mjs";
import { validateOutputBuffer } from "../skills/naiyue-cover/scripts/lib/output-validator.mjs";
import { baseConfig, basePlatforms, baseProfile, createProjectFixture, sha256 } from "./helpers.mjs";

test("renders an exact-size deterministic whiteboard PNG with no extra text or stretch", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "naiyue-render-"));
  const { spec, characterPath, variant } = await createProjectFixture(root);
  const output = spec.outputs[0];
  const args = {
    spec,
    output,
    config: baseConfig,
    profile: baseProfile,
    preset: basePlatforms.presets["custom-landscape"],
    characterPath,
    poseVariant: variant
  };
  const first = await renderCover(args);
  const second = await renderCover(args);
  assert.equal(sha256(first.buffer), sha256(second.buffer));
  const report = await validateOutputBuffer(first.buffer, output, first.report, spec, baseProfile, variant);
  assert.equal(report.width, 1280);
  assert.equal(report.height, 720);
  assert.deepEqual(report.node_ids, ["read", "plan", "render"]);
  assert.deepEqual(report.extra_text, []);
  assert.equal(report.raster_transforms[0].scale_x, report.raster_transforms[0].scale_y);
  assert.ok(!report.palette.includes("#0870D8"));
});

test("creates deterministic crop and safe-area previews", async () => {
  const input = await sharp({ create: { width: 1280, height: 720, channels: 4, background: "#F6F0E5" } }).png().toBuffer();
  const previews = await createPreviews(input, { width: 1280, height: 720 }, basePlatforms.presets["custom-landscape"], baseProfile);
  const crop = await sharp(previews.cropBuffer).metadata();
  const safe = await sharp(previews.safeBuffer).metadata();
  assert.equal(crop.width, previews.cropBox.width);
  assert.equal(crop.height, previews.cropBox.height);
  assert.equal(safe.width, 1280);
  assert.equal(safe.height, 720);
});

test("builds a review contact sheet from valid PNG entries", async () => {
  const image = await sharp({ create: { width: 1280, height: 720, channels: 4, background: "#F6F0E5" } }).png().toBuffer();
  const sheet = await createContactSheet([{ id: "cover", width: 1280, height: 720, buffer: image }], baseConfig);
  const metadata = await sharp(sheet).metadata();
  assert.equal(metadata.format, "png");
});
