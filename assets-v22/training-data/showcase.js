import { initializeFilms } from './studies.js?v=bowls-640';

const presentation = document.querySelector('#data .mw-training');
const featured = presentation.querySelector('.mw-training-wall');
const studies = Array.from(featured.querySelectorAll(':scope > .mw-cell'));
const shots = Array.from(featured.querySelectorAll('video'));
const studyTriggers = Array.from(presentation.querySelectorAll('.mw-study-trigger'));
const closeButton = featured.querySelector('.mw-study-close');
const examples = featured.closest('.mw-examples');
const toolbar = examples.querySelector('.mw-examples-toolbar');
const picker = examples.querySelector('.mw-examples-toggle');
const options = examples.querySelector('.mw-example-options');
let activeStudy = null;
const visibleStudies = new Set();
const scale = presentation.querySelector('.mw-scale');
const canvas = presentation.querySelector('.mw-wall');
const context = canvas.getContext('2d');
const legend = presentation.querySelector('.mw-legend');
const legendButtons = Array.from(legend.querySelectorAll('button'));
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const playToggle = presentation.querySelector('.mw-play');
let wantsPlayback = !motionPreference.matches;
let atlasVisible = false;
let frameRequest = 0;
let lastFrame = 0;
let clock = 0;
let boxWidth = 0;
let boxHeight = 0;
let resolution = 1;

// The atlas video packs 183 clips into a 16-column grid of 120x80 tiles.
// One letter per tile: human, robot, clay, memory, failure.
const KINDS = 'fcmfffhfrrffhmhrmfhcfrrmmrhhfrhcmfrrrmmhhmrhfmfhrhcfhhfrrffrrrrrcmhhmhcmhmmcmmfhhchcmhrrccfcchhrfhhrhrhrrrhmfmmcmfrrhmfrfchmcmmmcmrcrcmhrmrmchmhrrmcfrcfmmccmfrmmhhcfrmcfrrrfmmmcrffrfh';
const SOURCE_NAMES = ["AgiBot", "AgiBotWorld2025", "AgiBotWorld2026", "BEHAVIOR-1K", "EgoDex", "EgoVerse", "Galaxea", "InternData-A1", "ManipArena", "Matterport3D", "RoboChallenge", "RoboChallenge v2", "RoboTwin", "Sekai2", "luna-v0.1"];
const SOURCES = 'mbgmmmemckmmenekgmfbmkhddkeemkebdmkgkdieeigemnmegelmeemggmmkgchhbneenebneiibdjmeebfbiegkbbmobefkmeekekegkhenmgignmkcenmhmbenongnajgokgjegncgbfjehgnbmkimnibbnmgdgeebmgnbmgkgmidjbkmmcme';
const KIND_NAMES = { h: 'Human', r: 'Robot', c: 'White clay', m: 'Memory', f: 'Failure' };
// Category colours: the dark page's pastels, and deeper inks of the same
// hues for paper (kept in step with legacy/embed.css).
const DARK_COLORS = { h: '#b1e16f', r: '#96c8fb', c: '#e7d0a4', m: '#8bdbcd', f: '#f7a692' };
const LIGHT_COLORS = { h: '#2F8A3B', r: '#2878B8', c: '#B07D12', m: '#128379', f: '#CF4560' };
let COLORS = DARK_COLORS;
const tileCount = KINDS.length;
const atlasColumns = 16;
const atlasRows = Math.ceil(tileCount / atlasColumns);
const glow = new Float32Array(tileCount).fill(1);
let rows = [];
let tileW = 0, tileH = 0, gap = 0;
let hoverKind = null;
let lockedKind = null;
let hits = [];
let hoverSlot = -1;

const fallback = new Image();
const texture = document.createElement('video');
texture.muted = true;
texture.playsInline = true;
texture.loop = true;
texture.preload = 'none';

function layout() {
  const rect = canvas.getBoundingClientRect();
  boxWidth = canvas.offsetWidth; boxHeight = canvas.offsetHeight;
  if (!boxWidth || !boxHeight || !rect.width) return;
  resolution = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(boxWidth * resolution);
  canvas.height = Math.round(boxHeight * resolution);
  tileW = boxWidth < 700 ? 62 : boxWidth < 1200 ? 78 : 86;
  tileH = Math.round(tileW * 2 / 3);
  gap = boxWidth < 700 ? 3 : 4;
  const rowCount = Math.max(5, Math.ceil(boxHeight / (tileH + gap)));
  // Deal tiles across rows so each row mixes every kind and none repeats on screen.
  rows = Array.from({ length: rowCount }, (_, r) => ({
    slots: [], speed: (r % 2 ? -1 : 1) * (9 + (r * 7) % 6), phase: r * 211
  }));
  for (let i = 0; i < tileCount; i++) rows[i % rowCount].slots.push(i);
  draw();
}

function activeKind() { return lockedKind ?? hoverKind; }

function draw() {
  if (!boxWidth || !rows.length) return;
  context.setTransform(resolution, 0, 0, resolution, 0, 0);
  context.clearRect(0, 0, boxWidth, boxHeight);
  const moving = texture.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
  const source = moving ? texture : fallback;
  const sw = (moving ? texture.videoWidth : fallback.naturalWidth) / atlasColumns;
  const sh = (moving ? texture.videoHeight : fallback.naturalHeight) / atlasRows;
  if (!sw || !sh) return;
  const kind = activeKind();
  // On the light page the wall is shown in full colour; only tiles outside a
  // chosen kind fade, toward paper instead of toward black.
  const light = document.documentElement.getAttribute('data-theme') === 'light';
  COLORS = light ? LIGHT_COLORS : DARK_COLORS;
  const dim = light ? ['rgba(246,246,243,', .8] : ['rgba(9,11,14,', .86];
  hits = [];
  const pitch = tileW + gap;
  const top = (boxHeight - rows.length * (tileH + gap) + gap) / 2;
  rows.forEach((row, r) => {
    const span = row.slots.length * pitch;
    const shift = ((row.phase + clock * row.speed) % span + span) % span;
    const y = top + r * (tileH + gap);
    for (let x = -shift, k = 0; x < boxWidth; x += pitch, k++) {
      if (x + tileW < 0) continue;
      const slot = row.slots[k % row.slots.length];
      context.drawImage(source, slot % atlasColumns * sw, Math.floor(slot / atlasColumns) * sh, sw, sh, x, y, tileW, tileH);
      const lit = glow[slot];
      if (lit < .995) {
        context.fillStyle = dim[0] + (1 - lit) * dim[1] + ')';
        context.fillRect(x, y, tileW, tileH);
      }
      const tint = KINDS[slot];
      context.globalAlpha = kind ? (kind === tint ? 1 : 0) : .55;
      context.fillStyle = COLORS[tint];
      if (kind === tint) {
        context.lineWidth = 2;
        context.strokeStyle = COLORS[tint];
        context.strokeRect(x + 1, y + 1, tileW - 2, tileH - 2);
      } else {
        context.fillRect(x, y + tileH - 2, tileW, 2);
      }
      context.globalAlpha = 1;
      if (slot === hoverSlot) {
        context.lineWidth = 2;
        context.strokeStyle = light ? '#202122' : '#fff';
        context.strokeRect(x + 1, y + 1, tileW - 2, tileH - 2);
      }
      hits.push({ x, y, slot });
    }
  });
}

function easeGlow(dt) {
  const kind = activeKind();
  let settling = false;
  for (let i = 0; i < tileCount; i++) {
    const target = !kind || KINDS[i] === kind ? 1 : .1;
    const next = glow[i] + (target - glow[i]) * Math.min(1, dt / 110);
    if (Math.abs(next - target) > .003) settling = true;
    glow[i] = Math.abs(next - target) > .003 ? next : target;
  }
  return settling;
}

function tick(now) {
  frameRequest = 0;
  if (!atlasVisible || document.hidden) return;
  const dt = lastFrame ? Math.min(now - lastFrame, 100) : 16;
  lastFrame = now;
  if (wantsPlayback) clock += dt / 1000;
  const settling = easeGlow(dt);
  draw();
  if (wantsPlayback || settling) frameRequest = requestAnimationFrame(tick);
}
function wake() {
  if (!frameRequest && atlasVisible && !document.hidden) { lastFrame = 0; frameRequest = requestAnimationFrame(tick); }
}

function setFocus() {
  const kind = activeKind();
  if (kind) { scale.dataset.focus = kind; legend.dataset.focus = kind; }
  else { delete scale.dataset.focus; delete legend.dataset.focus; }
  for (const button of legendButtons) {
    button.classList.toggle('mw-on', button.dataset.kind === kind);
    button.setAttribute('aria-pressed', String(button.dataset.kind === lockedKind));
  }
  wake();
}

for (const button of legendButtons) {
  button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { hoverKind = button.dataset.kind; setFocus(); } });
  button.addEventListener('pointerleave', () => { hoverKind = null; setFocus(); });
  button.addEventListener('click', () => {
    lockedKind = lockedKind === button.dataset.kind ? null : button.dataset.kind;
    setFocus();
  });
}

// Hovering a tile lights up every clip of the same kind.
function tileAt(event) {
  const rect = canvas.getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const angle = 4 * Math.PI / 180;
  const dx = event.clientX - cx, dy = event.clientY - cy;
  const x = dx * Math.cos(angle) - dy * Math.sin(angle) + boxWidth / 2;
  const y = dx * Math.sin(angle) + dy * Math.cos(angle) + boxHeight / 2;
  return hits.find(h => x >= h.x && x < h.x + tileW && y >= h.y && y < h.y + tileH);
}
const tip = document.createElement('div');
tip.className = 'mw-tip';
tip.setAttribute('aria-hidden', 'true');
scale.append(tip);
let tipSlot = -1;
canvas.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  const hit = tileAt(event);
  const kind = hit ? KINDS[hit.slot] : null;
  if (kind !== hoverKind) { hoverKind = kind; setFocus(); }
  const slotNow = hit ? hit.slot : -1;
  if (slotNow !== hoverSlot) { hoverSlot = slotNow; wake(); }
  if (!hit) { tip.classList.remove('mw-show'); tipSlot = -1; return; }
  if (hit.slot !== tipSlot) {
    tipSlot = hit.slot;
    const source = SOURCE_NAMES[SOURCES.charCodeAt(hit.slot) - 97];
    tip.style.setProperty('--c', COLORS[kind]);
    tip.innerHTML = '<i></i>' + KIND_NAMES[kind] + ' <span>· ' + source + '</span>';
  }
  const box = scale.getBoundingClientRect();
  const x = Math.min(event.clientX - box.left + 14, box.width - tip.offsetWidth - 8);
  tip.style.transform = 'translate(' + x + 'px,' + (event.clientY - box.top + 16) + 'px)';
  tip.classList.add('mw-show');
});
canvas.addEventListener('pointerleave', () => { hoverKind = null; hoverSlot = -1; setFocus(); tip.classList.remove('mw-show'); tipSlot = -1; });
canvas.addEventListener('keydown', event => {
  if (event.code === 'Space') { event.preventDefault(); wantsPlayback = !wantsPlayback; sync(); }
  if (event.key === 'Escape') { lockedKind = null; setFocus(); }
});

function playIfPaused(video) {
  if (video.paused) video.play().catch(error => {
    if (error.name === 'NotAllowedError' && wantsPlayback) { wantsPlayback = false; sync(); }
  });
}

function sync() {
  const active = wantsPlayback && !document.hidden;
  for (const video of shots) {
    if (active && visibleStudies.has(activeStudy) && activeStudy.contains(video) && video.readyState >= 2) playIfPaused(video);
    else video.pause();
  }
  if (atlasVisible && active) loadTexture();
  if (atlasVisible && active && texture.readyState >= 2) playIfPaused(texture);
  else texture.pause();
  wake();
  const label = wantsPlayback ? 'Pause all motion' : 'Play all motion';
  playToggle.dataset.paused = String(!wantsPlayback);
  playToggle.setAttribute('aria-label', label);
  playToggle.title = label;
}

// Observe the digits themselves: the wall can enter the viewport well before its headline.
if (!motionPreference.matches) {
  const numbers = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio < .75) continue;
      const number = entry.target;
      numbers.unobserve(number);
      const target = Number(number.dataset.count);
      const decimals = Number(number.dataset.decimals || 0);
      const format = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimals, maximumFractionDigits: decimals
      });
      number.textContent = format.format(0);
      const start = performance.now();
      function tick(now) {
        const progress = Math.min(1, Math.max(0, (now - start) / 2000));
        if (progress === 1 || motionPreference.matches || !wantsPlayback) {
          number.textContent = format.format(target);
          return;
        }
        const eased = progress * (2 - progress);
        number.textContent = format.format(target * eased);
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
  }, { threshold: .75 });
  for (const number of presentation.querySelectorAll('[data-count]')) {
    numbers.observe(number);
  }
}

// Fade sections in as they arrive; without JavaScript everything stays visible.
const revealTargets = [
  presentation.querySelector('.mw-intro'), scale,
  ...legendButtons, presentation.querySelector('.mw-footnote')
];
if (!motionPreference.matches) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      entry.target.classList.add('mw-in');
      const delay = Number(entry.target.style.getPropertyValue('--d') || 0) * 1000;
      setTimeout(() => entry.target.classList.remove('mw-reveal', 'mw-in'), delay + 1600);
    }
  }, { rootMargin: '0px 0px -12% 0px' });
  legendButtons.forEach((button, i) => button.style.setProperty('--d', (i * .08).toFixed(2)));
  for (const target of revealTargets) { target.classList.add('mw-reveal'); reveal.observe(target); }
}

function displayStudy(study) {
  activeStudy = study;
  if (study) {
    setPickerOpen(true);
    study.prepend(closeButton);
  }
  featured.hidden = !study;
  for (const cell of studies) cell.hidden = cell !== study;
  for (const trigger of studyTriggers) {
    trigger.setAttribute('aria-expanded', String(trigger.hash === '#' + study?.id));
  }
  sync();
}

function showLinkedStudy() {
  const target = document.getElementById(location.hash.slice(1));
  const study = studies.find(cell => cell.contains(target));
  displayStudy(study);
  if (!study) {
    if (!toolbar.matches(':hover') && !toolbar.contains(document.activeElement)) setPickerOpen(false);
    return;
  }
  requestAnimationFrame(() => {
    if (activeStudy !== study) return;
    study.focus({ preventScroll: true });
    examples.scrollIntoView({ block: 'start' });
  });
}

function closeStudy() {
  setPickerOpen(false);
  if (activeStudy) history.replaceState(history.state, '', '#method-training');
  displayStudy(null);
  picker.focus();
}

for (const trigger of studyTriggers) {
  trigger.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (trigger.hash === '#' + activeStudy?.id) {
      closeStudy();
      return;
    }
    if (location.hash !== trigger.hash) history.pushState(history.state, '', trigger.hash);
    showLinkedStudy();
  });
}
closeButton.addEventListener('click', closeStudy);
let dismissPickerTimer;
function setPickerOpen(open) {
  clearTimeout(dismissPickerTimer);
  options.hidden = !open;
  picker.setAttribute('aria-expanded', String(open));
}
toolbar.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') setPickerOpen(true);
});
toolbar.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse' && !activeStudy) {
    dismissPickerTimer = setTimeout(() => {
      if (!activeStudy && !toolbar.matches(':hover')) setPickerOpen(false);
    }, 140);
  }
});
toolbar.addEventListener('focusout', event => {
  if (!activeStudy && !toolbar.contains(event.relatedTarget) && !toolbar.matches(':hover')) {
    setPickerOpen(false);
  }
});
picker.addEventListener('click', () => {
  if (options.hidden) setPickerOpen(true);
  else closeStudy();
});
examples.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeStudy();
});
window.addEventListener('hashchange', showLinkedStudy);

initializeFilms(featured, sync);
playToggle.onclick = () => { wantsPlayback = !wantsPlayback; sync(); };
for (const video of shots) video.addEventListener('loadeddata', sync);
texture.addEventListener('loadeddata', () => { draw(); sync(); });
fallback.onload = draw;
const atlasPreview = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  atlasPreview.disconnect();
  fallback.src = new URL('atlas-sheet.webp', import.meta.url).href;
}, { rootMargin: '320px 0px' });
atlasPreview.observe(scale);
document.addEventListener('visibilitychange', sync);
motionPreference.addEventListener('change', event => { if (event.matches) { wantsPlayback = false; sync(); } });
new ResizeObserver(layout).observe(scale);

// Load each study near the viewport and play it while visible.
const preload = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    preload.unobserve(entry.target);
    for (const video of entry.target.querySelectorAll('video[data-file]')) {
      if (video.hasAttribute('src')) continue;
      video.preload = 'auto';
      video.src = new URL(video.dataset.file, import.meta.url).href;
    }
  }
}, { rootMargin: '320px 0px' });

function loadTexture() {
  if (texture.hasAttribute('src')) return;
  texture.preload = 'auto';
  texture.src = new URL('motion-mixture.mp4', import.meta.url).href;
}

const visibility = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.target === scale) {
      atlasVisible = entry.isIntersecting;
      continue;
    }
    if (entry.isIntersecting) visibleStudies.add(entry.target);
    else visibleStudies.delete(entry.target);
  }
  sync();
});
for (const study of studies) {
  preload.observe(study);
  visibility.observe(study);
}
visibility.observe(scale);
layout();
showLinkedStudy();
