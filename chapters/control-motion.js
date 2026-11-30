import {mediaUrl,setVideo,loadVideo} from '../media.js?v=inline-playback';
import {movement} from './control-data.js';

const q=(el,sel)=>el.querySelector(sel);
const groups=[['manip','Manipulation'],['nav','Navigation'],['mobile','Mobile manipulation']];
const colors=['#FFFFFF','#A2E700','#00BCE8'];
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const option=(value,name)=>'<option value="'+esc(value)+'">'+esc(name)+'</option>';
const fmt=t=>Number(t||0).toFixed(1)+' s';
function buttons(items,name){
  return items.map(([v,label])=>`<button data-${name}="${v}">${label}</button>`).join('');
}
function press(root,name,value){
  root.querySelectorAll('[data-'+name+']').forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute('data-'+name)===value)));
}

export function mountMotion(root){
  root.className='dc-shell';
  root.innerHTML=`<div class="dc-row dc-tabs" role="group" aria-label="Type of motion">${buttons(groups,'group')}</div>
    <div class="dc-toolbar"><div class="dc-row" data-lengths role="group" aria-label="Mobile manipulation length">${buttons([['long','Long clips'],['short','Short clips']],'length')}</div>
    <div class="dc-row" role="group" aria-label="Rollout layout">${buttons([['focus','Focus'],['grid','Grid']],'layout')}</div>
    <div class="dc-row" role="group" aria-label="Control view">${buttons([['tracks','3D tracks'],['video','Video only']],'layer')}</div>
    <label class="dc-control"><span class="dc-label">Speed</span><select data-rate aria-label="Playback speed">${[.5,1,1.5,2].map(v=>option(v,v+'×')).join('')}</select></label></div>
    <div class="dc-toolbar" data-picker><label class="dc-control"><span class="dc-label">Rollout</span><select data-case aria-label="Select a motion rollout"></select></label></div>
    <div data-focus></div><div data-grid class="dc-grid dc-media-grid"></div>
    <div class="dc-transport"><button data-toggle>Play</button><button data-restart aria-label="Restart all clips">↺</button><input data-time type="range" min="0" max="60" step=".05" value="0" aria-label="Motion group timeline"><time></time></div>
    <p class="dc-foot" data-details></p>
    <details class="dc-studies"><summary>Recorded spatial replays</summary><div data-replays></div></details>`;
  let group='mobile',length='long',layout='focus',layer='tracks',selected='',rate=1;
  let players=[],master=null,duration=0,playing=false,visible=false,nonce=0,userStopped=false;
  const auto=()=>visible&&!userStopped&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const focus=q(root,'[data-focus]'),grid=q(root,'[data-grid]'),picker=q(root,'[data-case]'),seek=q(root,'[data-time]'),toggle=q(root,'[data-toggle]');
  function items(){
    if(group==='nav')return movement.navigationRows.map(r=>({...r,id:r.ids[0],members:r.ids.map(id=>movement.cases.find(c=>c.id===id))}));
    return movement.cases.filter(c=>c.group===group&&(group!=='mobile'||c.page===length)).map(c=>({id:c.id,title:c.previewLabel||c.title,description:c.taskDescription||c.note,members:[c]}));
  }
  function stop(){
    ++nonce;playing=false;
    players.forEach(v=>v.pause());toggle.textContent=layout==='grid'?'Play all':'Play';
  }
  function jump(time){
    const t=Math.max(0,Math.min(duration,time));
    seek.value=t;
    players.forEach(v=>{
      loadVideo(v);
      const apply=()=>{v.currentTime=Math.max(0,Math.min(t,v.duration||0));};
      if(v.readyState>=1) apply();
      else v.addEventListener('loadedmetadata',apply,{once:true});
    });
    q(root,'time').textContent=fmt(t)+' / '+fmt(duration);
  }
  async function play(){
    const version=++nonce;
    if(!players.length)return;
    if(Number(seek.value)>=duration-.1)jump(0);
    const ready=players.filter(v=>!v.ended||v===master);
    ready.forEach(v=>{loadVideo(v);v.playbackRate=rate;});
    const results=await Promise.allSettled(ready.map(v=>v.play()));
    if(version!==nonce)return;
    playing=results.some(r=>r.status==='fulfilled');toggle.textContent=playing?'Pause':layout==='grid'?'Play all':'Play';
  }
  function render(){
    stop();players=[];master=null;
    const data=items();
    let current=data.find(x=>x.id===selected)||data[0];selected=current.id;
    picker.innerHTML=data.map(x=>option(x.id,x.title)).join('');picker.value=selected;
    q(root,'[data-lengths]').hidden=group!=='mobile';q(root,'[data-picker]').hidden=layout==='grid';
    q(root,'[data-rate]').value=rate;
    for(const [name,val] of [['group',group],['length',length],['layout',layout],['layer',layer]])press(root,name,val);
    grid.replaceChildren();focus.replaceChildren();grid.hidden=layout!=='grid';focus.hidden=layout==='grid';
    const displayed=layout==='focus'?[current]:data;
    let max=-1;
    function videoCard(c,label,container,small){
      const item=document.createElement('figure');item.className='dc-motion-card'+(small?' dc-motion-small':'');
      item.innerHTML=`<div class="dc-track-layout${layer==='tracks'?'':' dc-no-tracks'}"><div class="dc-media"><video playsinline muted aria-label="${esc(c.title)}"></video></div>${layer==='tracks'?'<div class="dc-track"></div>':''}</div>
        <figcaption><b>${esc(label)}</b><span>${esc(c.dataset)} · ${fmt(c.duration)}</span></figcaption>`;
      container.append(item);
      const v=q(item,'video');
      setVideo(v,c.video,c.poster);v.defaultPlaybackRate=v.playbackRate=rate;players.push(v);
      if(c.duration>max){master=v;max=c.duration;}
      if(layer==='tracks')mountTrajectory(q(item,'.dc-track'),v,c);
      return v;
    }
    for(const collection of displayed){
      const target=layout==='grid'?grid:focus;
      if(group==='nav'&&layout==='focus'){
        const ref=document.createElement('figure');ref.className='dc-nav-reference';
        ref.innerHTML=`<img loading="lazy" src="${mediaUrl(collection.anchor)}" alt="Input frame for ${esc(collection.title)}"><figcaption><span class="dc-label">Input frame</span><h5>${esc(collection.title)}</h5><p>${esc(collection.description)}</p></figcaption>`;
        target.append(ref);
      }
      const holder=document.createElement('div');
      holder.className=collection.members.length===2?'dc-nav-pair':'dc-rollout-unit';
      target.append(holder);
      for(const c of collection.members)videoCard(c,collection.members.length===2?(c.id.endsWith('reverse')?'Reverse':'Forward'):c.title,holder,layout==='grid'||collection.members.length===2);
      if(layout==='focus'&&collection.members.length===2){
        const replay=document.createElement('button');replay.className='dc-replay';replay.textContent='Replay both';replay.onclick=()=>{jump(0);play();};target.append(replay);
      }
    }
    duration=max;seek.max=duration;seek.value=0;q(root,'time').textContent=fmt(0)+' / '+fmt(duration);
    master.ontimeupdate=()=>{
      if(!master||!playing)return;
      const t=master.currentTime;seek.value=t;q(root,'time').textContent=fmt(t)+' / '+fmt(duration);
      for(const v of players){if(v!==master&&!v.ended&&!v.paused&&Math.abs(v.currentTime-t)>.16)v.currentTime=Math.min(t,v.duration||t);}
    };
    master.onended=()=>{stop();if(auto())setTimeout(()=>{if(auto()&&!playing){jump(0);play();}},600);};
    let detail='';
    if(group==='nav')detail=layout==='grid'?'Out-of-distribution (OOD) navigation · One scene, many ways to roam.':'Out-of-distribution (OOD) navigation';
    else if(layout==='focus')detail=current.description;
    q(root,'[data-details]').textContent=detail;
    if(auto())play();
  }
  root.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{group=b.dataset.group;selected='';render();});
  root.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>{layout=b.dataset.layout;render();});
  root.querySelectorAll('[data-length]').forEach(b=>b.onclick=()=>{length=b.dataset.length;selected='';render();});
  root.querySelectorAll('[data-layer]').forEach(b=>b.onclick=()=>{const t=Number(seek.value);const active=playing;layer=b.dataset.layer;render();if(t>0)jump(t);if(active)play();});
  picker.onchange=e=>{selected=e.target.value;render();};
  q(root,'[data-rate]').onchange=e=>{rate=Number(e.target.value);players.forEach(v=>v.defaultPlaybackRate=v.playbackRate=rate);};
  seek.oninput=e=>jump(Number(e.target.value));q(root,'[data-restart]').onclick=()=>jump(0);toggle.onclick=()=>{if(playing){userStopped=true;stop();}else{userStopped=false;play();}};
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(!visible)stop();else if(auto()&&!playing)play();},{threshold:.2}).observe(root);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  const replaySection=q(root,'.dc-studies');
  replaySection.ontoggle=()=>{
    const box=q(root,'[data-replays]');
    if(!replaySection.open){box.querySelectorAll('video').forEach(v=>v.pause());return;}
    if(box.firstElementChild)return;
    box.innerHTML=`<label class="dc-small">Spatial replay <select>${movement.replays.map((v,i)=>option(i,v.name)).join('')}</select></label><h5></h5><p data-copy></p><video muted playsinline controls></video><p data-caption></p>`;
    const select=q(box,'select');
    function choose(){const c=movement.replays[Number(select.value)];q(box,'h5').textContent=c.title;q(box,'[data-copy]').textContent=c.description;q(box,'[data-caption]').textContent=c.watch;const rv=q(box,'video');rv.loop=true;setVideo(rv,c.video,c.poster);loadVideo(rv);rv.play().catch(()=>{});}
    select.onchange=choose;choose();
  };
  render();
}

let tracksPromise;
function mountTrajectory(el,video,clip){
  // Keep the measurements off the critical path until a track reaches the screen.
  const near=new IntersectionObserver(async ([entry])=>{
    if(!entry.isIntersecting)return;
    near.disconnect();
    tracksPromise ??= import('./control-trajectories.js').then(m=>m.default);
    const data=(await tracksPromise)[clip.id];
    if(!data||!el.isConnected)return;
    const {samples,fps}=data, hands=samples[0].length===11;
    let az=.5,elv=.37,drag=null;
    const channels=hands?[0,3,6]:[0],indices=[];
    for(let k=0;k<samples.length;k+=Math.max(1,Math.floor(samples.length/120))) indices.push(k);
    if(indices.at(-1)!==samples.length-1)indices.push(samples.length-1);
    const full=channels.flatMap(o=>indices.map(i=>samples[i].slice(o,o+3)));
    const lo=[0,1,2].map(k=>Math.min(...full.map(v=>v[k]))),hi=[0,1,2].map(k=>Math.max(...full.map(v=>v[k])));
    const center=lo.map((v,k)=>(v+hi[k])/2),scale=130/Math.max(.5,...lo.map((v,k)=>hi[k]-v));
    el.innerHTML=`<small>${hands?'Gripper &amp; camera tracks':'Camera track'}</small><svg tabindex="0" role="group" aria-label="Orbit recorded motion. Drag or use arrow keys. Home resets the view." viewBox="0 0 300 180">${channels.map((_,j)=>`<polyline data-trace="${j}" fill="none" stroke="${colors[j]}" stroke-width="1.6" opacity=".72"/><circle data-tip="${j}" r="4" fill="${colors[j]}"/>`).join('')}</svg><small>Camera${hands?' · <b class="dc-left">L</b> · <b class="dc-right">R</b>':''}</small><div class="dc-track-values"></div>`;
    const svg=q(el,'svg');
    function project(row,j){
      const o=channels[j],x=row[o]-center[0],y=row[o+1]-center[1],z=row[o+2]-center[2],c=Math.cos(az),s=Math.sin(az);
      return [150+(c*x-s*z)*scale,85+(Math.cos(elv)*y-Math.sin(elv)*(s*x+c*z))*scale];
    }
    function update(){
      const index=Math.min(samples.length-1,Math.round((video.currentTime||0)*fps)),row=samples[index];
      channels.forEach((_,j)=>{const [x,y]=project(row,j),tip=q(svg,'[data-tip="'+j+'"]');tip.setAttribute('cx',x);tip.setAttribute('cy',y);});
      if(hands)q(el,'.dc-track-values').textContent='Gripper openness · L '+row[9].toFixed(2)+' / R '+row[10].toFixed(2);
    }
    function draw(){
      channels.forEach((_,j)=>{q(svg,'[data-trace="'+j+'"]').setAttribute('points',indices.map(i=>project(samples[i],j).map(v=>v.toFixed(1)).join(',')).join(' '));});
      update();
    }
    svg.onpointerdown=e=>{drag=[e.clientX,e.clientY];svg.setPointerCapture(e.pointerId);};
    svg.onpointermove=e=>{if(!drag)return;az+=(e.clientX-drag[0])*.012;elv=Math.max(-1,Math.min(1.3,elv+(e.clientY-drag[1])*.009));drag=[e.clientX,e.clientY];draw();};
    svg.onlostpointercapture=()=>{drag=null;};
    svg.onkeydown=e=>{
      const steps={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,.12],ArrowDown:[0,-.12],Home:[.5-az,.37-elv]};
      if(!steps[e.key])return;e.preventDefault();az+=steps[e.key][0];elv=Math.max(-1,Math.min(1.3,elv+steps[e.key][1]));draw();
    };
    video.addEventListener('timeupdate',update);video.addEventListener('seeked',update);draw();
  });
  near.observe(el);
}
