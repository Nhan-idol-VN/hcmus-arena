"""Compatibility entry point for the Chromium smoke test. Start the HTTP server first."""
from pathlib import Path
import subprocess

if __name__ == "__main__":
    subprocess.run(["node", "tests/browser.mjs"], cwd=Path(__file__).resolve().parents[1], check=True)
