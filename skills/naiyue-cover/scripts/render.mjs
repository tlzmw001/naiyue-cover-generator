#!/usr/bin/env node
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRuntimeConfig, resolvePlatform } from "./lib/config-loader.mjs";
import { createContactSheet } from "./lib/contact-sheet.mjs";
import { createPreviews } from "./lib/crop-preview.mjs";
import { atomicWrite, validateOutputBuffer } from "./lib/output-validator.mjs";
import { renderCover } from "./lib/renderer.mjs";
import { CoverError, readJson, resolveProjectInputs } from "./lib/spec-validator.mjs";
import { renderFontProbe } from "./lib/text-layer.mjs";

function parseArgs(argv) {
  if (argv.length !== 2 || argv[0] !== "--spec") {
    throw new CoverError("INVALID_ARGUMENTS", "usage: render.mjs --spec runs/<run-id>/cover-spec.json");
  }
  return argv[1];
}

function within(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function requirePlanningArtifacts(runDir) {
  for (const name of ["prompt.md", "content-card.md"]) {
    const content = await readFile(path.join(runDir, name), "utf8").catch(() => "");
    if (!content.trim()) throw new CoverError("BLOCKED_INPUT", `${name} is required before rendering`);
  }
}

async function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(scriptDir, "../../..");
  const skillRoot = path.join(projectRoot, "skills/naiyue-cover");
  const argument = parseArgs(process.argv.slice(2));
  if (path.isAbsolute(argument)) throw new CoverError("INVALID_PATH", "spec path must be project-relative");
  const specPath = await realpath(path.join(projectRoot, argument));
  const runsRoot = await realpath(path.join(projectRoot, "runs"));
  if (!within(specPath, runsRoot) || path.basename(specPath) !== "cover-spec.json") {
    throw new CoverError("INVALID_PATH", "spec must be runs/<run-id>/cover-spec.json");
  }
  const spec = await readJson(specPath, "cover spec");
  const runDir = path.join(projectRoot, "runs", spec.run_id);
  await requirePlanningArtifacts(runDir);
  const { config, profile, platforms, ipManifest } = await loadRuntimeConfig(skillRoot);
  const { posePaths, poseVariants } = await resolveProjectInputs(
    spec,
    projectRoot,
    ipManifest,
    config,
    platforms
  );
  try {
    await readFile(config.font.file);
    await renderFontProbe(config);
  } catch (error) {
    throw new CoverError("BLOCKED_FONT", `font preflight failed: ${error.message}`);
  }

  const entries = [];
  const reports = [];
  const references = {
    version: 1,
    article: spec.source,
    profile: {
      id: profile.id,
      path: "skills/naiyue-cover/references/visual-profiles/naiyue-whiteboard.yaml"
    },
    identity: {
      id: ipManifest.identity.id,
      path: `skills/naiyue-cover/assets/${ipManifest.identity.file}`,
      sha256: ipManifest.identity.sha256
    },
    outputs: []
  };
  for (const output of spec.outputs) {
    const preset = resolvePlatform(platforms, output.platform_id);
    const characterPath = posePaths.get(output.pose_variant_id);
    const poseVariant = poseVariants.get(output.pose_variant_id);
    const rendered = await renderCover({
      spec,
      output,
      config,
      profile,
      preset,
      characterPath,
      poseVariant
    });
    const report = await validateOutputBuffer(
      rendered.buffer,
      output,
      rendered.report,
      spec,
      profile,
      poseVariant
    );
    const previews = await createPreviews(rendered.buffer, output, preset, profile);
    await Promise.all([
      atomicWrite(path.join(runDir, "outputs", `${output.id}.png`), rendered.buffer),
      atomicWrite(path.join(runDir, "artifacts", `${output.id}-layers.json`), `${JSON.stringify(rendered.layerArtifact, null, 2)}\n`),
      atomicWrite(path.join(runDir, "previews", `${output.id}-crop.png`), previews.cropBuffer),
      atomicWrite(path.join(runDir, "previews", `${output.id}-safe-area.png`), previews.safeBuffer)
    ]);
    entries.push({ ...output, buffer: rendered.buffer });
    reports.push({ ...report, crop_box: previews.cropBox });
    references.outputs.push({
      output_id: output.id,
      platform_id: output.platform_id,
      pose_variant_id: output.pose_variant_id,
      pose_sha256: poseVariant.sha256
    });
  }
  const validation = {
    version: 2,
    status: "mechanically-passed",
    human_status: "pending-final-cover-review",
    run_id: spec.run_id,
    outputs: reports
  };
  await Promise.all([
    atomicWrite(path.join(runDir, "references.json"), `${JSON.stringify(references, null, 2)}\n`),
    atomicWrite(path.join(runDir, "validation.json"), `${JSON.stringify(validation, null, 2)}\n`),
    createContactSheet(entries, config).then((buffer) => atomicWrite(path.join(runDir, "contact-sheet.png"), buffer))
  ]);
  process.stdout.write(`${JSON.stringify({ status: validation.status, human_status: validation.human_status, run_id: spec.run_id, outputs: reports.length })}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.code ?? "RENDER_FAILED"}: ${error.message}\n`);
  process.exitCode = 1;
});
