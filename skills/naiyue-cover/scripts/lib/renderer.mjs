import { createHash } from "node:crypto";
import sharp from "sharp";
import { computeLayout, layoutFlow, mapNormalizedAssetBox } from "./layout.mjs";
import { CoverError } from "./spec-validator.mjs";
import { fitTitleLine, roughenTitle, titleText } from "./text-layer.mjs";
import { backgroundSvg, contentSvg, underlineSvg } from "./whiteboard-svg.mjs";

function union(boxes) {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y };
}

async function characterLayer(characterPath, baseBox, variant) {
  const metadata = await sharp(characterPath).metadata();
  const scale = Math.min(baseBox.width / metadata.width, baseBox.height / metadata.height);
  const target = {
    width: Math.max(1, Math.round(metadata.width * scale)),
    height: Math.max(1, Math.round(metadata.height * scale))
  };
  const resized = await sharp(characterPath).resize({
    width: target.width,
    height: target.height,
    fit: "inside"
  }).png().toBuffer({ resolveWithObject: true });
  const box = {
    x: baseBox.x + baseBox.width - resized.info.width,
    y: baseBox.y + baseBox.height - resized.info.height,
    width: resized.info.width,
    height: resized.info.height
  };
  const face = mapNormalizedAssetBox(variant.face_box, box);
  const gesture = {
    x: Math.round(box.x + variant.gesture_anchor.x * box.width),
    y: Math.round(box.y + variant.gesture_anchor.y * box.height)
  };
  return {
    buffer: resized.data,
    box,
    face,
    gesture,
    transform: {
      source_width: metadata.width,
      source_height: metadata.height,
      scale_x: scale,
      scale_y: scale
    }
  };
}

export async function renderCover({ spec, output, config, profile, preset, characterPath, poseVariant }) {
  const layout = computeLayout(output.width, output.height, config, preset);
  if (!poseVariant.layout_families.includes(layout.name)) {
    throw new CoverError("BLOCKED_CHARACTER_ASSET", `${output.pose_variant_id} does not support ${layout.name} layout`);
  }
  const flowLayout = layoutFlow(spec.flow.items, layout.boxes.flow, layout, config);
  const character = await characterLayer(characterPath, layout.boxes.character, poseVariant);
  const seed = createHash("sha256").update(`${spec.run_id}:${profile.id}:${profile.version}:${output.id}`).digest("hex");
  const overlays = [];
  const titleLineGap = Math.round(output.height * config.title.line_gap_ratio);
  const titleScale = output.height / 720;
  const titleConfig = {
    ...config,
    title: {
      ...config.title,
      max_font_size: Math.round(config.title.max_font_size * titleScale),
      min_font_size: Math.round(config.title.min_font_size * titleScale),
      font_size_step: Math.max(2, Math.round(config.title.font_size_step * titleScale))
    }
  };
  const fittedLines = [];
  for (const [lineIndex, line] of spec.title.lines.entries()) {
    fittedLines.push(await fitTitleLine(line, {
      ...layout.boxes.title,
      height: Math.floor((layout.boxes.title.height - titleLineGap * (spec.title.lines.length - 1)) / spec.title.lines.length)
    }, titleConfig, profile));
  }
  const titleSegments = [];
  let currentY = layout.boxes.title.y + Math.round(output.height * 0.018);
  for (const [lineIndex, rendered] of fittedLines.entries()) {
    let currentX = layout.boxes.title.x;
    for (const [segmentIndex, segment] of rendered.segments.entries()) {
      const top = currentY + Math.round((rendered.info.height - segment.info.height) / 2);
      const actual = { x: currentX, y: top, width: segment.info.width, height: segment.info.height };
      const roughened = await roughenTitle(segment.buffer, segment.info, `${seed}:${lineIndex}:${segmentIndex}`);
      overlays.push({ input: roughened, left: actual.x, top: actual.y });
      titleSegments.push({ box: actual, emphasized: segment.emphasis });
      currentX += segment.info.width;
    }
    currentY += rendered.info.height + titleLineGap;
  }
  overlays.push({
    input: underlineSvg(output.width, output.height, titleSegments, profile, seed),
    left: 0,
    top: 0
  });
  overlays.push({
    input: contentSvg({
      width: output.width,
      height: output.height,
      layout,
      flowLayout,
      spec,
      profile,
      seed,
      gesture: character.gesture
    }),
    left: 0,
    top: 0
  });
  overlays.push({ input: character.buffer, left: character.box.x, top: character.box.y });
  const buffer = await sharp(backgroundSvg(output.width, output.height, profile))
    .composite(overlays)
    .png({ compressionLevel: 9, adaptiveFiltering: false })
    .toBuffer();
  const titleBox = union(titleSegments.map((segment) => segment.box));
  const firstFlow = flowLayout.nodes[0].box;
  const lastFlow = flowLayout.nodes.at(-1).box;
  const coreConceptBox = spec.core_concept.metaphor_id === "evidence-loop"
    ? {
        x: firstFlow.x,
        y: layout.boxes.core_concept.y,
        width: lastFlow.x + lastFlow.width - firstFlow.x,
        height: firstFlow.y - layout.boxes.core_concept.y + Math.round(firstFlow.height * 0.12)
      }
    : layout.boxes.core_concept;
  const report = {
    version: 2,
    output_id: output.id,
    platform_id: output.platform_id,
    profile_id: profile.id,
    layout: layout.name,
    safe_area: layout.boxes.safe,
    logical_boxes: {
      title: titleBox,
      core_concept: coreConceptBox,
      character: character.box,
      character_face: character.face,
      ...Object.fromEntries(flowLayout.nodes.map((node) => [`flow:${node.id}`, node.box]))
    },
    rendered_text: titleText(spec.title),
    extra_text: [],
    node_ids: spec.flow.items.map((item) => item.id),
    icon_ids: spec.flow.items.map((item) => item.icon_id),
    metaphor_id: spec.core_concept.metaphor_id,
    character_identity_id: spec.character.identity_id,
    pose_id: spec.character.pose_id,
    pose_variant_id: output.pose_variant_id,
    raster_transforms: [{ layer: "character", ...character.transform }],
    palette: profile.allowed_colors,
    primitives: ["paper", "paper-dots", "title-glyphs", "rough-underline", "line-icons", "rough-arrows", "character-raster"],
    seed
  };
  return { buffer, report, layerArtifact: report };
}
