import { inlinePlayback, mediaUrl, previewUrl, setVideo, loadVideo } from '../media.js?v=inline-playback';
import { methodMarkup } from './continuity-method-data.js';
import { mountMethod } from './continuity-method.js';
import { memoryScenes, vrGroups, longRollouts, memoryStudy } from './continuity-data.js?v=vr-gallery-1';

const $ = (root, selector) => root.querySelector(selector);
const $$ = (root, selector) => [...root.querySelectorAll(selector)];
const escapeText = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const makeOptions = (items, index = 0) => items.map((name, i) =>
  `<option value="${i}"${i === index ? ' selected' : ''}>${escapeText(name)}</option>`).join('');
function choices(items, group, start = 0) {
  return `<div class="ct-choices" role="group" aria-label="${escapeText(group)}">${items.map((name, i) =>
    `<button type="button" data-index="${i}" aria-pressed="${i === start}">${escapeText(name)}</button>`).join('')}</div>`;
}
function bindChoices(group, handler) {
  const buttons = $$(group, 'button');
  const select = index => buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  buttons.forEach((button, i) => button.addEventListener('click', () => { select(i); handler(i); }));
  return select;
}
function chapterHeader(number, topic, title, text) {
  return `<header class="prose chapter-head ct-head"><p class="eyebrow">${number} / ${topic}</p><h2>${title}</h2><p class="mw-prose">${text}</p></header>`;
}
function videoPanel(label, extra = '') {
  return `<figure class="ct-view ${extra}"><div class="ct-viewport"><video muted playsinline preload="metadata" aria-label="${escapeText(label)}"></video></div><figcaption>${escapeText(label).replace('MoRA-World', '<span class="product-name">MoRA-World</span>')}</figcaption></figure>`;
}
function playerBar(extra = '', auto = false) {
  return `<div class="ct-player-bar">${auto ? '' : '<button type="button" class="ct-play">Play</button>'}<input class="ct-position" type="range" min="0" max="1" step="0.01" value="0" aria-label="Playback position in seconds"><output class="ct-clock">0.0 s</output>${extra}</div>`;
}
/* One transport drives both recordings. Controls remain usable before metadata arrives. */
function linkedPlayer(root) {
  const videos = $$(root, 'video');
  const primary = videos[0];
  const play = $(root, '.ct-play');
  const stage = $(root, '.ct-pair, .ct-long-view, .ct-study-demo .ct-viewport');
  const updatePlayback = stage ? inlinePlayback(stage, primary, start, pause) : null;
  const time = $(root, '.ct-position');
  const clock = $(root, '.ct-clock');
  let rate = 1, pending = null, sequence = 0;
  let lengthHint = 0;
  const duration = () => {
    const values = videos.map(v => v.duration).filter(n => Number.isFinite(n) && n > 0);
    return values.length ? Math.min(...values) : lengthHint;
  };
  function readTime(t = primary.currentTime || 0) {
    const length = duration();
    time.max = String(length || 1);
    time.value = String(t);
    clock.textContent = `${t.toFixed(1)} / ${length.toFixed(1)} s`;
  }
  function pause() { videos.forEach(v => v.pause()); }
  function seek(value) {
    const t = Math.max(0, Math.min(Number(value), duration() || Number(value)));
    pending = t;
    videos.forEach(v => {
      loadVideo(v);
      if (v.readyState > 0 && Number.isFinite(v.duration)) v.currentTime = Math.min(v.duration, t);
    });
    readTime(t);
  }
  function setSources(sources, hint = 0) {
    ++sequence;
    pause();
    pending = null;
    lengthHint = hint;
    videos.forEach((video, i) => {
      setVideo(video, sources[i][0], sources[i][1]);
      video.playbackRate = rate;
    });
    time.max = String(hint || 1);
    time.value = '0';
    clock.textContent = hint ? `0.0 / ${hint.toFixed(1)} s` : '0.0 s';
    updatePlayback?.();
  }
  videos.forEach(video => {
    video.addEventListener('loadedmetadata', () => {
      video.playbackRate = rate;
      if (pending !== null) video.currentTime = Math.min(video.duration, pending);
      readTime(pending ?? primary.currentTime);
    });
    video.addEventListener('error', pause);
    video.addEventListener('ended', pause);
  });
  primary.addEventListener('timeupdate', () => {
    if (!primary.paused) {
      pending = null;
      videos.slice(1).forEach(v => {
        if (v.readyState > 0 && Math.abs(v.currentTime - primary.currentTime) > .14) v.currentTime = primary.currentTime;
      });
    }
    readTime();
  });
  if (play) primary.addEventListener('play', () => { play.textContent = 'Pause'; });
  primary.addEventListener('pause', () => {
    if (play) play.textContent = 'Play';
    if (primary.paused) videos.slice(1).forEach(v => { if (!v.paused) v.pause(); });
  });
  async function start() {
    const current = ++sequence;
    if (duration() && primary.currentTime >= duration() - .05) seek(0);
    videos.forEach(v => { loadVideo(v); v.playbackRate = rate; });
    try { await Promise.all(videos.map(v => v.play())); }
    catch { if (current === sequence) pause(); }
  }
  play?.addEventListener('click', () => primary.paused ? start() : pause());
  time.addEventListener('input', () => seek(time.value));
  return { setSources, seek, pause, setRate(value) { rate = value; videos.forEach(v => { v.playbackRate = rate; }); } };
}
const memoryIntro = `Watch what happens when the camera leaves a landmark and returns. Both runs use the same camera path and robot actions, with viewpoint memory enabled in one run. Viewpoint memory stores visual features together with their camera poses and intrinsics.`;
const memoryIntro2 = `Before generating a new chunk, the model retrieves older views that overlap the target cameras’ coverage in 3D. The video transformer uses those views alongside recent frames and robot actions. As the camera looks back up, watch what reappears around the cabinet and countertop.`;
const memoryNote = `Recent frames carry the motion of the reach. When the cabinet comes back into view, the target camera pose queries a bank of older visual latents. Selection favors views that add coverage, with penalties for redundant views and distant camera positions. Open Technical approach to see the five views retrieved at 13.6 seconds and compare the first retrieved frame with the generated return.`;
const chapterStay = 'To experience a world, a robot has to be able to stay in it. A world model for robotics has to keep the scene coherent as the robot moves through it and acts. A grasp should carry across video chunks, and familiar details should still be there when the robot’s camera looks back. During live control, the video also has to show the effect of each command in time to guide the operator’s next move.';
const chunkIntro = 'MoRA-World extends H3 with multi-granularity visual control, camera-aware attention, and viewpoint memory to generate robot observations across views and time.';
const chapterMethods = [
  ['Visual and action conditioning', 'Visual references range from sparse gripper traces to full white-box scenes. These references provide spatial structure, while robot actions condition transformer blocks through adaptive layer normalization.'],
  ['Camera-aware attention', 'Camera poses and intrinsics guide attention across head and wrist views, connecting observations from different viewpoints through their shared geometry.'],
  ['Temporal context and memory', 'Causal attention carries recent context across chunks. Viewpoint memory retrieves older observations by 3D view overlap, helping preserve scene details beyond the recent context window.']
];
const speedOptions = [0.5, 1, 1.5, 2, 4];
function memoryMarkup() {
  return `<section id="memory-demo" class="ct-module"><div class="prose ct-intro">
    <p class="eyebrow">Viewpoint memory</p><h3>Look away and come back</h3><p class="mw-prose">${memoryIntro}</p><p class="mw-prose">${memoryIntro2}</p></div>
    <figure class="wrap ct-figure"><figcaption class="ct-take">Both runs use the same camera path and robot actions, with viewpoint memory enabled in one run.</figcaption>
    <div class="ct-lab" data-memory><div class="ct-tools"><label class="ct-select"><span>Scene</span><select data-memory-scene>${makeOptions(memoryScenes.map(s=>s.title))}</select></label>
    ${choices(['Side by side','Single view','Wipe'],'Comparison mode')}</div>
    <div class="ct-single-opts" hidden>${choices(['Without memory','With memory'],'Single memory view',1)}</div>
    <div class="ct-pair ct-memory-pair">${videoPanel('Without memory','ct-off')}${videoPanel('With memory','ct-on')}</div>
    <div class="ct-wipe-row" hidden><label>Wipe position<input type="range" min="0" max="100" value="50" aria-label="Wipe position"></label></div>
    ${playerBar(`<label class="ct-speed">Speed<select aria-label="Memory playback speed">${makeOptions(speedOptions.map(n=>n+'×'),1)}</select></label>`)}
    <div class="ct-markers" aria-label="Timeline keyframes"></div>
    <div class="ct-diagnostics"></div></div></figure>
    <div class="prose ct-method" id="method-memory"><p class="mw-prose">${memoryNote}</p></div>
    <details class="wrap ct-detail"><summary>Technical approach <span>Viewpoint memory · Galaxea · Shoe cabinet</span></summary><div class="ct-retrieval"></div></details></section>`;
}
function vrMarkup() {
  return `<section class="ct-module" id="real-time"><div class="prose ct-intro"><p class="eyebrow">VR teleoperation</p>
    <h3>Real-time: fast enough to drive</h3><p class="mw-prose">In the VR demo, the operator steers the generated scene with a handheld controller. Each command has to show up soon enough to guide the next move.</p></div>
    <figure class="wrap ct-figure"><figcaption class="ct-take">The operator steers the generated scene with a handheld controller.</figcaption>
    <div class="ct-lab" data-vr><div class="ct-tools">${choices(vrGroups.map(g=>g.title),'VR demonstration category')}</div>
    <div class="ct-scene-previews" role="group" aria-label="Scene previews"></div>
    <div class="ct-pair">${videoPanel('VR operator · live')}${videoPanel('MoRA-World · generated')}</div>
    ${playerBar('', true)}<div class="ct-vr-meta"></div></div></figure>
    <div class="prose ct-method" id="method-streaming"><h4>How MoRA-World streams interactive video</h4><p class="mw-prose">MoRA-World builds on the 33B-parameter video model in MiniMax H3. For live control, we distill it to generate short video chunks in just four denoising steps, each chunk continuing from the last. Because it is trained on its own predictions, it can keep going from the video it has already generated.</p>
    <ul class="ct-speed-stats" role="list">
      <li><b>15<small> ms</small></b><span>per generated frame</span><i>17 frames in 262 ms</i></li>
      <li><b>1.5<small>×</small></b><span>faster on two GPUs</span><i>480 → 313 ms per chunk</i></li>
      <li><b>Same</b><span>picture quality</span><i>on one GPU or two</i></li>
    </ul>
    <figure class="ct-chunk-bar"><figcaption>Where the time goes in one 17-frame chunk</figcaption>
      <div class="ct-chunk-track" role="img" aria-label="Denoising takes 241 of 262 milliseconds; preparing inputs and decoding frames take the other 21."><span class="ct-chunk-denoise" style="--share:92%"><b>Denoising</b> 241 ms</span><span class="ct-chunk-rest"><b>Prepare + decode</b> 21 ms</span></div>
      <p>Almost all of the time is denoising, so that is where the speed-ups go.</p></figure>
    <figure class="ct-chunk-bar ct-hand-bar"><figcaption>From a move of the controller to the view: about 663 ms</figcaption>
      <div class="ct-chunk-track" role="img" aria-label="Collecting 17 frames of controller motion takes 378 milliseconds, generating the chunk 262, and sending it to the headset the remaining few."><span class="ct-hand-collect" style="--share:57%"><b>Collect motion</b> 378 ms</span><span class="ct-chunk-denoise" style="--share:39.5%"><b>Generate</b> 262 ms</span><span class="ct-chunk-rest"></span></div>
      <p><b>Most of this wait is a choice, not compute.</b> Each chunk of 17 frames follows 17 frames of controller motion, and collecting them at 45 Hz takes 378 ms. That window gives every chunk a full stretch of movement to follow. A shorter window would cut the wait, but each chunk would carry less motion and the model would have to run more often to keep up.</p></figure>
    <h5 class="ct-speed-head">Five changes that make it fast</h5>
    <ol class="ct-speedups">
      <li><b>Split the model across two GPUs.</b> Every layer is cut in half: each GPU computes half of the attention heads and half of the feed-forward channels, and the two add up their results over NVLink.</li>
      <li><b>Only compute what is new.</b> Each chunk denoises just the five new latent frames. Earlier video is kept as cached attention keys and values instead of being processed again.</li>
      <li><b>Do less arithmetic per step.</b> The fine-tuned expert weights are merged into the model before it runs, and the largest matrix multiplications use 8-bit floating point.</li>
      <li><b>Launch fewer, larger GPU jobs.</b> Small operations are fused into single kernels, and each fixed-shape step is recorded once and replayed as a CUDA Graph.</li>
      <li><b>Stream while the model catches up.</b> Finished frames go to the video encoder while the GPUs write the chunk into memory for the next one.</li>
    </ol>
    <p class="ct-note">Measured on two NVIDIA B20Z GPUs during a live session at 832×480.</p></div></section>`;
}
function longMarkup() {
  return `<section class="ct-module" id="long-horizon"><div class="prose ct-intro"><p class="eyebrow">Extended rollouts</p><h3>Long-horizon generation</h3><p class="mw-prose">Each rollout starts from a single image and follows robot actions and camera motion over an extended sequence. Once H3 finishes a chunk, it feeds those generated latents into the next one alongside the next actions. Watch the end of the rollout to see whether the scene layout and robot motion remain coherent after many chunk boundaries.</p></div>
  <figure class="wrap ct-figure" id="extended-rollouts"><figcaption class="ct-take">Shown at 8× speed for a quick overview; switch to 1× to inspect the details.</figcaption>
  <div class="ct-lab" data-long><div class="ct-tools"><label class="ct-select"><span>Rollout</span><select aria-label="Long-horizon rollout">${makeOptions(longRollouts.map(item=>item.name+' · '+item.length))}</select></label>${choices(['Quick look · 8×','Full pace · 1×'],'Long-horizon playback speed')}</div>
  ${videoPanel('Long-horizon rollout','ct-long-view')}${playerBar('', true)}<div class="ct-roll-note" aria-live="polite"></div></div></figure></section>`;
}
function bindVr(root) {
  const player = linkedPlayer(root);
  const gallery = $(root,'.ct-scene-previews');
  const meta = $(root,'.ct-vr-meta');
  const basePath = 'assets/showcase/colleague-demos/teleop/';
  const paired = new Set(['novel/eggs','novel/blanket']);
  const variants = new Map();
  let group = vrGroups[0];

  function clipPath(key) {
    const suffix = paired.has(key) ? '-' + (variants.get(key) || 'human') : '';
    return basePath + key + suffix;
  }

  function showClip(index) {
    const key = group.clips[index];
    const path = clipPath(key);
    const long = group === vrGroups[2];
    player.setSources(['operator','generated'].map(role => [path+'-'+role+'.mp4',path+'-'+role+'.jpg']), long ? 600 : 0);
    player.setRate(long ? 16 : 1);
    meta.innerHTML = `<div><strong>15 ms / frame inference</strong><p>${escapeText(group.caption)}</p></div>`;
    if (paired.has(key)) {
      meta.insertAdjacentHTML('beforeend', choices(['Hands','Robot arms'],'Operator embodiment',variants.get(key)==='robot'?1:0));
      bindChoices($(meta,'.ct-choices'), variant => {
        variants.set(key, variant ? 'robot' : 'human');
        gallery.querySelectorAll('img')[index].src = previewUrl(clipPath(key)+'-generated.jpg');
        showClip(index);
        $(meta,'[aria-pressed="true"]').focus({preventScroll:true});
      });
    }
  }

  function changeGroup(i) {
    group = vrGroups[i];
    gallery.innerHTML = group.clips.map((key, index) => `
      <button type="button" aria-label="View scene ${index+1} of ${group.clips.length}" aria-pressed="${index===0}">
        <img src="${previewUrl(clipPath(key)+'-generated.jpg')}" loading="lazy" alt="">
      </button>`).join('');
    bindChoices(gallery, index => {
      showClip(index);
    });
    showClip(0);
  }
  bindChoices($(root,'.ct-tools .ct-choices'),changeGroup);
  changeGroup(0);
}
function bindLong(root) {
  const player = linkedPlayer(root);
  const select = $(root,'select');
  function changeClip() {
    const item = longRollouts[Number(select.value)];
    player.setSources([[item.video,item.poster]],item.duration);
    $(root,'.ct-view figcaption').textContent = item.title;
    $(root,'video').setAttribute('aria-label',item.title);
    $(root,'.ct-roll-note').innerHTML = `<strong>${escapeText(item.length+' continuous video · '+item.dataset)}</strong><p>${escapeText(item.description)}</p>`;
  }
  select.addEventListener('change',changeClip);
  bindChoices($(root,'.ct-choices'),i=>player.setRate(i ? 1 : 8));
  player.setRate(8); changeClip();
}
function makeCamera(root, clockVideo) {
  const svg = $(root,'svg');
  let paths, sceneIndex = 0, visible = false;
  let yaw = -.5, pitch = .38, zoom = 1, frusta = true;
  const traceColor = '#00BCE8';
  function render() {
    if (!visible || !paths || root.hidden) return;
    const points = paths[sceneIndex];
    const t = clockVideo.currentTime || 0;
    const current = points.findLastIndex ? Math.max(0,points.findLastIndex(p=>p.t<=t)) : Math.max(0,points.filter(p=>p.t<=t).length-1);
    const extents = [0,1,2].map(axis => [Math.min(...points.map(p=>p.p[axis])), Math.max(...points.map(p=>p.p[axis]))]);
    const span = Math.max(.45,...extents.map(([lo,hi])=>hi-lo));
    const center = extents.map(([lo,hi])=>(lo+hi)/2);
    const project = pos => {
      const [x,y,z] = pos.map((n,j)=>(n-center[j])/span);
      const u = x*Math.cos(yaw)-z*Math.sin(yaw), depth = x*Math.sin(yaw)+z*Math.cos(yaw);
      return [290+208*zoom*u,100+155*zoom*(y*Math.cos(pitch)-depth*Math.sin(pitch))];
    };
    const pair = p=>project(p).map(n=>n.toFixed(2)).join(',');
    const trace = points.map(p=>pair(p.p)).join(' ');
    const frustum = (rec, size, active=false) => {
      const base = rec.p, rotation = rec.r, distance = span*size;
      const corners = [[-.55,-.34,1],[.55,-.34,1],[.55,.34,1],[-.55,.34,1]].map(dir =>
        base.map((v,j) => v + distance*dir.reduce((n,q,k) => n+rotation[j][k]*q,0)));
      const a = pair(base), b=corners.map(pair);
      return `<path d="M${b.join(' L')} Z ${b.map(point=>'M'+a+' L'+point).join(' ')}" stroke="${active?'#A2E700':traceColor}" opacity="${active?1:.44}" fill="none" stroke-width="${active?2:1}"/>`;
    };
    const [cx,cy] = project(points[current].p);
    svg.innerHTML = `<g stroke="#3D3D3D" stroke-dasharray="3 6"><path d="M0 100H580M290 0V200"/></g><polyline fill="none" stroke="${traceColor}" stroke-width="1.6" points="${trace}"/>`+
      (frusta?points.filter((_,i)=>i%Math.max(1,Math.floor(points.length/9))===0).map(rec=>frustum(rec,.24)).join(''):'')+
      frustum(points[current],.34,true)+`<circle cx="${cx}" cy="${cy}" r="3" fill="#A2E700"/>`;
  }
  const buttons = $$(root,'button');
  const presets = [[0,Math.PI/2],[0,0],[Math.PI/2,0],[-.5,.38]];
  buttons.forEach((button,i)=>button.addEventListener('click',()=>{
    if (i===0) { frusta=!frusta; button.setAttribute('aria-pressed',String(frusta)); }
    else { [yaw,pitch]=presets[i-1]; zoom=1; }
    render();
  }));
  let start = null;
  svg.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY,yaw,pitch];svg.setPointerCapture(e.pointerId);});
  svg.addEventListener('pointermove',e=>{
    if (!start) return; yaw=start[2]+.01*(e.clientX-start[0]); pitch=Math.max(-1.55,Math.min(1.55,start[3]+.01*(e.clientY-start[1]))); render();
  });
  svg.addEventListener('pointerup',()=>{start=null;});
  svg.addEventListener('pointercancel',()=>{start=null;});
  clockVideo.addEventListener('timeupdate',render);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;render();}).observe(svg);
  return async function update(i) {
    sceneIndex = i;
    $(root,'.ct-camera-head strong').textContent = memoryScenes[i].dataset === 'Matterport3D' ? 'Viewing direction · fixed camera center' : 'Recorded camera path';
    if (root.hidden) return;
    paths ??= (await import('./continuity-poses.js')).cameraPaths;
    render();
  };
}
function bindMemory(root) {
  const player=linkedPlayer(root), pair=$(root,'.ct-memory-pair');
  const main=$(root,'.ct-off video'), select=$(root,'[data-memory-scene]');
  const single=$(root,'.ct-single-opts'), wipe=$(root,'.ct-wipe-row');
  const diagnostics=$(root,'.ct-diagnostics');
  diagnostics.innerHTML=`<div class="ct-experiment-notes" aria-live="polite"></div><div class="ct-inspect"><button type="button" data-action aria-pressed="false">Actions</button><button type="button" data-camera-toggle aria-expanded="false">Camera</button><button type="button" data-visits-toggle aria-expanded="false">Visits</button></div>
  <div class="ct-camera" hidden><div class="ct-camera-head"><strong>Recorded camera path</strong><div class="ct-inspect"><button type="button" aria-pressed="true">Frusta</button><button type="button">Top</button><button type="button">Front</button><button type="button">Side</button><button type="button">Reset</button></div></div>
  <svg viewBox="0 0 580 200" role="img" aria-label="Recorded camera path and viewing frusta. Drag to orbit or choose a camera view."></svg></div><div class="ct-visits" hidden></div>`;
  const cam=$(root,'.ct-camera'), visits=$(root,'.ct-visits'), action=$(root,'[data-action]');
  const updateCamera=makeCamera(cam,main);
  let index=0, mapVideo=null;
  function renderMode(i) {
    root.dataset.mode=['side','single','wipe'][i];
    single.hidden=i!==1; wipe.hidden=i!==2;
  }
  bindChoices($(root,'.ct-tools .ct-choices'),renderMode);
  bindChoices($(single,'.ct-choices'),i=>{root.dataset.single=i?'on':'off';});
  root.dataset.single='on';
  $(wipe,'input').addEventListener('input',e=>pair.style.setProperty('--wipe',e.target.value+'%'));
  $(root,'.ct-speed select').addEventListener('change',e=>player.setRate(speedOptions[Number(e.target.value)]));
  function jump(t) { player.pause(); player.seek(t); }
  function visitFrames() {
    const s=memoryScenes[index], frames=s.visits;
    visits.innerHTML = [[frames.initialMemory,'Initial view',0],[frames.baseline,'Without memory',frames.returnTime],[frames.memory,'With memory',frames.returnTime]]
      .map(([url,name,t])=>`<button type="button"><img loading="lazy" src="${mediaUrl(url)}" alt=""><span>${name} · ${t.toFixed(1)} s</span></button>`).join('');
    $$(visits,'button').forEach((button,i)=>button.addEventListener('click',()=>jump(i?frames.returnTime:0)));
  }
  $(root,'[data-visits-toggle]').addEventListener('click',e=>{visits.hidden=!visits.hidden;e.currentTarget.setAttribute('aria-expanded',String(!visits.hidden));if(!visits.hidden)visitFrames();});
  $(root,'[data-camera-toggle]').addEventListener('click',e=>{cam.hidden=!cam.hidden;e.currentTarget.setAttribute('aria-expanded',String(!cam.hidden));updateCamera(index);});
  function stopMap() {
    if (mapVideo) { mapVideo.pause();mapVideo.removeAttribute('src');mapVideo.load();mapVideo.remove();mapVideo=null; }
    action.setAttribute('aria-pressed','false');
  }
  function syncMap() {
    if (!mapVideo || mapVideo.readyState<1) return;
    mapVideo.playbackRate=main.playbackRate;
    if (Math.abs(main.currentTime-mapVideo.currentTime)>.10) mapVideo.currentTime=main.currentTime;
    if(main.paused)mapVideo.pause();else if(mapVideo.paused)mapVideo.play().catch(()=>{});
  }
  ['play','pause','timeupdate','seeked','ratechange'].forEach(type=>main.addEventListener(type,syncMap));
  action.addEventListener('click',()=>{
    if(mapVideo){stopMap();return;}
    mapVideo=document.createElement('video');
    mapVideo.setAttribute('aria-label','Recorded action input');
    mapVideo.className='ct-action-map';mapVideo.muted=true;mapVideo.playsInline=true;mapVideo.preload='metadata';
    mapVideo.addEventListener('loadeddata',syncMap);
    $(root,'.ct-on .ct-viewport').append(mapVideo);
    setVideo(mapVideo,memoryScenes[index].action);loadVideo(mapVideo);
    action.setAttribute('aria-pressed','true');
  });
  function changeScene(i) {
    index=i;const s=memoryScenes[i], tl=s.timeline;
    stopMap();action.disabled=!s.action;action.title=s.action?'Recorded action input':'Camera-only example; no robot action map';
    player.setSources([[s.baselineVideo,s.visits.initialBaseline],[s.video,s.visits.initialMemory]],s.duration);
    const markers = [['Initial view',0],[s.awayLabel||'Leave',tl.away_source],[s.middleEventLabel||(['Turn','Turn away'].includes(s.moments[1].label)?'View change':'Interaction'),s.moments[1].time],[s.comparisonLabel||'Revisit',tl.return_source]];
    const markerGroup=$(root,'.ct-markers');
    markerGroup.innerHTML=markers.map(([label,t])=>`<button type="button"><b>${escapeText(label)}</b><span>${t.toFixed(1)} s</span></button>`).join('')+`<button type="button" class="ct-compare-frames">Compare frames at ${s.visits.returnTime.toFixed(1)} seconds</button>`;
    $$(markerGroup,'button').forEach((button,j)=>button.addEventListener('click',()=>{if(j<markers.length)jump(markers[j][1]);else{jump(s.visits.returnTime);visits.hidden=false;$(root,'[data-visits-toggle]').setAttribute('aria-expanded','true');visitFrames();}}));
    $(root,'.ct-experiment-notes').innerHTML=`<strong>${escapeText(s.headline)}</strong><p>${escapeText(s.watch)}</p><details><summary>Observation details</summary><p>${escapeText(s.limit)}</p><p class="ct-mono">${escapeText([s.scope,s.model].filter(Boolean).join(' · '))}</p></details>`;
    if(!visits.hidden) visitFrames();
    updateCamera(i);
  }
  select.addEventListener('change',()=>changeScene(Number(select.value)));
  renderMode(0);changeScene(0);
}
function bindRetrieval(root) {
  const host=$(root,'.ct-retrieval');
  const scene=memoryScenes.find(s=>s.short==='Shoe cabinet');
  const names=['Store view · 0.0 s','Reach down · 7.2 s','Look back · 14.0 s'];
  host.innerHTML=`<div class="ct-retrieval-flow"><section><h4>Writing view bank</h4><strong>Frame 0</strong><p>Visual latent z<sub>i</sub><br>Pose T<sub>i</sub> + intrinsics K<sub>i</sub></p></section><section><h4>Frustum retrieval</h4><strong>k = 5</strong><p>Greedy coverage · penalize redundant and distant views · favor recent views</p></section><section><h4>H3 diffusion transformer</h4><strong>50 blocks</strong><p>First-frame anchor → Retrieved patches → Recent latents → Noisy target chunk</p></section></div><p class="ct-retrieval-path">Action modulation → Camera-aware joint attention → Gated feed-forward<br>Latent velocity → Flow sampler · 4 evals → Video decoder → RGB chunk</p>
  <div class="ct-study-demo"><div class="ct-lab">${videoPanel('Generated view')}${playerBar()}</div><div class="ct-study-copy">${choices(names,'Shoe cabinet memory stages')}<div aria-live="polite" class="ct-phase-note"></div></div></div>
  <details class="ct-trace"><summary>Inspect the retrieval at 13.6 s <span>5 reads</span></summary>${memoryStudy.trace}</details>`;
  const player=linkedPlayer($(host,'.ct-lab'));
  player.setSources([[scene.video,scene.visits.initialMemory]],scene.duration);
  const note=$(host,'.ct-phase-note'), video=$(host,'video');
  let phase=-1;
  const show=i=>{
    if(phase===i)return;
    const item=memoryStudy.phases[i];
    phase=i; note.innerHTML=`<strong>${escapeText(item.title)}</strong><p>${escapeText(item.text)}</p>`;
    choose(i);
  };
  const choose=bindChoices($(host,'.ct-choices'),i=>{player.pause();player.seek([0,7.2,14][i]);show(i);});
  show(0);
  video.addEventListener('timeupdate',()=>show(video.currentTime>=13.6?2:video.currentTime>=20/15?1:0));
}
export function mountContinuity() {
  const chapter=document.getElementById('stay');
  chapter.innerHTML=chapterHeader('03','STAY IN IT','Experience worlds',chapterStay)+memoryMarkup()+vrMarkup()+longMarkup();
  bindMemory($(chapter,'[data-memory]'));
  bindVr($(chapter,'[data-vr]'));
  bindLong($(chapter,'[data-long]'));
  const details=$(chapter,'.ct-detail');
  details.addEventListener('toggle',()=>{
    if(details.open&&!$(details,'video'))bindRetrieval(details);
    if(!details.open)$(details,'video')?.pause();
  });
  const how=document.getElementById('how');
  how.innerHTML=chapterHeader('05','ARCHITECTURE','How it works',chunkIntro)+
    `<div class="wrap ct-method-wrap">${methodMarkup}</div><div class="prose ct-principles" id="method-next-chunk">`+
    chapterMethods.map(([title,copy])=>`<section><h3>${title}</h3><p class="mw-prose">${copy}</p></section>`).join('')+'</div>';
  mountMethod($(how,'[data-h3-method]'));
}
