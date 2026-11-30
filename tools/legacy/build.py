"""Rebuild the original MoraWorld instruments as embeddable pages.

The redesigned homepage (index.html) keeps several interactive pieces from the
previous page (commit 3d9ac7c): the data wall and its examples, the embodiment
gallery, the mobile-manipulation showcase, the viewpoint-memory gallery and the
three-case policy evaluation. Each is extracted with its original markup and
scripts into legacy/<name>.html and embedded by legacy/mount.js.

The original stylesheets are bundled into legacy/legacy.css and rebranded to
the MoRA-World design: purple accents become lime, cool greys become the warm
neutrals of the paper palette, and the old faces resolve to Montserrat and the
system monospace. legacy/legacy-light.css is the light reading theme of that
bundle, generated with tools/theme/build_light.py.

Run from the repository root:  python3 tools/legacy/build.py
"""
from pathlib import Path
import math
import re
import subprocess
import sys

from bs4 import BeautifulSoup
from embodiment_labels import public_fragment

ROOT = Path(__file__).resolve().parents[2]
SOURCE_COMMIT = '3d9ac7c'
OUT = ROOT/'legacy'
sys.path.insert(0, str(ROOT/'tools/theme'))
import build_light as bl  # noqa: E402

# ------------------------------------------------------------ rebranding

LIME = bl.to_oklab(0xA2, 0xE7, 0x00)
LIME_H = math.atan2(LIME[2], LIME[1])
PAPER = bl.to_oklab(0xF4, 0xF5, 0xF0)
PAPER_H = math.atan2(PAPER[2], PAPER[1])


def rebrand_rgb(r, g, b):
    L, A, B = bl.to_oklab(r, g, b)
    C = math.hypot(A, B)
    h = math.degrees(math.atan2(B, A)) % 360
    if 255 <= h <= 330 and C > .045:          # purple accents and tints
        if L >= .6:
            L2, C2 = .80 + .1*bl.smooth(.6, 1., L), min(.22, max(C, .12)*1.25)
        elif L >= .45:
            L2, C2 = L + .14, min(.2, max(C, .1)*1.2)
        else:
            L2, C2 = L, min(C, .03)*.5
        hue = LIME_H
    elif C <= .045 and 180 <= h <= 330:       # cool neutrals -> warm paper neutrals
        L2, C2, hue = L, min(C, .01), PAPER_H
    else:
        return (r, g, b)
    lo_c = C2
    for _ in range(24):
        rgb = bl.from_oklab(L2, lo_c*math.cos(hue), lo_c*math.sin(hue))
        if bl.in_gamut(rgb):
            break
        lo_c *= .9
    return tuple(round(bl.lin_to_srgb(v)*255) for v in rgb)


def rebrand_value(text):
    def sub(m):
        try:
            rgb, alpha = bl.parse(m.group(0))
        except ValueError:      # computed in script, e.g. rgba(${r},…)
            return m.group(0)
        return bl.fmt(rebrand_rgb(*rgb), alpha)
    return bl.COLOR_RE.sub(sub, text)


HEX_OR_RGB = re.compile(r'#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b(?![0-9a-fA-F])|rgba?\([^()]*\)')


def rebrand_css(css):
    # Only touch declaration values (keep selectors such as `.white` intact).
    return re.sub(r'(?<=[:,(\s])((?:#[0-9a-fA-F]{3,8}\b)|rgba?\([^()]*\)|(?<![\w-])(?:white|black)(?![\w-]))',
                  lambda m: rebrand_value(m.group(1)) if not m.group(1).isalpha() else m.group(1), css)


# ------------------------------------------------------------ source

def old_file(path):
    return subprocess.run(['git', 'show', f'{SOURCE_COMMIT}:{path}'], cwd=ROOT,
                          capture_output=True, text=True, check=True).stdout


def bundle(soup):
    """All stylesheets of the original page, in document order, with url()s
    rebased for legacy/ and colours rebranded."""
    chunks = []
    for node in soup.find_all(['link', 'style']):
        if node.name == 'link':
            if 'stylesheet' not in (node.get('rel') or []):
                continue
            href = node.get('href', '').split('?')[0]
            if not href or href.startswith('http') or 'editorial/theme/' in href:
                continue
            text, src = old_file(href), (ROOT/href).parent
        else:
            text, src = node.get_text(), ROOT
        bl.URL_BASE['src'], bl.URL_BASE['out'] = src, OUT
        text = re.sub(r'url\(\s*([\'"]?)([^)\'"]+)\1\s*\)', lambda m: bl.rebase(m.group(0)), text)
        chunks.append(f'/* {node.get("href") or "inline <style>"} */\n' + text)
    return host_viewport(rebrand_css('\n'.join(chunks)))


def host_viewport(css):
    """Inside a frame sized to its content, vh would track the frame and feed
    back into its height. Viewport units follow the host page instead
    (--host-vh is set by legacy/frame.js)."""
    return re.sub(r'(?<![\w.-])(\d*\.?\d+)(?:s|d|l)?vh\b', lambda m: f'calc(var(--host-vh, 1vh) * {m.group(1)})', css)


FONTS = """/* The original faces resolve to the MoRA-World type. */
@font-face{font-family:"Space Grotesk";src:url("../brand/montserrat.ttf") format("truetype");font-weight:100 900}
@font-face{font-family:"Inter";src:url("../brand/montserrat.ttf") format("truetype");font-weight:100 900}
@font-face{font-family:"JetBrains Mono";src:local("SFMono-Regular"),local("SF Mono"),local("Menlo"),local("Consolas")}
"""

# ------------------------------------------------------------ components

COMPONENTS = {
    'data': dict(root='.mw-training', drop=['#method-training'],
                 head=['<script type="module" src="assets-v22/training-data/showcase.js?v=palette-counts-embodiments"></script>']),
    'mobile': dict(root='#mobile-showcase', drop=['header.mg-heading', '#method-mobile'],
                   head=['<script defer src="editorial/performance/startup.js?v=1"></script>']),
    'memory': dict(root='#memory-demo', drop=['header.stay-memory-heading', '#method-memory', '#memory-method-dialog'],
                   drop_scripts=['memory-method-trigger'],
                   # Timeline band on paper: only the revisit is coloured.
                   canvas_light={'#347e73': '#128379', '#9b7543': '#8e908a', '#83ad46': '#6fa800',
                                 '#33342f': '#5d5f5b', '#ecede6': '#ffffff', '#20211b': '#e3e3de',
                                 '#00000060': 'rgba(0,0,0,.18)', '#d6aa6c': '#b07d12', '#d6aa6c66': 'rgba(176,125,18,.4)'}),
    # The scatter is drawn natively by the host (themeable); keep the case switcher.
    'policy': dict(root='#policy-real-sim', drop=['.eval-blog', 'figure.prs-chart']),
}

PAGE = """<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<base href="../">
<script src="editorial/theme/embed.js?v=2"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>MoRA-World · {name}</title>
<link rel="stylesheet" href="legacy/legacy.css?v={version}">
<link rel="stylesheet" href="legacy/legacy-light.css?v={version}">
<link rel="stylesheet" href="legacy/embed.css?v={version}">
<link rel="stylesheet" href="editorial/prose.css?v=prose-rhythm-1">
{head}
</head>
<body class="mw-legacy" data-legacy="{name}">
{body}
<script src="legacy/frame.js?v={version}"></script>
</body>
</html>
"""


def canvas_shim(fragment, overrides):
    """Canvas drawings carry their colours in script. On the light page a
    small shim maps each literal colour through the light palette as it is
    assigned to a 2D context (overrides first)."""
    bl.PALETTE['morphi'] = True
    table = {}
    for node in fragment.find_all('script'):
        for c in re.findall(r'#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6})\b', node.string or ''):
            table[c.lower()] = bl.map_value(c, 'color')
    table.update({k.lower(): v for k, v in overrides.items()})
    pairs = ','.join(f'"{k}":"{v}"' for k, v in sorted(table.items()))
    return ('<script>(()=>{const M={' + pairs + '};const P=CanvasRenderingContext2D.prototype;'
            'for(const k of ["fillStyle","strokeStyle","shadowColor"]){const d=Object.getOwnPropertyDescriptor(P,k);'
            'Object.defineProperty(P,k,{configurable:true,get(){return d.get.call(this)},set(v){'
            'if(typeof v==="string"&&document.documentElement.dataset.theme==="light"){const m=M[v.toLowerCase()];if(m)v=m}'
            'd.set.call(this,v)}})}})();</script>')


def wrap_in_ancestors(element, html):
    for parent in element.parents:
        if parent.name in (None, '[document]', 'html', 'body'):
            break
        attrs = ''.join(f' {k}="{v if isinstance(v, str) else " ".join(v)}"'
                        for k, v in parent.attrs.items() if k in ('id', 'class'))
        html = f'<{parent.name}{attrs}>\n{html}\n</{parent.name}>'
    return html


def update_policy_demos(fragment):
    """Keep the verified reruns when rebuilding the historical policy component."""
    directory = 'assets-v22/policy-evaluation-reruns-20261130'
    for case in ('bottle_success', 'bottle_failed', 'apple_failed'):
        old = f'assets-v22/policy-evaluation-apple-bottle-20261128/{case}_moraworld_aligned.mp4'
        video = fragment.find('video', src=old)
        if video is None:
            raise ValueError(f'Missing policy demo: {case}')
        stem = f'{case}_black_elbow_moraworld_aligned'
        video['src'] = f'{directory}/{stem}.mp4'
        video['poster'] = f'{directory}/{stem}.jpg'
        if case == 'bottle_success':
            video['aria-label'] = 'Bottle success: real-world and simulation comparison'
            video.find_parent('figure').select_one('.prs-outcome').string = 'Success'


def main():
    version = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT,
                             capture_output=True, text=True).stdout.strip() or '1'
    source = old_file('index.html')
    soup = BeautifulSoup(source, 'html.parser')
    OUT.mkdir(exist_ok=True)
    css = FONTS + bundle(soup)
    (OUT/'legacy.css').write_text(css)

    inline_rules = []
    for name, spec in COMPONENTS.items():
        element = soup.select_one(spec['root'])
        assert element is not None, spec['root']
        fragment = BeautifulSoup(str(element), 'html.parser')
        if name == 'policy':
            update_policy_demos(fragment)
            for video in fragment.select('video[controls]'):
                del video['controls']
        if name == 'data':      # wording used on the live page
            for node in fragment.select('.mw-examples-toggle'):
                node.contents[-1].replace_with('See examples')
        for selector in spec.get('drop', []):
            for node in fragment.select(selector):
                node.decompose()
        for node in fragment.find_all('script'):
            if any(key in (node.string or '') for key in spec.get('drop_scripts', [])):
                node.decompose()
        for node in fragment.find_all('script'):
            if node.string and not node.get('src') and (node.get('type') or 'text/javascript') in ('text/javascript', 'module'):
                node.string = HEX_OR_RGB.sub(lambda c: rebrand_value(c.group(0)), node.string)
        for node in fragment.find_all(['style', 'link']):   # already in the bundle
            node.decompose()
        for node in fragment.find_all(style=True):          # rebrand inline colours
            node['style'] = host_viewport(rebrand_value(node['style']))
            if bl.COLOR_RE.search(node['style']):
                inline_rules.append(node['style'])
        head = list(spec.get('head', []))
        if 'canvas_light' in spec:
            head.insert(0, canvas_shim(fragment, spec['canvas_light']))
        body = public_fragment(name, wrap_in_ancestors(element, str(fragment)))
        (OUT/f'{name}.html').write_text(PAGE.format(name=name, version=version,
                                                    head='\n'.join(head), body=body))

    # Light theme of the rebranded bundle (same generator as the old page).
    bl.PALETTE['morphi'] = True
    bl.KEYFRAMES.clear()
    bl.ROOT_VARS.clear()
    bl.find_color_keyframes(css)
    bl.URL_BASE['src'] = bl.URL_BASE['out'] = OUT
    rules = bl.walk(bl.tinycss2.parse_stylesheet(css, skip_comments=True, skip_whitespace=True))
    for style in dict.fromkeys(inline_rules):
        decls = [f'{n}:{bl.map_value(v, n)} !important' for n, v, _ in bl.declarations(style)
                 if bl.COLOR_RE.search(v)]
        attr = style.replace('\\', '\\\\').replace('"', '\\"')
        rules.append(f'{bl.LIGHT} [style="{attr}"]{{{";".join(decls)}}}')
    (OUT/'legacy-light.css').write_text(
        '/* Generated by tools/legacy/build.py. */\n'
        f'{bl.LIGHT}{{color-scheme:light}}\n' + '\n'.join(rules) + '\n')
    print(f'legacy.css {len(css)//1024} KB, legacy-light.css {(OUT/"legacy-light.css").stat().st_size//1024} KB, '
          f'pages: {", ".join(COMPONENTS)}')


ROBOT = ROOT/'assets/showcase/colleague-demos/robot'


def robot_demo():
    """Rebranded copy of the OMP Harness demo page (robot-demo.morphi.html)."""
    html = (ROBOT/'robot-demo.html').read_text()
    html = re.sub(r'<style([^>]*)>(.*?)</style>', lambda m: f'<style{m.group(1)}>{rebrand_css(m.group(2))}</style>', html, flags=re.S)
    html = re.sub(r'style="([^"]*)"', lambda m: f'style="{rebrand_value(m.group(1))}"', html)
    html = re.sub(r'<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>',
                  lambda m: f'<script{m.group(1)}>' + HEX_OR_RGB.sub(lambda c: rebrand_value(c.group(0)), m.group(2)) + '</script>',
                  html, flags=re.S)
    html = re.sub(r'<link[^>]*fonts\.googleapis[^>]*>\n?', '', html)
    html = html.replace('light.robot-demo.css', 'light.robot-demo-morphi.css')
    fonts = FONTS.replace('../brand/', '../../../../brand/')
    # The host page already shows the comparison film and its TL;DR.
    quiet = '#heroStack,.hero-blog{display:none!important}'
    html = html.replace('</head>', f'<style>{fonts}{quiet}</style>\n</head>', 1)
    (ROBOT/'robot-demo.morphi.html').write_text(html)


if __name__ == '__main__':
    main()
    robot_demo()
