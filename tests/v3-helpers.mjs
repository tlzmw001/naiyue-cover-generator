import { createHash } from "node:crypto";

export const v3Config = {
  version: 2,
  limits: {
    min_dimension: 320,
    max_dimension: 4096,
    max_pixels: 16777216,
    min_aspect_ratio: 1.5,
    max_aspect_ratio: 2.5,
    max_outputs: 6,
    cover_attempt_limit: 2,
    max_input_pixels: 16777216
  },
  title: {
    max_lines: 2,
    max_segments_per_line: 4
  },
  diagram: {
    icon_ids: [
      "clipboard-check",
      "human-review",
      "sandbox-test",
      "evidence-verdict",
      "lightbulb",
      "document",
      "loop",
      "code"
    ],
    metaphor_ids: ["evidence-loop", "learning-path", "build-cycle", "filter-funnel"]
  },
  v3: {
    min_dimension: 256,
    max_raw_ratio_relative_error: 0.03,
    safe_padding_background: "paper-only"
  }
};

export const v3Platforms = {
  version: 1,
  presets: {
    "custom-landscape": {
      ratio_hint: [1.5, 2.5],
      safe_area: { left: 0.08, top: 0.1, right: 0.92, bottom: 0.9 },
      preview_crop: { left: 0.03, top: 0.04, right: 0.97, bottom: 0.96 }
    }
  }
};

export const v3Manifest = {
  version: 2,
  identity: {
    id: "naiyue",
    file: "ip/naiyue.png",
    sha256: "a".repeat(64),
    reviewed: true,
    core_traits: [
      "silver-pink-twin-tails",
      "pink-bow",
      "ai-hair-clip",
      "cyan-headset-and-microphone",
      "green-eyes",
      "white-sailor-uniform",
      "pink-neckerchief"
    ]
  },
  poses: []
};

export function makeV3Spec(overrides = {}) {
  return {
    version: 3,
    run_id: "v3-article",
    source: {
      article_path: "runs/v3-article/article.md",
      article_sha256: "b".repeat(64)
    },
    profile_id: "naiyue-whiteboard",
    title: {
      lines: [
        { segments: [
          { text: "让 ", emphasis: false },
          { text: "Skill", emphasis: true }
        ] },
        { segments: [{ text: "自己证明自己", emphasis: false }] }
      ]
    },
    core_concept: {
      summary: "让 Skill 用证据验证声称",
      metaphor_id: "evidence-loop"
    },
    flow: {
      items: [
        { id: "claims", icon_id: "clipboard-check", meaning: "声称清单" },
        { id: "review", icon_id: "human-review", meaning: "人工审阅" },
        { id: "test", icon_id: "sandbox-test", meaning: "沙箱实测" },
        { id: "verdict", icon_id: "evidence-verdict", meaning: "证据结论" }
      ]
    },
    character: {
      identity_id: "naiyue",
      pose_id: "pointing",
      pose_intent: "奈月从右侧用食指指向证据结论"
    },
    aspect_groups: [{
      id: "wide-191",
      master_output_id: "cover-large"
    }],
    outputs: [
      {
        id: "cover-large",
        platform_id: "custom-landscape",
        width: 1200,
        height: 628,
        aspect_group_id: "wide-191",
        adaptation: { mode: "none" }
      },
      {
        id: "cover-small",
        platform_id: "custom-landscape",
        width: 600,
        height: 314,
        aspect_group_id: "wide-191",
        adaptation: { mode: "none" }
      }
    ],
    ...overrides
  };
}

export function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

export function approvedReview({ checkpoint, subjectPath, subjectSha256, notes = "approved in test" }) {
  return {
    version: 1,
    checkpoint,
    status: "approved",
    subject: {
      path: subjectPath,
      sha256: subjectSha256
    },
    reviewed_at: "2026-07-23T00:00:00.000Z",
    notes
  };
}
