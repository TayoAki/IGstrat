# Rematch (test version)

Two things, with no accounts, no app download and no npm packages:

- **Race together:** a 5K, relay, fitness race or your own. Share a link, start on a synced countdown, tap to finish, share the results, set up a rematch. Fitness races are timed station by station: full (8 x 1 km and 8 stations), half, a no-equipment park version, or your own list.
- **Daily challenge:** one permanent link and QR code for a gym or group. A new challenge appears each day from a built-in list (`challenges.js`), or the coach writes their own. Members post a score. There is a TV screen at `/b/<code>/tv`.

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

Use HTTPS when hosted. Sharing and keeping the screen awake need it. Run one copy of the server only.

## What the test measures

- **Groups that raced again within 30 days.** Goal: 4 of the first 10. A race counts once two people have a finish time.
- **Guests who hosted their own.** Goal: 10%.
- **Boards still busy in week two.** Three or more people posted a score on days 8 to 14.

A person is counted by browser, so someone who switches phones or clears their data counts twice. People the host adds by hand are not counted as guests. Deleting a race removes it from the numbers.

## Limits

- Times are taps, not GPS or chip timing. Nothing checks the distance.
- Host control lives in the browser that created the race. Use "Copy my host link" as a backup.
- Anyone with a race link can see the names in it, join late, or say "that's me" to a name already on the list. That keeps friends from getting stuck, and relies on them being friends. The host can undo any time.
- Sound needs one tap on the page first (a browser rule), and an iPhone on silent may stay quiet.
- 30 racers per race, 500 members per board.
- Challenge scores are self-reported. The coach can remove any score.
- The built-in challenges have not been reviewed by a coach.
- HYROX is a trademark. The app says "fitness race" on purpose.
- No terms, privacy policy or waiver yet. Get those checked before opening it to the public.
- The name "Rematch" is a placeholder. Its availability has not been checked.

`public/qrcode.js` is [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4, MIT licence.

Icons are from [Lucide](https://lucide.dev), ISC licence. The photos in `public/img` are AI-generated; the people in them are not real.
