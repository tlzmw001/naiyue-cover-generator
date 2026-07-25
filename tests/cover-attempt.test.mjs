import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { recordAssetAttempt } from "../skills/naiyue-cover/scripts/guard-asset-attempt.mjs";

test("allows one initial cover generation and one targeted correction only", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "naiyue-cover-v3-attempt-"));
  const filePath = path.join(directory, "cover-attempts.json");
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const result = await recordAssetAttempt({
      filePath,
      issueId: "wide-191",
      limit: 2
    });
    assert.equal(result.attempts, attempt);
  }
  await assert.rejects(
    recordAssetAttempt({ filePath, issueId: "wide-191", limit: 2 }),
    (error) => error.code === "ASSET_ATTEMPT_LIMIT"
  );
});
