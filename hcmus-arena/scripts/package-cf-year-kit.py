"""Package the teammate handoff using an explicit file allowlist; never package the app or .env."""
import hashlib
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
KIT = ROOT / "handoff/codeforces-year-kit"
FILES = [
    "PROMPT.md", "OUTPUT.md", "dictionary.json", "codeforces-2025.example.json",
]


def main():
    dictionary = json.loads((KIT / "dictionary.json").read_text(encoding="utf-8"))
    example = json.loads((KIT / "codeforces-2025.example.json").read_text(encoding="utf-8"))
    assert example['schema_version'] == 'arena.cf-year.v2'
    assert example['dictionary_base_version'] == dictionary['version']
    assert (KIT / 'dictionary.json').read_bytes() == (ROOT.parent / 'dictionary.json').read_bytes()
    destination = ROOT / "deliverables/codeforces-year-kit.zip"
    destination.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as archive:
        for name in FILES:
            archive.write(KIT / name, "codeforces-year-kit/" + name)
    with zipfile.ZipFile(destination) as archive:
        assert archive.testzip() is None
        names = archive.namelist()
        assert len(names) == len(FILES)
        assert not any(".env" in pathlib.PurePosixPath(n).parts or "__pycache__" in n or "/work/" in n or ".local-backups" in n for n in names)
    checksum = hashlib.sha256(destination.read_bytes()).hexdigest()
    destination.with_suffix(".zip.sha256").write_text(checksum + "  " + destination.name + "\n", encoding="utf-8")
    print(json.dumps({"zip": str(destination), "files": len(names), "bytes": destination.stat().st_size, "sha256": checksum}))


if __name__ == "__main__":
    main()
