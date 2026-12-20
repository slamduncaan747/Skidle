"""Inline this project's named imports in dependency order for file:// play."""
from pathlib import Path
import re
root=Path(__file__).resolve().parent
seen=set()
def bundle(path):
    path=path.resolve()
    if path in seen:return ''
    seen.add(path)
    source=path.read_text()
    imports=re.compile(r"""^import\s*\{[^}]*\}\s*from\s*['"](.+?)['"];?""",re.M)
    deps=''.join(bundle(path.parent/p) for p in imports.findall(source))
    return deps+'\n'+re.sub(r'^export ', '', imports.sub('',source), flags=re.M)+'\n'
html=(root/'index.html').read_text().replace('<link rel="stylesheet" href="style.css" />','<style>'+(root/'style.css').read_text()+'</style>')
html=html.replace('<script src="vendor/three.min.js"></script>','<script>/*'+(root/'vendor/LICENSE').read_text()+'*/\n'+(root/'vendor/three.min.js').read_text()+'</script>')
html=html.replace('<script type="module" src="src/main.mjs"></script>','<script type="module">'+bundle(root/'src/main.mjs')+'</script>')
assert "href=\"style.css\"" not in html and "<script src=" not in html and "src=\"src/main.mjs\"" not in html
(root/'Skiddle.html').write_text(html)
