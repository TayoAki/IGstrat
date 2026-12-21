"""Download recent reels for a list of Instagram accounts via ScrapeCreators.

    SCRAPECREATORS_API_KEY=... python3 igstrat/collect.py accounts.txt [--pages 9]

Writes data/reels/<handle>.json. One credit per page of ~12 reels, plus one for
the profile. Accounts already downloaded are skipped; pass --refresh to redo.
"""
import argparse, json, os, pathlib, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

API = "https://api.scrapecreators.com"
OUT = pathlib.Path("data/reels")


def get(path, **params):
    url = f"{API}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={
        "x-api-key": os.environ["SCRAPECREATORS_API_KEY"], "User-Agent": "igstrat/0.1"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 402, 403, 404) or attempt == 3:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == 3:
                raise
        time.sleep(2 ** attempt)


def slim(item):
    m = item.get("media", item)
    return {
        "code": m["code"],
        "taken_at": m["taken_at"],
        "plays": m.get("ig_play_count") or m.get("play_count"),
        "likes": m.get("like_count"),
        "comments": m.get("comment_count"),
        "shares": m.get("reshare_count"),
        "duration": m.get("video_duration"),
        "paid": bool(m.get("is_paid_partnership")),
        "pinned": bool(m.get("clips_tab_pinned_user_ids")),
        "coauthors": [c.get("username") for c in m.get("coauthor_producers") or []],
        "caption": (m.get("caption") or {}).get("text", ""),
    }


def collect(handle, pages):
    user = get("/v1/instagram/profile", handle=handle)["data"]["user"]
    reels, cursor, calls, complete = {}, None, 1, True
    for _ in range(pages):
        try:
            page = get("/v1/instagram/user/reels", handle=handle,
                       **({"max_id": cursor} if cursor else {}))
        except Exception as e:
            print(f"  {handle}: stopped early ({e})")
            complete = False
            break
        calls += 1
        for item in page.get("items", []):
            r = slim(item)
            reels[r["code"]] = r
        info = page.get("paging_info") or {}
        cursor = info.get("max_id")
        if not info.get("more_available") or not cursor:
            break
    return {"handle": handle, "name": user.get("full_name"),
            "followers": (user.get("edge_followed_by") or {}).get("count"),
            "bio": user.get("biography"), "fetched_at": int(time.time()),
            "calls": calls, "complete": complete, "reels": list(reels.values())}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("accounts")
    p.add_argument("--pages", type=int, default=9)
    p.add_argument("--refresh", action="store_true")
    a = p.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    handles = [h for line in open(a.accounts) if (h := line.split("#")[0].strip())]

    def run(h):
        f = OUT / f"{h}.json"
        if f.exists() and not a.refresh:
            return
        try:
            d = collect(h, a.pages)
        except Exception as e:
            print(f"FAILED {h}: {e}")
            return
        f.write_text(json.dumps(d, indent=1, ensure_ascii=False))
        print(f"{h}: {len(d['reels'])} reels, {d['followers']} followers")

    with ThreadPoolExecutor(6) as ex:
        list(ex.map(run, handles))


if __name__ == "__main__":
    main()
