import SearchInput from "@/components/SearchInput";
import { FloatingMenuHost, FloatingMenuProvider, FloatingMenuTrigger, useFloatingMenu } from "@/components/FloatingMenuProvider";
import { FloatingMenuSection } from "@/components/FloatingMenu";
import { useTaxonomyMap } from "@/hooks/useTaxonomy";
import tw from "@/lib/tw";
import { LifeListEntry, useSettingsStore } from "@/stores/settingsStore";
import { Ionicons } from "@expo/vector-icons";
import dayjs from "dayjs";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { useNavigation } from "expo-router";
import debounce from "lodash/debounce";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Linking, Platform, Text, View, ViewStyle } from "react-native";
import Toast from "react-native-toast-message";

function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const parsed = dayjs(dateStr);
  return parsed.isValid() ? parsed.format("MMM D, YYYY") : dateStr;
}

function EmptyState() {
  const useGlass = Platform.OS === "ios" && isLiquidGlassAvailable();

  const cardStyle: ViewStyle = {
    borderRadius: 12,
    overflow: "hidden",
  };

  const content = (
    <View style={tw`p-6 items-center`}>
      <Ionicons name="list-outline" size={48} color={tw.color("gray-400")} style={tw`mb-3`} />
      <Text style={tw`text-gray-500 text-base text-center`}>No life list imported yet</Text>
      <Text style={tw`text-gray-400 text-sm text-center mt-1`}>Import your eBird life list from settings</Text>
    </View>
  );

  return useGlass ? (
    <GlassView style={cardStyle} glassEffectStyle="regular" tintColor="rgba(255, 255, 255, 0.7)">
      {content}
    </GlassView>
  ) : (
    <View style={[cardStyle, tw`bg-white`]}>{content}</View>
  );
}

function DebouncedSearch({ onSearch, placeholder }: { onSearch: (query: string) => void; placeholder: string }) {
  const [value, setValue] = useState("");
  const debouncedOnSearch = useMemo(() => debounce(onSearch, 300), [onSearch]);

  useEffect(() => {
    debouncedOnSearch(value);
    return () => debouncedOnSearch.cancel();
  }, [value, debouncedOnSearch]);

  return <SearchInput value={value} onChangeText={setValue} placeholder={placeholder} />;
}

function NoResults() {
  return (
    <View style={tw`p-6 items-center`}>
      <Ionicons name="search-outline" size={48} color={tw.color("gray-400")} style={tw`mb-3`} />
      <Text style={tw`text-gray-500 text-base text-center`}>No matching species found</Text>
    </View>
  );
}

function LifeListItem({
  item,
  isLast,
  taxonomyMap,
  isExcluded,
  onToggleExclusion,
  onRemove,
}: {
  item: LifeListEntry;
  isLast: boolean;
  taxonomyMap: Map<string, string>;
  isExcluded: boolean;
  onToggleExclusion: () => void;
  onRemove?: () => void;
}) {
  const borderStyle = isLast ? {} : tw`border-b border-gray-200/50`;
  const speciesName = taxonomyMap.get(item.code) ?? `Unknown (${item.code})`;
  const sections: FloatingMenuSection[] = [
    {
      items: [
        {
          label: "View in Merlin",
          icon: <Ionicons name="open-outline" size={18} color={tw.color("gray-700")} />,
          onPress: () => {
            Linking.openURL(`merlinbirdid://species/${item.code}`).catch(() => {
              Alert.alert("Cannot Open Merlin", "Make sure the Merlin Bird ID app is installed.");
            });
          },
        },
      ],
    },
    {
      items: [
        {
          label: isExcluded ? "Remove Exclusion" : "Exclude from Life List",
          icon: (
            <Ionicons
              name={isExcluded ? "return-up-back-outline" : "eye-off-outline"}
              size={18}
              color={isExcluded ? tw.color("gray-700") : tw.color("red-600")}
            />
          ),
          destructive: !isExcluded,
          onPress: onToggleExclusion,
        },
      ],
    },
    ...(onRemove
      ? [
          {
            items: [
              {
                label: "Remove",
                icon: <Ionicons name="remove-circle-outline" size={18} color={tw.color("red-600")} />,
                destructive: true,
                onPress: onRemove,
              },
            ],
          },
        ]
      : []),
  ];

  return (
    <View style={[tw`px-4 py-3 flex-row items-center`, borderStyle]}>
      <View style={tw`flex-1`}>
        <View style={tw`flex-row items-center`}>
          <Text style={tw`text-gray-900 text-base font-medium`}>{speciesName}</Text>
          {isExcluded && (
            <View style={tw`ml-2 bg-orange-100 px-2 py-0.5 rounded-full`}>
              <Text style={tw`text-orange-700 text-xs font-medium`}>Excluded</Text>
            </View>
          )}
        </View>
        <Text style={tw`text-gray-500 text-sm mt-0.5`}>{formatDate(item.date)}</Text>
      </View>
      <FloatingMenuTrigger sections={sections} touchableStyle={tw`p-2 -mr-2`}>
        <View style={tw`w-8 h-8 items-center justify-center`}>
          <Ionicons name="ellipsis-horizontal" size={18} color={tw.color("gray-400")} />
        </View>
      </FloatingMenuTrigger>
    </View>
  );
}

export default function ViewLifeListPage() {
  return (
    <FloatingMenuProvider>
      <ViewLifeListPageContent />
    </FloatingMenuProvider>
  );
}

function ViewLifeListPageContent() {
  const navigation = useNavigation();
  const lifelist = useSettingsStore((state) => state.lifelist);
  const setLifelist = useSettingsStore((state) => state.setLifelist);
  const lifelistExclusions = useSettingsStore((state) => state.lifelistExclusions);
  const setLifelistExclusions = useSettingsStore((state) => state.setLifelistExclusions);
  const { taxonomyMap } = useTaxonomyMap();
  const [filterQuery, setFilterQuery] = useState("");
  const { closeMenu } = useFloatingMenu();
  const handleSearch = useCallback((query: string) => setFilterQuery(query), []);

  useEffect(() => {
    const title = lifelist?.length ? `Life List (${lifelist.length})` : "Life List";
    navigation.setOptions({ title });
  }, [navigation, lifelist?.length]);

  const sortedList = useMemo(() => {
    if (!lifelist) return [];
    return [...lifelist].sort((a, b) => b.date.localeCompare(a.date));
  }, [lifelist]);

  const filteredList = useMemo(() => {
    if (!filterQuery.trim()) return sortedList;

    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const query = normalize(filterQuery);
    return sortedList.filter((item) => {
      const speciesName = taxonomyMap.get(item.code) ?? "";
      return normalize(item.code).includes(query) || normalize(speciesName).includes(query);
    });
  }, [sortedList, filterQuery, taxonomyMap]);

  const useGlass = Platform.OS === "ios" && isLiquidGlassAvailable();

  const cardStyle: ViewStyle = {
    borderRadius: 12,
    overflow: "hidden",
  };

  if (!lifelist || lifelist.length === 0) {
    return (
      <View style={tw`flex-1 bg-gray-50 px-4 pt-6`}>
        <EmptyState />
      </View>
    );
  }

  const handleToggleExclusion = (item: LifeListEntry) => {
    const current = lifelistExclusions || [];
    const isExcluded = current.includes(item.code);
    const speciesName = taxonomyMap.get(item.code) ?? item.code;
    if (isExcluded) {
      setLifelistExclusions(current.filter((c) => c !== item.code));
      Toast.show({ type: "success", text1: `Removed exclusion for ${speciesName}` });
    } else {
      setLifelistExclusions([...current, item.code]);
      Toast.show({ type: "success", text1: `Excluded ${speciesName}` });
    }
  };

  const handleRemove = (item: LifeListEntry) => {
    if (!lifelist) return;
    const updated = lifelist.filter((entry) => !(entry.code === item.code && entry.checklistId === item.checklistId));
    setLifelist(updated);
    const speciesName = taxonomyMap.get(item.code) ?? item.code;
    Toast.show({ type: "success", text1: `Removed ${speciesName}` });
  };

  const renderItem = ({ item, index }: { item: LifeListEntry; index: number }) => (
    <LifeListItem
      item={item}
      isLast={index === filteredList.length - 1}
      taxonomyMap={taxonomyMap}
      isExcluded={lifelistExclusions?.includes(item.code) ?? false}
      onToggleExclusion={() => handleToggleExclusion(item)}
      onRemove={item.isManual ? () => handleRemove(item) : undefined}
    />
  );

  const listContent = (
    <FlatList
      data={filteredList}
      renderItem={renderItem}
      keyExtractor={(item) => `${item.code}-${item.checklistId}`}
      ListEmptyComponent={<NoResults />}
      contentContainerStyle={filteredList.length === 0 ? tw`flex-1` : undefined}
      onScrollBeginDrag={closeMenu}
    />
  );

  return (
    <View style={tw`flex-1 bg-gray-50`}>
      <View style={tw`px-4 pt-4 pb-4`}>
        <DebouncedSearch onSearch={handleSearch} placeholder="Search..." />
      </View>

      <View style={tw`flex-1 px-4 pb-4`}>
        {useGlass ? (
          <GlassView style={[cardStyle, tw`flex-1`]} glassEffectStyle="regular" tintColor="rgba(255, 255, 255, 0.7)">
            {listContent}
          </GlassView>
        ) : (
          <View style={[cardStyle, tw`bg-white flex-1`]}>{listContent}</View>
        )}
      </View>
      <FloatingMenuHost />
    </View>
  );
}
