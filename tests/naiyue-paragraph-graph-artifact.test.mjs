import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  loadRegisteredGraphMaster,
  registerGraphMaster,
  renderGraphOutput
} from "../skills/naiyue-paragraph-graph/scripts/lib/artifact-pipeline.mjs";
import { loadGraphRuntime } from "../skills/naiyue-paragraph-graph/scripts/lib/config-loader.mjs";
import { sha256File } from "../skills/naiyue-cover/scripts/lib/spec-validator.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const graphRoot = path.join(projectRoot, "skills", "naiyue-paragraph-graph");
const runtime = await loadGraphRuntime(projectRoot, graphRoot);

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

test("registers immutable graph artifacts and derives exact same-ratio outputs", async () => {
  const runDir = await mkdtemp(path.join(os.tmpdir(), "naiyue-paragraph-artifact-"));
  const group = { id: "wide-169", master_output_id: "large" };
  const masterOutput = { id: "large", width: 1600, height: 900 };
  const groupDir = path.join(runDir, "aspect-groups", group.id);
  await mkdir(groupDir, { recursive: true });
  const raw = await sharp({
    create: { width: 1600, height: 900, channels: 4, background: "#F6F0E5" }
  }).png().toBuffer();
  const sourcePath = path.join(runDir, "generated.png");
  const references = {
    version: 1,
    generator: "built-in-image_gen",
    references: [
      {
        role: "primary-style-authority",
        path: path.relative(projectRoot, runtime.stylePath),
        sha256: await sha256File(runtime.stylePath)
      },
      {
        role: "mandatory-identity-reference",
        path: path.relative(projectRoot, runtime.identityPath),
        sha256: runtime.shared.ipManifest.identity.sha256
      }
    ]
  };
  await Promise.all([
    writeFile(path.join(runDir, "graph-attempts.json"), JSON.stringify({
      version: 1,
      issues: { "wide-169": { attempts: 1, status: "active" } }
    })),
    writeFile(path.join(groupDir, "prompt.md"), "真实段落图 prompt"),
    writeFile(path.join(groupDir, "references.json"), `${JSON.stringify(references, null, 2)}\n`),
    writeFile(sourcePath, raw)
  ]);
  const registered = await registerGraphMaster({
    sourcePath,
    projectRoot,
    runDir,
    group,
    masterOutput,
    runtime
  });
  assert.equal(registered.artifact.normalization.scale_x, registered.artifact.normalization.scale_y);
  for (const name of ["prompt.md", "references.json", "raw.png", "master.png", "artifact.json"]) {
    assert.ok((await readFile(path.join(groupDir, "attempts", "attempt-1", name))).length > 0, name);
  }
  await assert.rejects(
    registerGraphMaster({ sourcePath, projectRoot, runDir, group, masterOutput, runtime }),
    /attempt-1 is already registered/i
  );

  const loaded = await loadRegisteredGraphMaster({
    projectRoot,
    runDir,
    group,
    masterOutput
  });
  const output = { id: "small", width: 800, height: 450 };
  const first = await renderGraphOutput(loaded.masterBuffer, output);
  const second = await renderGraphOutput(loaded.masterBuffer, output);
  const metadata = await sharp(first.buffer).metadata();
  assert.equal(metadata.width, 800);
  assert.equal(metadata.height, 450);
  assert.equal(first.transform.scale_x, first.transform.scale_y);
  assert.equal(first.transform.direct_stretch, false);
  assert.equal(sha256(first.buffer), sha256(second.buffer));
});

test("refuses to derive a different aspect ratio from an approved master", async () => {
  const master = await sharp({
    create: { width: 1600, height: 900, channels: 4, background: "#F6F0E5" }
  }).png().toBuffer();
  await assert.rejects(
    renderGraphOutput(master, { id: "wrong", width: 800, height: 451 }),
    /ratio differs/i
  );
});
