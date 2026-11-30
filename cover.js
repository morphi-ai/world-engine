import { mediaUrl } from './media.js';

// Two aligned layers: the white model left of the split, the render right of
// it. The cover rests fully rendered; moving or dragging across the scene
// pulls the white model in from the left, and letting go returns the render.
export function mountCover() {
  const stage = document.querySelector('#hero-stage');
  const canvas = stage.querySelector('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;
  const still = new Image();
  const video = document.createElement('video');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, run = 0, frameAt = 0;
  let target = 0, position = 0;
  const CLAY = [1, 0], RGB = [0, 1];   // atlas cells: [ wire | clay / rgb | - ]
  const draw = () => {
    const live = video.readyState >= 2 && !motion.matches;
    const source = live ? video : still;
    const sw = (live ? video.videoWidth : still.naturalWidth)/2;
    const sh = (live ? video.videoHeight : still.naturalHeight)/2;
    if (!sw || !sh) return;
    const W = canvas.width, H = canvas.height;
    const scale = Math.max(W / sw,H / sh);
    const cropW = W / scale, cropH = H / scale;
    function plane(cell, from, to, alpha=1) {
      if (to <= from) return;
      ctx.save();ctx.globalAlpha=alpha;ctx.beginPath();ctx.rect(from*W,0,(to-from)*W,H);ctx.clip();
      ctx.drawImage(source,cell[0]*sw+(sw-cropW)*.54,cell[1]*sh+(sh-cropH)*.48,cropW,cropH,0,0,W,H);ctx.restore();
    }
    const split = Math.min(1, Math.max(0, position));
    plane(CLAY,0,split);plane(RGB,split,1);
    if (split > .006 && split < .994) {
      // Feather the seam into the render, then mark it.
      const width=Math.min(.023,split/3,1-split);
      for(let i=0;i<6;i++) plane(CLAY,split+i*width/6,split+(i+1)*width/6,1-(i+.5)/6);
      ctx.fillStyle = getComputedStyle(stage).getPropertyValue('--seam').trim() || '#A2E700';ctx.fillRect(Math.round(split * W),0,1,H);
      ctx.fillRect(Math.round(split * W)-3,H*.18,7,1);ctx.fillRect(Math.round(split * W)-3,H*.84,7,1);
    }
  };
  const stop = () => { cancelAnimationFrame(run); run=0; video.pause(); };
  function loop(time) {
    run=0;
    if (!visible || document.hidden) return;
    if (time-frameAt >= 32) {
      const mix=motion.matches?1:1-Math.exp(-Math.min(time-frameAt,70)/85);
      position+=(target-position)*mix;
      draw();frameAt=time;
    }
    if (!motion.matches && (!video.paused || Math.abs(position-target)>.001)) run=requestAnimationFrame(loop);
  }
  function update() {
    if (!visible || document.hidden) { stop();return; }
    if (motion.matches) { video.pause();position=target;draw();return; }
    if (!video.src && !navigator.connection?.saveData) {
      video.muted=true;video.loop=true;video.playsInline=true;video.preload='metadata';
      video.src=mediaUrl('editorial/interactive-cover/atlas-mahjong.mp4');
    }
    if (video.src && video.paused) video.play().catch(()=>{});
    if (!run) run=requestAnimationFrame(loop);
  }
  function size() {
    const {width,height}=stage.getBoundingClientRect();
    const dpr=Math.min(devicePixelRatio,1.5,1800/width);
    canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));draw();
  }
  still.onload=()=>{size();update()};
  still.src=new URL('previews/cover-atlas-mahjong.webp',document.baseURI).href;
  new ResizeObserver(size).observe(stage);
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;update()}).observe(stage);
  document.addEventListener('visibilitychange',update);
  video.addEventListener('playing',()=>{if (!run) run=requestAnimationFrame(loop)});
  motion.addEventListener('change',update);

  // Mouse: the split follows the cursor. Touch and pen: it follows a drag,
  // while vertical swipes keep scrolling the page (touch-action: pan-y).
  let dragging = null;
  const follow = e => {
    const b=stage.getBoundingClientRect();
    target=Math.max(0,Math.min(1,(e.clientX-b.left)/b.width));update();
  };
  const release = () => { dragging=null; target=0; update(); };
  stage.addEventListener('pointerdown',e=>{
    if (e.pointerType==='mouse' || motion.matches) return;
    dragging=e.pointerId; try { stage.setPointerCapture(e.pointerId); } catch {} follow(e);
  });
  stage.addEventListener('pointermove',e=>{
    if (motion.matches) return;
    if (e.pointerType==='mouse' || e.pointerId===dragging) follow(e);
  });
  for (const type of ['pointerup','pointercancel']) stage.addEventListener(type,e=>{ if (e.pointerId===dragging) release(); });
  stage.addEventListener('pointerleave',e=>{ if (e.pointerType==='mouse') release(); });
  document.querySelector('.code-field').textContent=Array.from({length:32},(_,i)=>[
    'world_T_camera   = extrinsics.inverse()',
    'xyz_camera       = project(points, pose)',
    'frame[ t, y, x ]   /   pose   /   intrinsics',
    'camera_to_world(points, K, T)'
  ][i%4]+'      '+[
    'K = intrinsics(fx, fy, cx, cy)',
    'grip_t+1 = policy(obs, action)',
    'R6 = rot[:, :2].reshape(-1)',
    'chunk = H3.denoise(latents, steps=4)'
  ][(i+1)%4]).join('\n');
}
