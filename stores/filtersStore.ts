import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  normalizeMinChecklists,
  normalizeMinTargets,
  normalizeMinTargetFrequency,
} from "@/lib/targetRichHotspots";

type FiltersState = {
  showSavedOnly: boolean;
  minChecklists: number;
  targetRichEnabled: boolean;
  minTargets: number;
  minTargetFrequency: number;
};

type FiltersActions = {
  setShowSavedOnly: (value: boolean) => void;
  setMinChecklists: (value: number) => void;
  setTargetRichEnabled: (value: boolean) => void;
  setMinTargets: (value: number) => void;
  setMinTargetFrequency: (value: number) => void;
  resetFilters: () => void;
};

export const useFiltersStore = create<FiltersState & FiltersActions>()(
  persist(
    (set) => ({
      showSavedOnly: false,
      minChecklists: 0,
      targetRichEnabled: false,
      minTargets: 5,
      minTargetFrequency: 50,
      setShowSavedOnly: (value) => set({ showSavedOnly: value }),
      setMinChecklists: (value) => set({ minChecklists: normalizeMinChecklists(value) }),
      setTargetRichEnabled: (value) => set({ targetRichEnabled: value }),
      setMinTargets: (value) => set({ minTargets: normalizeMinTargets(value) }),
      setMinTargetFrequency: (value) =>
        set({ minTargetFrequency: normalizeMinTargetFrequency(value) }),
      resetFilters: () =>
        set({
          showSavedOnly: false,
          minChecklists: 0,
          targetRichEnabled: false,
          minTargets: 5,
          minTargetFrequency: 50,
        }),
    }),
    {
      name: "filters-storage",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
