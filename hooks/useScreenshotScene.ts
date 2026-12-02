import type { MapboxMapRef } from "@/components/Mapbox";
import {
  markScreenshotReady,
  onScreenshotScene,
  ScreenshotScene,
  seedScreenshotState,
  watchScreenshotSceneFile,
} from "@/lib/screenshot";
import { useFiltersStore } from "@/stores/filtersStore";
import { useMapStore } from "@/stores/mapStore";
import { Href, useRouter } from "expo-router";
import { RefObject, useEffect, useRef, useState } from "react";
import { LogBox } from "react-native";

type Controls = {
  mapRef: RefObject<MapboxMapRef | null>;
  setIsMenuOpen: (isOpen: boolean) => void;
  setIsFilterSheetOpen: (isOpen: boolean) => void;
  setIsSearchOpen: (isOpen: boolean) => void;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useScreenshotScene(controls: Controls) {
  const router = useRouter();
  const [hotspotDetentIndex, setHotspotDetentIndex] = useState(0);
  const controlsRef = useRef(controls);
  const routerRef = useRef(router);

  useEffect(() => {
    controlsRef.current = controls;
    routerRef.current = router;
  });

  useEffect(() => {
    if (!__DEV__) return;

    const apply = async (scene: ScreenshotScene) => {
      const { mapRef, setIsMenuOpen, setIsFilterSheetOpen, setIsSearchOpen } = controlsRef.current;
      const map = useMapStore.getState();
      const filters = useFiltersStore.getState();
      LogBox.ignoreAllLogs(true);

      if (routerRef.current.canDismiss()) routerRef.current.dismissAll();
      setIsMenuOpen(false);
      setIsFilterSheetOpen(false);
      setIsSearchOpen(false);
      map.setIsHotspotListOpen(false);
      map.setIsSunDetailsOpen(false);
      map.setHotspotId(null);
      map.setPlaceId(null);
      map.setCustomPinCoordinates(null);
      await sleep(800);

      if (scene.state) await seedScreenshotState(scene.state);

      map.setCurrentLayer(scene.layer ?? "default");
      filters.resetFilters();
      if (scene.filters) useFiltersStore.setState(scene.filters);

      if (scene.lat != null && scene.lng != null) {
        mapRef.current?.setCamera(scene.lng, scene.lat, scene.zoom ?? 10);
        // Let the map store catch up; the species list reads the visible bounds from there.
        await sleep(1500);
      }

      setHotspotDetentIndex(scene.expanded ? 1 : 0);
      await sleep(50);
      if (scene.hotspot) map.setHotspotId(scene.hotspot);
      if (scene.sheet === "menu") setIsMenuOpen(true);
      if (scene.sheet === "filters") setIsFilterSheetOpen(true);
      if (scene.sheet === "search") setIsSearchOpen(true);
      if (scene.sheet === "list") map.setIsHotspotListOpen(true);
      if (scene.sheet === "sun") map.setIsSunDetailsOpen(true);
      if (scene.route) routerRef.current.push(scene.route as Href);

      await sleep(2500 + (scene.settle ?? 0));
    };

    let queue = Promise.resolve();
    const unsubscribe = onScreenshotScene((scene) => {
      queue = queue.then(async () => {
        try {
          await apply(scene);
          markScreenshotReady(scene.id ?? "ready");
        } catch (error) {
          console.warn("Screenshot scene failed:", error);
          markScreenshotReady(`error: ${error instanceof Error ? error.message : String(error)}`);
        }
      });
    });
    const stopWatching = watchScreenshotSceneFile();
    return () => {
      unsubscribe();
      stopWatching();
    };
  }, []);

  return { hotspotDetentIndex };
}
