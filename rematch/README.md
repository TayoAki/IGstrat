# Rematch (test version)

Small private races with friends. Create a race, share the link, start on a synced countdown, tap to finish, share the results, set up a rematch. No accounts, no app download, no npm packages.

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

A person is counted by browser, so someone who switches phones or clears their data counts twice. People the host adds by hand are not counted as guests. Deleting a race removes it from the numbers.

## Limits

- Times are taps, not GPS or chip timing. Nothing checks the distance.
- Host control lives in the browser that created the race. Use "Copy my host link" as a backup.
- Anyone with a race link can see the names in it.
- 30 racers per race.
- No terms, privacy policy or waiver yet. Get those checked before opening it to the public.
- The name "Rematch" is a placeholder. Its availability has not been checked.
