import { useTargetsOnlySeenCodes } from "@/hooks/useTargetsOnlySeenCodes";
import {
  aggregateNearbySpecies,
  countNearbySpecies,
  getNearbySpeciesRaw,
  NearbySpeciesCount,
} from "@/lib/nearbySpecies";
import { useMapStore } from "@/stores/mapStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export function useNearbySpeciesCount(enabled: boolean): NearbySpeciesCount | null {
  const visibleBounds = useMapStore((s) => s.visibleBounds);
  const selectedMonths = useSettingsStore((s) => s.targetMonths);
  const seenCodes = useTargetsOnlySeenCodes();

  const isActive = enabled && !!visibleBounds;

  const { data } = useQuery({
    queryKey: ["nearbySpecies", visibleBounds],
    queryFn: ({ signal }) => getNearbySpeciesRaw(visibleBounds!, signal),
    enabled: isActive,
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
