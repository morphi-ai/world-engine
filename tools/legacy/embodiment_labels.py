"""Adapt the historical demo fragments for the current homepage."""
import re


def public_fragment(name, html):
    if name == 'data':
        def training_label(match):
            content = match[1]
            label = 'Human hands' if content == 'Human hands' else (
                'Simulated robot' if '<b>Sim</b>' in content else 'Real robot'
            )
            return f'<span class="mw-body-name">{label}</span>'

        html = re.sub(r'<span class="mw-body-name">(.*?)</span>', training_label, html)
    if name in ('memory', 'mobile'):
        html = re.sub(r'("dataset":\s*")(?:Galaxea|AgiBot25|AgiBot)(")', r'\1Robot footage\2', html)
        html = re.sub(r'("(?:title|short)":\s*"[^"]*?) · (?:Galaxea|AgiBot25)"', r'\1"', html)
        html = re.sub(r'("short":\s*")(?:AGIBOT|GALAXEA) · ', r'\1', html)
    return html
