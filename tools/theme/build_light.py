"""Generate editorial/theme/light.css from the site's dark stylesheets.

The dark theme stays the source of truth. Every declaration that carries a
color is re-emitted under :root[data-theme="light"] with its colors mapped
through a perceptual (OKLab) lightness curve, so hierarchy, hue and alpha are
kept while the page turns light. Elements marked [data-theme-island] (cover,
canvas illustrations, video frames, embedded demos) keep the dark look.

Run from the repository root after changing any stylesheet:

    python3 tools/theme/build_light.py
"""
from pathlib import Path
import math
import os
import re

import tinycss2

ROOT = Path(__file__).resolve().parents[2]
# (page, generated stylesheet). Embedded demo pages follow the parent page's
# theme through editorial/theme/embed.js.
PAGES = [
    ('index.html', 'editorial/theme/light.css'),
    ('assets/showcase/colleague-demos/robot/robot-demo.html', 'editorial/theme/light.robot-demo.css'),
    ('assets/showcase/colleague-demos/robot/overview-results.html', 'editorial/theme/light.overview-results.css'),
    ('assets/showcase/colleague-demos/teleop/long.html', 'editorial/theme/light.teleop.css'),
    ('assets/showcase/colleague-demos/robot/robot-demo.morphi.html', 'editorial/theme/light.robot-demo-morphi.css'),
]
LIGHT = ':root[data-theme="light"]'
# Generated rules add exactly one attribute's worth of specificity, (0,1,0),
# on top of the original selector, so they beat the dark rule they shadow but
# leave the original cascade between rules intact.
LIGHT_SCOPE = ':where(:root)[data-theme="light"]'
ISLAND = '[data-theme-island]'
GUARD = f':where(:not({ISLAND}):not({ISLAND} *))'

# ---------------------------------------------------------------- color math

def srgb_to_lin(c):
    return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4


def lin_to_srgb(c):
    c = min(max(c, 0.), 1.)
    return 12.92*c if c <= .0031308 else 1.055*c**(1/2.4)-.055


def to_oklab(r, g, b):
    r, g, b = (srgb_to_lin(v/255) for v in (r, g, b))
    l = (.4122214708*r+.5363325363*g+.0514459929*b)**(1/3)
    m = (.2119034982*r+.6806995451*g+.1073969566*b)**(1/3)
    s = (.0883024619*r+.2817188376*g+.6299787005*b)**(1/3)
    return (.2104542553*l+.7936177850*m-.0040720468*s,
            1.9779984951*l-2.4285922050*m+.4505937099*s,
            .0259040371*l+.7827717662*m-.8086757660*s)


def from_oklab(L, a, b):
    l = (L+.3963377774*a+.2158037573*b)**3
    m = (L-.1055613458*a-.0638541728*b)**3
    s = (L-.0894841775*a-1.2914855480*b)**3
    rgb = (4.0767416621*l-3.3077115913*m+.2309699292*s,
           -1.2684380046*l+2.6097574011*m-.3413193965*s,
           -.0041960863*l-.7034186147*m+1.7076147010*s)
    return rgb


def in_gamut(rgb):
    return all(-1e-4 <= v <= 1+1e-4 for v in rgb)


# Neutral lightness curve: dark-theme L -> light-theme L. Monotonic and
# decreasing, so anything lighter than its surface in the dark theme ends up
# darker than its surface in the light theme.
CURVE = [(0., 1.), (.10, .995), (.155, .982), (.20, .962), (.25, .935),
         (.30, .895), (.40, .80), (.50, .69), (.60, .585), (.70, .515),
         (.78, .46), (.86, .37), (.95, .245), (1., .19)]


def curve(L):
    for (x0, y0), (x1, y1) in zip(CURVE, CURVE[1:]):
        if L <= x1:
            t = (L-x0)/(x1-x0)
            return y0+(y1-y0)*t
    return CURVE[-1][1]


def smooth(e0, e1, x):
    t = min(max((x-e0)/(e1-e0), 0.), 1.)
    return t*t*(3-2*t)


def map_rgb(r, g, b, role='paint'):
    L, A, B = to_oklab(r, g, b)
    C = math.hypot(A, B)
    h = math.atan2(B, A)
    if role == 'shadow':
        # Shadows stay dark, slightly violet, and softer (alpha handled by caller).
        L2, C2 = min(L, .22), min(C, .03)
    else:
        neutral = curve(L)
        # Saturated, bright colors are accents/data colors: deepen them to a
        # readable ink instead of inverting them to near-black.
        accent_L = .505-.07*smooth(.55, .95, L)
        w = smooth(.035, .08, C)*smooth(.45, .6, L)
        L2 = neutral*(1-w)+accent_L*w
        C2 = C*(1-w)*.55 + w*min(C*(1.+.45*smooth(.72, .9, L)), .22)
    if PALETTE['morphi'] and role != 'shadow':
        L2, C2, h = morphi_light(L2, C2, h, 'ink' if role == 'ink' else 'fill')
    lo, hi = 0., C2
    for _ in range(24):  # reduce chroma until the color fits sRGB
        rgb = from_oklab(L2, hi*math.cos(h), hi*math.sin(h))
        if in_gamut(rgb):
            break
        hi = (lo+hi)/2 if lo < hi*.999 else hi*.9
    return tuple(round(lin_to_srgb(v)*255) for v in rgb)


# The MoRA-World pages draw their accents in lime, a colour made for the dark
# page. On paper the light theme keeps the MORPHI lime but splits it by use:
# lime fills (buttons, bars, selected states) stay brand lime with ink type on
# top; lime as text, rules and outlines deepens to a readable green; pale lime
# tints stay pale lime. The lime-tinted neutrals of the paper palette lose
# their cast (otherwise they read as olive and khaki).
PALETTE = {'morphi': False}
LIME_FILL = (0xA2, 0xE7, 0x00)
LIME_INK = (0x3F, 0x7A, 0x00)
FILL_PROPS = ('background', 'background-color', 'background-image', 'fill', 'box-shadow')


def _lch(rgb):
    L, A, B = to_oklab(*rgb)
    return L, math.hypot(A, B), math.atan2(B, A)


def morphi_light(L, C, h, role='fill'):
    deg = math.degrees(h) % 360
    if C >= .05 and (105 <= deg <= 155 or 255 <= deg <= 330):   # lime (and leftover violet) accents
        fL, fC, fh = _lch(LIME_FILL)
        if L > .86:                              # pale lime tints stay pale lime
            return L, min(C, .07), fh
        if role == 'fill':
            return fL, fC, fh
        iL, iC, ih = _lch(LIME_INK)
        return iL, iC, ih
    if C < .05 and 75 <= deg <= 160:            # olive / khaki neutrals -> neutral
        return L, C*.2, h
    return L, C, h


def is_lime(rgb):
    L, C, h = _lch(rgb)
    deg = math.degrees(h) % 360
    return C >= .1 and 105 <= deg <= 155 and L > .6


def fmt(rgb, alpha=None):
    r, g, b = rgb
    if alpha is None or alpha >= 1:
        return f'#{r:02x}{g:02x}{b:02x}'
    a = f'{alpha:.3f}'.rstrip('0').rstrip('.')
    return f'rgba({r},{g},{b},{a or 0})'


COLOR_RE = re.compile(
    r'#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b'
    r'|rgba?\([^()]*\)'
    r'|(?<![\w-])(?:white|black)(?![\w-])')


def parse_ok(token):
    try:
        parse(token)
        return True
    except ValueError:
        return False


def parse(token):
    t = token.lower()
    if t == 'white':
        return (255, 255, 255), None
    if t == 'black':
        return (0, 0, 0), None
    if t.startswith('#'):
        h = t[1:]
        if len(h) in (3, 4):
            h = ''.join(c*2 for c in h)
        rgb = tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
        return rgb, (int(h[6:8], 16)/255 if len(h) == 8 else None)
    parts = re.split(r'[\s,/]+', t[t.index('(')+1:-1].strip())
    def num(p, scale):
        return float(p[:-1])*scale/100 if p.endswith('%') else float(p)
    rgb = tuple(round(num(p, 255)) for p in parts[:3])
    alpha = num(parts[3], 1.) if len(parts) > 3 else None
    return rgb, alpha


SHADOW_PROPS = ('box-shadow', 'text-shadow')
COLOR_PROPS = re.compile(r'^(color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?'
                         r'|outline(-color)?|(box|text)-shadow|fill|stroke|caret-color|accent-color|text-decoration(-color)?'
                         r'|column-rule(-color)?|-webkit-text-fill-color|-webkit-text-stroke(-color)?)$')


def map_value(value, prop):
    shadowy = prop in SHADOW_PROPS or 'drop-shadow' in value or prop.endswith('shadow')

    def sub(m):
        rgb, alpha = parse(m.group(0))
        dark = to_oklab(*rgb)[0] < .3
        if shadowy and dark:
            return fmt(map_rgb(*rgb, role='shadow'), (1. if alpha is None else alpha)*.38)
        if shadowy and prop == 'text-shadow':
            # Glows read as smudges on paper.
            return fmt(map_rgb(*rgb), (1. if alpha is None else alpha)*.25)
        return fmt(map_rgb(*rgb, role='fill' if prop in FILL_PROPS else 'ink'), alpha)
    return COLOR_RE.sub(sub, value)


# ------------------------------------------------------------ CSS rewriting

def stylesheets(page):
    html = (ROOT/page).read_text()
    for m in re.finditer(r'<style[^>]*>(.*?)</style>', html, re.S):
        yield page, m.group(1)
    for href in re.findall(r'<link[^>]*rel="stylesheet"[^>]*href="([^"?]+)', html):
        path = ((ROOT/page).parent/href).resolve()
        if not href.startswith('http') and 'editorial/theme/' not in str(path):
            yield str(path.relative_to(ROOT)), path.read_text()


PSEUDO_EL = re.compile(r'(::?(?:before|after|placeholder|selection|marker|first-line|first-letter|backdrop)|::[\w-]+)(\([^)]*\))?\s*$')


def scope(selector):
    sel = selector.strip()
    if not sel:
        return None
    m = re.match(r'^(:root|html)(?=$|[\s.#:\[>+~])', sel)
    if m:
        return LIGHT_SCOPE + sel[m.end():]
    pseudo = PSEUDO_EL.search(sel)
    head, tail = (sel[:pseudo.start()], sel[pseudo.start():]) if pseudo else (sel, '')
    if re.match(r'^body(?=$|[\s.#:\[>+~])', head):
        return f'{LIGHT_SCOPE} {head}{tail}'
    return f'{LIGHT_SCOPE} {head}{GUARD}{tail}'


def split_selectors(prelude):
    out, depth, cur = [], 0, ''
    for ch in prelude:
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        if ch == ',' and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return out


KEYFRAMES = {}
ROOT_VARS = {}
# Directory relative url()s resolve against in the stylesheet being read, and
# the directory of the generated stylesheet they must be rewritten for.
URL_BASE = {'src': ROOT, 'out': ROOT}
URL_RE = re.compile(r'url\(\s*([\'"]?)([^)\'"]+)\1\s*\)')


def rebase(value):
    def sub(m):
        ref = m.group(2)
        if re.match(r'^(?:[a-z]+:|/|#)', ref):
            return m.group(0)
        target = (URL_BASE['src']/ref.split('?')[0]).resolve()
        rel = os.path.relpath(target, URL_BASE['out'])
        query = ref[len(ref.split('?')[0]):]
        return f'url("{rel}{query}")'
    return URL_RE.sub(sub, value)


def declarations(content):
    for d in tinycss2.parse_declaration_list(content, skip_comments=True, skip_whitespace=True):
        if d.type == 'declaration':
            yield d.name, tinycss2.serialize(d.value).strip(), d.important


SHORTHAND_COLOR = {'border': 'border-color', 'outline': 'outline-color', 'column-rule': 'column-rule-color',
                   'text-decoration': 'text-decoration-color'}
for side in ('top', 'right', 'bottom', 'left', 'block', 'inline', 'block-start', 'block-end',
             'inline-start', 'inline-end'):
    SHORTHAND_COLOR[f'border-{side}'] = f'border-{side}-color'
COLOR_TOKEN = re.compile(r'^(#[0-9a-fA-F]{3,8}|(rgba?|hsla?|color-mix|var|oklch|lab|lch)\(.*\)|currentcolor|transparent|white|black)$', re.I)


def top_tokens(value):
    out, depth, cur = [], 0, ''
    for ch in value:
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        if ch.isspace() and depth == 0:
            if cur:
                out.append(cur)
            cur = ''
        else:
            cur += ch
    if cur:
        out.append(cur)
    return out


def narrow(name, value):
    """Shorthands would also reset widths, styles, sizes and positions with the
    raised specificity; keep only their color part."""
    if name in SHORTHAND_COLOR:
        colors = [t for t in top_tokens(value) if COLOR_TOKEN.match(t)]
        return (SHORTHAND_COLOR[name], colors[0]) if len(colors) == 1 else (None, None)
    if name == 'background' and 'url(' in value:
        colors = [t for t in top_tokens(value) if COLOR_TOKEN.match(t)]
        return ('background-color', colors[-1]) if colors else (None, None)
    return name, value


def convert_block(content, selectors, root_level):
    out = []
    decls = list(declarations(content))
    lime_fill = PALETTE['morphi'] and any(
        n in ('background', 'background-color') and any(is_lime(parse(t)[0]) for t in COLOR_RE.findall(v) if parse_ok(t))
        for n, v, _ in decls)
    for name, value, important in decls:
        if lime_fill and name == 'color' and COLOR_RE.fullmatch(value.strip()) and parse_ok(value.strip()) \
                and to_oklab(*parse(value.strip())[0])[0] < .35:
            out.append(f'color:#0a0b0a{" !important" if important else ""}')    # ink on lime, as on the dark page
            continue
        name, value = narrow(name, value)
        if name is None:
            continue
        bang = ' !important' if important else ''
        if name in ('animation', 'animation-name'):
            renamed = value
            for kf in KEYFRAMES:
                renamed = re.sub(rf'(?<![\w-]){re.escape(kf)}(?![\w-])', kf+'--light', renamed)
            if renamed != value:
                out.append(f'{name}:{renamed}{bang}')
            continue
        if not COLOR_RE.search(value):
            # Re-emit color properties without literals too (var(), transparent,
            # currentColor) so the light cascade resolves exactly like the dark one.
            if COLOR_PROPS.match(name) or (name.startswith('--') and 'var(' in value):
                out.append(f'{name}:{rebase(value)}{bang}')
            continue
        if name.startswith('--') and root_level:
            ROOT_VARS[name] = value
        out.append(f'{name}:{rebase(map_value(value, name))}{bang}')
    return out


def walk(rules, depth=0):
    out = []
    for r in rules:
        if r.type == 'qualified-rule':
            prelude = tinycss2.serialize(r.prelude).strip()
            sels = split_selectors(prelude)
            root_level = all(re.match(r'^\s*(:root|html|body)\s*$', s) for s in sels)
            decls = convert_block(r.content, sels, root_level)
            if decls:
                scoped = ',\n'.join(filter(None, (scope(s) for s in sels)))
                out.append(f'{scoped}{{{";".join(decls)}}}')
        elif r.type == 'at-rule':
            kw = r.lower_at_keyword
            if kw in ('media', 'supports', 'container', 'layer') and r.content:
                inner = walk(tinycss2.parse_rule_list(r.content, skip_comments=True, skip_whitespace=True), depth+1)
                if inner:
                    out.append(f'@{kw} {tinycss2.serialize(r.prelude).strip()}{{\n' + '\n'.join(inner) + '\n}')
            elif kw == 'keyframes' and r.content:
                name = tinycss2.serialize(r.prelude).strip()
                if name in KEYFRAMES:
                    frames = []
                    for f in tinycss2.parse_rule_list(r.content, skip_comments=True, skip_whitespace=True):
                        if f.type != 'qualified-rule':
                            continue
                        decls = [f'{n}:{map_value(v, n) if COLOR_RE.search(v) else v}' for n, v, _ in declarations(f.content)]
                        frames.append(f'{tinycss2.serialize(f.prelude).strip()}{{{";".join(decls)}}}')
                    out.append(f'@keyframes {name}--light{{' + ''.join(frames) + '}')
    return out


def find_color_keyframes(text):
    for r in tinycss2.parse_stylesheet(text, skip_comments=True, skip_whitespace=True):
        if r.type == 'at-rule' and r.lower_at_keyword == 'keyframes' and r.content:
            if COLOR_RE.search(tinycss2.serialize(r.content)):
                KEYFRAMES[tinycss2.serialize(r.prelude).strip()] = True
        elif r.type == 'at-rule' and r.content and r.lower_at_keyword in ('media', 'supports'):
            find_color_keyframes(tinycss2.serialize(r.content))


def inline_styles(page):
    """Static style="" attributes carrying colors become exact-match rules."""
    html = (ROOT/page).read_text()
    seen, out = set(), []
    for style in re.findall(r'\sstyle="([^"]*)"', html):
        if style in seen or not COLOR_RE.search(style):
            continue
        seen.add(style)
        decls = [f'{n}:{map_value(v, n)} !important'
                 for n, v, _ in declarations(style) if COLOR_RE.search(v)]
        attr = style.replace('\\', '\\\\').replace('"', '\\"')
        out.append(f'{LIGHT} [style="{attr}"]:not({ISLAND} *){{{";".join(decls)}}}')
    return out


def build(page, out_name):
    PALETTE['morphi'] = 'morphi' in page
    KEYFRAMES.clear()
    ROOT_VARS.clear()
    out = ROOT/out_name
    sheets = list(stylesheets(page))
    for _, text in sheets:
        find_color_keyframes(text)
    body = []
    URL_BASE['out'] = out.parent
    for name, text in sheets:
        URL_BASE['src'] = (ROOT/name).parent
        rules = walk(tinycss2.parse_stylesheet(text, skip_comments=True, skip_whitespace=True))
        if rules:
            body.append(f'/* ---- {name} */\n' + '\n'.join(rules))
    body.append(f'/* ---- inline style="" colors in {page} */\n' + '\n'.join(inline_styles(page)))
    # Islands keep dark-theme custom properties and text color.
    restore = ';'.join(f'{k}:{v}' for k, v in sorted(ROOT_VARS.items()))
    head = (
        '/* Generated by tools/theme/build_light.py. Do not edit by hand;\n'
        '   change the dark stylesheets or theme-base.css and regenerate. */\n'
        f'{LIGHT}{{color-scheme:light}}\n'
        f'{LIGHT} {ISLAND}{{color-scheme:dark;{restore}}}\n'
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(head + '\n'.join(body) + '\n')
    n = sum(b.count('{') for b in body)
    print(f'wrote {out_name}: {out.stat().st_size//1024} KB, ~{n} rules, '
          f'{len(KEYFRAMES)} keyframes, {len(ROOT_VARS)} root variables')


def main():
    for page, out_name in PAGES:
        build(page, out_name)


if __name__ == '__main__':
    main()
