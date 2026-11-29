# Welcome to the OpenBirding React Native app

The app provides an intuitive way to explore birding hotspots on your mobile device.

- [Download the app for iOS](https://apps.apple.com/us/app/openbirding/id6755897167)
- View more details at https://openbirding.org
- [Explore the backend API](https://github.com/rawcomposition/openbirding).

Feel free to create an issue for any bugs you encounter, or reach out adam@openbirding.org if you have questions or would like to contribute.

## App Store screenshots

`npm run screenshots` captures every shot in `scripts/screenshots.config.ts` from the iPhone 17 simulator (1206 × 2622, the size App Store Connect asks for) into `screenshots/`. Pass part of a name to capture a subset: `npm run screenshots -- 02 06`.

- Needs a dev build on that simulator (`npx expo run:ios --device "iPhone 17"`) and an eBird life list CSV pasted into `lifelist.ts`.
- The config sets the simulated GPS position, time zone, installed packs, saved hotspots, and pinned targets, then describes each shot (map center/zoom, open hotspot, sheet, or route). The simulator's packs, saved hotspots, and pins are replaced to match.
- To frame a shot by hand in a dev build, open a link such as `openbirding://screenshot?lat=-25.96&lng=153.06&zoom=9.6&hotspot=L921853`.
