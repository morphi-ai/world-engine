// Reports this embedded instrument's height to the host page and hands
// in-page links that point outside the instrument back to the host.
(() => {
  const name = document.body.dataset.legacy;
  if (name === 'policy') {
    import('../inline-video.js').then(({inlineVideo}) => {
      document.querySelectorAll('video').forEach(video => inlineVideo(video));
    });
  }
  // Viewport units in legacy.css follow the host viewport (see build.py).
  const hostViewport = () => {
    try { document.documentElement.style.setProperty('--host-vh', `${window.parent.innerHeight / 100}px`); } catch { /* cross-origin */ }
  };
  hostViewport();
  try { window.parent.addEventListener('resize', hostViewport); } catch { /* cross-origin */ }
  let last = 0;
  const send = () => {
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    if (height && height !== last && window.parent !== window) {
      last = height;
      window.parent.postMessage({ type: 'mw-legacy-size', name, height }, '*');
    }
  };
  new ResizeObserver(send).observe(document.body);
  addEventListener('load', send);
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || window.parent === window) return;
    const id = link.getAttribute('href').slice(1);
    if (!id || document.getElementById(id)) return;
    event.preventDefault();
    try { window.parent.document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); } catch { /* cross-origin */ }
  });
})();
