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

## Half done

| Item | What's missing |
|---|---|
| **Emails** | We collect them and record consent, but **nothing sends yet**. It needs an email service, an unsubscribe link in every email and a postal address, which US law requires |
| **Email checking** | We don't confirm that an address is real, so someone could type a wrong one |
| **Lost accounts** | Someone with no passkey and no second phone can't get back in. A sign-in link by email would fix it |
| **Privacy and terms** | Written in plain words, but no lawyer has read them. They need a contact address |
| **Reminders** | Built and tested against a pretend phone. Never seen arriving on a real one. iPhones need the Home Screen step |
| **Directory** | Searches by city name, not distance or map |
| **Public race waivers** | People accept a risk notice. It isn't a signed waiver |
| **Winning** | Based on taps, not proof. See `mobile-app-plan.md` |

## Not started

- iPhone and Android apps
- Apple Health, Health Connect, Oura, WHOOP or Garmin
- GPS distance or automatic finish
- Paid plans for bigger clubs, or race entry fees
- Chip timing, permits and insurance
- A final name and web address. "Rematch" hasn't been checked for trademarks. **Pick the address before launch: passkeys only work on the one they were made on**
- Automatic backups of the database

## Fix first, in this order

1. Try one real race with 3 to 5 friends on their own phones.
2. Pick the name and web address.
3. Add an email service, for sign-in links and news.
4. Turn on database backups.
5. Get the terms and waiver wording checked before promoting public races.
