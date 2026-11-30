// The live teleoperation loop as a moving diagram, timed from the measured
// session (two GPUs, tensor parallel, 832x480, 45 Hz controller):
//   17 controller actions per chunk at 45 Hz      378 ms
//   four denoising steps (median)                 241 ms  (about 60 ms each)
//   setup + decode to pixels + frame copy          21 ms  (262 ms on the GPUs)
//   encode and send, to the first frame shown     ~23 ms  (663 ms from a move)
// Both GPUs run every layer of every step on half of the attention heads and
// MLP channels and add their halves twice per layer over NVLink. GPU 1 also
// decodes. Both store the chunk's history before the next chunk's first step.
//
// In steady state the loop repeats every 378 ms: while the controller records
// chunk n, the GPUs work on chunk n-1 and the headset shows the one before.
// The animation plays that period 4x slower than real time.

const WINDOW = 378, STEP = 241 / 4, GEN = 262, SEND = 23, FRAMES = 17, SLOW = 4;
const SHOW = GEN + SEND;                       // into the period: first frame of the new chunk
const STAGES = { act: 'Recording', dit: 'Denoising', dec: 'Decoding', hist: 'Storing history', send: 'Encoding and sending' };

const media = (path) => new URL(path, document.baseURI).href;
const PREVIEW = 'assets/showcase/colleague-demos/teleop/novel/cake-generated';

function dots(n, cls) { return Array.from({ length: n }, () => `<i class="${cls}"></i>`).join(''); }

function gpuCard(n) {
  return `<div class="lp-gpu" data-gpu="${n}">
    <header><b>GPU ${n}</b><span>heads ${n === 1 ? '1–28' : '29–56'} · ½ MLP</span></header>
    <div class="lp-layers" aria-hidden="true">${dots(24, 'lp-layer')}<em class="lp-sweep"></em></div>
    <footer><span class="lp-steps" aria-hidden="true">${dots(4, 'lp-pip')}</span><span class="lp-gpu-state" data-state></span></footer>
  </div>`;
}

export function livePipeline() {
  return `<figure class="lp" aria-labelledby="lp-title">
    <figcaption id="lp-title"><b>The live loop</b> <span>· timed from a live session, shown 4× slower</span></figcaption>
    <div class="lp-flow" role="img" aria-label="Animated diagram of live control. Every 378 milliseconds the controller collects 17 actions at 45 Hz. The chunk then goes to two GPUs that each compute half of the attention heads of every layer and add their halves over NVLink: four denoising steps of about 60 milliseconds, then GPU 1 decodes the frames in 21 milliseconds. The CPU encodes and sends them in about 23 milliseconds, and the headset plays 17 frames. Meanwhile the GPUs store the chunk's history and the controller is already collecting the next chunk.">
      <section class="lp-station lp-ctrl">
        <h5>Controller <small>45 Hz</small></h5>
        <div class="lp-actions" aria-hidden="true">${dots(FRAMES, 'lp-act')}</div>
        <p class="lp-meta"><b data-ctrl-chunk>chunk 1</b> <span data-ctrl-count>0 / 17 actions</span></p>
        <p class="lp-cost">378 ms per chunk</p>
      </section>
      <div class="lp-wire" data-wire="in" aria-hidden="true"><i class="lp-packet"></i></div>
      <section class="lp-station lp-gpus">
        <h5>Two GPUs <small>one model, split in half</small></h5>
        <div class="lp-gpu-row">
          <div class="lp-gpu-pair">${gpuCard(1)}<div class="lp-nvlink" aria-hidden="true"><span>NVLink · sum halves 2× / layer</span><i></i><i></i><i></i></div>${gpuCard(2)}</div>
          <div class="lp-preview" aria-hidden="true"><img src="${media(PREVIEW + '.jpg')}" alt="" loading="lazy" decoding="async"><i class="lp-noise"></i><span data-preview-label>step 1 of 4</span></div>
        </div>
        <p class="lp-meta"><b data-gpu-chunk>chunk 0</b> <span data-gpu-stage>—</span></p>
        <p class="lp-cost">4 steps × ~60 ms + 21 ms decode = 262 ms</p>
      </section>
      <div class="lp-wire" data-wire="out" aria-hidden="true"><i class="lp-packet"></i></div>
      <section class="lp-station lp-cpu">
        <h5>CPU <small>encode · send</small></h5>
        <div class="lp-cpu-led" aria-hidden="true"><i></i><span>H.264</span></div>
        <p class="lp-cost">≈ 23 ms</p>
      </section>
      <div class="lp-wire" data-wire="air" aria-hidden="true"><i class="lp-packet"></i></div>
      <section class="lp-station lp-head">
        <h5>Headset <small>45 fps</small></h5>
        <div class="lp-screen"><video muted loop playsinline preload="none" poster="${media(PREVIEW + '.jpg')}" data-src="${media(PREVIEW + '.mp4')}"></video></div>
        <p class="lp-meta"><b data-head-chunk>chunk 0</b> <span data-head-frame>frame 0 / 17</span></p>
      </section>
    </div>
    <div class="lp-clock" aria-hidden="true"><div class="lp-period"><i data-period></i><span class="lp-tick" style="left:${(STEP * 4 / WINDOW * 100).toFixed(2)}%"></span><span class="lp-tick" style="left:${(GEN / WINDOW * 100).toFixed(2)}%"></span><span class="lp-tick" style="left:${(SHOW / WINDOW * 100).toFixed(2)}%"></span></div><span data-clock>0 ms</span></div>
    <div class="lp-total" aria-hidden="true">
      <span class="lp-seg" style="flex:${WINDOW}"><b>378 ms</b> collect 17 actions</span><span class="lp-seg lp-seg-gen" style="flex:${GEN}"><b>262 ms</b> generate</span><span class="lp-seg lp-seg-send" style="flex:${SEND}"></span>
    </div>
    <p class="lp-total-note"><b>≈ 663 ms</b> from the first move in a window to seeing it: 378 collecting + 262 generating + ≈ 23 encoding and sending.</p>
    <ol class="lp-notes">
      <li><b>378 ms</b> to collect a full window of 17 controller actions. A deliberate choice: every chunk follows a complete movement.</li>
      <li><b>262 ms</b> on the GPUs: four denoising steps of about 60 ms, each split across both GPUs, then 21 ms to decode. The <b>116 ms</b> left before the next window is full go to storing history.</li>
      <li><b>≈ 23 ms</b> to encode and send. The headset plays the 17 frames while the next chunk is recorded and generated.</li>
    </ol>
  </figure>`;
}

export function bindPipeline(root) {
  const fig = root.querySelector('.lp');
  if (!fig) return;
  const q = (s) => fig.querySelector(s), qa = (s) => [...fig.querySelectorAll(s)];
  const acts = qa('.lp-act'), gpus = qa('.lp-gpu'), pips = gpus.map(g => [...g.querySelectorAll('.lp-pip')]), layers = gpus.map(g => [...g.querySelectorAll('.lp-layer')]);
  const wires = Object.fromEntries(qa('.lp-wire').map(w => [w.dataset.wire, w]));
  const preview = q('.lp-preview'), video = q('.lp-screen video');
  const text = (sel, v) => { const el = q(sel); if (el.textContent !== v) el.textContent = v; };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0, start = 0, visible = false;

  function render(t) {
    const n = Math.floor(t / WINDOW) + 3, u = t % WINDOW;          // chunk numbers start at 3 so 1 and 2 are already done
    // Controller: chunk n fills with actions.
    const lit = Math.min(FRAMES, Math.floor(u / WINDOW * FRAMES) + 1);
    acts.forEach((a, i) => a.classList.toggle('on', i < lit));
    text('[data-ctrl-chunk]', `chunk ${n}`);
    text('[data-ctrl-count]', `${lit} / 17 actions`);
    // GPUs: chunk n-1.
    let stage, step = 0;
    if (u < 4 * STEP) { stage = 'dit'; step = Math.floor(u / STEP) + 1; }
    else if (u < GEN) stage = 'dec';
    else stage = 'hist';
    const within = stage === 'dit' ? (u - (step - 1) * STEP) / STEP : 0;
    gpus.forEach((g, i) => {
      g.dataset.stage = stage === 'dec' && i === 1 ? 'wait' : stage;
      g.style.setProperty('--sweep', within.toFixed(3));
      const on = stage === 'dit' ? Math.floor(within * 24) : stage === 'dec' && i === 0 ? 24 : 0;
      layers[i].forEach((l, j) => l.classList.toggle('on', j < on));
      pips[i].forEach((p, j) => p.classList.toggle('on', stage !== 'dit' || j < step));
      const label = stage === 'dit' ? `step ${step}/4 · 60 ms` : stage === 'dec' ? (i === 0 ? 'decode · 21 ms' : 'waits') : 'store history';
      const el = g.querySelector('[data-state]');
      if (el.textContent !== label) el.textContent = label;
    });
    fig.dataset.stage = stage;
    text('[data-gpu-chunk]', `chunk ${n - 1}`);
    text('[data-gpu-stage]', stage === 'dit' ? `denoising, step ${step} of 4` : STAGES[stage].toLowerCase());
    const clean = stage === 'dit' ? (step - 1 + within) / 4 : 1;
    preview.style.setProperty('--noise', (1 - clean).toFixed(3));
    text('[data-preview-label]', stage === 'dit' ? `step ${step} of 4` : stage === 'dec' ? 'decoded' : 'chunk ready');
    // Wires: actions hop to the GPUs as a window closes; frames leave after decoding.
    const hop = (w, a, b) => { const on = u >= a && u < b; w.classList.toggle('go', on); w.style.setProperty('--p', on ? ((u - a) / (b - a)).toFixed(3) : 0); };
    hop(wires.in, 0, 24);
    hop(wires.out, GEN - 4, GEN + 8);
    hop(wires.air, GEN + 6, SHOW);
    q('.lp-cpu').classList.toggle('on', u >= GEN && u < SHOW);
    // Headset: the newest finished chunk.
    const shown = u >= SHOW ? n - 1 : n - 2;
    const f = Math.min(FRAMES, Math.floor(((u - SHOW + WINDOW) % WINDOW) / WINDOW * FRAMES) + 1);
    text('[data-head-chunk]', `chunk ${shown}`);
    text('[data-head-frame]', `frame ${f} / 17`);
    q('[data-period]').style.width = `${(u / WINDOW * 100).toFixed(2)}%`;
    text('[data-clock]', `${Math.round(u)} ms of 378`);
  }

  function frame(now) {
    if (!start) start = now;
    render(((now - start) / SLOW) % (WINDOW * 1000));
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    cancelAnimationFrame(raf); raf = 0;
    if (visible && !still.matches && !document.hidden) {
      if (!video.src) video.src = video.dataset.src;
      video.play().catch(() => {});
      raf = requestAnimationFrame(frame);
    } else {
      video.pause();
      if (still.matches) render(150);                          // a representative moment: step 3 of 4
    }
  }
  render(150);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { rootMargin: '100px' }).observe(fig);
  document.addEventListener('visibilitychange', sync);
  still.addEventListener?.('change', sync);
}
