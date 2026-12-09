import { useFiltersStore } from "@/stores/filtersStore";
import { useSettingsStore } from "@/stores/settingsStore";

export function useActiveFilterCount() {
  const showSavedOnly = useFiltersStore((state) => state.showSavedOnly);
  const targetRichEnabled = useFiltersStore((state) => state.targetRichEnabled);
  const minChecklists = useFiltersStore((state) => state.minChecklists);
  const lifelist = useSettingsStore((state) => state.lifelist);
  const hasLifeList = (lifelist?.length ?? 0) > 0;

  return [showSavedOnly, minChecklists > 0, targetRichEnabled && hasLifeList].filter(Boolean).length;
}
