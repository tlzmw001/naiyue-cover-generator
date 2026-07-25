import { CoverError } from "./spec-validator.mjs";

function box(x, y, width, height) {
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height))
  };
}

export function inside(inner, outer) {
  return inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height;
}

export function normalizedBox(value, width, height) {
  return box(value.left * width, value.top * height, (value.right - value.left) * width, (value.bottom - value.top) * height);
}

export function selectLayoutName(width, height, config) {
  const ratio = width / height;
  for (const name of ["ultrawide", "standard", "compact"]) {
    const current = config.layouts[name];
    const upper = name === "ultrawide" ? ratio <= current.max_ratio : ratio < current.max_ratio;
    if (ratio >= current.min_ratio && upper) return name;
  }
  throw new CoverError("LAYOUT_CONSTRAINT_FAILED", `unsupported aspect ratio: ${ratio.toFixed(3)}`);
}

export function computeLayout(width, height, config, preset, layoutName = null) {
  const name = layoutName ?? selectLayoutName(width, height, config);
  const settings = config.layouts[name];
  if (!settings) throw new CoverError("LAYOUT_CONSTRAINT_FAILED", `unknown layout: ${name}`);
  const safe = normalizedBox(preset.safe_area, width, height);
  const gap = Math.max(12, Math.round(height * settings.region_gap));
  const characterWidth = Math.floor(width * settings.character_width);
  const character = box(safe.x + safe.width - characterWidth, safe.y, characterWidth, safe.height);
  const contentWidth = Math.min(
    Math.round(width * settings.content_width),
    character.x - safe.x - gap
  );
  if (contentWidth <= 0) throw new CoverError("LAYOUT_CONSTRAINT_FAILED", "content and character regions overlap");
  const titleInset = Math.max(12, Math.round(width * 0.02));
  const titleHeight = Math.round(safe.height * settings.title_height);
  const title = box(safe.x + titleInset, safe.y, contentWidth - titleInset, titleHeight);
  const diagram = box(safe.x, title.y + title.height + gap, contentWidth, safe.y + safe.height - title.y - title.height - gap);
  const coreConcept = box(
    diagram.x + diagram.width * 0.66,
    diagram.y,
    diagram.width * 0.31,
    Math.max(64, diagram.height * 0.38)
  );
  const flowY = diagram.y + diagram.height * 0.42;
  const flow = box(diagram.x, flowY, diagram.width, diagram.y + diagram.height - flowY);
  const boxes = { safe, title, diagram, core_concept: coreConcept, flow, character };
  for (const [label, current] of Object.entries(boxes)) {
    if (!inside(current, safe) && label !== "safe") {
      throw new CoverError("LAYOUT_CONSTRAINT_FAILED", `${label} is outside platform safe area`);
    }
  }
  return { name, width, height, settings, boxes };
}

function arrowsFor(nodes) {
  return nodes.slice(0, -1).map((node, index) => {
    const next = nodes[index + 1];
    return {
      x1: node.box.x + node.box.width,
      y1: node.box.y + node.box.height / 2,
      x2: next.box.x,
      y2: next.box.y + next.box.height / 2
    };
  });
}

export function layoutFlow(items, flowBox, layout, config) {
  const gap = Math.max(12, Math.round(layout.height * config.diagram.gap_ratio));
  const nodeWidth = (flowBox.width - gap * (items.length - 1)) / items.length;
  const nodeSize = Math.min(flowBox.height * 0.78, nodeWidth * 0.78);
  const y = flowBox.y + (flowBox.height - nodeSize) / 2;
  const nodes = items.map((item, index) => ({
    ...item,
    box: box(flowBox.x + index * (nodeWidth + gap) + (nodeWidth - nodeSize) / 2, y, nodeSize, nodeSize)
  }));
  return { nodes, arrows: arrowsFor(nodes) };
}

export function mapNormalizedAssetBox(assetBox, renderedBox) {
  return box(
    renderedBox.x + assetBox.x * renderedBox.width,
    renderedBox.y + assetBox.y * renderedBox.height,
    assetBox.width * renderedBox.width,
    assetBox.height * renderedBox.height
  );
}
