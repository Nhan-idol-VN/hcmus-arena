"""Build the static historical catalog from the reviewed annual datasets."""
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
YEARS = (2013, 2014, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024)


def build_historical_archive():
    dictionary = json.loads((ROOT.parent / "dictionary.json").read_text(encoding="utf-8"))
    bundle = dict(catalog=dict(contests=[], problems=[], contest_problems=[]),
                  reviews=dict(groups=dictionary["groups"], problems={}, tags={}))
    groups = {group["id"] for group in dictionary["groups"]}
    tags = {tag["id"]: tag for tag in dictionary["tags"] if tag["selectable"]}
    for year in YEARS:
        part = json.loads((ROOT / f"data/codeforces-{year}.json").read_text(encoding="utf-8"))
        for key, rows in bundle["catalog"].items():
            rows.extend(part["catalog"][key])
        bundle["reviews"]["problems"].update(part["reviews"])
        for tag in part["dictionary_additions"]["tags"]:
            if not tag["selectable"]:
                continue
            existing = tags.get(tag["id"])
            if not set(tag["group_ids"]) <= groups or (existing and (
                existing["name"] != tag["name"] or existing["group_ids"] != tag["group_ids"]
            )):
                raise ValueError(f"Incompatible historical tag {tag['id']} in {year}")
            tags.setdefault(tag["id"], tag)

    used = {a["tag_id"] for review in bundle["reviews"]["problems"].values()
            for a in review["assignments"]}
    bundle["reviews"]["tags"] = {key: {field: tags[key][field] for field in ("name", "group_ids")}
                                  for key in sorted(used)}
    # Preserve the URL used by deployed clients.
    path = ROOT / "public/archive-2017-2019.json"
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


if __name__ == "__main__":
    build_historical_archive()
