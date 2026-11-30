import {mediaUrl, previewUrl, setVideo, loadVideo} from '../media.js?v=inline-playback';
import {atlas, studies, copy} from './control-data.js?v=body-comparison';

const categories=[
  ['h','Human video','754.5 h','Egocentric · EgoDex, EgoVerse'],
  ['r','Robot trajectories','4,420.4 h','Six robot datasets, real and simulated'],
  ['c','White clay produced','395.1 h','29,114 episodes in the production catalog'],
  ['m','Memory revisits','583.8 h','Six collections of camera paths that leave and return'],
  ['f','Failure & exploration','21,156 records','70.6 h across RoboTwin and GenManip']
];
const studyLabels=['White clay','Failure','Human + robot','Memory'];
const trainingRoot='assets-v22/training-data/';
const q=(el,sel)=>el.querySelector(sel);
export function mountTraining(){
  const root=document.getElementById('data');
  root.innerHTML=`<div class="wrap"><header class="chapter-head prose"><p class="eyebrow">01 / Data</p><h2>What it learned from</h2></header>
    <div class="dc-stats">${[['5,175','hours','of human and robot manipulation for pretraining'],['8.1M','training windows','8 sources · real and simulated · including mobile manipulation'],['29,114','episodes','White-clay production catalog'],['21,156','failure records','Failure &amp; exploration']].map(([value,unit,note])=>`<div><strong>${value}</strong><b>${unit}</b><span>${note}</span></div>`).join('')}</div>
    <div class="dc-shell"><div class="dc-heading-row"><span class="dc-label">183 training clips across five categories.</span><button data-motion>Pause all motion</button></div>
      <div class="dc-mosaic"><canvas role="img" aria-label="183 training clips across five categories. Hover a tile to highlight its category."></canvas><video muted playsinline loop aria-hidden="true" tabindex="-1"></video></div>
      <div class="dc-cat-grid" role="group" aria-label="Training clip categories">${categories.map(([kind,name,amount,note])=>`<button class="dc-cat" data-kind="${kind}" aria-pressed="false"><span>${name}</span><strong>${amount}</strong><small>${note}</small></button>`).join('')}</div>
      <p class="dc-foot" data-atlas-info>Select a category to highlight its clips. Hover a tile to highlight its category.</p>
    </div>
    <div class="prose"><p class="dc-note">${copy.footnote}</p></div>
    <div class="dc-block prose" id="method-training"><h3>How we designed the training mix</h3>${copy.training.map((p,i)=>'<p class="mw-prose"'+(i===1?' id="method-views"':'')+'>'+p+'</p>').join('')}
    <div class="dc-examples"><span class="dc-label">See examples</span>${studyLabels.map((v,i)=>`<button class="dc-example-btn" id="${studies[i].id}" data-study="${i}" aria-haspopup="dialog">${v}</button>`).join('')}</div></div>
    <dialog class="dc-dialog" aria-labelledby="dc-study-title"><div class="dc-dialog-head"><h4 id="dc-study-title"></h4><button aria-label="Close training example">Close</button></div><p data-study-copy></p><div data-study-body></div></dialog>
  </div>`;
  mountAtlas(root);mountStudies(root);
}

function mountAtlas(root){
  const container=q(root,'.dc-mosaic'), canvas=q(container,'canvas'), ctx=canvas.getContext('2d');
  const video=q(container,'video'), fallback=new Image(), buttons=[...root.querySelectorAll('[data-kind]')];
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let lock='', hovered='', active=false, paused=reduce.matches, frame=0, width=0, height=0, seeded=false;
  const columns=16, rows=Math.ceil(atlas.kinds.length/columns);
  let displayColumns=columns, displayRows=rows;
  const info=q(root,'[data-atlas-info]'),toggle=q(root,'[data-motion]');
  function draw(){
    const hasMovingFrame=!paused && !video.paused && video.readyState>=2 && video.currentTime>.04;
    const source=hasMovingFrame ? video : fallback;
    const srcW=source.videoWidth||source.naturalWidth, srcH=source.videoHeight||source.naturalHeight;
    if(!width||!height)return;
    if(!srcW||!srcH)return;
    ctx.fillStyle='#101310';ctx.fillRect(0,0,width,height);
    const w=width/displayColumns,h=height/displayRows,sw=srcW/columns,sh=srcH/rows;
    const selected=lock||hovered;
    for(let i=0;i<atlas.kinds.length;i++){
      const c=i%columns,r=Math.floor(i/columns),x=(i%displayColumns)*w,y=Math.floor(i/displayColumns)*h;
      ctx.globalAlpha=(selected && atlas.kinds[i]!==selected) ? .20 : 1;
      ctx.drawImage(source,c*sw,r*sh,sw,sh,x+1,y+1,Math.max(1,w-2),Math.max(1,h-2));
    }
    ctx.globalAlpha=1;
    canvas.dataset.atlasFrame=hasMovingFrame?"video":"poster";
  }
  function size(){
    const dpr=Math.min(2,devicePixelRatio||1);
    width=canvas.width=Math.round(canvas.clientWidth*dpr);
    height=canvas.height=Math.round(canvas.clientHeight*dpr);
    displayColumns=Math.max(1,Math.round(Math.sqrt(atlas.kinds.length*width/Math.max(1,height)/1.5)));
    displayRows=Math.ceil(atlas.kinds.length/displayColumns);
    draw();
  }
  function tick(){
    frame=0;draw();
    if(active&&!paused&&!document.hidden&&!video.paused) frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);frame=0;
    toggle.textContent=paused?'Play all motion':'Pause all motion';
    if(!active||paused||document.hidden){video.pause();draw();return;}
    loadVideo(video);video.play().then(()=>{if(!frame)tick();}).catch(()=>draw());
  }
  new ResizeObserver(size).observe(container);
  const still=previewUrl(trainingRoot+'atlas-sheet.webp');
  container.style.backgroundImage='url("'+still+'")';
  fallback.onload=draw;
  fallback.src=still;
  new IntersectionObserver(([entry])=>{
    active=entry.isIntersecting;
    if(active&&!seeded){
      seeded=true;
      setVideo(video,trainingRoot+'motion-mixture.mp4');
    }
    sync();
  }).observe(container);
  toggle.onclick=()=>{paused=!paused;sync();};
  reduce.addEventListener('change',e=>{paused=e.matches;sync();});
  document.addEventListener('visibilitychange',sync);
  function updateInfo(slot){
    const cat=categories.find(c=>c[0]===(lock||hovered));
    const src=slot>=0 ? atlas.names[atlas.sources.charCodeAt(slot)-97]:'';
    const count=cat?[...atlas.kinds].filter(k=>k===cat[0]).length:0;
    info.textContent=cat?cat[1]+' · '+count+' / '+atlas.kinds.length+' clips'+(src?' · '+src:''):'Select a category to highlight its clips. Hover a tile to highlight its category.';
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===lock)));
    draw();
  }
  buttons.forEach(b=>{b.onclick=()=>{lock=lock===b.dataset.kind?'':b.dataset.kind;hovered='';updateInfo(-1);};});
  canvas.onpointermove=e=>{
    const rect=canvas.getBoundingClientRect();
    const i=Math.floor((e.clientY-rect.top)/rect.height*displayRows)*displayColumns+Math.floor((e.clientX-rect.left)/rect.width*displayColumns);
    if(i>=atlas.kinds.length||lock)return;
    hovered=atlas.kinds[i];updateInfo(i);
  };
  canvas.onpointerleave=()=>{hovered='';updateInfo(-1);};
  video.addEventListener('loadeddata',draw);toggle.textContent=paused?'Play all motion':'Pause all motion';
}

function mountStudies(root){
  const dialog=q(root,'dialog'),body=q(dialog,'[data-study-body]');
  function movie(parent,src,poster,label,controls=true){
    const v=document.createElement('video');v.muted=true;v.playsInline=true;v.controls=controls;v.loop=true;v.autoplay=!matchMedia('(prefers-reduced-motion: reduce)').matches;v.setAttribute('aria-label',label);
    parent.append(v);setVideo(v,src,poster);loadVideo(v);return v;
  }
  function jump(video,t){
    loadVideo(video);
    function apply(){video.pause();video.currentTime=Math.min(t,video.duration||t);}
    if(video.readyState)apply();else video.addEventListener('loadedmetadata',apply,{once:true});
  }
  function show(n){
    const study=studies[n];
    q(dialog,'h4').textContent=study.title;q(dialog,'[data-study-copy]').textContent=study.copy;
    body.replaceChildren();dialog.showModal();
    if(n===0){
      body.innerHTML='<div class="dc-row dc-study-tools"><label>Camera <select data-camera><option value="head">Head</option><option value="wrist">Right wrist</option></select></label><label>White-clay detail <select data-level><option value="1">Robot</option><option value="2">+ Bowls</option><option value="3" selected>+ Table</option></select></label><button data-play>Play</button></div><div class="dc-pair"><div class="dc-screen"><span class="dc-screen-label">Input / White clay</span><div class="dc-lane"></div></div><div class="dc-screen"><span class="dc-screen-label">Reference / RGB</span><div class="dc-lane"></div></div></div>';
      const lanes=[...body.querySelectorAll('.dc-lane')];
      const makePair=()=>{
        lanes.forEach(el=>{el.querySelector('video')?.pause();el.replaceChildren();});
        const path=trainingRoot+'bowls-'+q(body,'[data-camera]').value;
        lanes.forEach((el,i)=>{
          const v=movie(el,path+'.mp4?v=bowls-640',path+'.webp?v=bowls-640',i?'Recorded RGB':'White clay layer',false);
          v.style.setProperty('--lane',i?0:q(body,'[data-level]').value);
        });
        q(body,'[data-play]').textContent=matchMedia('(prefers-reduced-motion: reduce)').matches?'Play':'Pause';
      };
      q(body,'[data-camera]').onchange=makePair;
      q(body,'[data-level]').onchange=e=>q(lanes[0],'video').style.setProperty('--lane',e.target.value);
      q(body,'[data-play]').onclick=e=>{
        const videos=[...body.querySelectorAll('video')],start=videos[0].paused;
        videos.forEach(v=>start?v.play().catch(()=>{}):v.pause());
        e.currentTarget.textContent=start?'Pause':'Play';
      };
      makePair();
    } else if(n===2){
      body.classList.add('dc-study-grid');
      study.videos.forEach(c=>{
        const el=document.createElement('figure');el.className='dc-video-card';body.append(el);movie(el,c.src,c.poster,c.name);
        const caption=document.createElement('figcaption');caption.textContent=c.name;el.append(caption);
      });
    } else {
      const c=study.videos[0];const frame=document.createElement('div');frame.className='dc-study-video';body.append(frame);
      const v=movie(frame,c.src,c.poster,study.title);
      if(n===1)v.defaultPlaybackRate=v.playbackRate=.75;
      if(n===3){
        const compare=document.createElement('figure');compare.className='dc-inset';
        const img=new Image();img.src=mediaUrl(trainingRoot+'memory-first.webp');img.alt='The first view of the sofa, for comparison';
        const caption=document.createElement('figcaption');caption.textContent='First look';compare.append(img,caption);frame.append(compare);
      }
      const notes=document.createElement('p');notes.className='dc-small';
      notes.textContent=n===1?'Task · move the stapler onto the pad · 0.75×':'Revisit';body.append(notes);
      const marks=n===1?[['Grips it',2.9],['Slips on lift',4.2],['Arrives empty',6.6]]:[['First look',0],['Turn away',2.5],['Back',5]];
      const tools=document.createElement('div');tools.className='dc-row';body.append(tools);
      marks.forEach(([label,t])=>{const b=document.createElement('button');b.textContent=label+' · '+t+' s';b.onclick=()=>jump(v,t);tools.append(b);});
    }
  }
  [...root.querySelectorAll('[data-study]')].forEach(b=>b.onclick=()=>show(Number(b.dataset.study)));
  function visitStudy(){
    const id=location.hash.slice(1).replace(/-title$/, ''),index=studies.findIndex(s=>s.id===id);
    if(index>=0&&!dialog.open)show(index);
  }
  window.addEventListener('hashchange',visitStudy);
  root.querySelectorAll('[data-study]').forEach((b,i)=>{
    const alias=document.createElement('span');
    alias.id=studies[i].id+'-title';alias.textContent=studyLabels[i];b.replaceChildren(alias);
  });
  document.addEventListener('click',event=>{
    const a=event.target.closest('a[href^="#data-"]');
    if(a && a.hash===location.hash)visitStudy();
  });
  visitStudy();
  q(dialog,'.dc-dialog-head button').onclick=()=>dialog.close();
  dialog.onclose=()=>{body.querySelectorAll('video').forEach(v=>v.pause());body.classList.remove('dc-study-grid');body.replaceChildren();};
}
