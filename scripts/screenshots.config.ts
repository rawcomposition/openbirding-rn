import type { ScreenshotScene, ScreenshotState } from "../lib/screenshot";

type Shot = ScreenshotScene & { name: string };

type Config = {
  device: string;
  // Used for sun times and the status bar clock, so they match the map location.
  timezone: string;
  location: { lat: number; lng: number };
  state: ScreenshotState;
  shots: Shot[];
};

// Rainbow Beach / Great Sandy National Park, Queensland.
const camera = { lat: -25.96, lng: 153.06, zoom: 9.6 };
const COOLOOLA_RECREATION_AREA = "L921853";
const COOLOOLA = "L1257340";

const config: Config = {
  device: "iPhone 17",
  timezone: "Australia/Brisbane",
  location: { lat: -25.99588, lng: 153.09531 },
  state: {
    packs: ["Queensland"],
    lifelist: "dev",
    savedHotspots: [COOLOOLA],
    pins: { [COOLOOLA]: ["whtger1"] },
    settings: {
      targetMonths: [],
      showAllSpecies: false,
      hotspotDisplayMode: "percent",
      nearbyDisplayMode: "percent",
    },
  },
  shots: [
    { name: "01-map", ...camera, settle: 5000 },
    // Shifted south so the selected hotspot sits above the half-height sheet.
    { name: "02-hotspot", ...camera, lat: -26.1, hotspot: COOLOOLA_RECREATION_AREA },
    { name: "03-hotspot-targets", ...camera, hotspot: COOLOOLA, expanded: true },
    { name: "04-nearby-species", ...camera, route: "/nearby-species" },
    {
      name: "05-species",
      ...camera,
      route: `/species/whtger1?lat=${camera.lat}&lng=${camera.lng}&origin=map`,
    },
    {
      name: "06-filters",
      ...camera,
      sheet: "filters",
      filters: { targetRichEnabled: true, minTargets: 3, minTargetFrequency: 50 },
      settle: 3000,
    },
    { name: "07-map-options", ...camera, sheet: "menu" },
    { name: "08-packs", ...camera, route: "/packs?tab=nearby" },
  ],
};

export default config;
