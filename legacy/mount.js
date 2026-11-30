// Sets the original MoRA-World instruments (legacy/*.html) into the chapters
// the redesigned page renders, in place of their simplified counterparts.
const SLOTS = [
  { name: 'data', title: 'Training data wall and examples', height: 1500,
    replace: ['#data .dc-stats', '#data .dc-stats + .dc-shell', '#data .dc-stats + .dc-shell + .prose'] },
  { name: 'embodiments', title: 'Explore different embodiments', height: 1240, replace: ['#dc-gallery'] },
  { name: 'mobile', title: 'Mobile manipulation showcase', height: 1080, replace: ['#dc-motion', '#mobile-showcase .dc-note'] },
  { name: 'memory', title: 'Viewpoint memory gallery', height: 1000, replace: ['#memory-demo figure.ct-figure'] },
  { name: 'robot-demo', src: 'assets/showcase/colleague-demos/robot/robot-demo.morphi.html?v=inline-playback-prose-1#whitebox',
    title: 'OMP Harness: whitebox generation, layout diversity, rendering and deployment', height: 2900,
    replace: ['#omp-introduction .rb-block-title', '#real-world-deployment', '#omp-introduction .rb-stage-layout', '#omp-introduction details.rb-source'] },
  { name: 'policy', title: 'Real-world vs. simulation policy evaluation', height: 700,
    replace: ['#policy-curves .rb-policy'] },
];

const frames = new Map();

function mount(slot) {
  const nodes = slot.replace.map((selector) => document.querySelector(selector));
  const first = nodes[0];
  if (!first || slot.done) return false;
  const frame = document.createElement('iframe');
  frame.className = 'mw-legacy-frame wrap';
  frame.src = slot.src || `legacy/${slot.name}.html?v=prose-rhythm-1`;
  frame.title = slot.title;
  frame.loading = 'lazy';
  frame.setAttribute('scrolling', 'no');
  frame.style.height = `${slot.height}px`;
  first.before(frame);
  nodes.forEach((node) => node?.remove());
  frames.set(frame.contentWindow, frame);
  frame.addEventListener('load', () => frames.set(frame.contentWindow, frame));
  slot.done = true;
  return true;
}

// The data wall composes its own headline; the chapter heading stays in the
// outline for assistive technology but is not drawn twice.
function quietDataHeading() {
  const heading = document.querySelector('#data .chapter-head h2');
  if (heading && document.querySelector('iframe[src*="legacy/data.html"]')) heading.classList.add('mw-visually-hidden');
}

function tryAll() {
  SLOTS.forEach(mount);
  quietDataHeading();
  observeFrames?.();
  return SLOTS.every((slot) => slot.done);
}

addEventListener('message', (event) => {
  const data = event.data || {};
  const frame = frames.get(event.source);
  if (!frame) return;
  if (data.type === 'mw-legacy-size' && data.height) frame.style.height = `${data.height}px`;
  if (data.type === 'moraworld-demo-height' && data.height >= 300 && data.height <= 6000) frame.style.height = `${Math.ceil(data.height)}px`;
  if (data.type === 'moraworld-demo-scroll' && data.top >= 0 && data.top < 6000) {
    scrollTo({ top: scrollY + frame.getBoundingClientRect().top + data.top - 86, behavior: 'smooth' });
  }
});

// The OMP demo pauses itself off screen and paces its steps by the visible
// part of its frame; tell every instrument what the host can see.
let scheduled = false;
function report() {
  scheduled = false;
  for (const frame of frames.values()) {
    const r = frame.getBoundingClientRect();
    const top = Math.max(0, -r.top), bottom = Math.min(r.height, innerHeight - r.top);
    if (bottom > top) frame.contentWindow?.postMessage({ type: 'moraworld-demo-viewport', top, height: bottom - top }, '*');
  }
}
const schedule = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(report); } };
addEventListener('scroll', schedule, { passive: true });
addEventListener('resize', schedule);
const seen = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.target.contentWindow?.postMessage({ type: 'moraworld-demo-visible', visible: entry.isIntersecting }, '*');
});
const observeFrames = () => frames.forEach((frame) => { seen.observe(frame); frame.addEventListener('load', schedule); });

if (!tryAll()) {
  const watcher = new MutationObserver(() => { if (tryAll()) watcher.disconnect(); });
  watcher.observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
  setTimeout(() => watcher.disconnect(), 20000);
}
