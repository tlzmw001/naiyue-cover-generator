import { createHash } from "node:crypto";

function xml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function seededRandom(seed) {
  let state = Number.parseInt(createHash("sha256").update(seed).digest("hex").slice(0, 8), 16);
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function roughLine(line, color, width, random, jitter) {
  const paths = [];
  for (let pass = 0; pass < 2; pass += 1) {
    const j = () => (random() - 0.5) * jitter;
    paths.push(`<path d="M ${line.x1 + j()} ${line.y1 + j()} Q ${(line.x1 + line.x2) / 2 + j()} ${(line.y1 + line.y2) / 2 + j()} ${line.x2 + j()} ${line.y2 + j()}" fill="none" stroke="${xml(color)}" stroke-width="${width * (0.82 + random() * 0.28)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  return paths.join("");
}

function iconBody(iconId) {
  const paths = {
    "clipboard-check": '<rect x="25" y="18" width="50" height="66" rx="7"/><path d="M39 18v-7h22v7M37 52l10 10 20-24"/>',
    "human-review": '<circle cx="50" cy="31" r="16"/><path d="M22 82c3-24 15-35 28-35s25 11 28 35M67 63l8 8 15-17"/>',
    "sandbox-test": '<path d="M16 30h68v52H16zM16 30l15-14h38l15 14M35 56l9 9 21-23"/>',
    "evidence-verdict": '<path d="M23 14h54v72H23zM33 32h34M33 45h25M34 65l9 9 22-25"/>',
    lightbulb: '<path d="M33 62c-9-7-14-17-12-29 3-18 17-27 29-27s26 9 29 27c2 12-3 22-12 29l-5 8H38zM39 82h22M42 91h16"/>',
    document: '<path d="M23 10h38l16 16v64H23zM61 10v18h16M34 43h32M34 56h32M34 69h23"/>',
    loop: '<path d="M23 38c7-19 30-27 48-15l8 7M77 18l2 12-12 1M77 62c-7 19-30 27-48 15l-8-7M23 82l-2-12 12-1"/>',
    code: '<path d="M38 25L15 50l23 25M62 25l23 25-23 25M57 15L43 85"/>'
  };
  return paths[iconId];
}

function iconSvg(node, color, accent, lineWidth, index) {
  const scale = Math.min(node.box.width, node.box.height) / 100;
  const x = node.box.x + (node.box.width - 100 * scale) / 2;
  const y = node.box.y + (node.box.height - 100 * scale) / 2;
  const rotations = [-1.8, 1.2, -0.9, 1.7];
  return `<g transform="translate(${x + 50 * scale} ${y + 50 * scale}) rotate(${rotations[index] ?? 0}) translate(${-50 * scale} ${-50 * scale}) scale(${scale})">
    <ellipse cx="50" cy="50" rx="47" ry="46" fill="none" stroke="${xml(color)}" stroke-width="${lineWidth / scale * 0.75}"/>
    <ellipse cx="50.8" cy="49.3" rx="46.2" ry="47" fill="none" stroke="${xml(color)}" stroke-width="${lineWidth / scale * 0.34}" opacity="0.72"/>
    <path d="M18 82 Q50 89 82 82" fill="none" stroke="${xml(accent)}" stroke-width="10" stroke-linecap="round" opacity="0.56"/>
    <g transform="translate(13 13) scale(0.74)" fill="none" stroke="${xml(color)}" stroke-width="${lineWidth / scale * 1.15}" stroke-linecap="round" stroke-linejoin="round">${iconBody(node.icon_id)}</g>
  </g>`;
}

function metaphorSvg(box, metaphorId, colors, lineWidth) {
  const x = box.x + box.width * 0.12;
  const y = box.y + box.height * 0.10;
  const w = box.width * 0.74;
  const h = box.height * 0.76;
  const bodies = {
    "learning-path": `<path d="M${x} ${y + h} C${x + w * 0.2} ${y} ${x + w * 0.45} ${y + h * 1.4} ${x + w * 0.65} ${y + h * 0.3} S${x + w * 0.92} ${y + h * 0.1} ${x + w} ${y}"/><circle cx="${x}" cy="${y + h}" r="${lineWidth * 1.5}"/><path d="M${x + w * 0.93} ${y + h * 0.15}L${x + w} ${y}l-${w * 0.02} ${h * 0.25}"/>`,
    "build-cycle": `<path d="M${x + w * 0.2} ${y + h * 0.75}A${w * 0.3} ${h * 0.5} 0 1 1 ${x + w * 0.82} ${y + h * 0.38}"/><path d="M${x + w * 0.75} ${y + h * 0.16}l${w * 0.08} ${h * 0.22}-${w * 0.13} ${h * 0.07}"/><rect x="${x + w * 0.38}" y="${y + h * 0.32}" width="${w * 0.25}" height="${h * 0.38}" rx="${lineWidth}"/>`,
    "filter-funnel": `<path d="M${x} ${y}h${w}l-${w * 0.36} ${h * 0.55}v${h * 0.35}l-${w * 0.28} ${h * 0.1}V${y + h * 0.55}z"/><path d="M${x + w * 0.1} ${y + h * 0.18}h${w * 0.8}"/>`
  };
  return `<g fill="none" stroke="${xml(colors.charcoal)}" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round">${bodies[metaphorId]}</g>`;
}

function evidenceLoopSvg(nodes, coreBox, color, lineWidth, random, jitter) {
  const first = nodes[0].box;
  const last = nodes.at(-1).box;
  const start = { x: last.x + last.width * 0.68, y: last.y + lineWidth };
  const end = { x: first.x + first.width * 0.32, y: first.y + lineWidth };
  const top = coreBox.y + coreBox.height * 0.28;
  const paths = [];
  for (let pass = 0; pass < 2; pass += 1) {
    const j = () => (random() - 0.5) * jitter;
    paths.push(`<path d="M${start.x + j()} ${start.y + j()} C${start.x + j()} ${top + j()} ${end.x + j()} ${top + j()} ${end.x + j()} ${end.y + j()}" fill="none" stroke="${xml(color)}" stroke-width="${lineWidth * (0.78 + random() * 0.24)}" stroke-linecap="round"/>`);
  }
  paths.push(`<path d="M${end.x - lineWidth * 2.1} ${end.y - lineWidth * 2.6}L${end.x} ${end.y}l${lineWidth * 2.6}-${lineWidth * 1.7}" fill="none" stroke="${xml(color)}" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round"/>`);
  return paths.join("");
}

export function backgroundSvg(width, height, profile) {
  const { colors, paper } = profile;
  const dots = [];
  for (let y = paper.dot_spacing / 2; y < height; y += paper.dot_spacing) {
    for (let x = paper.dot_spacing / 2; x < width; x += paper.dot_spacing) {
      dots.push(`<circle cx="${x}" cy="${y}" r="${paper.dot_radius}" fill="${xml(colors.paper_fiber)}"/>`);
    }
  }
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <filter id="paper-noise" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed="17"/>
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer><feFuncA type="table" tableValues="0 0.10"/></feComponentTransfer>
      </filter>
    </defs>
    <rect width="${width}" height="${height}" fill="${xml(colors.paper)}"/>
    <rect width="${width}" height="${height}" fill="${xml(colors.paper_fiber)}" filter="url(#paper-noise)" opacity="0.28"/>
    <g opacity="${paper.fiber_opacity * 0.45}">${dots.join("")}</g>
  </svg>`);
}

export function contentSvg({ width, height, layout, flowLayout, spec, profile, seed, gesture }) {
  const random = seededRandom(seed);
  const lineWidth = Math.max(3, height * profile.handdrawn.line_width_ratio);
  const jitter = Math.max(2, height * profile.handdrawn.jitter_ratio);
  const arrows = flowLayout.arrows.map((arrow) => {
    const shortened = { ...arrow, x1: arrow.x1 + jitter, x2: arrow.x2 - jitter };
    return roughLine(shortened, profile.colors.charcoal, lineWidth, random, jitter) +
      `<path d="M${shortened.x2 - lineWidth * 2} ${shortened.y2 - lineWidth * 1.5}L${shortened.x2} ${shortened.y2}l-${lineWidth * 2} ${lineWidth * 1.5}" fill="none" stroke="${profile.colors.charcoal}" stroke-width="${lineWidth}" stroke-linecap="round"/>`;
  }).join("");
  const icons = flowLayout.nodes.map((node, index) =>
    iconSvg(node, profile.colors.charcoal, index % 2 === 0 ? profile.colors.coral : profile.colors.cyan, lineWidth, index)
  ).join("");
  const interaction = gesture ? [
    { x1: gesture.x - jitter * 6.5, y1: gesture.y - jitter * 2.3, x2: gesture.x - jitter * 2.2, y2: gesture.y - jitter * 0.8 },
    { x1: gesture.x - jitter * 7.2, y1: gesture.y, x2: gesture.x - jitter * 2.4, y2: gesture.y },
    { x1: gesture.x - jitter * 6.5, y1: gesture.y + jitter * 2.3, x2: gesture.x - jitter * 2.2, y2: gesture.y + jitter * 0.8 }
  ].map((line) => roughLine(line, profile.colors.cyan, Math.max(2, lineWidth * 0.68), random, jitter * 0.6)).join("") : "";
  const metaphor = spec.core_concept.metaphor_id === "evidence-loop"
    ? evidenceLoopSvg(flowLayout.nodes, layout.boxes.core_concept, profile.colors.charcoal, lineWidth, random, jitter)
    : metaphorSvg(layout.boxes.core_concept, spec.core_concept.metaphor_id, profile.colors, lineWidth);
  const safe = layout.boxes.safe;
  const frameLines = [
    { x1: safe.x, y1: safe.y, x2: safe.x + safe.width, y2: safe.y },
    { x1: safe.x + safe.width, y1: safe.y, x2: safe.x + safe.width, y2: safe.y + safe.height },
    { x1: safe.x + safe.width, y1: safe.y + safe.height, x2: safe.x, y2: safe.y + safe.height },
    { x1: safe.x, y1: safe.y + safe.height, x2: safe.x, y2: safe.y }
  ];
  const frame = frameLines.map((line) => roughLine(line, profile.colors.charcoal, Math.max(2, lineWidth * 0.48), random, jitter * 1.8)).join("") +
    frameLines.map((line) => roughLine({ x1: line.x1 + jitter * 0.8, y1: line.y1 + jitter * 0.7, x2: line.x2 + jitter * 0.8, y2: line.y2 + jitter * 0.7 }, profile.colors.charcoal, Math.max(1, lineWidth * 0.22), random, jitter * 1.4)).join("");
  const tape = `<g fill="${profile.colors.coral}" opacity="0.82">
    <path d="M${safe.x - jitter * 3} ${safe.y + jitter * 7}l${jitter * 11} ${-jitter * 4} ${jitter * 3} ${jitter * 7}-${jitter * 11} ${jitter * 4}z"/>
    <path d="M${safe.x + safe.width - jitter * 11} ${safe.y - jitter * 2}l${jitter * 12} ${jitter * 4}-${jitter * 3} ${jitter * 7}-${jitter * 12}-${jitter * 4}z"/>
  </g>`;
  const accents = `<g stroke="${profile.colors.coral}" stroke-width="${lineWidth}" stroke-linecap="round">
    <path d="M${layout.boxes.title.x + layout.boxes.title.width * 0.84} ${layout.boxes.title.y + layout.boxes.title.height * 0.70}l${jitter * 4}-${jitter * 3}"/>
    <path d="M${layout.boxes.title.x + layout.boxes.title.width * 0.88} ${layout.boxes.title.y + layout.boxes.title.height * 0.75}l${jitter * 5}-${jitter}"/>
  </g>`;
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    ${frame}${tape}${accents}
    ${metaphor}
    ${arrows}${icons}${interaction}
  </svg>`);
}

export function underlineSvg(width, height, lines, profile, seed) {
  const random = seededRandom(`${seed}:underline`);
  const paths = [];
  for (const line of lines.filter((entry) => entry.emphasized)) {
    for (let pass = 0; pass < profile.typography.underline_strokes; pass += 1) {
      paths.push(roughLine(
        { x1: line.box.x, y1: line.box.y + line.box.height + pass * 2, x2: line.box.x + line.box.width, y2: line.box.y + line.box.height + pass * 2 },
        profile.colors.coral,
        Math.max(3, height * 0.006),
        random,
        Math.max(2, height * 0.003)
      ));
    }
  }
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${paths.join("")}</svg>`);
}
