"""Cache linked editorial candidates for review without publishing source text."""
import json
import re
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from survey_cf2018 import CACHE, ROOT


def main():
    inventory_path = ROOT / "data/cf-2018-inventory.json"
    report_path = CACHE / "editorial-fetch-2018.json"
    attempts = {}
    while True:
        inventory = json.loads(inventory_path.read_text(encoding="utf-8"))
        candidates = {}
        for row in inventory.values():
            for link in row.get("materials", []):
                match = re.fullmatch(r"(?:https?://codeforces\.com)?/blog/entry/(\d+)(?:[?#].*)?", link["url"])
                if match:
                    key = match[1]
                    is_editorial = bool(re.search(r"tutorial|editorial|solution|разбор", link["label"], re.I))
                    candidates[key] = candidates.get(key, False) or is_editorial
        missing = [key for key in sorted(candidates, key=lambda k: (not candidates[k], int(k)))
                   if key not in attempts and not (CACHE / f"blog-{key}.json").exists()]
        if not missing:
            if len(inventory) >= 167:
                break
            time.sleep(10)
            continue
        key = missing[0]
        time.sleep(2.2)
        try:
            request = Request(f"https://codeforces.com/api/blogEntry.view?blogEntryId={key}",
                              headers={"User-Agent": "HCMUS-Arena public catalog research"})
            with urlopen(request, timeout=12) as response:
                data = json.load(response)
            if data.get("status") != "OK" or not data.get("result", {}).get("content"):
                raise ValueError(data.get("comment", "Editorial body unavailable"))
            temp = CACHE / f"blog-{key}.tmp"
            temp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            temp.replace(CACHE / f"blog-{key}.json")
            attempts[key] = "cached"
        except (OSError, ValueError) as error:
            attempts[key] = str(error)
            if isinstance(error, HTTPError) and error.code == 429:
                time.sleep(60)
        report_path.write_text(json.dumps(attempts, ensure_ascii=False, indent=2), encoding="utf-8")
        if len(attempts) % 10 == 0:
            print(f"{len(attempts)} blog entries attempted", flush=True)


if __name__ == "__main__":
    main()
