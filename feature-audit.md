# Rematch: what's finished and what isn't

Checked on December 22, 2026. "Finished" means it's built, has automated tests, and was tried in a phone-sized Chrome browser. **Nothing has been tried on a real iPhone or Android phone yet.**

## Finished

| Area | What works |
|---|---|
| **Races** | 5K, cross country, trail, track, walk, obstacle, triathlon, fitness race and relay. Shared countdown, live times, results, winner screen, rematch button, finishing without signal |
| **Cross country teams** | Lowest score wins, 6th and 7th runners displace, ties handled |
| **Invites** | RSVP, plus-ones with names, chat, calendar file, hidden address, 200-person limit |
| **Field days** | Teams, games and points |
| **Host tools** | 5K checklist, safety card, guest check-in, start line made from the guest list |
| **Run clubs** | Weekly runs, members, co-leaders, pace groups, messages, badges, awards. Free up to 500 members |
| **Group streaks** | Daily list, streaks, friend nudges, Coach Rewind reminders |
| **Gym boards** | A new challenge each day, leaderboard, TV screen |
| **Accounts** | Name and email needed, phone optional. Photo, best times, history, sign in with a passkey or code, delete account |
| **Directory** | Find public races and clubs by city, name or type. Emergency contacts, risk notice, reports, hide button for you |
| **Blog** | Four articles, set up for Google |
| **Privacy** | Privacy and cookie page, terms, storage notice |
| **Email consent** | Recorded with the date and the words shown. You can download the list from `/stats` |
| **Signed waivers** | The host turns on a waiver and edits the words. Everyone signs by typing their name, parents sign for under-18s, and check-in is locked until they do. The host sees who's missing and downloads the signatures. Clubs: one signature covers a year |
| **GPS distance** | Runners can switch it on before a race. Results show "GPS 5.02 km", or warn that someone fell short |
| **Find by distance** | "Near me", or type a city. 10 to 250 miles, nearest first |
| **Contact** | A form at `/contact`. Messages appear on `/stats` |
| **Test message** | You, then "Send me a test message", shows whether that phone gets notifications |

## Built, waiting on you

| Item | What it needs |
|---|---|
| **Emails** | Sign-in codes, confirmed addresses, updates for people without notifications, and news from `/stats` are all built. **Nothing sends until you add an email service key.** The steps are in `rematch/README.md` |
| **Privacy, terms and waiver wording** | Written in plain words. A lawyer still has to read them |
| **Notifications on a real phone** | Use the test button on an iPhone and an Android phone |
| **Listings on Find** | Real races and clubs. It's empty until someone adds one |

## Limits worth knowing

- **Winning is still decided by the tap.** GPS backs it up but doesn't pick the winner, and each runner's own phone reports it, so a cheat could fake it.
- **GPS only runs while the race page is open and the screen is on.** A web page can't do it in a pocket. An app can.
- **A waiver blocks check-in, not racing.** Someone could still tap through a race without signing. The host is warned before opening the start line.

## Not started

- iPhone and Android apps
- Apple Health, Health Connect, Oura, WHOOP or Garmin
- GPS in your pocket, or an automatic finish
- Paid plans for bigger clubs, or race entry fees
- Chip timing, permits and insurance
- A final name and web address. "Rematch" hasn't been checked for trademarks. **Pick the address before launch: passkeys only work on the one they were made on**
- Automatic backups of the database

## Do first, in this order

1. Try one real race with 3 to 5 friends on their own phones.
2. Pick the name and web address. The email service needs that address too.
3. Add the email key.
4. Turn on database backups.
5. Get the terms and waiver wording checked before promoting public races.
