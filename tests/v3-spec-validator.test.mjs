import assert from "node:assert/strict";
import test from "node:test";
import { validateV3SpecShape } from "../skills/naiyue-cover/scripts/lib/v3-spec-validator.mjs";
import { makeV3Spec, v3Config, v3Manifest, v3Platforms } from "./v3-helpers.mjs";

test("accepts a strict V3 spec with two exact-ratio outputs", () => {
  assert.doesNotThrow(() => validateV3SpecShape(
    makeV3Spec(),
    v3Config,
    v3Platforms,
    v3Manifest
  ));
});

test("rejects unknown fields and outputs with merely similar ratios in one group", () => {
  assert.throws(
    () => validateV3SpecShape(
      makeV3Spec({ unexpected: true }),
      v3Config,
      v3Platforms,
      v3Manifest
    ),
    /unknown field/i
  );
  const mixed = makeV3Spec();
  mixed.outputs[1].height = 315;
  assert.throws(
    () => validateV3SpecShape(mixed, v3Config, v3Platforms, v3Manifest),
    /exactly the same aspect ratio/i
  );
});

test("requires a canonical calibration path for evidence-safe-padding", () => {
  const missing = makeV3Spec();
  missing.outputs[1].adaptation = { mode: "evidence-safe-padding" };
  assert.throws(
    () => validateV3SpecShape(missing, v3Config, v3Platforms, v3Manifest),
    /calibration_path/i
  );

  const escaped = makeV3Spec();
  escaped.outputs[1].adaptation = {
    mode: "evidence-safe-padding",
    calibration_path: "../calibration.json"
  };
  assert.throws(
    () => validateV3SpecShape(escaped, v3Config, v3Platforms, v3Manifest),
    /calibration_path/i
  );
});

test("requires each group master to reference an output in that group", () => {
  const invalid = makeV3Spec({
    aspect_groups: [{ id: "wide-191", master_output_id: "missing-output" }]
  });
  assert.throws(
    () => validateV3SpecShape(invalid, v3Config, v3Platforms, v3Manifest),
    /master_output_id/i
  );
});
