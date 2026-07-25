import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(script, args) {
  return spawnSync(process.execPath, [path.join(projectRoot, "skills/naiyue-cover/scripts", script), ...args], {
    cwd: projectRoot,
    encoding: "utf8"
  });
}

test("render and validate-run CLIs produce the complete artifact set", async () => {
  const runId = `test-cli-${process.pid}`;
  const runDir = path.join(projectRoot, "runs", runId);
  try {
    await mkdir(runDir, { recursive: true });
    const article = Buffer.from("文章说明如何审阅、测试并输出有证据的结论。", "utf8");
    await Promise.all([
      writeFile(path.join(runDir, "article.md"), article),
      writeFile(path.join(runDir, "prompt.md"), "使用白板 profile 生成结构化 cover plan。"),
      writeFile(path.join(runDir, "content-card.md"), "# 内容卡\n\nReview: approved\n")
    ]);
    const spec = {
      version: 2,
      run_id: runId,
      source: {
        article_path: `runs/${runId}/article.md`,
        article_sha256: createHash("sha256").update(article).digest("hex")
      },
      profile_id: "naiyue-whiteboard",
      title: { lines: [{ segments: [
        { text: "让 Skill", emphasis: false },
        { text: "证明自己", emphasis: true }
      ] }] },
      core_concept: { summary: "受约束的证据循环", metaphor_id: "evidence-loop" },
      flow: { items: [
        { id: "claims", icon_id: "clipboard-check", label: "提取声称" },
        { id: "review", icon_id: "human-review", label: "人工确认" },
        { id: "test", icon_id: "sandbox-test", label: "循环实测" },
        { id: "verdict", icon_id: "evidence-verdict", label: "证据结论" }
      ] },
      character: { identity_id: "naiyue", pose_id: "presenting" },
      outputs: [{
        id: "cover-1280x720",
        platform_id: "custom-landscape",
        width: 1280,
        height: 720,
        pose_variant_id: "presenting-standard-v1"
      }]
    };
    await writeFile(path.join(runDir, "cover-spec.json"), `${JSON.stringify(spec, null, 2)}\n`);
    const rendered = run("render.mjs", ["--spec", `runs/${runId}/cover-spec.json`]);
    assert.equal(rendered.status, 0, rendered.stderr);
    const validated = run("validate-run.mjs", ["--run", runId]);
    assert.equal(validated.status, 0, validated.stderr);
    const report = JSON.parse(await readFile(path.join(runDir, "validation.json"), "utf8"));
    assert.equal(report.status, "mechanically-passed");
    assert.equal(report.human_status, "pending-final-cover-review");
    for (const relative of [
      "outputs/cover-1280x720.png",
      "previews/cover-1280x720-crop.png",
      "previews/cover-1280x720-safe-area.png",
      "artifacts/cover-1280x720-layers.json",
      "references.json",
      "contact-sheet.png"
    ]) {
      assert.ok((await readFile(path.join(runDir, relative))).length > 0, relative);
    }
  } finally {
    await rm(runDir, { recursive: true, force: true });
  }
});

test("validate-character requires real raw, prompt, and reference artifacts", async () => {
  const runId = `test-character-${process.pid}`;
  const attemptDir = path.join(projectRoot, "runs", runId, "character-candidates", "pointing", "attempt-1");
  try {
    await mkdir(attemptDir, { recursive: true });
    const source = path.join(projectRoot, "skills/naiyue-cover/assets/ip/poses/presenting/presenting-standard-v1.png");
    await Promise.all([
      copyFile(source, path.join(attemptDir, "raw.png")),
      copyFile(source, path.join(attemptDir, "candidate.png")),
      writeFile(path.join(attemptDir, "prompt.md"), "真实姿势 prompt"),
      writeFile(path.join(attemptDir, "references.json"), '{"identity":"naiyue"}\n')
    ]);
    const relative = path.relative(projectRoot, path.join(attemptDir, "candidate.png"));
    const result = run("validate-character.mjs", ["--candidate", relative]);
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(await readFile(path.join(attemptDir, "validation.json"), "utf8"));
    assert.equal(report.human_status, "pending-character-asset-review");
  } finally {
    await rm(path.join(projectRoot, "runs", runId), { recursive: true, force: true });
  }
});
