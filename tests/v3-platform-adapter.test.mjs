import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { renderV3Output } from "../skills/naiyue-cover/scripts/lib/platform-adapter.mjs";
import { baseProfile } from "./helpers.mjs";
import { sha256 } from "./v3-helpers.mjs";

async function masterImage() {
  return sharp({
    create: {
      width: 1200,
      height: 628,
      channels: 4,
      background: "#E65D7A"
    }
  }).png().toBuffer();
}

test("derives exact same-ratio outputs deterministically without stretch", async () => {
  const master = await masterImage();
  const output = {
    id: "small",
    width: 600,
    height: 314,
    adaptation: { mode: "none" }
  };
  const first = await renderV3Output({ masterBuffer: master, output, profile: baseProfile });
  const second = await renderV3Output({ masterBuffer: master, output, profile: baseProfile });
  const metadata = await sharp(first.outputBuffer).metadata();
  assert.equal(metadata.width, 600);
  assert.equal(metadata.height, 314);
  assert.equal(first.artifact.transform.scale_x, first.artifact.transform.scale_y);
  assert.equal(sha256(first.outputBuffer), sha256(second.outputBuffer));
});

test("fits the entire cover inside the visible crop and uses paper-only outer padding", async () => {
  const master = await masterImage();
  const output = {
    id: "padded",
    width: 1200,
    height: 628,
    adaptation: { mode: "evidence-safe-padding" }
  };
  const visibleCrop = { x: 96, y: 63, width: 1008, height: 502 };
  const rendered = await renderV3Output({
    masterBuffer: master,
    output,
    profile: baseProfile,
    visibleCrop
  });
  const box = rendered.artifact.inserted_cover;
  assert.ok(box.x >= visibleCrop.x);
  assert.ok(box.y >= visibleCrop.y);
  assert.ok(box.x + box.width <= visibleCrop.x + visibleCrop.width);
  assert.ok(box.y + box.height <= visibleCrop.y + visibleCrop.height);
  assert.equal(rendered.artifact.transform.scale_x, rendered.artifact.transform.scale_y);
  assert.deepEqual(rendered.artifact.outer_background, {
    style: "profile-paper-only",
    outer_border: false,
    decorations: false,
    semantic_content: false
  });
  const visible = await sharp(rendered.visibleBuffer).metadata();
  assert.equal(visible.width, 1008);
  assert.equal(visible.height, 502);
});
