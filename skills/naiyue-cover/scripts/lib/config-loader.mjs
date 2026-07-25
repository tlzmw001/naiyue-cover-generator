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
  if (config.version !== 2) throw new CoverError("INVALID_CONFIG", "renderer config must use version 2");
  requireObject(config.layouts, "renderer layouts");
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
  if (manifest.version !== 2 || manifest.identity?.id !== "naiyue" || !Array.isArray(manifest.poses)) {
    throw new CoverError("INVALID_CONFIG", "IP manifest must use version 2 with naiyue identity");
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

export function resolvePlatform(platforms, platformId) {
  const preset = platforms.presets[platformId];
  if (!preset) throw new CoverError("INVALID_SPEC", `unknown platform_id: ${platformId}`);
  return preset;
}
