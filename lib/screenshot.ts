// Dev-only support for scripted App Store screenshots. See scripts/screenshots.ts.
import { STATIC_PACKS_URL, PACK_FORMAT_VERSION } from "@/lib/config";
import { getDatabase, installPackWithTargets, pinTarget, saveHotspot, uninstallPack } from "@/lib/database";
import { downloadWithProgress, fetchJson } from "@/lib/download";
import { queryClient } from "@/lib/queryClient";
import { resetTargetRichHotspotCache } from "@/lib/targetRichHotspots";
import { refreshTaxonomy } from "@/lib/taxonomy";
import { StaticPackResponse, StaticPacksIndex } from "@/lib/types";
import { processLifeListCSV } from "@/lib/utils";
import { useSettingsStore } from "@/stores/settingsStore";
import { File, Paths } from "expo-file-system";
import * as Linking from "expo-linking";

export type ScreenshotSheet = "menu" | "filters" | "search" | "list" | "sun";

export type ScreenshotFilters = {
  showSavedOnly?: boolean;
  targetRichEnabled?: boolean;
  minTargets?: number;
  minTargetFrequency?: number;
  minChecklists?: number;
};

// Each key present replaces that data on the device; packs not listed are uninstalled.
export type ScreenshotState = {
  packs?: string[];
  lifelist?: "dev" | "none";
  savedHotspots?: string[];
  pins?: Record<string, string[]>;
  settings?: Record<string, unknown>;
};

export type ScreenshotScene = {
  id?: string;
  lat?: number;
  lng?: number;
  zoom?: number;
  layer?: "default" | "satellite";
  hotspot?: string;
  expanded?: boolean;
  sheet?: ScreenshotSheet;
  route?: string;
  filters?: ScreenshotFilters;
  state?: ScreenshotState;
  settle?: number;
};

type Listener = (scene: ScreenshotScene) => void;

let listener: Listener | null = null;
let pendingScene: ScreenshotScene | null = null;

const toNumber = (value: unknown) => {
  const number = Number(value);
  return typeof value === "string" && value !== "" && Number.isFinite(number) ? number : undefined;
};

const toJson = <T>(value: unknown): T | undefined => (typeof value === "string" ? (JSON.parse(value) as T) : undefined);

export function receiveScreenshotUrl(url: string): boolean {
  let scene: ScreenshotScene;
  try {
    const { hostname, path, queryParams } = Linking.parse(url);
    if (hostname !== "screenshot" && path !== "screenshot") return false;
    const params = queryParams ?? {};
    const text = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined);
    scene = {
      id: text("id"),
      lat: toNumber(params.lat),
      lng: toNumber(params.lng),
      zoom: toNumber(params.zoom),
      layer: text("layer") === "satellite" ? "satellite" : "default",
      hotspot: text("hotspot"),
      expanded: text("expanded") === "1",
      sheet: text("sheet") as ScreenshotSheet | undefined,
      route: text("route"),
      filters: toJson<ScreenshotFilters>(params.filters),
      state: toJson<ScreenshotState>(params.state),
      settle: toNumber(params.settle),
    };
  } catch (error) {
    console.warn("Invalid screenshot link:", error);
    return true;
  }

  deliver(scene);
  return true;
}

function deliver(scene: ScreenshotScene) {
  if (listener) listener(scene);
  else pendingScene = scene;
}

// Only polls when a scene file was waiting at launch, so normal dev sessions never do.
export function watchScreenshotSceneFile(): () => void {
  const file = new File(Paths.document, "screenshot-scene.json");
  if (!file.exists) return () => {};

  const check = () => {
    try {
      if (!file.exists) return;
      const scene = JSON.parse(file.textSync()) as ScreenshotScene;
      file.delete();
      deliver(scene);
    } catch (error) {
      console.warn("Could not read screenshot scene file:", error);
    }
  };
  check();
  const timer = setInterval(check, 300);
  return () => clearInterval(timer);
}

export function onScreenshotScene(next: Listener): () => void {
  listener = next;
  if (pendingScene) {
    const scene = pendingScene;
    pendingScene = null;
    next(scene);
  }
  return () => {
    if (listener === next) listener = null;
  };
}

export function markScreenshotReady(status: string) {
  try {
    const file = new File(Paths.document, "screenshot-ready.txt");
    if (!file.exists) file.create();
    file.write(status);
  } catch (error) {
    console.warn("Could not write screenshot ready file:", error);
  }
}

async function syncPacks(names: string[]) {
  const { packs } = await fetchJson<StaticPacksIndex>(STATIC_PACKS_URL);
  const wanted = names.map((name) => {
    const pack = packs.find((p) => p.name === name);
    if (!pack) throw new Error(`No hotspot pack named "${name}"`);
    return pack;
  });

  const db = getDatabase();
  const installed = await db.getAllAsync<{ id: number; version: string | null; format: number | null }>(
    "SELECT id, version, format FROM packs"
  );
  for (const { id } of installed) {
    if (!wanted.some((pack) => pack.id === id)) await uninstallPack(id);
  }
  for (const pack of wanted) {
    const current = installed.find((row) => row.id === pack.id);
    if (current && current.version === pack.v && (current.format ?? 0) >= PACK_FORMAT_VERSION) continue;
    const data = await downloadWithProgress<StaticPackResponse>({ url: pack.url, expectedSize: pack.size });
    await installPackWithTargets(pack.id, pack.name, pack.v, pack.updatedAt, data.hotspots, data.targets, data.cells);
  }
  resetTargetRichHotspotCache();
  await refreshTaxonomy();
}

export async function seedScreenshotState(state: ScreenshotState) {
  if (state.packs) await syncPacks(state.packs);

  if (state.lifelist === "none") {
    useSettingsStore.getState().setLifelist(null);
  } else if (state.lifelist === "dev") {
    const { devLifeList } = require("@/lifelist");
    if (!devLifeList) throw new Error("lifelist.ts is empty; paste an eBird life list CSV into it");
    const result = await processLifeListCSV(devLifeList);
    if (!result.success) throw new Error(result.error);
    useSettingsStore.getState().setLifelist(result.entries);
  }

  if (state.settings) useSettingsStore.setState(state.settings);

  const db = getDatabase();
  if (state.savedHotspots) {
    await db.runAsync("DELETE FROM saved_hotspots");
    for (const id of state.savedHotspots) await saveHotspot(id);
  }
  if (state.pins) {
    await db.runAsync("DELETE FROM pinned_targets");
    for (const [hotspotId, codes] of Object.entries(state.pins)) {
      for (const code of codes) await pinTarget(hotspotId, code);
    }
  }

  await queryClient.invalidateQueries();
}
