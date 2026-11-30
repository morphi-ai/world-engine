// One visibility decision drives a synchronized group, even when its views stack.
export const groupedVideos = new WeakSet();

export function inlinePlayback(stage, primary, start, pause) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const isVideo = stage instanceof HTMLVideoElement;
  const toggle = isVideo ? stage : document.createElement('button');
  const getPrimary = typeof primary === 'function' ? primary : () => primary;
  const description = stage.getAttribute('aria-label') || 'video';
  if (isVideo) {
    stage.controls = false;
    stage.tabIndex = 0;
    stage.setAttribute('role', 'button');
    stage.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        stage.click();
      }
    });
  } else {
    toggle.type = 'button';
    toggle.className = 'video-surface-toggle';
    stage.classList.add('video-surface');
    stage.addEventListener('click', event => {
      if (event.target instanceof HTMLVideoElement) toggle.click();
    });
  }

  let visible = false;
  let requested = null;
  function label() {
    const action = getPrimary()?.paused === false ? 'Pause' : 'Play';
    toggle.setAttribute('aria-label', action + ' ' + description);
    if (!isVideo) toggle.textContent = action;
  }
  function update() {
    if (!isVideo && !stage.contains(toggle)) stage.append(toggle);
    for (const video of stage.querySelectorAll('video')) groupedVideos.add(video);
    label();
    if (visible && !document.hidden && (requested ?? !motion.matches)) start();
    else pause();
  }
  toggle.addEventListener('click', () => {
    requested = getPrimary()?.paused !== false;
    update();
  });
  stage.addEventListener('play', label, true);
  stage.addEventListener('pause', label, true);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  observer.observe(stage);
  motion.addEventListener('change', () => { requested = null; update(); });
  document.addEventListener('visibilitychange', update);
  return update;
}

export function inlineVideo(video, prepare) {
  video.loop = true;
  video.playsInline = true;
  return inlinePlayback(video, video, () => {
    prepare?.(video);
    video.play().catch(() => {});
  }, () => video.pause());
}
