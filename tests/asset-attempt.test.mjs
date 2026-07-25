import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { recordAssetAttempt } from "../skills/naiyue-cover/scripts/guard-asset-attempt.mjs";

test("allows three attempts and blocks before a fourth generation", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "naiyue-cover-attempt-"));
  const filePath = path.join(dir, "asset-attempts.json");
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const result = await recordAssetAttempt({
      filePath,
      issueId: "presenting-right-hand",
      limit: 3
    });
    assert.equal(result.attempts, attempt);
  }
  await assert.rejects(
    recordAssetAttempt({
      filePath,
      issueId: "presenting-right-hand",
      limit: 3
    }),
    (error) => error.code === "ASSET_ATTEMPT_LIMIT"
  );
});
