# Rematch (test version)

No app download and no npm packages. Anyone who makes or joins something gives a name and an email, and that becomes their account:

- **Race together:** a 5K, relay, fitness race or your own. Share a link, start on a synced countdown, tap to finish, share the results, set up a rematch. Fitness races are timed station by station: full (8 x 1 km and 8 stations), half, a no-equipment park version, or your own list.
- **Daily challenge:** one permanent link and QR code for a gym or group. A new challenge appears each day from a built-in list (`challenges.js`), or the coach writes their own. Members post a score. There is a TV screen at `/b/<code>/tv`.
- **Group streak:** 75 days, 30 days or your own. Everyone ticks the same daily list, sees each other's streak, and can nudge whoever is behind. Coach Rewind sends push reminders.
- **Invites:** one link with a cover photo, Going / Maybe / Can't go, plus-ones, a guest list, chat, calendar file and messages from the host. The address can stay hidden until someone answers. A 5K, relay or fitness race invite opens as a timed race on the day, with everyone who is going on the start list. A **field day** adds teams, games and points.
- **Race types:** 5K, cross country, trail, track mile, walk or roll, obstacle, triathlon, fitness race, relay, or your own (`public/races.js`). Cross country has team scores: the first five on each team count by default, the next two push others back, and the lowest total wins.
- **For hosts:** a private checklist that grows with the size of the event and reminds the host when something is due, a safety card for guests (address, AED, who to call), and named plus-ones who get their own place on the start list.
- **Run club:** one permanent link. Each week's run is made automatically as an invite. Members check in, earn badges at 1, 5, 10, 25, 50, 100 and 200 runs, and leaders can message everyone or a group, give awards, add co-leaders and skip a week. Free in beta, up to 500 members (`MAX_MEMBERS` in `clubs.js`, which is where a paid limit would go).

## Run it

Needs Node 22.13 or newer.

```bash
ADMIN_KEY=pick-a-long-secret npm start
```

Open http://localhost:3000. Run the tests with `npm test`.

| Setting | What it does |
|---|---|
| `PORT` | Port to listen on. Default 3000. |
| `DATA_DIR` | Folder for the SQLite database. Default `./data`. When hosted, point it at a persistent disk or every race is lost on redeploy. |
| `ADMIN_KEY` | Opens the numbers at `/stats`. Without it, `/stats` stays locked. |
| `TRUST_PROXY=1` | Reads visitor IPs from `X-Real-IP` for rate limits. Set it only behind a proxy that overwrites that header. |
| `PUBLIC_URL` | The site's address, such as `https://example.com`. Push services want a contact address, and Apple may refuse reminders without a real one. On Railway it is picked up from the public domain. |

Use HTTPS when hosted. Reminders only work over HTTPS. Sharing and keeping the screen awake need it. Run one copy of the server only.

## Reminders

`push.js` sends standard Web Push using Node's own crypto, so there is no extra notification service to sign up for. The signing keys are made on first run and live in the database: lose the database and everyone has to turn reminders on again.

| When (each person's own time) | Who gets it |
|---|---|
| 8:30 AM | Anyone whose yesterday is still open. It closes at noon. |
| The time they picked, 6 PM by default | Anyone not done |
| 9:30 PM | Anyone still not done |
| A friend finishes | Friends still going, twice a day at most, not between 10 PM and 7 AM |
| Everyone finishes | The whole group |
| A friend nudges | One a day per friend, three a day in total, from a fixed list of lines |

After three days with no ticks he says he is pausing, then stays quiet until that person ticks something. The words are in `words.js`.

iPhones (iOS 16.4 or newer) only allow web push after the page is added to the Home Screen. That copy starts signed out, so people tap their name to carry on.

## What the test measures

- **Groups that raced again within 30 days.** Goal: 4 of the first 10. A race counts once two people have a finish time.
- **Guests who hosted their own.** Goal: 10%.
- **Boards still busy in week two.** Three or more people posted a score on days 8 to 14.
- **Streak groups still going in week two.** Two or more people ticked something on days 8 to 14.

A person is counted by browser, so someone who switches phones or clears their data counts twice. People the host adds by hand are not counted as guests. Deleting a race removes it from the numbers.

## Limits

- Times are taps, not GPS or chip timing. Nothing checks the distance.
- Host control lives in the browser that created the race. Use "Copy my host link" as a backup.
- Anyone with a race link can see the names in it, join late, or say "that's me" to a name already on the list. That keeps friends from getting stuck, and relies on them being friends. The host can undo any time.
- Sound needs one tap on the page first (a browser rule), and an iPhone on silent may stay quiet.
- 200 racers per race and 200 going per invite, 500 members per board.
- Challenge scores are self-reported. The coach can remove any score.
- Ticks are self-reported, and anyone with a group's link can see names and streaks, or say "that's me" to a name.
- The built-in challenges and daily lists have not been reviewed by a coach or doctor. The 75-day list is demanding.
- 75 HARD is someone else's brand. The app says "75-day challenge" on purpose.
- Coach Rewind is an original character, not based on a real person. The name has not been checked for trademarks.
- HYROX is a trademark. The app says "fitness race" on purpose.
- No lawyer has read the terms, privacy page or starting waiver. Get them checked before opening it to the public.
- The name "Rematch" is a placeholder. Its availability has not been checked.

`public/qrcode.js` is [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4, MIT licence.

Icons are from [Lucide](https://lucide.dev), ISC licence. The photos and pictures of Coach Rewind, a frog, in `public/img` are AI-generated; the people in them are not real. When a photo changes, raise the `?v=` number in `ui.js` (`pic`, or `coach`), the app's `src/api/client.ts` and `server.js` (link previews), because phones keep photos for a week.

## Accounts, the directory and the blog

- `people.js`: accounts. Name and email are required, phone is optional. Sign-in is by passkey or a one-time code; there are no passwords. Passkeys are tied to the web address, so choose it before launch.
- `public/consent.js`: the email wording. In US time zones, signing up is the yes. Everywhere else it's a tick box that starts empty. The words, date and choice are saved with each account.
- `directory.js`: public races and clubs at `/find`. Three reports from different people hide a listing. `/stats` shows reports, hides or restores listings, and downloads the emails of people who agreed. No email is sent from here.
- `blog.js`: the blog, privacy page, terms, `robots.txt` and `sitemap.xml`. Add an article to `POSTS`.
- Set `CONTACT_EMAIL` to show a contact address on the privacy and terms pages. Messages from `/contact` go there too. Without it, read them on `/stats`.

## Turning on email

Nothing sends, and no page offers email, until `EMAIL_FROM` and a key from Mailgun or Resend are set.

1. Make an account at [mailgun.com](https://www.mailgun.com) or [resend.com](https://resend.com) and add your web address as a sending domain. It gives you a few DNS records to copy to wherever you bought the address. In Mailgun, pick the US region.
2. Make an API key there that can only send.
3. In Railway, open the service, then Variables, and add:

| Variable | Example | What it's for |
|---|---|---|
| `MAILGUN_API_KEY` | A sending key for your domain | Lets Rematch send through Mailgun. Keep it secret |
| `RESEND_API_KEY` | `re_...` | The same, for Resend. Mailgun wins if both are set |
| `EMAIL_FROM` | `Rematch <hi@yourdomain.com>` | Who emails come from. With Mailgun, the part after @ must be your sending domain |
| `POSTAL_ADDRESS` | `PO Box 1, Austin, TX` | Shown on news emails. US law requires it, so news stays off without it |

Then make an account with your own email and check that a code arrives.

- **Codes** confirm an address or sign someone in. Ten minutes, five guesses, five an hour.
- **Updates** go to people whose phone can't get messages, only after they confirm their address, at most 20 a day each.
- **News** is written on `/stats` and goes only to people who agreed and confirmed.
- Every email waits in the database first and is tried again if the service is busy.

## Waivers, GPS and distance

- Signatures keep the exact words, the names, the account email and the time. They stay when someone leaves or deletes their account, and go when the host deletes the event.
- GPS runs on the runner's phone. Only the total distance is sent, never the route.
- `cities.gz` is a trimmed city list from [GeoNames](https://www.geonames.org) (CC BY 4.0). Searching by distance never calls another company.
