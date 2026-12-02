import { FloatingMenuHost, FloatingMenuProvider, useFloatingMenu } from "@/components/FloatingMenuProvider";
import { PackUpdateNotice } from "@/components/PackCoverageNotice";
import SpinnerPill from "@/components/SpinnerPill";
import TargetsView, { buildTargetsMenuSections } from "@/components/TargetsView";
import { useTargetsOnlySeenCodes } from "@/hooks/useTargetsOnlySeenCodes";
import {
  aggregateNearbySpecies,
  countNearbySpecies,
  formatNearbySpeciesCount,
  getNearbySpeciesRaw,
  hasOutdatedNearbySpeciesPacks,
  NEARBY_MIN_PERCENTAGE,
} from "@/lib/nearbySpecies";
import tw from "@/lib/tw";
import { getBoundsCenter, parsePackVersion } from "@/lib/utils";
import { useMapStore } from "@/stores/mapStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useNavigation } from "expo-router";
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { PopoverMode, PopoverPlacement } from "react-native-popover-view";

const NEARBY_INITIAL_LIMIT = 100;

export default function NearbySpeciesPage() {
  return (
    <FloatingMenuProvider>
      <NearbySpeciesContent />
    </FloatingMenuProvider>
  );
}

function NearbySpeciesContent() {
  const navigation = useNavigation();

  const { openMenu } = useFloatingMenu();
  const menuAnchorRef = useRef<View>(null!);
  const visibleBounds = useMapStore((s) => s.visibleBounds);
  const selectedMonths = useSettingsStore((s) => s.targetMonths);
  const seenCodes = useTargetsOnlySeenCodes();
  const displayMode = useSettingsStore((s) => s.nearbyDisplayMode);
  const [aboutDataOpen, setAboutDataOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const center = useMemo(() => (visibleBounds ? getBoundsCenter(visibleBounds) : null), [visibleBounds]);

  const { data: rawData, isLoading, isFetching, isPlaceholderData } = useQuery({
    queryKey: ["nearbySpecies", visibleBounds],
    queryFn: ({ signal }) => getNearbySpeciesRaw(visibleBounds!, signal),
    enabled: !!visibleBounds,
    placeholderData: (prev) => prev,
  });
  const { data: hasOutdatedPacks } = useQuery({
    queryKey: ["nearbyOutdatedPacks"],
    queryFn: hasOutdatedNearbySpeciesPacks,
  });
  const deferredMonths = useDeferredValue(selectedMonths);
  const data = useMemo(
    () => (rawData ? aggregateNearbySpecies(rawData, deferredMonths.length > 0 ? deferredMonths : undefined) : undefined),
    [rawData, deferredMonths]
  );
  const deferredSearch = useDeferredValue(searchQuery);
  const isRecalculating = deferredMonths !== selectedMonths;
  const isUpdating = (isFetching && isPlaceholderData) || isRecalculating;

  const showMenu = !!data && data.targets.length > 0;
  const hasVersion = !!(data?.version && parsePackVersion(data.version));

  const openNearbyMenu = useCallback(() => {
    const { showAllSpecies, setShowAllSpecies, nearbyDisplayMode, setNearbyDisplayMode } = useSettingsStore.getState();
    openMenu(
      buildTargetsMenuSections({
        showAllSpecies,
        onToggleShowAll: () => setShowAllSpecies(!showAllSpecies),
        displayMode: nearbyDisplayMode,
        onToggleDisplayMode: () => setNearbyDisplayMode(nearbyDisplayMode === "chart" ? "percent" : "chart"),
        hasVersion,
        onOpenAbout: () => setAboutDataOpen(true),
      }),
      menuAnchorRef,
      { placementOverride: PopoverPlacement.BOTTOM }
    );
  }, [openMenu, hasVersion]);

  // Native header search bar, stacked under the title. hideWhenScrolling is the intended
  // native collapse behavior; it currently doesn't engage on iOS 26 (react-native-screens
  // issue), but it's harmless and will start working if that gets fixed upstream.
  useEffect(() => {
    navigation.setOptions({
      headerSearchBarOptions: {
        placeholder: "Search species",
        placement: "stacked",
        hideWhenScrolling: true,
        onChangeText: (event: { nativeEvent: { text: string } }) => setSearchQuery(event.nativeEvent.text),
      },
    });
  }, [navigation]);

  useEffect(() => {
    navigation.setOptions({
      headerRight: showMenu
        ? () => (
            <TouchableOpacity onPress={openNearbyMenu} activeOpacity={0.7} style={tw`px-2 py-1`}>
              <View ref={menuAnchorRef}>
                <Ionicons name="ellipsis-horizontal" size={22} color={tw.color("gray-800")} />
              </View>
            </TouchableOpacity>
          )
        : undefined,
    });
  }, [navigation, showMenu, openNearbyMenu]);

  const speciesCount = data ? countNearbySpecies(data, seenCodes) : null;

  const caption = data ? (
    <Text style={tw`text-sm text-gray-700`} numberOfLines={1}>
      {speciesCount && speciesCount.total > 0 ? (
        <>
          <Text style={tw`font-semibold text-gray-900`}>{formatNearbySpeciesCount(speciesCount)}</Text> in map area
        </>
      ) : (
        "In map area"
      )}
    </Text>
  ) : null;

  const updateNotice = hasOutdatedPacks ? <PackUpdateNotice /> : null;

  return (
    <View style={tw`flex-1 bg-gray-50`}>
      <ScrollView
        contentContainerStyle={tw`px-4 pb-10`}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
      >
        {!center ? (
          <View style={tw`mt-4 bg-gray-100 border border-gray-200/80 rounded-lg p-4 flex-row items-center`}>
            <Ionicons name="map-outline" size={20} color={tw.color("gray-400")} style={tw`mr-3`} />
            <Text style={tw`text-sm text-gray-600 flex-1`}>Zoom in on the map to see species.</Text>
          </View>
        ) : (
          // Negative margin trims the slack the collapsed header search bar leaves above
          // the month strip.
          <View style={tw`-mt-2`}>
          {showMenu && updateNotice ? <View style={tw`mt-3 mb-2`}>{updateNotice}</View> : null}
          <TargetsView
            data={data}
            isLoading={isLoading}
            isUpdating={isUpdating}
            lat={center.lat}
            lng={center.lng}
            aboutDataOpen={aboutDataOpen}
            onAboutDataOpenChange={setAboutDataOpen}
            caption={caption}
            initialLimit={NEARBY_INITIAL_LIMIT}
            minPercentage={NEARBY_MIN_PERCENTAGE}
            displayMode={displayMode}
            searchQuery={deferredSearch}
            chartMonths={deferredMonths}
            emptyNotice={updateNotice}
            hideLoadingIndicator
            prominentRows
          />
          </View>
        )}
      </ScrollView>

      {(isLoading || isUpdating) && (
        <View style={tw`absolute inset-0 items-center justify-center`} pointerEvents="none">
          <SpinnerPill />
        </View>
      )}

      <FloatingMenuHost mode={PopoverMode.RN_MODAL} offset={12} />
    </View>
  );
}
