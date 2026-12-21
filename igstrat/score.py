"""Score downloaded reels: outlier score, floor lift, and a verdict.

    python3 igstrat/score.py            writes data/scores.json, prints a summary

outlier = plays / median plays of the previous 20 reels (at least 8)
lift    = median plays of the 8 reels after / the 8 before, minus 1
chance  = share of the account's ORDINARY reels whose lift is at least as big.
          Low means the rise is unusual for this account, not just drift.
lift_long = the same floor lift over 15 reels each side. A growth outlier whose
          lift_long is at least 75% is "durable": the floor stayed up.
Reels younger than 7 days are ignored: their views have not settled.
"""
import json, pathlib
from statistics import median

WINDOW, BASE, MIN_BASE = 8, 20, 8
OUTLIER, GROWTH, POSSIBLE = 5.0, 0.90, 0.50
LONG_WINDOW, LONG_MIN, DURABLE = 15, 12, 0.75
MIN_PLAYS, SETTLE_DAYS = 50_000, 7


def score_account(d):
    rs = [r for r in d["reels"] if r["plays"]]
    # A pinned reel can be far older than the rest, with a gap after it.
    loose = [r["taken_at"] for r in rs if not r["pinned"]]
    if not loose:
        return []
    rs = [r for r in rs if r["taken_at"] >= min(loose)
          and d["fetched_at"] - r["taken_at"] >= SETTLE_DAYS * 86400]
    rs.sort(key=lambda r: r["taken_at"])
    v = [r["plays"] for r in rs]
    for i, r in enumerate(rs):
        prev = v[max(0, i - BASE):i]
        before, after = v[max(0, i - WINDOW):i], v[i + 1:i + 1 + WINDOW]
        r["handle"], r["followers"] = d["handle"], d["followers"]
        r["baseline"] = median(prev) if len(prev) >= MIN_BASE else None
        r["outlier"] = r["plays"] / r["baseline"] if r["baseline"] else None
        full = len(before) == WINDOW and len(after) == WINDOW
        r["floor_before"] = median(before) if full else None
        r["floor_after"] = median(after) if full else None
        r["lift"] = r["floor_after"] / r["floor_before"] - 1 if full else None
        far_b, far_a = v[max(0, i - LONG_WINDOW):i], v[i + 1:i + 1 + LONG_WINDOW]
        r["lift_long"] = (median(far_a) / median(far_b) - 1
                          if min(len(far_a), len(far_b)) >= LONG_MIN else None)
        r["rivals"] = [s["code"] for s in rs[i + 1:i + 1 + WINDOW]
                       if r["baseline"] and s["plays"] >= OUTLIER * r["baseline"]]
    ordinary = [r["lift"] for r in rs if r["lift"] is not None
                and r["outlier"] is not None and r["outlier"] < 2]
    for r in rs:
        r["chance"] = (sum(x >= r["lift"] for x in ordinary) / len(ordinary)
                       if r["lift"] is not None and len(ordinary) >= 15 else None)
        r["verdict"] = verdict(r)
        r["durable"] = r["verdict"] == "growth" and (r["lift_long"] or 0) >= DURABLE
    return rs


def verdict(r):
    if not r["outlier"] or r["outlier"] < OUTLIER or r["plays"] < MIN_PLAYS:
        return "ordinary"
    if r["lift"] is None:
        return "too early"
    if r["lift"] >= GROWTH:
        return "growth"
    return "possible" if r["lift"] >= POSSIBLE else "views only"


def load():
    return [r for f in sorted(pathlib.Path("data/reels").glob("*.json"))
            for r in score_account(json.loads(f.read_text()))]


if __name__ == "__main__":
    rows = load()
    pathlib.Path("data/scores.json").write_text(json.dumps(rows, ensure_ascii=False))
    for kind in ("growth", "possible", "views only", "too early"):
        hits = sorted((r for r in rows if r["verdict"] == kind),
                      key=lambda r: -(r["lift"] or 0))
        print(f"\n== {kind}: {len(hits)}")
        for r in hits:
            lift = f"{r['lift']:+.0%}" if r["lift"] is not None else "   -"
            ch = f"{r['chance']:.0%}" if r["chance"] is not None else "-"
            print(f"{r['handle']:<22}{r['code']:<13}{r['plays']:>11,} {r['outlier']:>6.1f}x "
                  f"{int(r['floor_before'] or 0):>9,} >{int(r['floor_after'] or 0):>9,} {lift:>6} "
                  f"chance {ch:>4} rivals {len(r['rivals'])} {'PAID ' if r['paid'] else ''}| "
                  f"{r['caption'][:55]!r}")
