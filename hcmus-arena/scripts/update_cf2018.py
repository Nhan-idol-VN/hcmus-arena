"""Merge manually reviewed evidence into the 2018 archive. No automatic tag assignment."""
import datetime
import json
import re
import sys
from pathlib import Path

from build_historical_archive import build_historical_archive
from survey_cf2018 import CACHE, ROOT


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save(path, value):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def main():
    dataset = ROOT / "data/codeforces-2018.json"
    result = read(dataset)
    dictionary = read(ROOT.parent / "dictionary.json")
    definitions = {tag["id"]: tag for tag in dictionary["tags"] if tag["selectable"]}
    contests = {c["id"]: c for c in read(CACHE / "contests.json")["result"]}
    problemset = read(CACHE / "problems.json")["result"]
    problems = {(p.get("contestId"), p["index"]): p for p in problemset["problems"]}
    solved = {(p.get("contestId"), p["index"]): p["solvedCount"] for p in problemset["problemStatistics"]}
    catalog = result["catalog"]
    known_contests = {c["id"] for c in catalog["contests"]}
    known_problems = {p["id"] for p in catalog["problems"]}
    reviews = result["reviews"]

    for line in Path(sys.argv[1]).read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        code, blog, *notes = line.split("|")
        cid, index = re.fullmatch(r"(\d+):([A-Za-z0-9]+)", code).groups()
        cid = int(cid)
        contest = contests[cid]
        start = datetime.datetime.fromtimestamp(contest["startTimeSeconds"], datetime.timezone.utc)
        assert start.year == 2018 and contest["phase"] == "FINISHED"
        problem = problems[cid, index]
        contest_id = f"cf:{cid}"
        pid = f"{contest_id}:{index}"
        assert re.fullmatch(r"[0-9]+(?:#comment-[0-9]+)?", blog) and notes
        url = f"https://codeforces.com/blog/entry/{blog}"
        assignments = []
        for rank, note in enumerate(notes):
            tag, reason = note.split(":", 1)
            assert tag in definitions and reason.strip() and tag not in {a["tag_id"] for a in assignments}
            assignments.append(dict(tag_id=tag, role="primary" if not rank else "supporting",
                                    method="solution_review", source_url=url, reason=reason,
                                    evidence_locator=f"{index}. {problem['name']}"))
        if contest_id not in known_contests:
            catalog["contests"].append(dict(id=contest_id, source="cf", cf_contest_id=cid, name=contest["name"],
                                            kind=contest["type"], start_time=start.isoformat(), contest_year=2018,
                                            duration_seconds=contest["durationSeconds"], phase="FINISHED", is_demo=False))
            known_contests.add(contest_id)
        if pid not in known_problems:
            catalog["problems"].append(dict(id=pid, contest_id=contest_id, problem_index=index,
                                            name=problem["name"], rating=problem.get("rating"), official_tags=problem["tags"],
                                            solved_count=solved.get((cid, index)), is_demo=False))
            catalog["contest_problems"].append(dict(contest_id=contest_id, problem_index=index, problem_id=pid))
            known_problems.add(pid)
        reviews[pid] = dict(status="reviewed", sources=[url], assignments=assignments)

    skipped = {row["problem_id"]: row for row in result["skipped"] if row["problem_id"] not in reviews}
    inventory = read(ROOT / "data/cf-2018-inventory.json")
    for cid, row in inventory.items():
        for index in row.get("slots", []):
            pid = f"cf:{cid}:{index}"
            if pid not in reviews:
                skipped.setdefault(pid, dict(problem_id=pid, reason="not_reviewed"))
    result["skipped"] = [skipped[pid] for pid in sorted(skipped)]
    result["report"].update(status="partial", reviewed_problems=len(reviews), reviewed_contests=len(known_contests),
                            dashboards_inventoried=sum("slots" in row for row in inventory.values()),
                            known_slots=len(reviews) + len(skipped), pending_slots=len(skipped),
                            notes=["Unreviewed slots are pending, not evidence that no solution exists."])
    save(dataset, result)

    build_historical_archive()
    print(result["report"])


if __name__ == "__main__":
    main()

