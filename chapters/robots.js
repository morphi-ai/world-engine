import { mediaUrl, setVideo, loadVideo } from '../media.js?v=inline-playback';
import { inlineVideo, inlinePlayback } from '../inline-video.js';
import {copy, records} from './robots-data.js?v=drawer-omp-20261214';

const rootPath = 'assets/showcase/colleague-demos/robot/';
const asset = file => rootPath + 'assets/' + file;
const taskNames = {dp5: 'Fruit sorting', dp8: 'Close drawer', dp0: 'Bottle on tray'};
const policies = {real: 'Real', sim: 'OMP', mixed: 'Real + OMP'};
const models = Object.keys(policies);
const tasks = Object.keys(taskNames);
const layoutsFor = task => [...new Set(records.filter(r => r.task === task).map(r => r.layout))].sort((a,b) => a-b);
const filmedTasks = tasks.filter(task => records.some(r => r.task === task && r.src));
const instructions = {
  dp5: 'Apple into the bowl. Banana onto the plate. Cherries into the basket.',
  dp8: 'Close the drawer.',
  dp0: 'Put the bottle on the tray.',
};
function trialDetails({task, model, duration}) {
  const time = asTime(duration);
  if (task === 'dp8' && model === 'sim') return time;
  const training = {
    real: '25 real demonstrations',
    sim: '25 photorealistic trajectories',
    mixed: '25 real + 25 photorealistic',
  };
  return training[model] + ' · ' + time;
}
const stages = [
  ['Align and verify', 'White-box Generation', 'alignment', '48.5s'],
  ['Designable layout diversity', 'Layout Diversity', 'layouts_mobact50_20261128', '26s'],
  ['Decoupled photorealistic rendering', 'Photorealistic Rendering', 'render_p017_mobact_20261128', '30s'],
  ['Back to hardware', 'Real-world Deployment', 'deployment_mono_20261128', '48s'],
];
const stageTabs = ['Align & verify','Layout diversity','Photorealistic rendering','Back to hardware'];
const tldr = [
  'One real demonstration becomes an aligned 3D task, diverse physics-verified layouts, and photorealistic multi-view data that transfers back to real hardware.',
  'OMP raises success by 50 percentage points on fruit sorting and bottle placement.',
  'MoRA-World rollouts track real-robot success trends across matched in-domain and out-of-domain tasks, enabling fast policy screening before hardware evaluation.',
];
const evalRoot = 'assets-v22/policy-evaluation-';
const film = (folder,video,poster) => [evalRoot+folder+'/'+video+'.mp4',evalRoot+folder+'/'+poster+'.jpg'];
const demos = [
  ['Bottle', 'Bottle on tray', film('apple-bottle-20261128','bottle_success_moraworld_aligned','bottle_success_poster'), film('apple-bottle-20261128','bottle_failed_moraworld_aligned','bottle_failed_poster')],
  ['Apple', 'Apple in basket', film('apple160034-black-elbow-20261129','apple_success_160034_black_elbow_moraworld_aligned','poster'), film('apple-bottle-20261128','apple_failed_moraworld_aligned','apple_failed_poster')],
  ['Drawer', 'Close drawer', film('dp8-20261127','dp8_success_moraworld','success_moraworld_poster'), film('dp8-20261127','dp8_failed_moraworld','failed_moraworld_poster')],
];
// Coordinates read from the original six-point chart, in axis order (real, simulation).
const datasets = [
  {domain:'ID', values:[[60,50],[90,90],[100,90]]},
  {domain:'OOD',values:[[30,30],[50,50],[80,80]]},
];
const emphatic = /^(Coverage drives generalization\.|Real and generated data complement each other\.|Watch the real-world runs\.|Building a compounding embodied data flywheel\.|Rank alignment across tasks\.|Rollout-level diagnostics\.)/;
const paras = lines => lines.map(p => '<p class="mw-prose">'+p.replace(emphatic,'<strong>$1</strong>')+'</p>').join('');
const strip = i => '<aside class="rb-tldr"><b>TL;DR</b><p>'+tldr[i]+'</p></aside>';
const asTime = seconds => Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
const button = (kind, value, label) => '<button type="button" data-'+kind+'="'+value+'" aria-pressed="false">'+label+'</button>';
const video = (label, nativeControls=true) => '<video muted playsinline preload="metadata" '+(nativeControls?'controls':'')+' aria-label="'+label+'"></video>';
const srcFor = (v,file) => setVideo(v,asset(file+'.mp4'),asset(file+'.jpg'));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function mark(root, selector, current, key) {
  root.querySelectorAll(selector).forEach(el=>el.setAttribute('aria-pressed',String(el.dataset[key]===String(current))));
}
function synchronize(master, other) {
  const copyTime=()=>{if(other.readyState>=1 && Math.abs(other.currentTime-master.currentTime)>.12)other.currentTime=Math.min(other.duration||Infinity,master.currentTime)};
  master.addEventListener('timeupdate',copyTime);
  master.addEventListener('seeking',copyTime);
  master.addEventListener('loadedmetadata',copyTime);
  master.addEventListener('play',()=>{loadVideo(other);copyTime();other.playbackRate=master.playbackRate;other.play().catch(()=>{});});
  master.addEventListener('pause',()=>other.pause());
  master.addEventListener('ratechange',()=>other.playbackRate=master.playbackRate);
}
// Play a clip whenever it is on screen, unless the visitor paused it.
function autoplayWhenVisible(v){
  let userPaused=false,ours=false;v.loop=true;
  v.addEventListener('pause',()=>{if(!ours&&!v.ended&&!document.hidden&&v.isConnected)userPaused=true;ours=false;});
  v.addEventListener('play',()=>{userPaused=false;});
  const io=new IntersectionObserver(([e])=>{
    if(!v.isConnected){io.disconnect();return;}
    if(e.isIntersecting){if(!userPaused&&!reduced()&&v.paused){loadVideo(v);v.play().catch(()=>{});}}
    else if(!v.paused){ours=true;v.pause();}
  },{threshold:.35});
  io.observe(v);
}
function mountPhysics(details) {
  let initialized=false;
  details.addEventListener('toggle',()=>{if(details.open&&!reduced())setTimeout(()=>{const p=details.querySelector('video');p.loop=true;loadVideo(p);p.play().catch(()=>{});},0);});
  details.addEventListener('toggle', async ()=>{
    const player = details.querySelector('video');
    if(!details.open){player.pause();return}
    if(initialized)return;
    initialized=true;
    const status=details.querySelector('output'),mode=details.querySelector('[data-mode]'),obj=details.querySelector('[data-object]'),cam=details.querySelector('[data-camera]');
    const feed=()=>{const name=mode.value==='physics'?'physics_lens':'physics_raw';const t=player.currentTime; const playing=!player.paused;
      player.addEventListener('loadedmetadata',()=>{player.currentTime=Math.min(t,player.duration);if(playing)player.play().catch(()=>{});},{once:true});
      setVideo(player,asset(name+'.mp4'));loadVideo(player);};
    feed();mode.onchange=feed;
    const layer=details.querySelector('.rb-inspect-view');
    cam.onchange=()=>{layer.dataset.camera=cam.value;};
    try {
      const response=await fetch(new URL('./robots-physics.json',import.meta.url));
      if(!response.ok)throw Error('physics data');
      const data=await response.json();
      const update=()=>{
        const row=data.rows[Math.min(data.rows.length-1,Math.round(player.currentTime*data.fps))];
        const name=obj.value==='auto'?row.active_object:obj.value;
        const o=row.objects[name]||row.objects.apple;
        status.textContent=name+' · '+row.phase+' · '+o.speed_m_s.toFixed(2)+' m/s · '+o.angular_speed_deg_s.toFixed(0)+'°/s · lift '+o.lift_cm.toFixed(1)+' cm · '+o.fingers+' fingertips · '+(o.contacts.join(' + ')||'No recorded contact');
      };
      player.addEventListener('timeupdate',update);obj.onchange=update;update();
    } catch {status.textContent='Recorded telemetry could not load.';}
  });
}
function ompMarkup() {
  return `<header class="prose chapter-head"><p class="eyebrow">04 / Take it back to the robot</p><h2>Learn from worlds</h2><p class="mw-prose">Turn one demonstration into many training trajectories, evaluate policies inside generated worlds, and check what carries over to a real robot.</p></header>
  <div class="wrap rb-module" id="omp-introduction"><div class="prose rb-subhead"><p class="eyebrow">OMP Harness</p>
  <h3 class="rb-wordmark"><b class="rb-w1">One</b><span>→</span><b class="rb-w2">Many</b><span>→</span><b class="rb-w3">Photorealistic</b></h3>
  <p class="mw-prose"><span class="omp-harness"><span class="omp-brand-name">OMP</span> <span class="omp-harness-name">Harness</span></span> turns one demonstration into diverse photorealistic trajectories for <span class="mw-spectrum">Customizable Real2Sim2Real</span>.</p></div>
  <div class="prose rb-prose"><h4 id="method-trajectories">How one demonstration produces new trajectories</h4>${paras(copy.method)}</div>
  ${strip(0)}
  <figure class="rb-duet"><h4>From one demonstration to the real world.</h4><div class="rb-pair-tags"><span>Real-world · reference</span><span><bdi class="product-name">MoRA-World</bdi> · rendered</span></div>${video('Real-world and MoRA-World Renderer fruit-sorting comparison')}</figure>
  <div class="prose rb-prose">${paras(copy.ompIntro)}</div>
  <div class="rb-block-title"><p class="eyebrow">Fruit sorting</p><h3>From demonstration to deployment</h3></div>
  <div class="rb-steps" id="real-world-deployment" tabindex="-1" role="group" aria-label="OMP stages">${stages.map((s,i)=>button('omp-step',i,'<small>0'+(i+1)+' / '+s[3]+'</small><span>'+stageTabs[i]+'</span>')).join('')}</div>
  <div class="rb-stage-layout"><div class="rb-stage-copy" aria-live="polite"></div><div class="rb-stage-film"></div></div>
  <details class="rb-fold rb-source"><summary>Recording notes &amp; full sources</summary><div><ul>${copy.provenance.map(p=>'<li>'+p+'</li>').join('')}</ul>
  <a href="${mediaUrl(asset('physics_raw.mp4'))}" target="_blank" rel="noopener">Full white-box ↗</a> <a href="${mediaUrl(asset('deployment_full_1198_20261128.mp4'))}" target="_blank" rel="noopener">Full robot recording ↗</a></div></details></div>`;
}
function mountRenderWipe(box, main){
  const screen=box.querySelector('.rb-stage-screen');
  screen.classList.add('rb-wipe-host');
  screen.insertAdjacentHTML('beforeend',video('Synchronized white-box for the same trajectory',false));
  const white=screen.querySelector('video:last-child');
  srcFor(white,'white_p017_mobact_20261128');
  const views=[['Top',0,16,640,480],['Left wrist',640,16,320,240],['Right wrist',640,256,320,240]];
  screen.insertAdjacentHTML('beforeend','<div class="rb-camera-wipes">'+views.map(([name,x,y,w,h])=>'<div><canvas width="'+w+'" height="'+h+'" role="img" aria-label="'+name+' camera, white-box and rendered comparison"></canvas><span>'+name+'</span><i></i></div>').join('')+'</div>');
  box.insertAdjacentHTML('beforeend','<label class="rb-wipe"><span>White-box</span><input type="range" aria-label="White-box and rendered comparison across three synchronized cameras" min="0" max="100" value="50"><span>Rendered</span></label><div class="rb-render-transport"><button type="button">Play</button><input type="range" min="0" max="30" value="0" step=".05" aria-label="Rendered comparison timeline"><output></output></div>');
  const range=box.querySelector('.rb-wipe input'), time=box.querySelector('.rb-render-transport input'), play=box.querySelector('.rb-render-transport button'),output=box.querySelector('.rb-render-transport output');
  const canvases=[...screen.querySelectorAll('canvas')];
  const posters=[new Image(),new Image()];
  let visible=false,frameHandle=null;
  const draw=()=>{
    if(!visible||!screen.isConnected)return;
    const split=Number(range.value)/100;
    const inputs=[main.readyState>=2?main:posters[0],white.readyState>=2?white:posters[1]];
    canvases.forEach((canvas,i)=>{
      const [,x,y,w,h]=views[i],ctx=canvas.getContext('2d');
      inputs.forEach((input,j)=>{
        const iw=input.videoWidth||input.naturalWidth,ih=input.videoHeight||input.naturalHeight;
        if(!iw||!ih)return;
        ctx.save();
        if(j===1){ctx.beginPath();ctx.rect(0,0,canvas.width*split,canvas.height);ctx.clip();}
        ctx.drawImage(input,x/960*iw,y/512*ih,w/960*iw,h/512*ih,0,0,canvas.width,canvas.height);
        ctx.restore();
      });
    });
  };
  const schedule=()=>{
    if(frameHandle===null&&main.requestVideoFrameCallback&&visible&&!main.paused)
      frameHandle=main.requestVideoFrameCallback(()=>{frameHandle=null;draw();schedule()});
  };
  function halt(){
    if(frameHandle!==null)main.cancelVideoFrameCallback(frameHandle);
    frameHandle=null;
  }
  const observer=new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if(visible){draw();schedule()}else{halt();main.pause();white.pause();if(!screen.isConnected)observer.disconnect()}
  });
  observer.observe(screen);
  ['render_p017_mobact_20261128','white_p017_mobact_20261128'].forEach((file,i)=>{posters[i].onload=draw;posters[i].src=mediaUrl(asset(file+'.jpg'));});
  for(const media of [main,white]){
    for(const event of ['loadeddata','seeked','timeupdate'])media.addEventListener(event,draw);
  }
  range.oninput=()=>{screen.style.setProperty('--rb-wipe',range.value+'%');draw()};
  synchronize(main,white);
  play.onclick=()=>{loadVideo(main);loadVideo(white);if(main.paused)main.play().catch(()=>{});else main.pause()};
  main.addEventListener('loadedmetadata',()=>{time.max=main.duration;output.textContent=asTime(main.currentTime)+' / '+asTime(main.duration)});
  main.addEventListener('timeupdate',()=>{time.value=main.currentTime;output.textContent=asTime(main.currentTime)+' / '+asTime(main.duration||0)});
  main.addEventListener('play',()=>{play.textContent='Pause';schedule()});
  main.addEventListener('pause',()=>{play.textContent='Play';halt()});
  time.oninput=()=>{if(main.readyState>=1)main.currentTime=Number(time.value)};
}
function mountOmp(root) {
  const duet = root.querySelector('.rb-duet video');
  srcFor(duet,'real_p017_world_tight60');
  inlineVideo(duet, loadVideo);
  const box=root.querySelector('.rb-stage-film'), info=root.querySelector('.rb-stage-copy');
  let currentStage=-1;
  const renderStage=i=>{
    if(currentStage===i)return;
    currentStage=i;
    const [title,subtitle,file,duration]=stages[i];
    box.querySelectorAll('video').forEach(v=>v.pause());
    mark(root,'[data-omp-step]',i,'ompStep');
    info.innerHTML='<p class="eyebrow">0'+(i+1)+' / '+subtitle+'</p><h4>'+title+'</h4><p>'+copy.stages[i]+'</p>';
    if(i===0)info.insertAdjacentHTML('beforeend','<dl class="rb-metrics"><div><dt>Contour error</dt><dd>7.97 px → 4.55 px</dd></div><div><dt>Mask IoU</dt><dd>0.626 → 0.773</dd></div></dl>');
    box.innerHTML='<div class="rb-stage-screen">'+video(subtitle)+'</div><p class="rb-caption">'+subtitle+' · '+duration+'</p>';
    const main=box.querySelector('video');srcFor(main,file);autoplayWhenVisible(main);
    if(i===0){
      box.insertAdjacentHTML('beforeend','<div class="rb-phase" role="group" aria-label="Harness and agent timeline">'+['Align / Observe','Plan / Reason','Simulate / Act','Export / Verify'].map((label,j)=>button('phase',j,label)).join('')+'</div><div class="rb-execution" aria-live="polite"></div>');
      const times=[0,8.1,12,43.6];
      const lines=['Silhouette fit · Powell · Three views · LEFT WRIST / TOP / RIGHT WRIST','Task program · Grasp → Transfer → Release','Physics rollout · Isaac PhysX · 4 ms','White-box export · RGB (3 views) · States (50 Hz) · Actions (14D)'];
      function phase(j){mark(box,'[data-phase]',j,'phase');box.querySelector('.rb-execution').textContent=lines[j];}
      phase(0);main.addEventListener('timeupdate',()=>phase(main.currentTime<8?0:main.currentTime<12?1:main.currentTime<43.54?2:3));
      box.querySelectorAll('[data-phase]').forEach((b,j)=>b.onclick=()=>{loadVideo(main);const seek=()=>{main.currentTime=Math.min(times[j],main.duration);phase(j)};if(main.readyState>=1)seek();else main.addEventListener('loadedmetadata',seek,{once:true});});
      box.insertAdjacentHTML('beforeend',`<details class="rb-fold rb-inspector"><summary>Inspect recorded physics</summary><div class="rb-filters"><label>Layer<select data-mode><option value="physics">Physics</option><option value="raw">White-box</option></select></label><label>Camera<select data-camera><option value="all">Three views</option><option value="top">Top</option><option value="left">Left wrist</option><option value="right">Right wrist</option></select></label><label>Object<select data-object><option value="auto">Active object</option><option value="apple">Apple</option><option value="banana">Banana</option><option value="cherries">Cherries</option></select></label></div><div class="rb-inspect-view" data-camera="all">${video('Recorded physics inspection',false)}</div><div class="rb-inspect-transport"><button type="button" data-physics-play>Play</button><input type="range" min="0" max="100" value="0" step=".1" aria-label="Physics inspection timeline"></div><output></output></details>`);
      const details=box.querySelector('.rb-inspector');mountPhysics(details);
      const pv=details.querySelector('video'),pb=details.querySelector('[data-physics-play]'),range=details.querySelector('input');
      pb.onclick=()=>pv.paused?pv.play().catch(()=>{}):pv.pause();
      pv.addEventListener('play',()=>pb.textContent='Pause');pv.addEventListener('pause',()=>pb.textContent='Play');
      pv.addEventListener('loadedmetadata',()=>range.max=pv.duration);pv.addEventListener('timeupdate',()=>range.value=pv.currentTime);
      range.oninput=()=>{if(pv.readyState>=1)pv.currentTime=Number(range.value)};
    } else if(i===2){
      mountRenderWipe(box, main);
    }
  };
  root.querySelectorAll('[data-omp-step]').forEach((b,i)=>b.onclick=()=>renderStage(i));
  const deployment=root.querySelector('#real-world-deployment');
  const deploymentHash='#'+deployment.id;
  function showDeployment(){
    if(location.hash!==deploymentHash)return;
    renderStage(3);
    deployment.scrollIntoView({block:'start'});
  }
  renderStage(location.hash===deploymentHash?3:0);
  window.addEventListener('hashchange',showDeployment);
  document.addEventListener('click',event=>{
    if(location.hash!==deploymentHash||event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    if(!(event.target instanceof Element)||!event.target.closest('a[href="#real-world-deployment"]'))return;
    event.preventDefault();
    showDeployment();
    deployment.focus({preventScroll:true});
  });
}

function chartBars() {
  const bottom=325, height=290;
  const results=tasks.map(task=>models.map(model=>{
    const trials=records.filter(r=>r.task===task&&r.model===model);
    const wins=trials.filter(r=>r.success).length;
    return {wins,total:trials.length,rate:100*wins/trials.length};
  }));
  const groups=tasks.map((task,index)=>{
    const center=44+(index+.5)*414/tasks.length;
    const bars=models.map((model,i)=>{
      const {rate}=results[index][i];
      const x=center+(i-1)*37, y=bottom-height*rate/100;
      return `<g class="rb-chart-bar rb-policy-${model}" style="--delay:${index*.2+i*.14}s;--rise:${bottom-y}px"><title>${taskNames[task]} · ${policies[model]}: ${rate}%</title><rect x="${x-15}" y="${y}" width="30" height="${bottom-y}" rx="3"/><text x="${x}" y="${y-10}" text-anchor="middle">${rate}%</text></g>`;
    }).join('');
    return `<g>${bars}<text class="rb-chart-task" x="${center}" y="358" text-anchor="middle">${taskNames[task]}</text></g>`;
  }).join('');
  const counts=`<table class="rb-counts" aria-label="Successful trials by task and training data">
    <thead><tr><th scope="col">Successes</th>${models.map(m=>`<th scope="col">${policies[m]}</th>`).join('')}</tr></thead>
    <tbody>${tasks.map((task,i)=>`<tr><th scope="row">${taskNames[task]}</th>${results[i].map(r=>`<td>${r.wins}/${r.total}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>`;
  return `<div class="rb-results-legend">${models.map(m=>`<span class="rb-policy-${m}"><i></i>${policies[m]}</span>`).join('')}</div><div class="rb-chart-area"><svg class="rb-success-chart" viewBox="0 0 460 380" role="img" aria-labelledby="rb-chart-title rb-chart-description"><title id="rb-chart-title">Success on the real robot</title><desc id="rb-chart-description">${tasks.map((t,i)=>taskNames[t]+': '+models.map((m,j)=>policies[m]+' '+results[i][j].rate+'%').join(', ')).join('. ')}.</desc><g class="rb-chart-grid">${[0,25,50,75,100].map(n=>`<line x1="44" x2="458" y1="${bottom-height*n/100}" y2="${bottom-height*n/100}"/><text x="35" y="${bottom-height*n/100+4}" text-anchor="end">${n}</text>`).join('')}</g>${groups}</svg></div>${counts}`;
}
function trialMarkup(){
  return `<div class="wrap rb-module" id="real-world-results"><div class="prose rb-subhead" id="method-hardware"><p class="eyebrow">Sim to real</p><h3>Generated data. <span class="rb-nowrap">Real-world</span> evaluation.</h3></div>
  ${strip(1)}<div class="rb-results-grid">
  <section class="rb-card rb-chart-card" aria-labelledby="rb-summary-title"><div class="rb-results-heading"><h4 id="rb-summary-title">Success on the real robot</h4><button type="button" data-results-replay aria-label="Replay chart and trial animations" title="Replay chart and trials">↻</button></div>${chartBars()}</section>
  <section class="rb-card rb-matrix-card" aria-labelledby="rb-matrix-title"><div class="rb-results-heading"><h4 id="rb-matrix-title">Results by layout</h4></div><div class="rb-matrix"></div><p class="rb-results-note rb-matrix-key"><span><b>✓</b> Success</span><span class="rb-failure-key"><b>×</b> Failure</span></p></section></div>
  <section class="rb-trial-player" id="trial-player"><p class="eyebrow">Recorded trials · Top camera</p><h4>Same layout. Same architecture. Different outcomes.</h4><div class="rb-selector"></div><div class="rb-trial-label" aria-live="polite"></div><div class="rb-films"></div>
  <div class="rb-transport"><button type="button" class="rb-action" data-play-all>Play all</button><button type="button" data-reset>Replay</button><input type="range" aria-label="All three trial videos timeline in seconds" step=".05" value="0" min="0"><output></output><div class="rb-speed" role="group" aria-label="Trial playback speed">${[1,2,4].map(n=>'<button type="button" data-speed="'+n+'" aria-pressed="'+(n===4)+'">'+n+'×</button>').join('')}</div></div>
</section>
  <div class="prose rb-prose">${paras(copy.trials)}</div>
  <aside class="prose rb-prose rb-outlook"><p class="eyebrow">Looking ahead</p>${paras(copy.outlook)}</aside></div>`;
}
function mountTrials(root){
  const player=root.querySelector('.rb-trial-player'), films=player.querySelector('.rb-films'),matrix=root.querySelector('.rb-matrix');
  const play=player.querySelector('[data-play-all]'),range=player.querySelector('input'),clock=player.querySelector('output'),speedBox=player.querySelector('.rb-speed');let rate=4;const speed={get value(){return rate}};
  const params = new URLSearchParams(location.search);
  const requestedTask = params.get('task');
  let task = filmedTasks.includes(requestedTask) ? requestedTask : filmedTasks[0];
  const layouts = layoutsFor(task);
  let layout = layouts.find(n => String(n) === params.get('layout')) ?? layouts[0];
  let trial = params.get('trial') === '2' ? 2 : 1;
  let focus='',videos=[],master,epoch=0,duration=0;
  let playback=null, running=false;
  const current=(model,l=layout,t=trial)=>records.find(r=>r.task===task&&r.layout===l&&r.trial===t&&r.model===model);
  const stop=()=>{playback?.abort();playback=null;running=false;videos.forEach(v=>v.pause());play.textContent='Play all';};
  const seek=t=>{videos.forEach(v=>{loadVideo(v);const go=()=>{v.currentTime=Math.min(t,v.duration)};if(v.readyState>=1)go();else v.addEventListener('loadedmetadata',go,{once:true})});range.value=t;clock.textContent=asTime(t)+' / '+asTime(duration)};
  async function start(){
    stop();
    const controller=new AbortController();playback=controller;
    const group=videos.slice();
    const target=master?.ended?0:master?.currentTime||0;
    play.textContent='Loading…';
    // Use one starting clock even when the three independent files decode at different speeds.
    async function prime(v){
      v.preload='auto';loadVideo(v);
      function waitFor(event){
        return new Promise((resolve,reject)=>{
          const {signal}=controller;
          const done=()=>{clean();resolve()},failed=()=>{clean();reject(Error('Media unavailable'))};
          const clean=()=>{v.removeEventListener(event,done);v.removeEventListener('error',failed);signal.removeEventListener('abort',failed)};
          v.addEventListener(event,done,{once:true});v.addEventListener('error',failed,{once:true});signal.addEventListener('abort',failed,{once:true});
        });
      }
      if(v.readyState<3)await waitFor('canplay');
      const next=Math.min(target,v.duration);
      if(Math.abs(next-v.currentTime)>.05){const ready=waitFor('seeked');v.currentTime=next;await ready;}
      v.playbackRate=Number(speed.value);
    }
    try{
      await Promise.all(group.map(prime));
      if(controller.signal.aborted)return;
      running=true;
      await Promise.all(group.filter(v=>!v.ended).map(v=>v.play()));
      if(!controller.signal.aborted)play.textContent='Pause all';
    }catch{if(!controller.signal.aborted)stop()}
  }
  play.onclick=()=>playback?stop():start();
  player.querySelector('[data-reset]').onclick=()=>{seek(0);start()};
  range.oninput=()=>seek(Number(range.value));
  speedBox.onclick=e=>{const b=e.target.closest('[data-speed]');if(!b)return;rate=Number(b.dataset.speed);speedBox.querySelectorAll('[data-speed]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));videos.forEach(v=>v.playbackRate=rate);};
  const buildMatrix=()=>{
    matrix.innerHTML='<table aria-label="Real-world evaluation results by layout and trial"><thead><tr><th rowspan="2" scope="col">Layout</th>'+models.map(m=>'<th colspan="2" scope="colgroup" class="rb-policy-'+m+'"><span class="rb-matrix-policy"><i></i>'+policies[m]+'</span></th>').join('')+'</tr><tr>'+models.map(()=>'<th scope="col"><span class="mw-visually-hidden">Trial </span>1</th><th scope="col"><span class="mw-visually-hidden">Trial </span>2</th>').join('')+'</tr></thead>'+
    tasks.map((taskId,taskIndex)=>`<tbody id="${taskId}-results"><tr class="rb-matrix-group"><th colspan="7" scope="rowgroup">${taskNames[taskId]}</th></tr>`+
      layoutsFor(taskId).map((l,row)=>'<tr><th scope="row">'+String(l).padStart(2,'0')+'</th>'+models.map(m=>[1,2].map(t=>{
        const r=records.find(r=>r.task===taskId&&r.model===m&&r.layout===l&&r.trial===t),result=r.success?'Success':'Failure';
        if(!r.src) return `<td><span class="rb-score rb-policy-${m}" data-success="${r.success}"><span aria-hidden="true">${r.success?'✓':'×'}</span><span class="mw-visually-hidden">${result}</span></span></td>`;
        return '<td><button type="button" class="rb-policy-'+m+'" style="--delay:'+((taskIndex*5+row)*.075+models.indexOf(m)*.045+(t-1)*.035)+'s" data-trial-cell="'+taskId+'-'+l+'-'+t+'-'+m+'" data-success="'+r.success+'" aria-label="'+taskNames[taskId]+', layout '+l+', trial '+t+', '+policies[m]+', '+result+'. Watch recording." title="'+taskNames[taskId]+' · Layout '+l+' · Trial '+t+' · '+policies[m]+' · '+result+'">'+(r.success?'✓':'×')+'</button></td>';
      }).join('')).join('')+'</tr>').join('')+'</tbody>').join('')+'</table>';
  };
  function select(){
    stop();epoch++;
    root.querySelectorAll('[data-trial-cell]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.trialCell===task+'-'+layout+'-'+trial+'-'+focus)));
    const rows=models.map(m=>current(m));
    const picker=player.querySelector('.rb-selector');
    const group=(name,label,items)=>'<div class="rb-pick"><span>'+label+'</span><div role="group" aria-label="'+label+'">'+items.map(([v,t,on])=>'<button type="button" data-pick="'+name+'" data-value="'+v+'" aria-pressed="'+on+'">'+t+'</button>').join('')+'</div></div>';
    picker.innerHTML=group('task','Task',filmedTasks.map(id=>[id,taskNames[id],id===task]))+group('layout','Layout',layoutsFor(task).map(n=>[n,n,n===layout]))+group('trial','Trial',[1,2].map(n=>[n,n,n===trial]));
    player.querySelector('.rb-trial-label').textContent=taskNames[task]+' · Layout '+layout+' / Trial '+trial+' · '+instructions[task];
    films.innerHTML=rows.map((r,i)=>'<figure class="'+(r.model===focus?'rb-current':'')+'"><div class="rb-camera">'+video(policies[r.model]+' · '+taskNames[task],false)+'<button class="rb-expand" type="button" data-full="'+i+'" aria-label="Fullscreen '+policies[r.model]+' recording">⛶</button></div><figcaption><strong>'+policies[r.model]+'</strong><span>'+(r.success?'✓ Success':'× Failure')+'</span></figcaption><small>'+trialDetails(r)+'</small></figure>').join('');
    if(!reduced())films.animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:300,easing:'ease-out'});
    videos=[...films.querySelectorAll('video')];
    duration=Math.max(...rows.map(r=>r.duration));master=videos[rows.findIndex(r=>r.duration===duration)];range.max=duration;range.value=0;clock.textContent='0:00 / '+asTime(duration);
    const generation=epoch;
    videos.forEach((v,i)=>{setVideo(v,rootPath+rows[i].src,rootPath+rows[i].poster);v.playbackRate=Number(speed.value);});
    master.addEventListener('play',()=>{if(generation===epoch)play.textContent='Pause all'});
    master.addEventListener('pause',()=>{if(generation===epoch&&running&&!master.seeking)stop()});
    master.addEventListener('ended',()=>{if(generation===epoch)setTimeout(()=>{if(generation===epoch)updatePlayback()},800)});
    master.addEventListener('timeupdate',()=>{
      if(generation!==epoch)return;
      const t=master.currentTime;range.value=t;clock.textContent=asTime(t)+' / '+asTime(duration);
      if(!master.paused) videos.forEach(v=>{if(v!==master&&v.readyState>=2&&!v.seeking&&t<v.duration&&Math.abs(v.currentTime-t)>.2)v.currentTime=t});
    });
    films.querySelectorAll('[data-full]').forEach((b,i)=>b.onclick=()=>{const v=videos[i];v.controls=true;const pr=v.requestFullscreen?.();pr?.catch(()=>{v.controls=false});v.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)v.controls=false},{once:true});});
    updatePlayback();
  }
  matrix.onclick=e=>{const b=e.target.closest('[data-trial-cell]');if(!b)return;const s=b.dataset.trialCell.split('-');task=s[0];layout=Number(s[1]);trial=Number(s[2]);focus=s[3];select();player.scrollIntoView({behavior:reduced()?'instant':'smooth',block:'start'});};
  player.querySelector('.rb-selector').onclick=e=>{const b=e.target.closest('[data-pick]');if(!b)return;const item=b.dataset.pick,value=b.dataset.value;if(item==='task')task=value;else if(item==='layout')layout=Number(value);else trial=Number(value);focus='';select();player.querySelector('[data-pick="'+item+'"][data-value="'+value+'"]')?.focus()};
  const updatePlayback = inlinePlayback(films, () => master, start, stop);
  buildMatrix();select();
  const panels=[...root.querySelectorAll('.rb-results-grid .rb-card')];
  panels.forEach(panel=>panel.classList.add('rb-results-ready'));
  const visible=new Map();
  const reveal=panel=>panel.classList.add('rb-results-visible');
  // A short viewport may only show part of the three-task matrix.
  const threshold=.2;
  const observer=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      const panel=entry.target.closest('.rb-card');
      visible.set(panel,entry.intersectionRatio>=threshold);
      if(entry.intersectionRatio===0)panel.classList.remove('rb-results-visible');
      else if(entry.intersectionRatio>=threshold&&!document.hidden)reveal(panel);
    });
  },{threshold:[0,threshold]});
  panels.forEach(panel=>observer.observe(panel.querySelector('.rb-chart-area,.rb-matrix')));
  document.addEventListener('visibilitychange',()=>{
    panels.forEach(panel=>{
      if(document.hidden)panel.classList.remove('rb-results-visible');
      else if(visible.get(panel))reveal(panel);
    });
  });
  root.querySelector('[data-results-replay]').onclick=()=>{
    panels.forEach(panel=>panel.classList.remove('rb-results-visible'));
    void root.querySelector('.rb-results-grid').offsetWidth;
    panels.filter(panel=>visible.get(panel)).forEach(reveal);
  };
}

function policyMarkup(){
  return `<div class="wrap rb-module" id="policy-curves"><header class="prose rb-subhead"><p class="eyebrow">Policy evaluation</p><h3>Evaluating policies inside MoRA-World</h3></header>${strip(2)}
  <div class="rb-eval-layout" id="policy-real-sim"><figure class="rb-scatter"><h4>Real-world vs. simulation success</h4><div class="rb-legend"><span><i></i>ID · In-domain</span><span><i></i>OOD · Out-of-domain</span></div><div class="rb-plot"></div><div class="rb-line-key"><span>Linear fit</span><span>Ideal agreement</span></div><output class="rb-point-info" aria-live="polite"></output></figure><div class="prose rb-prose">${paras(copy.evaluation)}</div></div>
  <div class="rb-policy"><div class="rb-policy-head"><h4 class="rb-demo-title"></h4><div class="rb-switch" role="group" aria-label="Policy rollout task">${demos.map((d,i)=>button('eval-task',i,d[0])).join('')}</div></div><div class="rb-demo-films"></div></div></div>`;
}
function mountChart(root){
  const plot=root.querySelector('.rb-plot'), readout=root.querySelector('.rb-point-info');
  const points=datasets.flatMap(({domain,values})=>values.map(([x,y])=>({x,y,domain})));
  const px=x=>58+3.36*x,py=y=>392-3.36*y;
  const mx=points.reduce((a,p)=>a+p.x,0)/points.length,my=points.reduce((a,p)=>a+p.y,0)/points.length;
  const slope=points.reduce((a,p)=>a+(p.x-mx)*(p.y-my),0)/points.reduce((a,p)=>a+(p.x-mx)**2,0), intercept=my-slope*mx;
  const ticks=[0,20,40,60,80,100];
  plot.innerHTML=`<svg viewBox="0 0 420 442" role="img" aria-labelledby="rb-plot-title rb-plot-desc"><title id="rb-plot-title">Real-world vs. simulation success rates</title>
    <desc id="rb-plot-desc">Circles mark in-domain evaluations and squares mark out-of-domain evaluations. A dashed diagonal marks ideal agreement and a solid line shows the linear fit.</desc>
    <g class="rb-grid-lines">${ticks.map(n=>'<path d="M'+px(n)+' 56V392 M58 '+py(n)+'H394"/>').join('')}</g>
    <g class="rb-grid-labels">${ticks.map(n=>'<text x="'+px(n)+'" y="413" text-anchor="middle">'+n+'%</text><text x="48" y="'+(py(n)+4)+'" text-anchor="end">'+n+'%</text>').join('')}</g>
    <path class="rb-agreement" d="M58 392L394 56"/><path class="rb-fit" d="M58 ${py(intercept)}L394 ${py(slope*100+intercept)}"/>
    <g>${points.map((p,i)=>'<g data-datum="'+i+'" transform="translate('+px(p.x)+' '+py(p.y)+')"><circle class="rb-halo" r="12"/>'+(p.domain==='ID'?'<circle class="rb-id" r="6"/>':'<rect class="rb-ood" x="-6" y="-6" width="12" height="12"/>')+'<title>'+p.domain+' · Real-world '+p.x+'%, simulation '+p.y+'%</title></g>').join('')}</g>
    <text class="rb-axis-label" x="226" y="438" text-anchor="middle">Real-world success rate</text><text class="rb-axis-label" transform="translate(12 224) rotate(-90)" text-anchor="middle">Simulation success rate</text></svg>`;
  const show=i=>{const p=points[i];readout.textContent='Real-world '+p.x+'% → Simulation '+p.y+'%';plot.querySelectorAll('[data-datum]').forEach((g,j)=>g.classList.toggle('rb-selected',i===j))};
  function pick(e){
    const svg=plot.querySelector('svg');const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const distances=points.map(p=>Math.hypot(point.x-px(p.x),point.y-py(p.y)));const nearest=Math.min(...distances);
    if(nearest<32)show(distances.indexOf(nearest));
  }
  plot.addEventListener('pointermove',pick);plot.addEventListener('click',pick);show(0);
}
function mountPolicy(root){
  const box=root.querySelector('.rb-demo-films');
  const choose=i=>{
    box.querySelectorAll('video').forEach(v=>v.pause());mark(root,'[data-eval-task]',i,'evalTask');
    const [label,title,success,failure]=demos[i];root.querySelector('.rb-demo-title').textContent=title;
    box.innerHTML=[success,failure].map((paths,j)=>'<figure><h5>'+(j?'Failure':i===0?'Success · Bottle placement':'Success')+'</h5><div class="rb-pair-tags"><span>Real-world</span><span class="product-name">MoRA-World</span></div>'+video(label+' '+(j?'failure':'success')+' · aligned real and generated views')+'<figcaption>'+(i===0&&j===0?'Compare where the bottle comes to rest in each view.':title+' · Real-world and generated views.')+'</figcaption></figure>').join('');
    box.querySelectorAll('video').forEach((v,j)=>setVideo(v,...(j?failure:success)));
  };
  root.querySelectorAll('[data-eval-task]').forEach((b,i)=>b.onclick=()=>choose(i));choose(0);
}
export function mountRobots(){
  const root=document.getElementById('back');
  root.innerHTML=ompMarkup()+trialMarkup()+policyMarkup();
  mountOmp(root);mountTrials(root);mountChart(root);mountPolicy(root);
}
