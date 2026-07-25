import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import { resolveProjectInputs, validateSpecShape } from "../skills/naiyue-cover/scripts/lib/spec-validator.mjs";
import { baseConfig, basePlatforms, createProjectFixture, makeSpec, sha256 } from "./helpers.mjs";

test("accepts the approved V2 cover-plan shape", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "naiyue-v2-"));
  const { spec, manifest } = await createProjectFixture(root);
  assert.doesNotThrow(() => validateSpecShape(spec, baseConfig, basePlatforms, manifest));
});

test("rejects unknown fields, square output, and unknown icon", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "naiyue-invalid-"));
  const { manifest } = await createProjectFixture(root);
  assert.throws(() => validateSpecShape(makeSpec({ unexpected: true }), baseConfig, basePlatforms, manifest), /unknown field/i);
  const square = makeSpec({ outputs: [{ id: "square", platform_id: "custom-landscape", width: 800, height: 800, pose_variant_id: "presenting-standard-v1" }] });
  assert.throws(() => validateSpecShape(square, baseConfig, basePlatforms, manifest), /aspect ratio/i);
  const unknownIcon = makeSpec();
  unknownIcon.flow.items[0].icon_id = "made-up-icon";
  assert.throws(() => validateSpecShape(unknownIcon, baseConfig, basePlatforms, manifest), /unknown icon_id/i);
});

test("requires 3 to 4 flow steps and rejects control text", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "naiyue-flow-"));
  const { manifest } = await createProjectFixture(root);
  const crowded = makeSpec();
  crowded.flow.items.push(
    { id: "four", icon_id: "loop", label: "第四步" },
    { id: "five", icon_id: "code", label: "第五步" }
  );
  assert.throws(() => validateSpecShape(crowded, baseConfig, basePlatforms, manifest), /3 to 4/i);
  const control = makeSpec();
  control.title.lines[0].segments[0].text = "bad\u0000text";
  assert.throws(() => validateSpecShape(control, baseConfig, basePlatforms, manifest), /control/i);
});

test("blocks an approved pose variant when the target layout family is incompatible", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "naiyue-family-"));
  const { manifest } = await createProjectFixture(root);
  const ultrawide = makeSpec({
    outputs: [{
      id: "wide",
      platform_id: "custom-landscape",
      width: 1280,
      height: 544,
      pose_variant_id: "presenting-standard-v1"
    }]
  });
  assert.throws(
    () => validateSpecShape(ultrawide, baseConfig, basePlatforms, manifest),
    /does not support ultrawide layout/i
  );
});

test("resolves hash-pinned identity, article, and approved pose inside the project", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "naiyue-resolve-"));
  const { spec, manifest, characterPath, identityPath } = await createProjectFixture(root);
  const resolved = await resolveProjectInputs(spec, root, manifest, baseConfig, basePlatforms);
  assert.equal(resolved.posePaths.get("presenting-standard-v1"), characterPath);
  assert.equal(resolved.identityPath, identityPath);
  const escaped = structuredClone(spec);
  escaped.source.article_path = "../outside.md";
  await assert.rejects(resolveProjectInputs(escaped, root, manifest, baseConfig, basePlatforms), /article_path|path/i);
});

test("rejects a pose with mostly opaque canvas edges", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "naiyue-edge-"));
  const { spec, manifest, characterPath } = await createProjectFixture(root);
  const opaque = await sharp({ create: { width: 500, height: 480, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toBuffer();
  await writeFile(characterPath, opaque);
  manifest.poses[0].variants[0].sha256 = sha256(opaque);
  await assert.rejects(resolveProjectInputs(spec, root, manifest, baseConfig, basePlatforms), /mostly opaque canvas edge/i);
});
