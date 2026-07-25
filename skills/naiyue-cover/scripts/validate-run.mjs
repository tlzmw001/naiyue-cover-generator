#!/usr/bin/env node
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { CoverError, readJson, sha256File } from "./lib/spec-validator.mjs";

function parseArgs(argv) {
  if (argv.length !== 2 || argv[0] !== "--run") {
    throw new CoverError("INVALID_ARGUMENTS", "usage: validate-run.mjs --run <run-id>");
  }
  return argv[1];
}

async function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(scriptDir, "../../..");
  const runId = parseArgs(process.argv.slice(2));
  if (!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(runId)) throw new CoverError("INVALID_PATH", "run id is invalid");
  const runDir = await realpath(path.join(projectRoot, "runs", runId));
  const [spec, validation] = await Promise.all([
    readJson(path.join(runDir, "cover-spec.json"), "cover spec"),
    readJson(path.join(runDir, "validation.json"), "validation report")
  ]);
  if (validation.status !== "mechanically-passed" || validation.run_id !== runId) {
    throw new CoverError("RUN_VALIDATION_FAILED", "run has not passed mechanical validation");
  }
  for (const output of spec.outputs) {
    const outputPath = path.join(runDir, "outputs", `${output.id}.png`);
    const previewPath = path.join(runDir, "previews", `${output.id}-crop.png`);
    const safePath = path.join(runDir, "previews", `${output.id}-safe-area.png`);
    const artifactPath = path.join(runDir, "artifacts", `${output.id}-layers.json`);
    const report = validation.outputs.find((entry) => entry.output_id === output.id);
    if (!report || await sha256File(outputPath) !== report.sha256) {
      throw new CoverError("RUN_VALIDATION_FAILED", `${output.id} output hash changed`);
    }
    const [outputMeta, cropMeta, safeMeta, artifact] = await Promise.all([
      sharp(outputPath).metadata(),
      sharp(previewPath).metadata(),
      sharp(safePath).metadata(),
      readFile(artifactPath, "utf8").then(JSON.parse)
    ]);
    if (outputMeta.width !== output.width || outputMeta.height !== output.height) throw new CoverError("RUN_VALIDATION_FAILED", `${output.id} dimensions changed`);
    if (safeMeta.width !== output.width || safeMeta.height !== output.height) throw new CoverError("RUN_VALIDATION_FAILED", `${output.id} safe preview dimensions changed`);
    if (cropMeta.width !== report.crop_box.width || cropMeta.height !== report.crop_box.height) throw new CoverError("RUN_VALIDATION_FAILED", `${output.id} crop preview dimensions changed`);
    if (artifact.output_id !== output.id || artifact.pose_variant_id !== output.pose_variant_id) throw new CoverError("RUN_VALIDATION_FAILED", `${output.id} layer artifact is not wired`);
  }
  for (const name of ["prompt.md", "content-card.md", "references.json", "contact-sheet.png"]) {
    await readFile(path.join(runDir, name));
  }
  process.stdout.write(`${JSON.stringify({ status: "mechanically-passed", human_status: validation.human_status, run_id: runId, outputs: spec.outputs.length })}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.code ?? "RUN_VALIDATION_FAILED"}: ${error.message}\n`);
  process.exitCode = 1;
});
