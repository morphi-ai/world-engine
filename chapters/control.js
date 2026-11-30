import {inlinePlayback, mediaUrl, setVideo, loadVideo} from '../media.js?v=inline-playback';
import {mountEmbodiments} from './embodiments.js';
import {cases, copy} from './control-data.js?v=body-comparison';
import {mountTraining} from './control-training.js?v=body-comparison';
import {mountMotion} from './control-motion.js';

const modes = [
  ['action', 'Action Map', 'Gripper motion', 'Colored gripper traces on a dark field'],
  ['arms', 'Arms', 'Robot geometry', 'White-box render of the robot arms'],
  ['objects', 'Arms + objects', 'Object geometry', 'White-box render of robot arms and objects'],
  ['scene', 'Full scene', 'Scene geometry', 'White-box render including the surrounding scene']
];
const paragraphs = strings => strings.map(x => '<p class="mw-prose">' + x + '</p>').join('');
const q = (root, selector) => root.querySelector(selector);
export function mountControl() {
  mountTraining();
  const root = document.getElementById('bring');
  root.innerHTML = `<div class="wrap">
    <header class="chapter-head prose"><p class="eyebrow">02 / Bring anything</p><h2>Create worlds</h2><p class="mw-prose">${copy.control}</p></header>
    <div class="dc-block" id="visual-control">
      <div class="prose"><h3>From a gripper trace to a full scene</h3><p class="mw-prose">${copy.granularity[0]}</p><p class="mw-prose" id="method-conditions">${copy.granularity[1]}</p>
      <h4>What each control input specifies</h4><p class="mw-prose">${copy.input}</p></div>
      <div class="dc-matrix">${modes.map(([id,label,detail,alt]) => `<figure><img loading="lazy" width="480" height="${id === 'action' ? 276 : 432}" src="${mediaUrl('assets-control/approach-'+id+'.webp')}" alt="${alt}"><figcaption><strong>${label}</strong>${detail}</figcaption></figure>`).join('')}</div>
    </div>
    <div class="dc-block" id="method-reference-video">
      <div class="prose"><h4>How H3 reads the reference video</h4></div>
      <div class="dc-flow">
        <article><div class="dc-flow-index">01</div><h5>Tokenize the reference</h5><span>Reference video<br>↓ Video VAE + patches<br>↓ Reference tokens<br>2 Hz time grid</span></article>
        <article><div class="dc-flow-index">02</div><h5>Position encoding</h5><span>Reference patch → Target patch<br>Same (t, y, x) · Matching view</span><p><b>3D RoPE</b> rotates queries and keys by time, patch row, and column.</p><p><b>Camera PRoPE</b> uses camera pose and intrinsics to transform the camera-aware channels of queries, keys, and values.</p></article>
        <article><div class="dc-flow-index">03</div><h5>Joint self-attention</h5><span>Query · Noisy RGB patch<br>Keys and values · Reference tokens, Noisy RGB, First RGB frame + text</span><p>The query scores keys across the shared window and mixes their values to update the RGB patch.</p></article>
      </div>
    </div>
    <div class="dc-block" id="control-demo">
      <div class="prose"><h4>Compare the same action</h4><p class="mw-prose">${copy.compare}</p></div>
      <figure class="dc-figure"><div class="dc-shell">
        <div class="dc-toolbar">
          <label class="dc-control"><span class="dc-label">Task</span><select aria-label="Control task" data-case>${cases.map((c,i)=>`<option value="${i}">${String(i+1).padStart(2,'0')} · ${c.title}</option>`).join('')}</select></label>
          <div class="dc-control"><span class="dc-label">Control input</span><div class="dc-row" role="group" aria-label="Control input">${modes.map(([id,label])=>`<button data-mode="${id}" aria-pressed="${id==='scene'}">${label}</button>`).join('')}</div></div>
          <div class="dc-control"><span class="dc-label">Camera</span><div class="dc-row" role="group" aria-label="Camera"><button data-view="multi" aria-pressed="true">Three views</button><button data-view="main" aria-pressed="false">Main</button></div></div>
        </div>
        <div class="dc-pair">${[['input','Input / Visual reference'],['generated','Output / Generated RGB']].map(([id,label])=>`<div class="dc-screen"><span class="dc-screen-label">${label}</span><video muted playsinline data-role="${id}" aria-label="${label}"></video></div>`).join('')}</div>
        <div class="dc-transport"><input data-time type="range" min="0" max="5" step=".01" value="0" aria-label="Shared timeline in seconds"><time>0.00 / 5.00 s</time></div>
        <div class="dc-foot" data-camera-note></div>
        <details class="dc-studies dc-task-library"><summary>Choose an example · 10 tasks</summary><div class="dc-task-grid" role="group" aria-label="Task previews"></div></details>
      </div><figcaption>The two views share a timeline from approach to contact.</figcaption></figure>
    </div>
    <div class="dc-block" id="embodiment-showcase"><div class="prose">
      <h3>From robot arms to human hands</h3>${paragraphs(copy.bodies.slice(0,2))}
      <h4>A shared end-effector action</h4><p class="dc-small">Example embodiments · Single &amp; dual arms · Mobile manipulator · Human hands</p>
      <p class="dc-label">Camera-frame action · 10D per arm or hand</p>
      <div class="dc-action-grid"><div><small>Translation ×3</small><strong>Δx, Δy, Δz</strong></div><div><small>Rotation ×6</small><strong>r₁ r₂ r₃ / r₄ r₅ r₆</strong></div><div><small>Grip ×1</small><strong>g<sub>t+1</sub></strong></div></div>
      <p class="mw-prose">${copy.action}</p>
      </div><section class="body-comparison" id="dc-gallery"></section>
    </div>
    <div class="dc-block" id="mobile-showcase"><div class="prose"><h3>Manipulate on the move</h3><p class="mw-prose">${copy.mobile[0]}</p><p class="mw-prose" id="method-mobile">${copy.mobile[1]}</p></div><div id="dc-motion"></div><p class="dc-note">${copy.mobileCaption}</p></div>
  </div>`;
  mountComparison(q(root,'#control-demo'));
  mountEmbodiments(q(root,'#dc-gallery'));
  mountMotion(q(root,'#dc-motion'));
}

function mountComparison(root) {
  const pair = [...root.querySelectorAll('video')];
  const master = pair[1], seek = q(root,'[data-time]');
  const views = [...root.querySelectorAll('[data-view]')], levels = [...root.querySelectorAll('[data-mode]')];
  let mode='scene', view='multi', task=0, cue=0, ticket=0, playing=false, syncFrame=0;
  function paintTime(t) {
    seek.value = t;
    q(root,'time').textContent = Number(t).toFixed(2)+' / 5.00 s';
  }
  function stop() {
    ++ticket;
    cancelAnimationFrame(syncFrame);syncFrame=0;
    playing = false;
    pair.forEach(v=>v.pause());
  }
  async function start() {
    const stamp=++ticket;
    pair.forEach(v=>loadVideo(v));
    if(master.currentTime>=4.95) setTime(0);
    try {
      await Promise.all(pair.map(v=>v.play()));
      if (stamp!==ticket) return;
      playing=true;
      function synchronize(){
        if(!playing || stamp!==ticket)return;
        const other=pair[0];
        if(!master.seeking && !other.seeking && other.readyState>=2 && Math.abs(other.currentTime-master.currentTime)>.040) {
          other.currentTime=master.currentTime;
        }
        paintTime(master.currentTime);
        syncFrame=requestAnimationFrame(synchronize);
      }
      synchronize();
    } catch {
      if(stamp===ticket) stop();
    }
  }
  function setTime(t) {
    cue=Math.min(5,Math.max(0,t)); paintTime(cue);
    pair.forEach(v=>{if(v.readyState>=1) v.currentTime=Math.min(cue,v.duration || 5);});
  }
  function select(preserve) {
    const t = preserve ? Number(seek.value) : 0;
    stop(); cue=t;
    const selectedView = mode==='action' ? 'main' : view;
    views.forEach(b=>{
      b.disabled=mode==='action' && b.dataset.view==='multi';
      b.setAttribute('aria-pressed',String(b.dataset.view===selectedView));
    });
    levels.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    q(root,'[data-camera-note]').textContent=mode==='action'?'Action Map is available in the main view.':selectedView==='multi'?'Main view on the left. Left wrist above right wrist.':'Main camera view.';
    q(root,'[data-case]').value=task;
    root.querySelectorAll('[data-task-card]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.taskCard)===task)));
    const tracks=cases[task].tracks[mode][selectedView];
    pair.forEach(v=>{
      const path='assets-control/'+tracks[v.dataset.role];
      setVideo(v,path+'.mp4',path+'.webp');
      v.onloadedmetadata=()=>{v.currentTime=Math.min(cue,v.duration);};
    });
    paintTime(t);
    updatePlayback();
  }
  const updatePlayback = inlinePlayback(q(root,'.dc-pair'), master, start, stop);
  seek.oninput=()=>setTime(Number(seek.value));
  q(root,'[data-case]').onchange=e=>{task=Number(e.target.value);select(false);};
  for(const b of levels)b.onclick=()=>{mode=b.dataset.mode;select(true);};
  for(const b of views)b.onclick=()=>{view=b.dataset.view;select(true);};
  master.onended=()=>{stop(); setTime(0); updatePlayback();};
  const library=q(root,'.dc-task-library');
  library.addEventListener('toggle',()=>{
    const group=q(library,'.dc-task-grid');
    if(!library.open||group.childElementCount)return;
    for(const [i,c] of cases.entries()) {
      const b=document.createElement('button');
      b.dataset.taskCard=i;b.setAttribute('aria-pressed',String(task===i));
      const thumb=new Image();thumb.alt='';thumb.loading='lazy';thumb.src=mediaUrl('assets-control/'+c.cover);
      const label=document.createElement('span');label.textContent=c.title;
      b.append(thumb,label);group.append(b);
      b.onclick=()=>{task=i;select(false);};
    }
  });
  select(false);
}
