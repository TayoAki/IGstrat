# Rematch app

The phone app for Rematch, built with Expo (React Native). It shares accounts, invites and races with the [website](../rematch): make an invite in one and it's in the other.

- **The gate:** no name and email, no app. An invite link shows the plan and how many are going. Who, the hidden address and the chat open once you answer.
- **Races:** plan one, invite people, count down together, finish, results, rematch. The host can tap in people without phones.
- **Challenges:** the 75-day list, an easier 30-day one, or your own. Tick it off each day, see everyone's streak, and get reminders.
- **Runs:** live map, distance, pace, splits and past runs, on your own or during a race.

## Run it

It needs its own build, not Expo Go, because of the map and locked-screen tracking.

```bash
npm install
npx expo run:android   # or run:ios, on a Mac
npm run web            # quick look in a browser
```

It talks to the live website. To use your own copy, start it (`npm start` in `../rematch`) and set `EXPO_PUBLIC_SITE`, such as `http://192.168.1.20:3000`. Android blocks plain `http` in release builds, so use a debug build for that. In a browser the app uses `EXPO_PUBLIC_SITE`, or `http://localhost:3000`.

## Check it

```bash
npm test && npm run typecheck && npm run lint && npx expo-doctor
```

## Where things are

| Folder | What's in it |
|---|---|
| `src/app` | Routes only. Each one shows a screen |
| `src/screens` | One file or folder per screen |
| `src/api` | The website: signing in, keys, requests. Race types, challenge lists and sign-up words come straight from `../rematch/public` |
| `src/tracking` | GPS, distance, saving. `engine.ts` turns GPS readings into distance. `outbox.ts` holds race taps until they're sent |
| `src/components`, `src/theme` | Shared pieces, colors and sizes |

`ios/` and `android/` are generated from `app.json`, so don't edit or commit them.

## Good to know

- **Location:** we only ask for "While using the app". A run started with the app open keeps tracking when the phone locks. Asking for "Always" isn't needed.
- **Saving:** every GPS reading is saved as it arrives. If the phone kills the app, the run is still there, paused at the last reading.
- **Race times:** a tap is saved on the phone first, then sent. With no signal it waits and tries again whenever the app is open. The time stays the moment you tapped.
- **Finishing by itself:** with GPS and a known distance, the clock can stop when you reach it, even with the phone locked. It's on for races with no place, and off when there's a finish line.
- **Signing in:** there's no password. Use a code from a phone or browser that's signed in, or one by email once the site can send email.
- **Reminders:** the phone sets its own, so they need no server or signal. They stop once today is done, and after three days without opening the app. `src/reminders/plan.ts` decides which ones.
- **Nudges:** the server sends them through Expo, which passes them to Apple and Google. Android needs `google-services.json` from Firebase in this folder, and Firebase's private key uploaded to the `rematch` project on expo.dev. iPhone needs a push key set up there with the first iPhone build. Without those, the app still works and nudging opens a message to send instead.
- **Not here yet:** race and club updates in the app, links that open the app, clubs, and running a field day. The website has those.
- **Map:** [OpenFreeMap](https://openfreemap.org), free with no key. Set `EXPO_PUBLIC_MAP_STYLE` to use another. The credit on the map has to stay.
- **Distance target:** within 2% on a measured 5K. Simulated runs pass. Real ones haven't been tried.

## iPhone

- **Simulated iPhone:** `eas build -p ios -e simulator`, then put its download link in `.github/workflows/iphone-look.yml` and push. GitHub walks through `.maestro/first-look.yaml` and keeps the screenshots.
- **Real iPhone (TestFlight):** `eas build -p ios -e production --auto-submit`. The first time, it asks for an Apple sign-in.
