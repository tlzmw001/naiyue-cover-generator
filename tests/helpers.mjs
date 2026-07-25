import { createHash } from "node:crypto";
import { mkdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export const baseConfig = {
  version: 2,
  font: {
    family: "Hiragino Sans GB",
    file: "/System/Library/Fonts/Hiragino Sans GB.ttc",
    fontconfig_file: "fonts.conf",
    probe: "耐阅封面测试"
  },
  limits: {
    min_dimension: 320,
    max_dimension: 4096,
    max_pixels: 16777216,
    min_aspect_ratio: 1.5,
    max_aspect_ratio: 2.5,
    max_outputs: 6,
    asset_attempt_limit: 3,
    max_input_pixels: 16777216
  },
  title: {
    max_lines: 2,
    max_segments_per_line: 4,
    max_font_size: 118,
    min_font_size: 54,
    font_size_step: 2,
    line_gap_ratio: 0.03,
    rough_offsets: 2
  },
  diagram: {
    gap_ratio: 0.025,
    icon_ids: ["clipboard-check", "human-review", "sandbox-test", "evidence-verdict", "lightbulb", "document", "loop", "code"],
    metaphor_ids: ["evidence-loop", "learning-path", "build-cycle", "filter-funnel"]
  },
  layouts: {
    ultrawide: { min_ratio: 2.1, max_ratio: 2.5, content_width: 0.54, character_width: 0.32, title_height: 0.46, region_gap: 0.035, flow_direction: "horizontal" },
    standard: { min_ratio: 1.7, max_ratio: 2.1, content_width: 0.56, character_width: 0.32, title_height: 0.46, region_gap: 0.035, flow_direction: "horizontal" },
    compact: { min_ratio: 1.5, max_ratio: 1.7, content_width: 0.57, character_width: 0.32, title_height: 0.45, region_gap: 0.03, flow_direction: "horizontal" }
  }
};

export const baseProfile = {
  version: 1,
  id: "naiyue-whiteboard",
  colors: {
    paper: "#F6F0E5",
    paper_fiber: "#D8CBB7",
    charcoal: "#1D1A17",
    coral: "#E65D7A",
    cyan: "#58C7CF",
    yellow: "#F2C94C"
  },
  allowed_colors: ["#F6F0E5", "#D8CBB7", "#1D1A17", "#E65D7A", "#58C7CF", "#F2C94C"],
  typography: { underline_strokes: 3 },
  paper: { fiber_opacity: 0.16, dot_spacing: 44, dot_radius: 1.2 },
  handdrawn: { jitter_ratio: 0.003, line_width_ratio: 0.004 },
  composition: { character_width_min: 0.25, character_width_max: 0.32 }
};

export const basePlatforms = {
  version: 1,
  presets: {
    "custom-landscape": {
      safe_area: { left: 0.08, top: 0.10, right: 0.92, bottom: 0.90 },
      preview_crop: { left: 0.03, top: 0.04, right: 0.97, bottom: 0.96 }
    }
  }
};

export function makeSpec(overrides = {}) {
  return {
    version: 2,
    run_id: "real-article",
    source: {
      article_path: "runs/real-article/article.md",
      article_sha256: "a".repeat(64)
    },
    profile_id: "naiyue-whiteboard",
    title: {
      lines: [{ segments: [
        { text: "用文章生成", emphasis: false },
        { text: "多尺寸封面", emphasis: true }
      ] }]
    },
    core_concept: { summary: "文章到封面的可控循环", metaphor_id: "build-cycle" },
    flow: {
      items: [
        { id: "read", icon_id: "document", label: "读文章" },
        { id: "plan", icon_id: "lightbulb", label: "定内容" },
        { id: "render", icon_id: "code", label: "出封面" }
      ]
    },
    character: { identity_id: "naiyue", pose_id: "presenting" },
    outputs: [{
      id: "cover",
      platform_id: "custom-landscape",
      width: 1280,
      height: 720,
      pose_variant_id: "presenting-standard-v1"
    }],
    ...overrides
  };
}

export function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function transparentCharacter() {
  return sharp({
    create: { width: 500, height: 480, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
  }).composite([{
    input: Buffer.from('<svg width="500" height="480"><circle cx="270" cy="145" r="100" fill="#f7d8df"/><path d="M160 460V260q0-70 110-70t110 70v200z" fill="#fff" stroke="#222" stroke-width="7"/></svg>')
  }]).png().toBuffer();
}

export async function createProjectFixture(root, layoutFamilies = ["standard"]) {
  const runDir = path.join(root, "runs", "real-article");
  const ipDir = path.join(root, "skills", "naiyue-cover", "assets", "ip");
  const poseDir = path.join(ipDir, "poses", "presenting");
  await Promise.all([mkdir(runDir, { recursive: true }), mkdir(poseDir, { recursive: true })]);
  const article = Buffer.from("这是一篇真实测试路径中的文章内容。", "utf8");
  const character = await transparentCharacter();
  const identityPath = path.join(ipDir, "naiyue.png");
  const posePath = path.join(poseDir, "presenting-standard-v1.png");
  await Promise.all([
    writeFile(path.join(runDir, "article.md"), article),
    writeFile(path.join(runDir, "prompt.md"), "真实封面规划 prompt"),
    writeFile(path.join(runDir, "content-card.md"), "# 内容卡\n\nReview: approved\n"),
    writeFile(identityPath, character),
    writeFile(posePath, character)
  ]);
  const variant = {
    variant_id: "presenting-standard-v1",
    file: "ip/poses/presenting/presenting-standard-v1.png",
    sha256: sha256(character),
    reviewed: true,
    layout_families: layoutFamilies,
    facing: "left",
    face_box: { x: 0.34, y: 0.08, width: 0.4, height: 0.42 },
    gesture_anchor: { x: 0.12, y: 0.5 },
    provenance: { kind: "test", reference_sha256: sha256(character), prompt_sha256: null, raw_artifact: null },
    identity_review: "test"
  };
  const manifest = {
    version: 2,
    identity: {
      id: "naiyue",
      file: "ip/naiyue.png",
      sha256: sha256(character),
      reviewed: true,
      core_traits: ["test"]
    },
    poses: [{ pose_id: "presenting", variants: [variant] }]
  };
  const spec = makeSpec({
    source: { article_path: "runs/real-article/article.md", article_sha256: sha256(article) }
  });
  return {
    spec,
    manifest,
    variant,
    characterPath: await realpath(posePath),
    runDir,
    identityPath: await realpath(identityPath)
  };
}
