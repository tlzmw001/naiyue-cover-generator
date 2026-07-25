import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { approvedReview, makeV3Spec, sha256 } from "./v3-helpers.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillRoot = path.join(projectRoot, "skills", "naiyue-cover");

function run(script, args) {
  return spawnSync(process.execPath, [path.join(skillRoot, "scripts", script), ...args], {
    cwd: projectRoot,
    encoding: "utf8"
  });
}

test("V3 CLIs register a real artifact, render two sizes, adapt a crop, and preserve review gates", async () => {
  const runId = `test-v3-cli-${process.pid}`;
  const runDir = path.join(projectRoot, "runs", runId);
  const groupDir = path.join(runDir, "aspect-groups", "wide-191");
  const calibrationDir = path.join(runDir, "calibrations", "test-surface");
  try {
    await Promise.all([
      mkdir(path.join(runDir, "reviews"), { recursive: true }),
      mkdir(groupDir, { recursive: true }),
      mkdir(calibrationDir, { recursive: true })
    ]);
    const article = Buffer.from("文章说明如何让 Skill 通过审阅、沙箱实测和证据结论证明自己。");
    const contentCard = Buffer.from("# 内容卡\n\n标题：让 Skill / 自己证明自己\n\nReview: approved\n");
    const identityPath = path.join(skillRoot, "assets", "ip", "naiyue.png");
    const stylePath = path.join(skillRoot, "assets", "style-references", "whiteboard-primary.png");
    const [identity, style] = await Promise.all([readFile(identityPath), readFile(stylePath)]);
    const spec = makeV3Spec({
      run_id: runId,
      source: {
        article_path: `runs/${runId}/article.md`,
        article_sha256: sha256(article)
      },
      outputs: [
        {
          id: "cover-large",
          platform_id: "custom-landscape",
          width: 1200,
          height: 628,
          aspect_group_id: "wide-191",
          adaptation: { mode: "none" }
        },
        {
          id: "cover-small",
          platform_id: "custom-landscape",
          width: 600,
          height: 314,
          aspect_group_id: "wide-191",
          adaptation: {
            mode: "evidence-safe-padding",
            calibration_path: `runs/${runId}/calibrations/test-surface/calibration.json`
          }
        }
      ]
    });
    const specText = `${JSON.stringify(spec, null, 2)}\n`;
    const contentReview = approvedReview({
      checkpoint: "content-card-review",
      subjectPath: `runs/${runId}/content-card.md`,
      subjectSha256: sha256(contentCard)
    });
    const references = {
      version: 1,
      generator: "built-in-image_gen",
      references: [
        {
          role: "primary-style-authority",
          path: "skills/naiyue-cover/assets/style-references/whiteboard-primary.png",
          sha256: sha256(style)
        },
        {
          role: "mandatory-identity-reference",
          path: "skills/naiyue-cover/assets/ip/naiyue.png",
          sha256: sha256(identity)
        }
      ]
    };
    const source = await sharp({
      create: {
        width: 1735,
        height: 907,
        channels: 4,
        background: "#F6F0E5"
      }
    }).composite([{
      input: Buffer.from('<svg width="1735" height="907"><rect x="60" y="60" width="1615" height="787" fill="none" stroke="#1D1A17" stroke-width="12"/><circle cx="1380" cy="430" r="210" fill="#E65D7A"/></svg>')
    }]).png().toBuffer();
    const screenshot = await sharp({
      create: {
        width: 1200,
        height: 628,
        channels: 4,
        background: "#D8CBB7"
      }
    }).png().toBuffer();
    const calibration = {
      version: 1,
      id: "test-surface",
      platform_id: "custom-landscape",
      surface_id: "test-surface",
      source: {
        path: `runs/${runId}/calibrations/test-surface/source.png`,
        sha256: sha256(screenshot),
        width: 1200,
        height: 628
      },
      sample_upload: { width: 1200, height: 628 },
      visible_crop: { left: 0.08, top: 0.1, right: 0.92, bottom: 0.9 },
      basis: "visual-analysis-of-user-platform-screenshot",
      notes: "test-only calibration"
    };
    const calibrationText = `${JSON.stringify(calibration, null, 2)}\n`;
    const calibrationReview = approvedReview({
      checkpoint: "platform-calibration-review",
      subjectPath: `runs/${runId}/calibrations/test-surface/calibration.json`,
      subjectSha256: sha256(Buffer.from(calibrationText))
    });
    await Promise.all([
      writeFile(path.join(runDir, "article.md"), article),
      writeFile(path.join(runDir, "content-plan-prompt.md"), "真实内容规划 prompt"),
      writeFile(path.join(runDir, "content-card.md"), contentCard),
      writeFile(path.join(runDir, "cover-spec.json"), specText),
      writeFile(path.join(runDir, "reviews", "content-card.json"), `${JSON.stringify(contentReview, null, 2)}\n`),
      writeFile(path.join(groupDir, "prompt.md"), "真实完整封面 image_gen prompt"),
      writeFile(path.join(groupDir, "references.json"), `${JSON.stringify(references, null, 2)}\n`),
      writeFile(path.join(runDir, "generated-source.png"), source),
      writeFile(path.join(calibrationDir, "source.png"), screenshot),
      writeFile(path.join(calibrationDir, "calibration.json"), calibrationText),
      writeFile(path.join(calibrationDir, "review.json"), `${JSON.stringify(calibrationReview, null, 2)}\n`)
    ]);

    const guarded = run("guard-cover-attempt.mjs", ["--run", runId, "--issue", "wide-191"]);
    assert.equal(guarded.status, 0, guarded.stderr);
    const registered = run("register-master.mjs", [
      "--spec", `runs/${runId}/cover-spec.json`,
      "--aspect-group", "wide-191",
      "--source", `runs/${runId}/generated-source.png`
    ]);
    assert.equal(registered.status, 0, registered.stderr);
    for (const name of ["prompt.md", "references.json", "raw.png", "master.png", "artifact.json"]) {
      assert.ok(
        (await readFile(path.join(groupDir, "attempts", "attempt-1", name))).length > 0,
        `attempt snapshot ${name}`
      );
    }
    const duplicateRegistration = run("register-master.mjs", [
      "--spec", `runs/${runId}/cover-spec.json`,
      "--aspect-group", "wide-191",
      "--source", `runs/${runId}/generated-source.png`
    ]);
    assert.notEqual(duplicateRegistration.status, 0);
    assert.match(duplicateRegistration.stderr, /attempt-1 is already registered/i);
    const master = await readFile(path.join(groupDir, "master.png"));
    const title = ["让 Skill", "自己证明自己"];
    const aiReview = {
      version: 1,
      status: "passed",
      title_expected: title,
      title_observed: title,
      title_exact: true,
      extra_text: [],
      identity: {
        status: "passed",
        checked_traits: [
          "silver-pink-twin-tails",
          "pink-bow",
          "ai-hair-clip",
          "cyan-headset-and-microphone",
          "green-eyes",
          "white-sailor-uniform",
          "pink-neckerchief"
        ]
      },
      pose: { status: "passed", pose_id: "pointing", intent_observed: true },
      flow: { status: "passed", item_ids: ["claims", "review", "test", "verdict"] },
      style: { status: "passed", profile_id: "naiyue-whiteboard" },
      defects: []
    };
    const fullReview = approvedReview({
      checkpoint: "full-cover-review",
      subjectPath: `runs/${runId}/aspect-groups/wide-191/master.png`,
      subjectSha256: sha256(master)
    });
    await writeFile(path.join(groupDir, "ai-review.json"), `${JSON.stringify(aiReview, null, 2)}\n`);
    const blockedWithoutHumanReview = run("render-v3.mjs", ["--spec", `runs/${runId}/cover-spec.json`]);
    assert.notEqual(blockedWithoutHumanReview.status, 0);
    assert.match(blockedWithoutHumanReview.stderr, /full-cover-review review is required/i);
    await writeFile(path.join(groupDir, "user-review.json"), `${JSON.stringify(fullReview, null, 2)}\n`);

    const rendered = run("render-v3.mjs", ["--spec", `runs/${runId}/cover-spec.json`]);
    assert.equal(rendered.status, 0, rendered.stderr);
    const firstHashes = await Promise.all([
      readFile(path.join(runDir, "outputs", "cover-large.png")).then(sha256),
      readFile(path.join(runDir, "outputs", "cover-small.png")).then(sha256)
    ]);
    const rerendered = run("render-v3.mjs", ["--spec", `runs/${runId}/cover-spec.json`]);
    assert.equal(rerendered.status, 0, rerendered.stderr);
    const secondHashes = await Promise.all([
      readFile(path.join(runDir, "outputs", "cover-large.png")).then(sha256),
      readFile(path.join(runDir, "outputs", "cover-small.png")).then(sha256)
    ]);
    assert.deepEqual(secondHashes, firstHashes);
    const pending = run("validate-v3-run.mjs", ["--run", runId]);
    assert.equal(pending.status, 0, pending.stderr);
    assert.equal(JSON.parse(pending.stdout).human_status, "pending-final-output-review");

    for (const [id, width, height] of [
      ["cover-large", 1200, 628],
      ["cover-small", 600, 314]
    ]) {
      const output = await sharp(path.join(runDir, "outputs", `${id}.png`)).metadata();
      assert.equal(output.width, width);
      assert.equal(output.height, height);
      for (const relative of [
        `artifacts/${id}.json`,
        `previews/${id}-crop-overlay.png`,
        `previews/${id}-visible.png`
      ]) {
        assert.ok((await readFile(path.join(runDir, relative))).length > 0, relative);
      }
    }

    const referencesBuffer = await readFile(path.join(runDir, "references.json"));
    const finalReview = approvedReview({
      checkpoint: "final-output-review",
      subjectPath: `runs/${runId}/references.json`,
      subjectSha256: sha256(referencesBuffer)
    });
    await writeFile(
      path.join(runDir, "reviews", "final-output.json"),
      `${JSON.stringify(finalReview, null, 2)}\n`
    );
    const accepted = run("validate-v3-run.mjs", ["--run", runId]);
    assert.equal(accepted.status, 0, accepted.stderr);
    assert.equal(JSON.parse(accepted.stdout).human_status, "accepted");
  } finally {
    await rm(runDir, { recursive: true, force: true });
  }
});
