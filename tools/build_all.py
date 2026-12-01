"""Rebuild everything generated, in the right order:  python3 tools/build_all.py"""
import re, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
run = lambda *a: subprocess.run([sys.executable, *a], cwd=ROOT, check=True)
run("tools/build_catalog.py")
run("tools/build_pages.py")
# keep the shop page's footer identical to the other pages
sys.path.insert(0, str(ROOT / "tools")); import build_pages as bp
idx = ROOT / "site/index.html"; t = idx.read_text(encoding="utf-8")
t = re.sub(r'<footer class="foot">.*?</footer>(\n<a class="wa-fab".*?</a>)?', lambda m: bp.FOOTER, t, flags=re.S)
t = re.sub(r'<(p|div) class="note-bar">.*?</\1>(</div>)?', lambda m: bp.NOTE_BAR, t, count=1, flags=re.S)
idx.write_text(t, encoding="utf-8")
run("tools/build_seo.py")
run("tools/stamp_assets.py")
