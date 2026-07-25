import assert from "node:assert/strict";
import test from "node:test";
import { computeLayout, inside, layoutFlow, selectLayoutName } from "../skills/naiyue-cover/scripts/lib/layout.mjs";
import { baseConfig, basePlatforms, makeSpec } from "./helpers.mjs";

const sizes = [
  { width: 1200, height: 800, expected: "compact" },
  { width: 1280, height: 720, expected: "standard" },
  { width: 1280, height: 544, expected: "ultrawide" }
];

for (const size of sizes) {
  test(`keeps every semantic region inside the safe area for ${size.expected}`, () => {
    assert.equal(selectLayoutName(size.width, size.height, baseConfig), size.expected);
    const layout = computeLayout(size.width, size.height, baseConfig, basePlatforms.presets["custom-landscape"]);
    assert.ok(layout.boxes.title.x > layout.boxes.safe.x, "title must keep an inner crop margin");
    for (const [name, box] of Object.entries(layout.boxes)) {
      if (name !== "safe") assert.ok(inside(box, layout.boxes.safe), name);
    }
  });
}

test("creates one horizontal icon box for each approved flow step", () => {
  const spec = makeSpec();
  const layout = computeLayout(1280, 720, baseConfig, basePlatforms.presets["custom-landscape"]);
  const flow = layoutFlow(spec.flow.items, layout.boxes.flow, layout, baseConfig);
  assert.deepEqual(flow.nodes.map((node) => node.id), ["read", "plan", "render"]);
  assert.equal(flow.arrows.length, 2);
});
