import { useTargetsOnlySeenCodes } from "@/hooks/useTargetsOnlySeenCodes";
import {
  aggregateNearbySpecies,
  countNearbySpecies,
  getNearbySpeciesRaw,
  NearbySpeciesCount,
} from "@/lib/nearbySpecies";
import { Bounds } from "@/lib/types";
import { useMapStore } from "@/stores/mapStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

// Longer than the map's bounds throttle, so a continuous pan queries once when it ends
// rather than on every throttle tick.
const SETTLE_DELAY = 900;

export function useNearbySpeciesCount(enabled: boolean): NearbySpeciesCount | null {
  const visibleBounds = useMapStore((s) => s.visibleBounds);
  const selectedMonths = useSettingsStore((s) => s.targetMonths);
  const seenCodes = useTargetsOnlySeenCodes();

  const [settled, setSettled] = useState<Bounds | null>(null);
  useEffect(() => {
    if (!visibleBounds) return;
    const handle = setTimeout(() => setSettled(visibleBounds), SETTLE_DELAY);
    return () => clearTimeout(handle);
  }, [visibleBounds]);

  const isActive = enabled && !!visibleBounds;

  const { data } = useQuery({
    queryKey: ["nearbySpecies", settled],
    queryFn: ({ signal }) => getNearbySpeciesRaw(settled!, signal),
    enabled: isActive && !!settled,
    placeholderData: (prev) => prev,
  });

  return useMemo(() => {
    if (!isActive || !data) return null;
    return countNearbySpecies(
      aggregateNearbySpecies(data, selectedMonths.length > 0 ? selectedMonths : undefined),
      seenCodes
    );
  }, [isActive, data, selectedMonths, seenCodes]);
}
