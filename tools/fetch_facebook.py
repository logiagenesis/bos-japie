"""Pull the 3 latest Bos-Japie Facebook posts into the site (runs every morning at 05:00 SAST from GitHub Actions).

Needs the environment variable APIFY_TOKEN (GitHub: Settings > Secrets and variables > Actions).
Uses the Apify actor apify/facebook-posts-scraper (about US$0.02 per run).
Writes site/assets/facebook.json and site/img/fb/*.jpg (images are copied, because Facebook image links expire).
Exits with an error (so GitHub emails the repo owner) if the fetch fails; the old feed stays on the site.
"""
import io, json, os, sys, time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
import urllib.request

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PAGE = "https://www.facebook.com/bosjapie"
KEEP = 3


def get(url, data=None, timeout=180):
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", "User-Agent": "bos-japie-feed"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def main():
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        sys.exit("APIFY_TOKEN is not set")
    body = json.dumps({"startUrls": [{"url": PAGE}], "resultsLimit": 8}).encode()
    api = f"https://api.apify.com/v2/acts/apify~facebook-posts-scraper/run-sync-get-dataset-items?token={quote(token)}&timeout=170"
    posts = json.loads(get(api, body))
    posts = [p for p in posts if p.get("media") and (p["media"][0].get("photo_image") or {}).get("uri")]
    posts.sort(key=lambda p: p.get("timestamp", 0), reverse=True)
    posts = posts[:KEEP]
    if not posts:
        sys.exit("No posts with images returned")

    out_dir = ROOT / "site/img/fb"
    out_dir.mkdir(parents=True, exist_ok=True)
    items, keep_files = [], set()
    for p in posts:
        pid = p["media"][0].get("id") or str(p.get("timestamp"))
        name = f"{pid}.jpg"
        keep_files.add(name)
        f = out_dir / name
        if not f.exists():
            im = Image.open(io.BytesIO(get(p["media"][0]["photo_image"]["uri"], timeout=60))).convert("RGB")
            im.thumbnail((720, 720), Image.LANCZOS)
            im.save(f, quality=82, optimize=True, progressive=True)
        text = (p.get("text") or "").strip()
        items.append({"url": p.get("url") or PAGE, "time": p.get("time"), "text": text[:400], "img": f"img/fb/{name}"})
    for old in out_dir.glob("*.jpg"):
        if old.name not in keep_files:
            old.unlink()
    feed = {"page": PAGE, "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"), "posts": items}
    (ROOT / "site/assets/facebook.json").write_text(json.dumps(feed, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"facebook feed: {len(items)} posts, newest {items[0]['time']}")


if __name__ == "__main__":
    for attempt in range(3):
        try:
            main(); break
        except SystemExit:
            raise
        except Exception as e:  # network hiccup: retry twice, then fail loudly
            print("attempt", attempt + 1, "failed:", e)
            if attempt == 2:
                raise
            time.sleep(20)
