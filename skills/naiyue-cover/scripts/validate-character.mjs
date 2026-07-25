#!/usr/bin/env node
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { loadRuntimeConfig } from "./lib/config-loader.mjs";
import { atomicWrite } from "./lib/output-validator.mjs";
import { CoverError, sha256File, validateTransparentPng } from "./lib/spec-validator.mjs";

function parseArgs(argv) {
  if (argv.length !== 2 || argv[0] !== "--candidate") {
    throw new CoverError("INVALID_ARGUMENTS", "usage: validate-character.mjs --candidate runs/<run>/character-candidates/<issue>/attempt-<n>/candidate.png");
  }
  return argv[1];
}

async function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(scriptDir, "../../..");
  const skillRoot = path.join(projectRoot, "skills/naiyue-cover");
  const argument = parseArgs(process.argv.slice(2));
  if (path.isAbsolute(argument)) throw new CoverError("INVALID_PATH", "candidate path must be project-relative");
  const candidate = await realpath(path.join(projectRoot, argument));
  const relative = path.relative(path.join(projectRoot, "runs"), candidate);
  const parts = relative.split(path.sep);
  if (
    parts.length !== 5 ||
    parts[1] !== "character-candidates" ||
    !/^attempt-[1-3]$/.test(parts[3]) ||
    parts[4] !== "candidate.png" ||
    parts.some((part) => part === "..")
  ) {
    throw new CoverError("INVALID_PATH", "candidate must use the canonical character-candidates attempt path");
  }
  const attemptDir = path.dirname(candidate);
  for (const name of ["prompt.md", "references.json", "raw.png"]) {
    const file = path.join(attemptDir, name);
    const data = await readFile(file).catch(() => null);
    if (!data || data.length === 0) throw new CoverError("BLOCKED_CHARACTER_ASSET", `${name} is required`);
  }
  const { config } = await loadRuntimeConfig(skillRoot);
  const metadata = await validateTransparentPng(candidate, config, "character candidate");
  const raw = await sharp(path.join(attemptDir, "raw.png")).metadata();
  if (raw.format !== "png") throw new CoverError("BLOCKED_CHARACTER_ASSET", "raw artifact must be PNG");
  const report = {
    version: 1,
    status: "mechanically-passed",
    human_status: "pending-character-asset-review",
    candidate: path.relative(projectRoot, candidate),
    width: metadata.width,
    height: metadata.height,
    sha256: await sha256File(candidate),
    checks: ["png", "alpha", "nonempty", "transparent-border", "raw-artifact", "prompt", "references"]
  };
  await atomicWrite(path.join(attemptDir, "validation.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.code ?? "CHARACTER_VALIDATION_FAILED"}: ${error.message}\n`);
  process.exitCode = 1;
});
