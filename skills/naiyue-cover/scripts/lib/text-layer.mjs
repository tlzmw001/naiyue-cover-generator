import { createHash } from "node:crypto";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { CoverError } from "./spec-validator.mjs";

export function escapePango(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function titleText(title) {
  return title.lines.map((line) => line.segments.map((segment) => segment.text).join(""));
}

function segmentMarkup(segment, profile) {
  const color = profile.colors[segment.emphasis ? "coral" : "charcoal"];
  const weight = segment.emphasis ? "ultrabold" : "bold";
  return `<span foreground="${color}" weight="${weight}">${escapePango(segment.text)}</span>`;
}

export function ensureFontEnvironment(config) {
  process.env.FONTCONFIG_FILE = fileURLToPath(new URL(`../../assets/${config.font.fontconfig_file}`, import.meta.url));
}

async function renderMarkup(markup, config, fontSize) {
  ensureFontEnvironment(config);
  return sharp({
    text: {
      text: markup,
      font: `${config.font.family} ${fontSize}`,
      fontfile: config.font.file,
      rgba: true,
      dpi: 72,
      wrap: "none",
      align: "left"
    }
  }).png().toBuffer({ resolveWithObject: true });
}

async function renderSegments(line, config, profile, fontSize) {
  const segments = [];
  for (const segment of line.segments) {
    const rendered = await renderMarkup(segmentMarkup(segment, profile), config, fontSize);
    segments.push({ ...segment, buffer: rendered.data, info: rendered.info });
  }
  return {
    segments,
    info: {
      width: segments.reduce((total, segment) => total + segment.info.width, 0),
      height: Math.max(...segments.map((segment) => segment.info.height))
    },
    fontSize
  };
}

export async function fitTitleLine(line, box, config, profile) {
  for (let fontSize = config.title.max_font_size; fontSize >= config.title.min_font_size; fontSize -= config.title.font_size_step) {
    const rendered = await renderSegments(line, config, profile, fontSize);
    if (rendered.info.width <= box.width && rendered.info.height <= box.height) return rendered;
  }
  throw new CoverError("LAYOUT_CONSTRAINT_FAILED", "title line cannot fit at minimum font size");
}

function randomFor(seed) {
  let state = Number.parseInt(createHash("sha256").update(seed).digest("hex").slice(0, 8), 16);
  return () => {
    state = (state * 1103515245 + 12345) >>> 0;
    return state / 0x100000000;
  };
}

export async function roughenTitle(buffer, info, seed) {
  const random = randomFor(seed);
  const marks = [];
  const count = Math.max(28, Math.round((info.width * info.height) / 2300));
  for (let index = 0; index < count; index += 1) {
    const x = Math.round(random() * info.width);
    const y = Math.round(random() * info.height);
    const radius = 1 + random() * 2;
    const length = 3 + random() * 9;
    marks.push(`<path d="M${x - length / 2} ${y}l${length} ${(random() - 0.5) * 3}" stroke="#000" stroke-width="${radius}" stroke-linecap="round" stroke-opacity="${0.25 + random() * 0.25}"/>`);
  }
  const scratch = Buffer.from(`<svg width="${info.width}" height="${info.height}" xmlns="http://www.w3.org/2000/svg">${marks.join("")}</svg>`);
  return sharp(buffer).composite([{ input: scratch, blend: "dest-out" }]).png().toBuffer();
}

export async function renderFontProbe(config) {
  const rendered = await renderMarkup(`<span foreground="#1D1A17" weight="bold">${escapePango(config.font.probe)}</span>`, config, 48);
  if (rendered.info.width < 1 || rendered.info.height < 1) {
    throw new CoverError("BLOCKED_FONT", "Chinese font probe produced an empty image");
  }
  return rendered.data;
}
