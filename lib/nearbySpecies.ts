import {
  getGridCellsWithinBounds,
  getNearbyHotspots,
  getTargetDataForHotspots,
  hasPacksBelowFormat,
  HotspotTargetsResult,
} from "./database";
import {
  aggregateHotspotTargets,
  getMonthIndices,
  getTotalSamplesForMonths,
  mergeRawTargetData,
  parseHotspotTargetData,
  RawHotspotTargetData,
  wilsonScore,
} from "./hotspotTargets";
import type { DistanceUnits } from "@/stores/settingsStore";
import { NEARBY_SPECIES_MIN_PACK_FORMAT } from "./config";
import type { Bounds } from "./types";
import { calculateDistance, clampBoundsSpan, getBoundingBoxFromLocation, getBoundsCenter } from "./utils";

const KM_PER_MILE = 1.609344;

const MIN_OBSERVATIONS = 2;

export type RadiusOption = { km: number; label: string };

function range(from: number, to: number, step: number): number[] {
  return Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
}

// The Best Hotspots radius follows the map view and snaps to this ladder, whose step size
// grows with the distance so the label stays within ~10% of the view. Snapping keeps the
// label a clean round number. The first and last steps are the floor and the ceiling.
const AUTO_RADIUS_STEPS: Record<DistanceUnits, RadiusOption[]> = {
  imperial: [...range(5, 10, 1), ...range(15, 50, 5), ...range(60, 100, 10), ...range(125, 200, 25)].map((mi) => ({
    km: mi * KM_PER_MILE,
    label: `${mi} mi`,
  })),
  metric: [...range(8, 10, 1), ...range(15, 50, 5), ...range(60, 100, 10), ...range(125, 200, 25), 250, 320].map(
    (km) => ({ km, label: `${km} km` })
  ),
};

function getAutoRadiusOption(units: DistanceUnits, viewRadiusKm: number): RadiusOption {
  const steps = AUTO_RADIUS_STEPS[units];
  if (!(viewRadiusKm > 0)) return steps[0];
  return steps.reduce((best, step) =>
    Math.abs(Math.log(step.km / viewRadiusKm)) < Math.abs(Math.log(best.km / viewRadiusKm)) ? step : best
  );
}

export type HotspotSearchRadius = RadiusOption & { lat: number; lng: number };

export function getHotspotSearchRadius(bounds: Bounds, units: DistanceUnits): HotspotSearchRadius {
  const center = getBoundsCenter(bounds);
  const widthKm = calculateDistance(center.lat, bounds.west, center.lat, bounds.east);
  const heightKm = calculateDistance(bounds.south, center.lng, bounds.north, center.lng);
  return { ...center, ...getAutoRadiusOption(units, Math.min(widthKm, heightKm) / 2) };
}

// Each side of the area species are calculated for. Grid cells are ~6.4 km apart and matched
// by center point, so the floor keeps a tight zoom from containing none; the ceiling bounds
// how many cells a wide view has to parse.
const SPECIES_AREA_MIN_KM = 14;
const SPECIES_AREA_MAX_KM = 570;

export const NEARBY_MIN_PERCENTAGE = 0.1;

export type NearbySpeciesCount = {
  count: number;
  total: number;
  isTargetsOnly: boolean;
};

export function countNearbySpecies(result: HotspotTargetsResult, seenCodes: Set<string> | null): NearbySpeciesCount {
  let count = 0;
  let total = 0;
  for (const target of result.targets) {
    if (target.percentage < NEARBY_MIN_PERCENTAGE) continue;
    total++;
    if (!seenCodes?.has(target.speciesCode)) count++;
  }
  return { count, total, isTargetsOnly: !!seenCodes };
}

export function formatNearbySpeciesCount({ count, isTargetsOnly }: NearbySpeciesCount): string {
  const noun = isTargetsOnly ? (count === 1 ? "target" : "targets") : "species";
  return `${count.toLocaleString()} ${noun}`;
}

export type NearbySpeciesRaw = {
  data: RawHotspotTargetData | null;
  version: string | null;
};

// Fetching and JSON-parsing hundreds of grid cells is the expensive part, so it runs once
// per map area and is cached; month filtering happens in aggregateNearbySpecies so toggling
// months never re-parses.
export async function getNearbySpeciesRaw(bounds: Bounds, signal?: AbortSignal): Promise<NearbySpeciesRaw> {
  const area = clampBoundsSpan(bounds, SPECIES_AREA_MIN_KM, SPECIES_AREA_MAX_KM);
  const rows = await getGridCellsWithinBounds(area);

  console.log(`[nearbySpecies] ${rows.length} grid cells in map area`);

  if (rows.length === 0) {
    return { data: null, version: null };
  }

  const version = rows.find((row) => row.version)?.version ?? null;

  // Yield to the event loop periodically so large areas don't freeze the UI mid-parse.
  const parsed: RawHotspotTargetData[] = [];
  for (let i = 0; i < rows.length; i++) {
    parsed.push(parseHotspotTargetData(rows[i].data));
    if (i % 100 === 99) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (signal?.aborted) throw new Error("Nearby species query cancelled");
    }
  }

  return { data: mergeRawTargetData(parsed), version };
}

export function aggregateNearbySpecies(raw: NearbySpeciesRaw, months?: number[]): HotspotTargetsResult {
  if (!raw.data) {
    return { samples: 0, targets: [], version: raw.version };
  }

  const monthIndices = getMonthIndices(raw.data, months);
  const totalSamples = getTotalSamplesForMonths(raw.data, monthIndices);

  if (totalSamples === 0) {
    return { samples: 0, targets: [], version: raw.version };
  }

  const targets = aggregateHotspotTargets(raw.data, monthIndices, totalSamples);
  return { samples: totalSamples, targets, version: raw.version };
}

export function hasOutdatedNearbySpeciesPacks(): Promise<boolean> {
  return hasPacksBelowFormat(NEARBY_SPECIES_MIN_PACK_FORMAT);
}

export type SpeciesHotspot = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  speciesCount: number;
  samples: number;
  percentage: number;
  score: number;
  distanceKm: number;
};

export async function getBestHotspotsForSpecies(
  lat: number,
  lng: number,
  radiusKm: number,
  speciesCode: string,
  months?: number[]
): Promise<SpeciesHotspot[]> {
  const bounds = getBoundingBoxFromLocation(lat, lng, radiusKm);
  const candidates = await getNearbyHotspots(bounds);
  const withinRadius = candidates
    .map((hotspot) => ({ ...hotspot, distanceKm: calculateDistance(lat, lng, hotspot.lat, hotspot.lng) }))
    .filter((hotspot) => hotspot.distanceKm <= radiusKm);

  if (withinRadius.length === 0) return [];

  const targetData = await getTargetDataForHotspots(withinRadius.map((hotspot) => hotspot.id));
  const results: SpeciesHotspot[] = [];

  for (const hotspot of withinRadius) {
    const rawData = targetData.get(hotspot.id);
    if (!rawData) continue;

    const data = parseHotspotTargetData(rawData);
    const monthIndices = getMonthIndices(data, months);
    const totalSamples = getTotalSamplesForMonths(data, monthIndices);
    if (totalSamples === 0) continue;

    const speciesEntry = data.species.find((entry) => String(entry[0]) === speciesCode);
    if (!speciesEntry) continue;

    const observations = monthIndices.reduce((sum, monthIndex) => {
      const value = speciesEntry[monthIndex + 1];
      return sum + (typeof value === "number" ? value : 0);
    }, 0);
    if (observations < MIN_OBSERVATIONS) continue;

    results.push({
      id: hotspot.id,
      name: hotspot.name,
      lat: hotspot.lat,
      lng: hotspot.lng,
      speciesCount: hotspot.species,
      samples: totalSamples,
      percentage: (observations / totalSamples) * 100,
      score: wilsonScore(observations, totalSamples),
      distanceKm: hotspot.distanceKm,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}
