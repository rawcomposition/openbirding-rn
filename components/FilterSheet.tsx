import tw from "@/lib/tw";
import { useFiltersStore } from "@/stores/filtersStore";
import { useSettingsStore } from "@/stores/settingsStore";
import React from "react";
import { Switch, Text, View } from "react-native";
import BaseBottomSheet from "./BaseBottomSheet";
import TargetRichHotspotControls, { StepperButton } from "./TargetRichHotspotControls";

const CHECKLIST_STEPS = [0, 5, 10, 25, 50, 100, 250, 500, 1000];

type FilterSheetProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function FilterSheet({ isOpen, onClose }: FilterSheetProps) {
  const showSavedOnly = useFiltersStore((state) => state.showSavedOnly);
  const setShowSavedOnly = useFiltersStore((state) => state.setShowSavedOnly);
  const minChecklists = useFiltersStore((state) => state.minChecklists);
  const setMinChecklists = useFiltersStore((state) => state.setMinChecklists);
  const lifelist = useSettingsStore((state) => state.lifelist);
  const hasLifeList = (lifelist?.length ?? 0) > 0;
  const checklistStep = CHECKLIST_STEPS.filter((step) => step <= minChecklists).length - 1;

  return (
    <BaseBottomSheet isOpen={isOpen} onClose={onClose} title="Filters" detents={["auto"]} dimmed>
      <View style={tw`px-6 pt-4 gap-4 pb-2`}>
        <View style={tw`flex-row items-center justify-between`}>
          <Text style={tw`text-base font-medium text-gray-900`}>Show saved only</Text>
          <Switch value={showSavedOnly} onValueChange={setShowSavedOnly} />
        </View>
        <View style={tw`flex-row items-center justify-between`}>
          <Text style={tw`text-base font-medium text-gray-900 flex-1 pr-4`}>Minimum checklists</Text>
          <View style={tw`flex-row items-center gap-3`}>
            <StepperButton
              icon="remove"
              onPress={() => setMinChecklists(CHECKLIST_STEPS[checklistStep - 1])}
              disabled={checklistStep <= 0}
            />
            <Text style={tw`text-base font-semibold text-gray-900 w-12 text-center`}>
              {minChecklists > 0 ? minChecklists : "Any"}
            </Text>
            <StepperButton
              icon="add"
              onPress={() => setMinChecklists(CHECKLIST_STEPS[checklistStep + 1])}
              disabled={checklistStep >= CHECKLIST_STEPS.length - 1}
            />
          </View>
        </View>
        <TargetRichHotspotControls hasLifeList={hasLifeList} />
      </View>
    </BaseBottomSheet>
  );
}
