"""Inventory public Codeforces contest dashboards before reviewing solutions."""
import datetime
import html
import json
import re
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".local-backups/cf-years"
CONTEST_PAGE = "https://codeforces.com/contest/"


def scan(cid, document):
    # The dashboard's problem table includes division slots missing from problemset.problems.
    table = re.search(r'<table\b[^>]*class="[^"]*\bproblems\b[^"]*"[^>]*>(.*?)</table>',
                      document, re.S | re.I)
    if not table:
        raise ValueError("Public problem table unavailable")
    slots = sorted(set(re.findall(rf'/(?:contest/{cid}/problem|problemset/problem/{cid})/([A-Za-z0-9]+)\b', table[1])))
    if not slots:
        raise ValueError("Problem table has no identifiable slots")
    materials = re.search(r'Contest materials.*?<ul\b[^>]*>(.*?)</ul>', document, re.S | re.I)
    links = []
    if materials:
        for url, label in re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', materials[1], re.S | re.I):
            links.append({"url": html.unescape(url), "label": html.unescape(re.sub(r'<[^>]+>', '', label)).strip()})
    return {"slots": slots, "materials": links}


def main():
    contests = json.loads((CACHE / "contests.json").read_text(encoding="utf-8"))["result"]
    target = sorted(c["id"] for c in contests if c.get("startTimeSeconds") and c["phase"] == "FINISHED"
                    and datetime.datetime.fromtimestamp(c["startTimeSeconds"], datetime.timezone.utc).year == 2018)
    snapshots = CACHE / "dashboards-2018"
    snapshots.mkdir(exist_ok=True)
    report_file = ROOT / "data/cf-2018-inventory.json"
    result = json.loads(report_file.read_text(encoding="utf-8")) if report_file.exists() else {}
    for cid in target:
        file = snapshots / f"{cid}.html"
        try:
            if not file.exists():
                request = urllib.request.Request(CONTEST_PAGE + str(cid), headers={"User-Agent": "HCMUS-Arena public catalog research"})
                time.sleep(2.2)
                with urllib.request.urlopen(request, timeout=12) as response:
                    document = response.read(4_000_001).decode("utf-8")
                parsed = scan(cid, document)
                file.write_text(document, encoding="utf-8")
            else:
                parsed = scan(cid, file.read_text(encoding="utf-8"))
            result[str(cid)] = parsed
        except (OSError, ValueError) as error:
            previous = result.get(str(cid), {})
            result[str(cid)] = {**previous, "error": str(error)}
            if getattr(error, "code", None) == 429:
                time.sleep(60)
        temp = report_file.with_suffix(".tmp")
        temp.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temp.replace(report_file)
        if len(result) % 10 == 0:
            print(f"{len(result)}/{len(target)} recorded", flush=True)
    print(f"{sum('slots' in c for c in result.values())}/{len(target)} dashboards inventoried", flush=True)


if __name__ == "__main__":
    main()
