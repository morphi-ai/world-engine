import {clips} from './control-data.js?v=body-comparison';
import {mediaUrl} from '../media.js';

// Each entry is one source platform. Family labels can repeat across cards.
const platforms = [
  ['bench-a', 'Single arm'], ['dual-a', 'Dual arms'], ['mobile-a', 'Mobile manipulator'], ['hands', 'Human hands'],
  ['bench-b', 'Single arm'], ['dual-b', 'Dual arms'], ['mobile-b', 'Mobile manipulator'], ['mobile-c', 'Mobile manipulator'],
  ['bench-c', 'Single arm'], ['mobile-d', 'Mobile manipulator'], ['mobile-e', 'Mobile manipulator'], ['mobile-f', 'Mobile manipulator'],
];

export function mountEmbodiments(root) {
  root.innerHTML = `<header class="bc-head"><div><h4>11 robot platforms and human hands</h4>
    <p>Compare four platforms side by side. Use the arrows to see the next group.</p></div>
    <label><input type="checkbox"> Only robots unseen during training</label></header>
    <nav class="bc-pages" aria-label="Compare platforms"><button type="button" aria-label="Previous embodiments">←</button>
    <output aria-live="polite"></output><button type="button" aria-label="Next embodiments">→</button></nav>
    <div class="bc-grid"></div>`;
  const grid = root.querySelector('.bc-grid');
  const heldOut = root.querySelector('input');
  const [prev, next] = root.querySelectorAll('.bc-pages button');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const selected = new Map();
  const onscreen = new Set();
  let page = 0;

  function playWhenVisible(video) {
    if (!onscreen.has(video) || document.hidden) { video.pause(); return; }
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    if (!reduceMotion.matches) video.play().catch(() => { video.controls = true; });
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const video = entry.target;
      if (!grid.contains(video)) continue;
      if (entry.isIntersecting) onscreen.add(video);
      else onscreen.delete(video);
      playWhenVisible(video);
    }
  });
  document.addEventListener('visibilitychange', () => onscreen.forEach(playWhenVisible));
  reduceMotion.addEventListener('change', () => {
    for (const video of grid.querySelectorAll('video')) {
      video.controls = reduceMotion.matches;
      if (reduceMotion.matches) video.pause();
      else playWhenVisible(video);
    }
  });

  function cardFor([id, family], tasks) {
    const card = document.createElement('article');
    card.className = 'bc-card';
    card.innerHTML = `<header><h5></h5><small></small></header><video muted loop playsinline preload="none"></video>
      <p class="bc-task" aria-live="polite"></p><span class="bc-credit"></span><span class="bc-task-label">Tasks on this platform</span><div class="bc-tasks" role="group"></div>`;
    card.querySelector('h5').textContent = family;
    const badge = card.querySelector('small');
    badge.textContent = tasks[0].ood ? 'Unseen in training' : '';
    badge.hidden = !badge.textContent;
    const video = card.querySelector('video');
    video.controls = reduceMotion.matches;
    const strip = card.querySelector('.bc-tasks');
    strip.setAttribute('aria-label', family + ' task previews');
    function select(index) {
      const clip = tasks[index];
      selected.set(id, index);
      video.pause();
      video.removeAttribute('src');
      video.poster = mediaUrl(clip.poster);
      video.dataset.src = mediaUrl(clip.video);
      video.load();
      video.setAttribute('aria-label', family + ' · ' + clip.task);
      card.querySelector('.bc-task').textContent = clip.task;
      card.querySelector('.bc-credit').textContent = clip.credit;
      for (const [i, button] of Array.from(strip.children).entries()) {
        button.setAttribute('aria-pressed', String(i === index));
      }
      playWhenVisible(video);
    }
    tasks.forEach((clip, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', clip.task);
      button.title = clip.task;
      const image = document.createElement('img');
      image.alt = '';
      image.src = mediaUrl(clip.poster);
      button.append(image);
      button.onclick = () => select(index);
      strip.append(button);
    });
    select(selected.get(id) ?? 0);
    observer.observe(video);
    return card;
  }
  function draw() {
    observer.disconnect();
    onscreen.clear();
    grid.querySelectorAll('video').forEach(video => video.pause());
    const bodies = platforms.map(platform => ({
      platform, tasks: clips.filter(clip => clip.body === platform[0]),
    })).filter(body => !heldOut.checked || body.tasks[0].ood);
    const start = page * 4;
    grid.replaceChildren(...bodies.slice(start, start + 4).map(body => cardFor(body.platform, body.tasks)));
    root.querySelector('output').textContent = 'Embodiments ' + (start + 1) + '–' + Math.min(start + 4, bodies.length) + ' of ' + bodies.length;
    prev.disabled = page === 0;
    next.disabled = start + 4 >= bodies.length;
  }
  prev.onclick = () => { page--; draw(); };
  next.onclick = () => { page++; draw(); };
  heldOut.onchange = () => { page = 0; draw(); };
  draw();
}
