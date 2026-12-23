# Mobile app and health data plan

Researched December 22, 2026.

## How does it know who won today?

By taps. Everyone's phone shares one start time. Each racer taps "I've finished", or the host taps for them. The lowest time wins, and the host can correct mistakes.

That works for friends standing at the same finish line. It doesn't prove anyone ran the distance.

## What would prove it?

| Source | Distance | Finish time | Good for |
|---|---|---|---|
| Phone GPS in our app | Yes | Yes | Racing in different places, automatic finish |
| Apple Watch or running watch | Yes | Yes | Same, without carrying a phone |
| Chest strap | No | No | Live heart rate |
| Oura ring or WHOOP | Weak | No | Workouts, effort, sleep, recovery |

**A ring can't tell who won.** Health data adds proof and fun around the race. GPS decides the distance.

For people racing side by side, the finish tap stays best. Phone GPS can be off by several meters, so it can't split a close finish.

## Can we use NOOP?

**Learn from it, but don't build on it.** [NOOP](https://github.com/ryanbr/noop) reads WHOOP straps over Bluetooth without WHOOP's app.

- **License:** it's [non-commercial only](https://github.com/ryanbr/noop/blob/main/LICENSE). Rematch plans to charge clubs, so we can't use its code.
- **App stores:** NOOP isn't in them. People install it by hand.
- **Oura:** yes, but its own notes call it experimental. Overnight heart rate and sleep work. **Exercise heart rate doesn't** in its standard setup, and that's the part we need. That setup also needs a factory reset of the ring.
- **Worth copying as an idea:** standard Bluetooth heart rate. Many chest straps share one open format, so one feature covers many brands.

## Can people connect Apple Health on the website?

**Not directly.** Apple Health lives on the phone, and Apple gives websites no way to read it. These are the ways around that:

| Way | What people do | Verdict |
|---|---|---|
| **Our own iPhone app** | Tap "Allow" once | Best. The real answer |
| **Apple Shortcut** | Install our shortcut once and allow Health. It sends workouts to their account | Works with the website. Good test before the app, but fiddly |
| **Upload a workout file** | Export a GPX or FIT file, then upload it | Simple and safe. Extra work each time |
| **Oura or WHOOP sign-in** | Tap "Connect" on the website and sign in | Works on the web, no app needed. Not Apple Health |

## Rules that shape the design

- **Oura:** Gen 3 and later owners need an [active membership](https://support.ouraring.com/hc/en-us/articles/4415266939155-The-Oura-API). Its [older docs](https://cloud.ouraring.com/docs) set a ten-user limit until Oura approves the app. Its [agreement](https://cloud.ouraring.com/legal/api-agreement) requires a person's consent before anyone else sees their data, and bans charging people for that access.
- **WHOOP:** [10 people at first](https://developer.whoop.com/docs/developing/app-approval), then 100, with a manual review for each step.
- **Strava:** skip it. Its data can [only be shown to the person it belongs to](https://support.strava.com/en-us/articles/15401608-api-agreement-update-how-data-appears-on-3rd-party-apps), so no leaderboards.
- **Garmin:** I couldn't open its developer rules. On Android, Garmin [shares with Health Connect](https://developer.android.com/health-and-fitness/community/newsletters/2025/08), which may be enough.
- **Apple:** health data [can't be used for ads or stored in iCloud](https://developer.apple.com/app-store/review/guidelines/). An app must do more than show the website, and must let people delete their account.
- **Google Play:** a new personal account needs [12 testers for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465) before launch.

## The plan

**Build it with Expo (React Native).** One set of code covers iPhone and Android, and it has libraries for [Apple Health](https://github.com/kingstinct/react-native-healthkit) and [Health Connect](https://github.com/matinzd/react-native-health-connect). The server, accounts and races we have stay as they are. The website stays too, so guests can join without an app.

| Step | What people get | Done when |
|---|---|---|
| **0. Real test** | Nothing new. One race with friends on the website | People finish it without help |
| **1. App basics** | Sign in, join, race, results, reliable notifications | 5 friends finish a race in the app |
| **2. GPS racing** | Live distance, automatic finish at 5K, racing in different cities | Ten measured 5Ks each come within 2% |
| **3. Apple Health and Health Connect** | Save each race as a workout. Import runs. "Verified" badge | A watch run appears without typing |
| **4. Heart rate** | Bluetooth chest straps, live effort on screen | Works with two brands |
| **5. Oura and WHOOP** | Sleep and recovery before race day, shown only to you | Their review is approved |

**Where it stands:** steps 1 and 2 are built in [`rematch-app`](rematch-app/README.md), except messages sent from other people (nudges, race updates). Daily challenges are in too, with reminders the phone sets itself. It shares accounts, invites and races with the website, tracks runs, and can stop your race clock at the distance. Nobody has raced or run with it on a real phone yet, so neither step's test is met.

**Maps:** [OpenFreeMap](https://openfreemap.org), which is free, needs no key and allows commercial use.

**Location:** people only need to allow it "While using the app". A run keeps tracking with the phone locked.

Steps 1 to 3 cover most people. Many watches and rings already write to Apple Health or Health Connect, so step 5 can wait.

### How a result gets its badge

- **Tapped:** today's way. Always allowed.
- **Host confirmed:** the host saw them finish.
- **GPS verified:** the route covers the distance, with no impossible speeds or big gaps.

Any badge can win a friendly race. A host can require GPS for races in different places.

### Privacy

- Ask only for workouts, distance, route and heart rate. Ask for sleep later, if at all.
- Everything starts private. People choose what a race can see.
- Never show exact routes to strangers. Hide the area around someone's home.
- Never use health data for ads or emails.
- Update the privacy page first. Some US states have their own health data laws, so have a lawyer check it.

## What I need from you to start

- An Apple Developer account, [$99 a year](https://developer.apple.com/programs/)
- A Google Play account. Commonly listed as $25 once; I didn't confirm that on a Google page
- The final app name and web address
- One iPhone and one Android phone to test on
