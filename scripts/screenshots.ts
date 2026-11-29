// Captures the App Store screenshots defined in screenshots.config.ts from an iOS simulator.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { ScreenshotScene } from "../lib/screenshot";
import config from "./screenshots.config";

const BUNDLE_ID = "com.rawcomposition.openbirding";
const METRO_URL = "http://localhost:8081";
const OUT_DIR = path.join(__dirname, "..", "screenshots");

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function simctl(args: string[], env?: Record<string, string>): string {
  return execFileSync("xcrun", ["simctl", ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function findDevice(name: string): { udid: string; state: string } {
  const { devices } = JSON.parse(simctl(["list", "devices", "available", "-j"])) as {
    devices: Record<string, { name: string; udid: string; state: string }[]>;
  };
  const device = Object.values(devices)
    .flat()
    .find((d) => d.name === name);
  if (!device) throw new Error(`No simulator named "${name}". Add one in Xcode > Window > Devices and Simulators.`);
  return device;
}

async function isMetroRunning(): Promise<boolean> {
  try {
    const response = await fetch(`${METRO_URL}/status`);
    return (await response.text()).includes("packager-status:running");
  } catch {
    return false;
  }
}

async function ensureMetro(): Promise<() => void> {
  if (await isMetroRunning()) return () => {};
  console.log("Starting Metro...");
  const metro = spawn("npx", ["expo", "start", "--dev-client"], {
    cwd: path.join(__dirname, ".."),
    stdio: "ignore",
    env: { ...process.env, CI: "1" },
  });
  for (let i = 0; i < 60; i++) {
    if (await isMetroRunning()) return () => metro.kill();
    await sleep(1000);
  }
  metro.kill();
  throw new Error("Metro did not start. Run `npx expo start` and try again.");
}

async function main() {
  const only = process.argv.slice(2);
  const shots = config.shots.filter((shot) => only.length === 0 || only.some((term) => shot.name.includes(term)));
  if (shots.length === 0) throw new Error(`No shots match: ${only.join(", ")}`);

  const device = findDevice(config.device);
  const { udid } = device;
  if (device.state !== "Booted") {
    console.log(`Booting ${config.device}...`);
    simctl(["boot", udid]);
  }
  simctl(["bootstatus", udid, "-b"]);
  execFileSync("open", ["-a", "Simulator", "--args", "-CurrentDeviceUDID", udid]);

  let dataDir: string;
  try {
    dataDir = simctl(["get_app_container", udid, BUNDLE_ID, "data"]);
  } catch {
    throw new Error(`OpenBirding isn't installed on ${config.device}. Run: npx expo run:ios --device "${config.device}"`);
  }
  const readyFile = path.join(dataDir, "Documents", "screenshot-ready.txt");

  const waitForReady = async (id: string, timeoutMs: number) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const status = fs.existsSync(readyFile) ? fs.readFileSync(readyFile, "utf8") : "";
      if (status === id) return;
      if (status.startsWith("error:")) throw new Error(`App reported ${status}`);
      await sleep(250);
    }
    throw new Error(`Timed out waiting for the app to reach "${id}"`);
  };

  // Scenes are handed to the app as a file; `simctl openurl` would stop at an "Open in
  // OpenBirding?" prompt each time.
  const sceneFile = path.join(dataDir, "Documents", "screenshot-scene.json");
  const sendScene = async (scene: ScreenshotScene, timeoutMs: number) => {
    fs.rmSync(readyFile, { force: true });
    fs.mkdirSync(path.dirname(sceneFile), { recursive: true });
    fs.writeFileSync(`${sceneFile}.tmp`, JSON.stringify(scene));
    fs.renameSync(`${sceneFile}.tmp`, sceneFile);
    await waitForReady(scene.id!, timeoutMs);
  };

  const stopMetro = await ensureMetro();
  try {
    try {
      simctl(["terminate", udid, BUNDLE_ID]);
    } catch {
      // Not running.
    }
    simctl(["privacy", udid, "grant", "location", BUNDLE_ID]);
    simctl(["location", udid, "set", `${config.location.lat},${config.location.lng}`]);
    for (const [key, value] of [
      ["EXDevMenuIsOnboardingFinished", "YES"],
      ["EXDevMenuShowFloatingActionButton", "NO"],
      ["EXDevMenuShowsAtLaunch", "NO"],
    ]) {
      simctl(["spawn", udid, "defaults", "write", BUNDLE_ID, key, "-bool", value]);
    }
    const clock = new Intl.DateTimeFormat("en-US", {
      timeZone: config.timezone,
      hour: "numeric",
      minute: "2-digit",
    })
      .format(new Date())
      .replace(/\s?[AP]M$/, "");
    simctl([
      "status_bar", udid, "override",
      "--time", clock,
      "--dataNetwork", "wifi",
      "--wifiMode", "active",
      "--wifiBars", "3",
      "--cellularMode", "active",
      "--cellularBars", "4",
      "--batteryState", "discharging",
      "--batteryLevel", "100",
    ]);

    // The app starts watching for scenes when one is already waiting at launch. TZ makes its
    // clock (and so its sun times) local to the map location.
    console.log(`Launching in ${config.timezone} and seeding app state...`);
    const seeded = sendScene({ id: "seed", state: config.state }, 300_000);
    simctl(["launch", udid, BUNDLE_ID, "--initialUrl", METRO_URL], { SIMCTL_CHILD_TZ: config.timezone });
    await seeded;

    fs.mkdirSync(OUT_DIR, { recursive: true });
    for (const { name, ...scene } of shots) {
      await sendScene({ ...scene, id: name }, 60_000);
      const file = path.join(OUT_DIR, `${name}.png`);
      simctl(["io", udid, "screenshot", "--type", "png", file]);
      console.log(`Captured ${path.relative(process.cwd(), file)}`);
    }
  } finally {
    fs.rmSync(sceneFile, { force: true });
    try {
      simctl(["status_bar", udid, "clear"]);
    } catch {}
    stopMetro();
  }
}

main().catch((error) => {
  console.error(`\n${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
