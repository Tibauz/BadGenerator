"""Assemble BadGenerator.html (fichier unique) à partir de src/."""
import base64
from pathlib import Path

SRC = Path(__file__).resolve().parent
ROOT = SRC.parent
js = "\n".join(f.read_text(encoding="utf-8") for f in sorted((SRC / "js").glob("*.js")))
assert "</script" not in js
css = (SRC / "style.css").read_text(encoding="utf-8")
tpl = base64.b64encode((ROOT / "Modele_BadGenerator.xlsx").read_bytes()).decode()
icon = base64.b64encode(
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#1d5b4c" stroke-width="2">'
    b'<path d="M7 1l4 6M17 1l-4 6" stroke="#d6006f"/><rect x="4" y="7" width="16" height="16" rx="2.500" fill="#fff"/>'
    b'<circle cx="12" cy="13" r="2.600"/><path d="M8 19h8"/></svg>').decode()
html = f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BadGenerator</title>
<link rel="icon" href="data:image/svg+xml;base64,{icon}">
<style>
{css}</style>
</head>
<body>
<div id="app"></div>
<script id="xlsx-template" type="text/plain">{tpl}</script>
<script>
(() => {{
{js}
}})();
</script>
</body>
</html>
"""
out = ROOT / "BadGenerator.html"
out.write_text(html, encoding="utf-8", newline="\n")
print("OK", out.name, f"{out.stat().st_size / 1024:.0f} Ko")
