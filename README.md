# IGstrat

Finds Instagram reels that beat an account's normal views, then checks whether
the account's normal views (its "floor") rose afterwards.

    export SCRAPECREATORS_API_KEY=...
    python3 igstrat/collect.py accounts.txt   # one handle per line, ~10 credits each
    python3 igstrat/score.py                  # writes data/scores.json

Python 3.9+, no dependencies. Thresholds are at the top of `igstrat/score.py`.
`accounts.txt` and `data/` are git-ignored.
