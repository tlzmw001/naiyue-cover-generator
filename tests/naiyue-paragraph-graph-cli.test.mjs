import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { requiredText } from "../skills/naiyue-paragraph-graph/scripts/lib/spec-validator.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const graphRoot = path.join(projectRoot, "skills", "naiyue-paragraph-graph");
const coverRoot = path.join(projectRoot, "skills", "naiyue-cover");

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

function run(script, args) {
  return spawnSync(process.execPath, [path.join(graphRoot, "scripts", script), ...args], {
    cwd: projectRoot,
    encoding: "utf8"
  });
}

function approvedReview({ checkpoint, subjectPath, subjectSha256 }) {
  return {
    version: 1,
    checkpoint,
    status: "approved",
    subject: { path: subjectPath, sha256: subjectSha256 },
    reviewed_at: "2026-07-24T00:00:00.000Z",
    notes: "approved in test"
  };
}

test("paragraph graph CLIs preserve all human gates and exact-size artifacts", async () => {
  const runId = `test-paragraph-cli-${process.pid}`;
  const runDir = path.join(projectRoot, "runs", "naiyue-paragraph-graph", runId);
  const groupDir = path.join(runDir, "aspect-groups", "wide-169");
  try {
    await Promise.all([
      mkdir(path.join(runDir, "reviews"), { recursive: true }),
      mkdir(groupDir, { recursive: true })
    ]);
    const source = Buffer.from("比较 Comfy Cloud 和 RunComfy，第一次上手更推荐 RunComfy。");
    const visualCard = Buffer.from("# Visual Card\n\n类型：decision-map\n\n推荐：RunComfy\n");
    const identityPath = path.join(coverRoot, "assets", "ip", "naiyue.png");
    const stylePath = path.join(coverRoot, "assets", "style-references", "whiteboard-primary.png");
    const [identity, style] = await Promise.all([readFile(identityPath), readFile(stylePath)]);
    const spec = {
      version: 1,
      run_id: runId,
      source: {
        path: `runs/naiyue-paragraph-graph/${runId}/source.md`,
        sha256: sha256(source)
      },
      visual_card: {
        path: `runs/naiyue-paragraph-graph/${runId}/visual-card.md`,
        sha256: sha256(visualCard)
      },
      profile_id: "naiyue-whiteboard-paragraph",
      plan: {
        visual_type: "decision-map",
        title: "云端 ComfyUI 怎么选？",
        communication_goal: "让读者理解两个候选和第一次上手的推荐",
        relationship_summary: "两个候选从选择入口分叉，RunComfy 是推荐项",
        elements: [
          {
            id: "comfy-cloud",
            primary_text: "Comfy Cloud",
            secondary_texts: ["最省配置"],
            icon_id: "cloud-start",
            role: "option"
          },
          {
            id: "runcomfy",
            primary_text: "RunComfy",
            secondary_texts: ["开箱即用", "24GB · 约 $1.75/hr"],
            icon_id: "workflow-toolbox",
            role: "recommended"
          }
        ],
        recommendation_reason: "更适合第一次上手",
        allowed_symbols: ["currency-dollar", "star"],
        active_omissions: ["省略模型目录和运维细节"]
      },
      character: {
        identity_id: "naiyue",
        pose_id: "pointing",
        pose_intent: "奈月从右侧指向 RunComfy",
        target_element_id: "runcomfy"
      },
      aspect_groups: [{ id: "wide-169", master_output_id: "large" }],
      outputs: [
        { id: "large", width: 1600, height: 900, aspect_group_id: "wide-169" },
        { id: "small", width: 800, height: 450, aspect_group_id: "wide-169" }
      ]
    };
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
    const generated = await sharp({
      create: { width: 1600, height: 900, channels: 4, background: "#F6F0E5" }
    }).composite([{
      input: Buffer.from('<svg width="1600" height="900"><circle cx="1250" cy="500" r="210" fill="#E65D7A"/></svg>')
    }]).png().toBuffer();
    const visualReview = approvedReview({
      checkpoint: "visual-card-review",
      subjectPath: spec.visual_card.path,
      subjectSha256: spec.visual_card.sha256
    });
    await Promise.all([
      writeFile(path.join(runDir, "source.md"), source),
      writeFile(path.join(runDir, "visual-plan-prompt.md"), "真实 Visual Card prompt"),
      writeFile(path.join(runDir, "visual-card.md"), visualCard),
      writeFile(path.join(runDir, "graph-spec.json"), `${JSON.stringify(spec, null, 2)}\n`),
      writeFile(path.join(runDir, "reviews", "visual-card.json"), `${JSON.stringify(visualReview, null, 2)}\n`),
      writeFile(path.join(groupDir, "prompt.md"), "真实完整段落图 imagegen prompt"),
      writeFile(path.join(groupDir, "references.json"), `${JSON.stringify(references, null, 2)}\n`),
      writeFile(path.join(runDir, "generated.png"), generated)
    ]);

    const guarded = run("guard-graph-attempt.mjs", ["--run", runId, "--issue", "wide-169"]);
    assert.equal(guarded.status, 0, guarded.stderr);
    const registered = run("register-master.mjs", [
      "--spec", `runs/naiyue-paragraph-graph/${runId}/graph-spec.json`,
      "--aspect-group", "wide-169",
      "--source", `runs/naiyue-paragraph-graph/${runId}/generated.png`
    ]);
    assert.equal(registered.status, 0, registered.stderr);
    const master = await readFile(path.join(groupDir, "master.png"));
    const aiReview = {
      version: 1,
      status: "passed",
      expected_text: requiredText(spec),
      observed_text: requiredText(spec),
      text_exact: true,
      unexpected_text: [],
      allowed_symbols: spec.plan.allowed_symbols,
      observed_symbols: ["currency-dollar", "star"],
      unexpected_symbols: [],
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
      structure: {
        status: "passed",
        visual_type: "decision-map",
        element_ids: ["comfy-cloud", "runcomfy"],
        recommended_element_id: "runcomfy"
      },
      style: {
        status: "passed",
        profile_id: "naiyue-whiteboard-paragraph",
        paragraph_hierarchy_observed: true,
        no_full_outer_border: true
      },
      defects: []
    };
    await writeFile(path.join(groupDir, "ai-review.json"), `${JSON.stringify(aiReview, null, 2)}\n`);
    const blocked = run("render.mjs", [
      "--spec", `runs/naiyue-paragraph-graph/${runId}/graph-spec.json`
    ]);
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /full-graph-review review is required/i);

    const fullReview = approvedReview({
      checkpoint: "full-graph-review",
      subjectPath: `runs/naiyue-paragraph-graph/${runId}/aspect-groups/wide-169/master.png`,
      subjectSha256: sha256(master)
    });
    await writeFile(path.join(groupDir, "user-review.json"), `${JSON.stringify(fullReview, null, 2)}\n`);
    const rendered = run("render.mjs", [
      "--spec", `runs/naiyue-paragraph-graph/${runId}/graph-spec.json`
    ]);
    assert.equal(rendered.status, 0, rendered.stderr);
    const firstHashes = await Promise.all([
      readFile(path.join(runDir, "outputs", "large.png")).then(sha256),
      readFile(path.join(runDir, "outputs", "small.png")).then(sha256)
    ]);
    const rerendered = run("render.mjs", [
      "--spec", `runs/naiyue-paragraph-graph/${runId}/graph-spec.json`
    ]);
    assert.equal(rerendered.status, 0, rerendered.stderr);
    const secondHashes = await Promise.all([
      readFile(path.join(runDir, "outputs", "large.png")).then(sha256),
      readFile(path.join(runDir, "outputs", "small.png")).then(sha256)
    ]);
    assert.deepEqual(secondHashes, firstHashes);
    const pending = run("validate-run.mjs", ["--run", runId]);
    assert.equal(pending.status, 0, pending.stderr);
    assert.equal(JSON.parse(pending.stdout).human_status, "pending-final-output-review");
    for (const [id, width, height] of [["large", 1600, 900], ["small", 800, 450]]) {
      const metadata = await sharp(path.join(runDir, "outputs", `${id}.png`)).metadata();
      assert.equal(metadata.width, width);
      assert.equal(metadata.height, height);
      assert.ok((await readFile(path.join(runDir, "artifacts", `${id}.json`))).length > 0);
    }
    assert.ok((await readFile(path.join(runDir, "contact-sheet.png"))).length > 0);

    const aggregate = await readFile(path.join(runDir, "references.json"));
    const finalReview = approvedReview({
      checkpoint: "final-output-review",
      subjectPath: `runs/naiyue-paragraph-graph/${runId}/references.json`,
      subjectSha256: sha256(aggregate)
    });
    await writeFile(
      path.join(runDir, "reviews", "final-output.json"),
      `${JSON.stringify(finalReview, null, 2)}\n`
    );
    const accepted = run("validate-run.mjs", ["--run", runId]);
    assert.equal(accepted.status, 0, accepted.stderr);
    assert.equal(JSON.parse(accepted.stdout).human_status, "accepted");
  } finally {
    await rm(runDir, { recursive: true, force: true });
  }
});
