#!/usr/bin/env node
import { mkdir, open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ISSUE_ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

function attemptError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function readState(filePath) {
  try {
    const state = JSON.parse(await readFile(filePath, "utf8"));
    if (state.version !== 1 || state.issues === null || typeof state.issues !== "object") {
      throw new Error("asset attempt state must use version 1 and an issues object");
    }
    return state;
  } catch (error) {
    if (error.code === "ENOENT") return { version: 1, issues: {} };
    throw attemptError("INVALID_ASSET_ATTEMPTS", `cannot read asset attempt state: ${error.message}`);
  }
}

export async function recordAssetAttempt({ filePath, issueId, limit }) {
  if (typeof issueId !== "string" || !ISSUE_ID.test(issueId)) {
    throw attemptError("INVALID_ISSUE_ID", "issue ID must be lowercase letters, numbers, or hyphens");
  }
  if (!Number.isInteger(limit) || limit < 1) {
    throw attemptError("INVALID_ATTEMPT_LIMIT", "attempt limit must be a positive integer");
  }
  await mkdir(path.dirname(filePath), { recursive: true });
  const lockPath = `${filePath}.lock`;
  let lock;
  try {
    lock = await open(lockPath, "wx");
  } catch (error) {
    throw attemptError("ASSET_ATTEMPT_LOCKED", `asset attempt state is locked: ${error.message}`);
  }
  try {
    const state = await readState(filePath);
    const current = state.issues[issueId] ?? { attempts: 0, status: "active" };
    if (current.attempts >= limit) {
      throw attemptError(
        "ASSET_ATTEMPT_LIMIT",
        `${issueId} already reached the ${limit}-attempt generation limit`
      );
    }
    const next = { attempts: current.attempts + 1, status: "active" };
    state.issues[issueId] = next;
    const temporary = `${filePath}.${process.pid}.tmp`;
    await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, "utf8");
    await rename(temporary, filePath);
    return { issue_id: issueId, ...next, limit };
  } finally {
    await lock.close();
    await unlink(lockPath).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || value === undefined) {
      throw attemptError("INVALID_ARGUMENTS", "expected --run <id> --issue <id>");
    }
    values[key.slice(2)] = value;
  }
  if (!values.run || !values.issue) {
    throw attemptError("INVALID_ARGUMENTS", "expected --run <id> --issue <id>");
  }
  if (!ISSUE_ID.test(values.run)) throw attemptError("INVALID_RUN_ID", "invalid run ID");
  return values;
}

async function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(scriptDir, "../../..");
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(
    await readFile(path.join(projectRoot, "skills/naiyue-cover/assets/renderer.json"), "utf8")
  );
  const filePath = path.join(projectRoot, "runs", args.run, "asset-attempts.json");
  const result = await recordAssetAttempt({
    filePath,
    issueId: args.issue,
    limit: config.limits.asset_attempt_limit
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error.code ?? "ASSET_ATTEMPT_FAILED"}: ${error.message}\n`);
    process.exitCode = 1;
  });
}
