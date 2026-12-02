import { Bounds } from "@/lib/types";
import { create } from "zustand";

type MapLayerType = "default" | "satellite";

type MapStore = {
  currentLayer: MapLayerType;
  setCurrentLayer: (layer: MapLayerType) => void;
  bounds: Bounds | null;
  setBounds: (bounds: Bounds | null) => void;
  // The part of the map not covered by the search bar or the bottom buttons. Species are
  // calculated from this; hotspots use the full `bounds`.
  visibleBounds: Bounds | null;
  setVisibleBounds: (bounds: Bounds | null) => void;
  inViewCount: number | null;
  setInViewCount: (count: number | null) => void;
  displayedCount: number | null;
  setDisplayedCount: (count: number | null) => void;
  hotspotId: string | null;
  setHotspotId: (id: string | null) => void;
  placeId: string | null;
  setPlaceId: (id: string | null) => void;
  customPinCoordinates: { latitude: number; longitude: number } | null;
  setCustomPinCoordinates: (coordinates: { latitude: number; longitude: number } | null) => void;
  isHotspotListOpen: boolean;
  setIsHotspotListOpen: (isOpen: boolean) => void;
  mapCenter: { lat: number; lng: number } | null;
  setMapCenter: (center: { lat: number; lng: number } | null) => void;
  isZoomedTooFarOut: boolean;
  setIsZoomedTooFarOut: (zoomed: boolean) => void;
  isBottomSheetExpanded: boolean;
  setIsBottomSheetExpanded: (expanded: boolean) => void;
  isSunDetailsOpen: boolean;
  setIsSunDetailsOpen: (isOpen: boolean) => void;
  isMapAttributionOpen: boolean;
  setIsMapAttributionOpen: (isOpen: boolean) => void;
  pendingMapFocus: { hotspotId: string; lat: number; lng: number } | null;
  setPendingMapFocus: (focus: { hotspotId: string; lat: number; lng: number } | null) => void;
};

export const useMapStore = create<MapStore>((set) => ({
  currentLayer: "default",
  setCurrentLayer: (layer) => set({ currentLayer: layer }),
  bounds: null,
  setBounds: (bounds) => set({ bounds }),
  visibleBounds: null,
  setVisibleBounds: (bounds) => set({ visibleBounds: bounds }),
  inViewCount: null,
  setInViewCount: (count) => set({ inViewCount: count }),
  displayedCount: null,
  setDisplayedCount: (count) => set({ displayedCount: count }),
  hotspotId: null,
  setHotspotId: (id) => set({ hotspotId: id }),
  placeId: null,
  setPlaceId: (id) => set({ placeId: id }),
  customPinCoordinates: null,
  setCustomPinCoordinates: (coordinates) => set({ customPinCoordinates: coordinates }),
  isHotspotListOpen: false,
  setIsHotspotListOpen: (isOpen) => set({ isHotspotListOpen: isOpen }),
  mapCenter: null,
  setMapCenter: (center) => set({ mapCenter: center }),
  isZoomedTooFarOut: false,
  setIsZoomedTooFarOut: (zoomed) => set({ isZoomedTooFarOut: zoomed }),
  isBottomSheetExpanded: false,
  setIsBottomSheetExpanded: (expanded) => set({ isBottomSheetExpanded: expanded }),
  isSunDetailsOpen: false,
  setIsSunDetailsOpen: (isOpen) => set({ isSunDetailsOpen: isOpen }),
  isMapAttributionOpen: false,
  setIsMapAttributionOpen: (isOpen) => set({ isMapAttributionOpen: isOpen }),
  pendingMapFocus: null,
  setPendingMapFocus: (focus) => set({ pendingMapFocus: focus }),
}));
