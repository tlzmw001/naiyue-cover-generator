import { readFile } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { CoverError, readJson } from "./spec-validator.mjs";

async function readYaml(filePath, label) {
  try {
    return YAML.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new CoverError("INVALID_CONFIG", `${label} could not be read as YAML: ${error.message}`);
  }
}

function requireObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new CoverError("INVALID_CONFIG", `${label} must be an object`);
  }
}

function validateConfig(config, profile, platforms, manifest) {
  if (config.version !== 3) throw new CoverError("INVALID_CONFIG", "renderer config must use version 3");
  if ("layouts" in config || "asset_attempt_limit" in config.limits) {
    throw new CoverError("INVALID_CONFIG", "renderer config still contains retired V2 fields");
  }
  requireObject(profile.colors, "profile colors");
  if (profile.id !== "naiyue-whiteboard" || profile.version !== 1) {
    throw new CoverError("INVALID_CONFIG", "visual profile must be naiyue-whiteboard version 1");
  }
  if (!Array.isArray(profile.allowed_colors) || profile.allowed_colors.length < 4) {
    throw new CoverError("INVALID_CONFIG", "visual profile allowed_colors is incomplete");
  }
  requireObject(platforms.presets, "platform presets");
  if (platforms.version !== 1) {
    throw new CoverError("INVALID_CONFIG", "platform presets must use version 1");
  }
  for (const [id, preset] of Object.entries(platforms.presets)) {
    if ("safe_area" in preset || "preview_crop" in preset) {
      throw new CoverError("INVALID_CONFIG", `${id} contains a retired inferred safe area`);
    }
  }
  const manifestKeys = Object.keys(manifest);
  if (
    manifest.version !== 3 ||
    manifest.identity?.id !== "naiyue" ||
    manifestKeys.length !== 2 ||
    !manifestKeys.includes("version") ||
    !manifestKeys.includes("identity")
  ) {
    throw new CoverError("INVALID_CONFIG", "IP manifest must use identity-only version 3");
  }
}

export async function loadRuntimeConfig(skillRoot) {
  const configPath = path.join(skillRoot, "assets/renderer.json");
  const config = await readJson(configPath, "renderer config");
  const [profile, platforms, ipManifest] = await Promise.all([
    readYaml(path.join(skillRoot, config.profile_path), "visual profile"),
    readYaml(path.join(skillRoot, config.platform_presets_path), "platform presets"),
    readJson(path.join(skillRoot, config.ip_manifest_path), "IP manifest")
  ]);
  validateConfig(config, profile, platforms, ipManifest);
  return { config, profile, platforms, ipManifest };
}
