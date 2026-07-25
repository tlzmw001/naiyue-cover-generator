import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadGraphRuntime } from "../skills/naiyue-paragraph-graph/scripts/lib/config-loader.mjs";
import {
  requiredText,
  validateGraphSpecShape
} from "../skills/naiyue-paragraph-graph/scripts/lib/spec-validator.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const graphRoot = path.join(projectRoot, "skills", "naiyue-paragraph-graph");
const runtime = await loadGraphRuntime(projectRoot, graphRoot);

function element(id, role, primary = id) {
  return {
    id,
    primary_text: primary,
    secondary_texts: [],
    icon_id: "document",
    role
  };
}

function makeSpec(type) {
  const variants = {
    flow: {
      elements: [element("read", "step", "读取"), element("plan", "step", "规划"), element("draw", "step", "生图")],
      recommendation_reason: null
    },
    timeline: {
      elements: [element("early", "milestone", "早期"), element("middle", "milestone", "中期"), element("now", "milestone", "现在")],
      recommendation_reason: null
    },
    "decision-map": {
      elements: [element("cloud", "option", "Comfy Cloud"), element("runcomfy", "recommended", "RunComfy")],
      recommendation_reason: "更适合第一次上手"
    },
    comparison: {
      elements: [element("cloud", "peer", "Comfy Cloud"), element("runpod", "peer", "RunPod")],
      recommendation_reason: null
    },
    "concept-diagram": {
      elements: [element("system", "center", "工作流"), element("input", "component", "输入"), element("output", "component", "输出")],
      recommendation_reason: null
    }
  };
  return {
    version: 1,
    run_id: "real-paragraph",
    source: {
      path: "runs/naiyue-paragraph-graph/real-paragraph/source.md",
      sha256: "a".repeat(64)
    },
    visual_card: {
      path: "runs/naiyue-paragraph-graph/real-paragraph/visual-card.md",
      sha256: "b".repeat(64)
    },
    profile_id: "naiyue-whiteboard-paragraph",
    plan: {
      visual_type: type,
      title: `${type} 说明图`,
      communication_goal: "让读者理解主要关系",
      relationship_summary: "元素之间按批准关系连接",
      elements: variants[type].elements,
      recommendation_reason: variants[type].recommendation_reason,
      allowed_symbols: [],
      active_omissions: ["省略不影响主要关系的细节"]
    },
    character: {
      identity_id: "naiyue",
      pose_id: "presenting",
      pose_intent: "奈月从右侧讲解主要关系",
      target_element_id: null
    },
    aspect_groups: [{ id: "wide-169", master_output_id: "large" }],
    outputs: [
      { id: "large", width: 1600, height: 900, aspect_group_id: "wide-169" },
      { id: "small", width: 800, height: 450, aspect_group_id: "wide-169" }
    ]
  };
}

for (const type of ["flow", "timeline", "decision-map", "comparison", "concept-diagram"]) {
  test(`accepts the approved ${type} structure`, () => {
    const spec = makeSpec(type);
    assert.doesNotThrow(() => validateGraphSpecShape(spec, runtime));
    assert.deepEqual(
      requiredText(spec),
      [spec.plan.title, ...spec.plan.elements.map((entry) => entry.primary_text)]
    );
  });
}

test("enforces decision, comparison, and concept role rules", () => {
  const decision = makeSpec("decision-map");
  decision.plan.elements[0].role = "recommended";
  assert.throws(() => validateGraphSpecShape(decision, runtime), /exactly one recommended/i);

  const comparison = makeSpec("comparison");
  comparison.plan.recommendation_reason = "偷偷推荐";
  assert.throws(() => validateGraphSpecShape(comparison, runtime), /must be null/i);

  const concept = makeSpec("concept-diagram");
  concept.plan.elements[1].role = "center";
  assert.throws(() => validateGraphSpecShape(concept, runtime), /one center/i);
});

test("rejects unknown vocabulary, duplicate text, and merely similar ratios", () => {
  const unknown = makeSpec("flow");
  unknown.plan.elements[0].icon_id = "made-up-icon";
  assert.throws(() => validateGraphSpecShape(unknown, runtime), /unknown icon_id/i);

  const duplicate = makeSpec("comparison");
  duplicate.plan.elements[1].primary_text = duplicate.plan.elements[0].primary_text;
  assert.throws(() => validateGraphSpecShape(duplicate, runtime), /required text entries must be unique/i);

  const mixed = makeSpec("flow");
  mixed.outputs[1].height = 451;
  assert.throws(() => validateGraphSpecShape(mixed, runtime), /exactly the same aspect ratio/i);
});

test("rejects unknown fields and non-landscape output", () => {
  const unknown = makeSpec("timeline");
  unknown.unexpected = true;
  assert.throws(() => validateGraphSpecShape(unknown, runtime), /unknown field/i);

  const square = makeSpec("timeline");
  square.outputs = [{ id: "square", width: 800, height: 800, aspect_group_id: "wide-169" }];
  square.aspect_groups[0].master_output_id = "square";
  assert.throws(() => validateGraphSpecShape(square, runtime), /aspect ratio/i);
});
