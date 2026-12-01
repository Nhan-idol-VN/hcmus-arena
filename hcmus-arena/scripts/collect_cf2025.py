"""Refresh Codeforces metadata. Only request the problem-list prefix of standings."""
import datetime as dt
import json
import pathlib
import re
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "public/catalog-2025.json"
API = "https://codeforces.com/api/"
UTC = dt.timezone.utc


def get(method, standings=False):
    for attempt in range(3):
        time.sleep(2.2 * (attempt + 1))
        try:
            with urllib.request.urlopen(API + method, timeout=35) as response:
                if standings:
                    # Standings can include tens of thousands of unrelated participants.
                    buf = b""
                    while len(buf) < 512_000:
                        chunk = response.read(8192)
                        if not chunk:
                            break
                        buf += chunk
                        match = re.search(rb'"problems"\s*:\s*', buf)
                        if match:
                            try:
                                return json.JSONDecoder().raw_decode(buf[match.end():].decode("utf-8", "ignore"))[0]
                            except ValueError:
                                pass
                    raise ValueError("No complete problem list")
                obj = json.load(response)
                if obj["status"] != "OK":
                    raise ValueError(obj.get("comment", "API unavailable"))
                return obj["result"]
        except (OSError, ValueError) as exc:
            if isinstance(exc, urllib.error.HTTPError) and exc.code in (400, 403, 404):
                raise
            if attempt == 2:
                raise


def main():
    existing = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {"problems":[]}
    retained_ids = {p["id"] for p in existing["problems"]}
    review_path = ROOT / "data/reviews-2025.json"
    reviews = json.loads(review_path.read_text(encoding="utf8")) if review_path.exists() else {}
    # New rows need a directly inspected Codeforces solution. Existing rows stay.
    approved_ids = {
        pid for pid, row in reviews.items()
        if any(a.get("method") == "solution_review"
               and re.fullmatch(r"https://codeforces\.com/blog/entry/[0-9]+(?:#[A-Za-z0-9_-]+)?",
                                a.get("source_url", ""))
               for a in row.get("assignments", []))
    }
    all_contests = get("contest.list?gym=false")
    contests = {}
    for c in sorted(all_contests, key=lambda c: (c["startTimeSeconds"], c["id"])):
        start = dt.datetime.fromtimestamp(c["startTimeSeconds"], UTC)
        if start.year == 2025:
            cid = c["id"]
            contests[cid] = dict(id=f"cf:{cid}", source="cf", cf_contest_id=cid, name=c["name"],
                                 kind=c["type"], start_time=start.isoformat(), contest_year=2025,
                                 duration_seconds=c["durationSeconds"], phase=c["phase"], is_demo=False)
    ps = get("problemset.problems")
    stats = {(s.get("contestId"), s["index"]): s["solvedCount"] for s in ps["problemStatistics"]}
    problems = {}
    def add(cid, p):
        idx = p["index"]
        key = f"cf:{cid}:{idx}"
        problems[key] = dict(id=key, contest_id=f"cf:{cid}", problem_index=idx, name=p["name"],
                             rating=p.get("rating"), official_tags=p.get("tags", []),
                             solved_count=stats.get((cid,idx)), is_demo=False)
        return key
    for p in ps["problems"]:
        if p.get("contestId") in contests:
            add(p["contestId"], p)
    archive_count = len(problems)
    appearances, unavailable = [], []
    for cid, c in contests.items():
        try:
            items = get(f"contest.standings?contestId={cid}", standings=True)
        except (OSError, ValueError) as exc:
            unavailable.append({"contest_id":cid, "reason":str(exc)})
            continue
        for item in items:
            key = f"cf:{cid}:{item['index']}"
            if key not in problems:
                # Shared Div. 1/2 tasks have different indices but identical titles and start times.
                same = [p["id"] for p in problems.values() if p["name"] == item["name"]
                        and contests[int(p["contest_id"][3:])]["start_time"] == c["start_time"]]
                key = same[0] if len(same) == 1 else add(cid, item)
            appearances.append(dict(contest_id=c["id"], problem_index=item["index"], problem_id=key))
    skipped = sorted(set(problems) - retained_ids - approved_ids)
    problems = {k:p for k,p in problems.items() if k in retained_ids or k in approved_ids}
    # An unavailable source must not erase a previously collected problem.
    for p in existing["problems"]:
        problems.setdefault(p["id"], p)
    appearances = [s for s in appearances if s["problem_id"] in problems]
    slots = {(s["contest_id"], s["problem_index"]) for s in appearances}
    for s in existing.get("contest_problems", []):
        if (s["contest_id"], s["problem_index"]) not in slots:
            appearances.append(s)
    for c in existing.get("contests", []):
        contests.setdefault(c["cf_contest_id"], c)
    used_contests = {p["contest_id"] for p in problems.values()} | {s["contest_id"] for s in appearances}
    contests = {k:c for k,c in contests.items() if c["id"] in used_contests}
    result = dict(contests=list(contests.values()), problems=sorted(problems.values(), key=lambda p:p["id"]),
                  contest_problems=appearances, provenance=dict(year_basis="UTC; regular public contests, excluding Gym",
                  fetched_at=dt.datetime.now(UTC).isoformat(), problemset_count=archive_count,
                  sources=[API+"contest.list?gym=false", API+"problemset.problems", API+"contest.standings?contestId={id}"],
                  unavailable_standings=unavailable,
                  collection_policy="Keep existing rows; new problems require a reviewed solution directly on Codeforces",
                  skipped_new_problem_ids=skipped))
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    tmp.replace(OUT)
    print(len(contests), "contests,", len(problems), "problem IDs,", len(appearances), "contest slots,", len(unavailable), "unavailable")


if __name__ == "__main__":
    main()
