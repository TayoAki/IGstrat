# User walkthrough: what it's like to use Rematch

We played nine people using the site in a real browser (Chromium, iPhone-sized screen, plus a laptop and a gym TV). Each one tapped through the screens like a new visitor, including mistakes: empty forms, a mistyped email, two people with the same name, no signal, a dead link.

**Result:** every use case works from start to finish, with no crashes. We found 14 things that were slow, confusing or hard to reach. All 14 are fixed.

## What each person did

| Person | What they did | Finished? | What bothered them |
|---|---|---|---|
| **Maya**, hosts a 5K | Made a race, sent the link, added Grandpa without a phone, started it, shared the results, set up a rematch | Yes | A message covered the button. The start question had the wrong count |
| **Leo**, joins by link | Signed up, refreshed mid-race, lost signal, still finished and won | Yes | Nothing. His time was saved while offline |
| **Priya**, plans a field day | Made the invite, teams, scores, checklist, changed the time, cancelled | Yes | Couldn't find how to cancel. The team outline looked like "you're on this team" when it meant "winning" |
| **Sam**, a guest | Said maybe, then going, brought someone, chatted | Yes | Someone else with the same name was asked to sign in, which is right |
| **Omar**, starts a run club | Club, message, award, made it public | Yes | "Sent to 0 phones" read like a failure |
| **Tess**, new to the club, and a stranger | Tess joined and later left. The stranger found the club and reported it | Yes | Reporting made her sign up, then start again |
| **Nia and Jo**, a streak and a gym board | Ticked the list, nudged, posted a score, opened the TV screen, did a 16-part fitness race | Yes | Winning a race alone said "You won!" |
| **Alex**, on a laptop | Home, plan, find | Yes | Half the race types were off the edge and a mouse couldn't reach them |

## What we fixed

**Getting stuck**
1. Laptops now show every race type. Before, you had to swipe.
2. Reporting without an account now carries on after sign-up. Nothing to do twice. The same goes for anything else that needs an account.
3. Gym boards, run clubs and streaks can now be started from the Plan tab. Boards were only at the bottom of Home.
4. "Host settings" now says it's where you cancel or delete.

**Confusing**

5. Messages now show at the top, so they don't cover the button you just pressed. Old ones clear when you try again.
6. `maya@gmail` now gets "Add the ending, like maya@gmail.com", right on the box.
7. The start question counts friends who join while it's open.
8. The outline now marks your own team. The winning team says "Leading".
9. A club message nobody's phone can receive now says "Now share it yourself".
10. A solo race says "You did it!"

**In the way**

11. The storage notice shows once, not on every page.
12. Forms start higher up the screen.
13. The laptop home page uses the width of the screen.

**Slow**

14. Every visit used to download all the code again, unpacked. Now it's packed and kept on the phone until we release a new version. Photos come in two sizes and wait until they're needed.

| First visit | Before | After |
|---|---|---|
| Home, total download | 1,793 KB | 909 KB |
| Plan, total download | 483 KB | 260 KB |
| Blog, total download | 625 KB | 239 KB |
| Home speed score (out of 100) | 90 | 93 |
| Plan speed score | 95 | 98 |
| Blog speed score | 96 | 100 |

The "before" scores are from the live site and the "after" ones from the same site on our test machine, so compare the downloads rather than the scores. Accessibility scored 100 on all three pages, before and after.

## Second pass: finishing the half-done parts

Walked in the browser with email switched on (a pretend mail service) and off.

| Use case | Result |
|---|---|
| Confirm an email, get back in on a new phone with an emailed code | Works |
| Host turns on a waiver, guest signs for themselves and a child, host downloads it | Works |
| Club waiver, signed once by a member | Works |
| Race with GPS on, page reloaded halfway | Works. The distance carried on |
| Find near me, change the distance, search near a city | Works |
| Streak reminders by email | Works |
| Contact form, news email, turning emails off from an email | Works |

Problems it turned up, all fixed:

- **`/stats` stopped halfway as soon as one race or club was public.** This one was already live.
- The new waiver box covered the winner screen and part of the signing sheet.
- The new email button crashed the streak page.

## Still open

| What | Why it matters | What it needs |
|---|---|---|
| **Emails don't send yet** | No sign-in codes, so a lost phone with no passkey still means a lost account | An email service key |
| **An empty directory** | Find shows nothing until someone lists a race | A few real races and clubs from you |
| **Email before joining** | Name and email are required, which costs some guests | Your call. You asked for it, so it stays |

## Not tested

- A real iPhone or Android phone, and Safari itself. We used Chromium at iPhone size.
- A real notification arriving on a phone.
- GPS on a real run. We moved a pretend phone instead.
- A real email arriving in an inbox.
- Being outside with weak signal. We switched the connection off instead.
- Many people at once.

The best next test is you and two friends doing a 5-minute race around the block.
