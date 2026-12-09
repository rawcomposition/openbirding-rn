import { LifeListEntry } from "@/stores/settingsStore";
import { getTargetDataForHotspots } from "./database";
import { getMonthIndices, getTotalSamplesForMonths, parseHotspotTargetData } from "./hotspotTargets";

const CACHE_CAPACITY = 5_000;
const COMPUTE_BATCH_SIZE = 50;

export type TargetRichHotspotBasis = {
  cacheKey: string;
  selectedMonths: number[];
  minChecklists: number;
  targets: {
    seenCodes: ReadonlySet<string>;
    minTargets: number;
    minTargetFrequency: number;
  } | null;
};

export function normalizeMinChecklists(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function normalizeMinTargets(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

export function normalizeMinTargetFrequency(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(100, Math.max(0, value));
}

export function createTargetRichHotspotBasis(params: {
  lifelist: LifeListEntry[] | null;
  lifelistExclusions: string[] | null;
  targetMonths: number[];
  targetRichEnabled: boolean;
  minTargets: number;
  minTargetFrequency: number;
  minChecklists: number;
}): TargetRichHotspotBasis | null {
  const hasLifeList = (params.lifelist?.length ?? 0) > 0;
  const targetsActive = params.targetRichEnabled && hasLifeList;
  const minChecklists = normalizeMinChecklists(params.minChecklists);

  if (!targetsActive && minChecklists === 0) {
    return null;
  }

  const selectedMonths = [...new Set(params.targetMonths)].sort((a, b) => a - b);

  if (!targetsActive) {
    return {
      cacheKey: JSON.stringify({ selectedMonths, minChecklists }),
      selectedMonths,
      minChecklists,
      targets: null,
    };
  }

  const excludedCodes = new Set(params.lifelistExclusions ?? []);
  const seenCodes = [...new Set((params.lifelist ?? []).map((entry) => entry.code))]
    .filter((code) => !excludedCodes.has(code))
    .sort();
  const minTargets = normalizeMinTargets(params.minTargets);
  const minTargetFrequency = normalizeMinTargetFrequency(params.minTargetFrequency);

  return {
    cacheKey: JSON.stringify({ selectedMonths, minChecklists, seenCodes, minTargets, minTargetFrequency }),
    selectedMonths,
    minChecklists,
    targets: { seenCodes: new Set(seenCodes), minTargets, minTargetFrequency },
  };
}

function createAbortError(): Error {
  const error = new Error("Target-rich hotspot evaluation aborted");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

function matchesTargetRichHotspot(rawData: string, basis: TargetRichHotspotBasis): boolean {
  const parsed = parseHotspotTargetData(rawData);
  const monthIndices = getMonthIndices(parsed, basis.selectedMonths);
  const totalSamples = getTotalSamplesForMonths(parsed, monthIndices);

  if (totalSamples === 0 || totalSamples < basis.minChecklists) {
    return false;
  }

  const targets = basis.targets;
  if (!targets) {
    return true;
  }

  let qualifyingSpeciesCount = 0;

  for (const speciesEntry of parsed.species) {
    const speciesCode = String(speciesEntry[0]);

    if (targets.seenCodes.has(speciesCode)) {
      continue;
    }

    const observations = monthIndices.reduce((sum, monthIndex) => {
      const value = speciesEntry[monthIndex + 1];
      return sum + (typeof value === "number" ? value : 0);
    }, 0);

    if (observations === 0) {
      continue;
    }

    const percentage = (observations / totalSamples) * 100;
    if (percentage >= targets.minTargetFrequency) {
      qualifyingSpeciesCount += 1;
      if (qualifyingSpeciesCount >= targets.minTargets) {
        return true;
      }
    }
  }

  return false;
}

class TargetRichHotspotCache {
  private cache = new Map<string, boolean>();
  private activeSignals = new Set<AbortController>();

  clear() {
    this.cache.clear();
  }

  has(hotspotId: string): boolean {
    return this.cache.has(hotspotId);
  }

  get(hotspotId: string): boolean | undefined {
    const value = this.cache.get(hotspotId);
    if (value === undefined) {
      return undefined;
    }

    this.cache.delete(hotspotId);
    this.cache.set(hotspotId, value);
    return value;
  }

  cancelActiveRun() {
    for (const controller of this.activeSignals) {
      controller.abort();
    }
    this.activeSignals.clear();
  }

  async evaluateMany(
    hotspotIds: string[],
    basis: TargetRichHotspotBasis,
    signal?: AbortSignal
  ): Promise<void> {
    const requestedHotspotIds = new Set(hotspotIds);
    const missingHotspotIds = [...requestedHotspotIds].filter((hotspotId) => !this.cache.has(hotspotId));
    if (missingHotspotIds.length === 0) {
      return;
    }

    const controller = new AbortController();
    this.activeSignals.add(controller);

    const combinedSignal = controller.signal;
    const isAborted = () => combinedSignal.aborted || signal?.aborted;

    try {
      throwIfAborted(signal);
      const targetData = await getTargetDataForHotspots(missingHotspotIds);
      throwIfAborted(signal);

      for (let index = 0; index < missingHotspotIds.length; index += COMPUTE_BATCH_SIZE) {
        if (isAborted()) {
          throw createAbortError();
        }

        const batch = missingHotspotIds.slice(index, index + COMPUTE_BATCH_SIZE);
        for (const hotspotId of batch) {
          if (isAborted()) {
            throw createAbortError();
          }

          const rawData = targetData.get(hotspotId);
          this.set(hotspotId, rawData ? matchesTargetRichHotspot(rawData, basis) : false);
        }

        if (index + COMPUTE_BATCH_SIZE < missingHotspotIds.length) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }

      // Trim only AFTER the run completes, and never evict entries belonging to
      // the viewport we just evaluated. This keeps a single over-capacity viewport
      // fully resolved (it would otherwise evict its own earliest results mid-run
      // and never converge), while still bounding memory across distinct viewports.
      this.trim(requestedHotspotIds);
    } finally {
      this.activeSignals.delete(controller);
    }
  }

  private set(hotspotId: string, value: boolean) {
    if (this.cache.has(hotspotId)) {
      this.cache.delete(hotspotId);
    }

    this.cache.set(hotspotId, value);
  }

  private trim(protectedHotspotIds: ReadonlySet<string>) {
    if (this.cache.size <= CACHE_CAPACITY) {
      return;
    }

    let removable = this.cache.size - CACHE_CAPACITY;
    for (const hotspotId of [...this.cache.keys()]) {
      if (removable <= 0) {
        break;
      }
      if (protectedHotspotIds.has(hotspotId)) {
        continue;
      }
      this.cache.delete(hotspotId);
      removable -= 1;
    }
  }
}

export const targetRichHotspotCache = new TargetRichHotspotCache();

let activeBasisKey: string | null = null;

export function syncTargetRichHotspotCacheBasis(nextBasisKey: string | null) {
  if (activeBasisKey === nextBasisKey) {
    return;
  }

  activeBasisKey = nextBasisKey;
  targetRichHotspotCache.cancelActiveRun();
  targetRichHotspotCache.clear();
}

// Bumped whenever the underlying target data changes (e.g. a pack install /
// update / uninstall). Cached per-hotspot results are keyed only by hotspot id,
// so they must be discarded when the data behind those ids is rewritten.
let cacheGeneration = 0;
const cacheResetListeners = new Set<() => void>();

export function getTargetRichHotspotCacheGeneration(): number {
  return cacheGeneration;
}

export function subscribeToTargetRichHotspotCacheReset(listener: () => void): () => void {
  cacheResetListeners.add(listener);
  return () => {
    cacheResetListeners.delete(listener);
  };
}

export function resetTargetRichHotspotCache() {
  cacheGeneration += 1;
  targetRichHotspotCache.cancelActiveRun();
  targetRichHotspotCache.clear();
  for (const listener of cacheResetListeners) {
    listener();
  }
}
