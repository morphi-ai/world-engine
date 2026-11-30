import { groupedVideos } from './inline-video.js';
export { inlinePlayback } from './inline-video.js';
import { MEDIA_BASE } from './data.js';
import { previews } from './previews/index.js';

const bindings = new WeakMap();
export function mediaUrl(path) {
  if (!path) return '';
  return new URL(path, new URL(MEDIA_BASE || './', document.baseURI)).href;
}
export function previewUrl(path) {
  return previews[path] ? new URL(previews[path], document.baseURI).href : mediaUrl(path);
}

function showPoster(video) {
  const path = bindings.get(video)?.poster;
  if (path && !video.hasAttribute('poster')) video.poster = previewUrl(path);
}
export function loadVideo(video) {
  const asset = bindings.get(video);
  if (!asset) return;
  showPoster(video);
  const url = mediaUrl(asset.path);
  if (video.getAttribute('src') !== url) {
    video.src = url;
    video.load();
  }
}
// Prepare a light still one screen ahead. Only a nearby player requests video metadata.
const posterAhead = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) showPoster(entry.target);
}, {rootMargin: '640px 0px'});
const near = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) loadVideo(entry.target);
}, {rootMargin: '70px 0px'});

const visible = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) if (!isIntersecting && !groupedVideos.has(target) && !target.paused) target.pause();
});
const attached = new WeakSet(), firstFrame = new WeakSet();

function reveal(video) {
  if (firstFrame.has(video)) return;
  firstFrame.add(video);
  video.classList.add('decoded');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || video.offsetWidth === 0) return;
  // Hold the source poster behind the first decoded frame throughout the crossfade.
  const parent = video.parentElement;
  if (video.poster && parent) {
    const frame = document.createElement('span');
    frame.className='frame-underlay';frame.setAttribute('aria-hidden','true');
    const v=video.getBoundingClientRect(), p=parent.getBoundingClientRect(), style=getComputedStyle(video);
    if (v.bottom<0 || v.top>innerHeight) return;
    if (getComputedStyle(parent).position==='static') parent.style.position='relative';
    Object.assign(frame.style,{left:(v.left-p.left-parent.clientLeft)+'px',top:(v.top-p.top-parent.clientTop)+'px',width:v.width+'px',height:v.height+'px',backgroundImage:'url("'+video.poster+'")',backgroundSize:style.objectFit==='cover'?'cover':'contain',backgroundPosition:style.objectPosition});
    parent.insertBefore(frame,video);
    const fade=frame.animate([{opacity:1},{opacity:0}],{duration:200,easing:'cubic-bezier(.22,1,.36,1)'});
    fade.finished.then(()=>frame.remove(),()=>frame.remove());
  }
  video.animate([{opacity:0},{opacity:1}],{duration:200,easing:'cubic-bezier(.22,1,.36,1)'});
}
export function setVideo(video, path, poster = '') {
  if (!path) return;
  video.pause();
  video.playsInline = true;
  video.preload = 'metadata';
  const previous = bindings.get(video);
  bindings.set(video, {path, poster});
  video.dataset.mediaPath = path;
  video.dataset.posterPath = poster;
  video.classList.remove('decoded');
  firstFrame.delete(video);
  if (previous) {
    near.unobserve(video);posterAhead.unobserve(video);
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
  }
  if (!attached.has(video)) {
    attached.add(video);
    video.addEventListener('loadeddata', () => reveal(video));
    video.addEventListener('pointerdown', () => loadVideo(video));
    video.addEventListener('focus', () => loadVideo(video));
  }
  posterAhead.observe(video);near.observe(video);visible.observe(video);
}

// Replacing a gallery page also releases its media request, decoder and observer targets.
new MutationObserver(records => {
  for (const {removedNodes} of records) for (const node of removedNodes) {
    if (node.nodeType!==1 || node.isConnected) continue;
    const removed=node.tagName==='VIDEO'?[node]:node.querySelectorAll('video');
    for(const video of removed) if (bindings.has(video)) {
      near.unobserve(video);visible.unobserve(video);posterAhead.unobserve(video);
      video.pause();video.removeAttribute('src');video.removeAttribute('poster');video.load();bindings.delete(video);
    }
  }
}).observe(document.body,{subtree:true,childList:true});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) for (const video of document.querySelectorAll('video')) video.pause();
});
