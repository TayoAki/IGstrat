# Rematch app

The phone app for Rematch, built with Expo (React Native). So far it's a run tracker: start, pause, resume, hold to finish, live map, distance, pace, splits and past runs. Runs stay on the phone. There's no sign-in yet.

## Run it

It needs its own build, not Expo Go, because of the map and locked-screen tracking.

```bash
npm install
npx expo run:android   # or run:ios, on a Mac
npm run web            # quick look in a browser
```

## Check it

```bash
npm test && npm run typecheck && npm run lint && npx expo-doctor
```

## Where things are

| Folder | What's in it |
|---|---|
| `src/app` | Routes only. Each one shows a screen |
| `src/screens` | Start, recording, my runs, summary |
| `src/tracking` | GPS, distance, saving. `engine.ts` turns GPS readings into distance |
| `src/components`, `src/theme` | Shared pieces, colors and sizes |

`ios/` and `android/` are generated from `app.json`, so don't edit or commit them.

## Good to know

- **Location:** we only ask for "While using the app". A run started with the app open keeps tracking when the phone locks. Asking for "Always" isn't needed.
- **Saving:** every GPS reading is saved as it arrives. If the phone kills the app, the run is still there, paused at the last reading.
- **Map:** [OpenFreeMap](https://openfreemap.org), free with no key. Set `EXPO_PUBLIC_MAP_STYLE` to use another. The credit on the map has to stay.
- **Distance target:** within 2% on a measured 5K. Simulated runs pass. Real ones haven't been tried.
