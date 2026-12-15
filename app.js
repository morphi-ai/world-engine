import { inlineVideo } from './inline-video.js';
import { chapters, contentsLinks } from './data.js';
import { setVideo, loadVideo } from './media.js?v=inline-playback';
import { mountCover } from './cover.js?v=merge-1';
import { mountControl } from './chapters/control.js?v=merge-1';
import { mountContinuity } from './chapters/continuity.js?v=merge-1';
import { mountRobots } from './chapters/robots.js?v=drawer-omp-20261214';

const $ = s => document.querySelector(s);
mountCover();
mountControl();
mountContinuity();
mountRobots();

const root = document.documentElement, mast = $('#mast'), rail = $('.rail');
const sectionMenu = $('#nav-sheet'), compact = $('#nav-toggle'), knob = $('.rail-knob');
const link = ({id,label},i) => `<a href="#${id}"><small>${String(i+1).padStart(2,'0')}</small>${label}</a>`;
for (const nav of [$('.main-nav'),sectionMenu,$('#rail-menu')]) nav.insertAdjacentHTML('beforeend',chapters.map(link).join(''));
$('.contents-grid').innerHTML=chapters.map(({id,label},i)=>{
  const sublinks=contentsLinks[id].map(([target,name])=>`<a href="#${target}">${name}</a>`).join('');
  return `<div class="contents-entry"><a class="contents-main" href="#${id}"><small>${String(i+1).padStart(2,'0')}</small><span>${label}</span><b aria-hidden="true">→</b></a><div class="contents-sub">${sublinks}</div></div>`;
}).join('');
const research = chapters.map(({id})=>document.getElementById(id));
const sectionLabels = {
  take:'Overview film', 'practice-overview':'Robot learning', overview:'Capabilities',
  'method-training':'Training mix', 'visual-control':'Visual control',
  'method-reference-video':'Reference video', 'control-demo':'Compare the same action',
  'embodiment-showcase':'Embodiments', 'mobile-showcase':'Mobile manipulation',
  'memory-demo':'Viewpoint memory', 'real-time':'VR teleoperation',
  'long-horizon':'Long-horizon generation','omp-introduction':'OMP Harness',
  'method-hardware':'Real-robot trials','policy-curves':'Policy evaluation',
  'method-next-chunk':'Core principles'
};
const markers = Object.entries(sectionLabels).map(([id,label])=>({el:document.getElementById(id),label})).filter(m=>m.el);
const navLinks=[...document.querySelectorAll('.main-nav a,#rail-menu a,#nav-sheet a')];
let previous,scrollFrame=0;
function readPosition() {
  scrollFrame=0;
  const offset=124, distance=root.scrollHeight-window.innerHeight;
  root.style.setProperty('--progress',Math.max(0,Math.min(1,scrollY/Math.max(1,distance))));
  mast.classList.toggle('on-cover',$('#top').getBoundingClientRect().top>55);
  const chapter=research.filter(el=>el.getBoundingClientRect().top<=offset).at(-1) || research[0];
  if(previous!==chapter) {
    previous=chapter;
    navLinks.forEach(a=>{if(a.hash==='#'+chapter.id)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
  }
  if(window.innerWidth<=1100){
    let sub=chapters.find(c=>c.id===chapter.id).label, latest=-Infinity;
    for(const {el,label} of markers) {
      if(!chapter.contains(el))continue;
      const y=el.getBoundingClientRect().top;
      if(y<=offset && y>=latest){sub=label;latest=y}
    }
    const text=$('#cite').getBoundingClientRect().top<offset?'Cite':sub;
    compact.firstElementChild.textContent=text;compact.setAttribute('aria-label','Sections · '+text);compact.title=text;
  }
}
function queuePosition(){if(!scrollFrame)scrollFrame=requestAnimationFrame(readPosition)}
window.addEventListener('scroll',queuePosition,{passive:true});window.addEventListener('resize',queuePosition);
new ResizeObserver(queuePosition).observe(document.body);readPosition();
function closeMenu(){sectionMenu.hidden=true;compact.setAttribute('aria-expanded','false')}
compact.onclick=()=>{sectionMenu.hidden=!sectionMenu.hidden;compact.setAttribute('aria-expanded',String(!sectionMenu.hidden))};
sectionMenu.onclick=closeMenu;
function openRail(open){rail.classList.toggle('open',open);$('#rail-menu').inert=!open;knob.setAttribute('aria-expanded',String(open))}
let pinned=false;
rail.addEventListener('pointerenter',()=>openRail(true));
rail.addEventListener('pointerleave',()=>{if(!pinned && !rail.contains(document.activeElement))openRail(false)});
knob.onclick=()=>{pinned=!pinned;openRail(pinned)};
rail.addEventListener('focusout',e=>{if(!rail.contains(e.relatedTarget)){pinned=false;openRail(false)}});
$('#rail-menu').addEventListener('click',()=>{pinned=false;openRail(false)});
document.addEventListener('pointerdown',e=>{if(!mast.contains(e.target))closeMenu();if(!rail.contains(e.target)){pinned=false;openRail(false)}});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(!sectionMenu.hidden){closeMenu();compact.focus()}
  if(rail.classList.contains('open')){pinned=false;openRail(false);knob.focus()}
});
const theme=$('#theme-toggle');
function switchTheme(value){root.dataset.theme=value;theme.setAttribute('aria-pressed',String(value==='dark'));theme.title=value==='dark'?'Switch to light theme':'Switch to dark theme'}
try{switchTheme(localStorage.getItem('moraworld-reading-theme')==='dark'?'dark':'light')}catch{switchTheme('light')}
theme.onclick=()=>{switchTheme(root.dataset.theme==='dark'?'light':'dark');try{localStorage.setItem('moraworld-reading-theme',root.dataset.theme)}catch{}};
const film=$('#overview-film');
setVideo(film,'assets-v22/MoraWorld-overview-20261201-074227.mp4','assets-v22/MoraWorld-overview-v3.jpg');
inlineVideo(film, loadVideo);
$('#sound').onclick=()=>{film.muted=!film.muted};
{
  const play=$('#film-play'),seek=$('#film-seek'),clock=$('#film-time');
  const fmt=t=>{t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
  const paint=()=>{const d=film.duration||0;seek.max=String(d||1);if(!seeking)seek.value=String(film.currentTime||0);clock.textContent=fmt(film.currentTime)+' / '+fmt(d);seek.style.setProperty('--p',(d?film.currentTime/d*100:0)+'%')};
  const label=()=>{const a=film.paused?'Play':'Pause';play.textContent='[ '+a.toUpperCase()+' ]';play.setAttribute('aria-label',a+' overview video')};
  let seeking=false;
  play.onclick=()=>{loadVideo(film);film.click()};
  let resume=false;
  const begin=()=>{if(seeking)return;seeking=true;resume=!film.paused;if(resume)film.pause()};
  const end=()=>{if(!seeking)return;seeking=false;if(resume)film.play().catch(()=>{});resume=false};
  const go=()=>{loadVideo(film);const t=Number(seek.value);if(film.readyState>=1){if(film.fastSeek)film.fastSeek(t);else film.currentTime=t}clock.textContent=fmt(t)+' / '+fmt(film.duration)};
  seek.addEventListener('pointerdown',begin);
  seek.addEventListener('input',()=>{begin();go()});
  seek.addEventListener('change',()=>{go();end()});
  seek.addEventListener('pointerup',end);seek.addEventListener('pointercancel',end);
  for(const e of ['timeupdate','loadedmetadata','seeked'])film.addEventListener(e,paint);
  film.addEventListener('play',label);film.addEventListener('pause',label);label();
}
film.addEventListener('volumechange',()=>{const action=film.muted?'Unmute':'Mute';$('#sound').textContent='[ '+action.toUpperCase()+' ]';$('#sound').setAttribute('aria-label',action+' overview video')});
$('#full').onclick=()=>{if(document.fullscreenElement){document.exitFullscreen()?.catch(()=>{})}else if($('#take').requestFullscreen){$('#take').requestFullscreen().catch(()=>{})}else if(film.webkitEnterFullscreen){film.webkitEnterFullscreen()}};
$('#copy').onclick=async()=>{
  const original=$('#cite code').textContent;
  let copied=false;
  try{await navigator.clipboard.writeText(original);copied=true}catch{
    const field=document.createElement('textarea');field.value=original;field.style.position='fixed';field.style.opacity='0';
    document.body.append(field);field.select();copied=document.execCommand('copy');field.remove();$('#copy').focus();
  }
  $('#copy-status').textContent=copied?'Copied':'Select the citation to copy it.';
};
const entryHash=location.hash;
let userMoved=false;
for (const type of ['wheel','touchstart','pointerdown','keydown']) window.addEventListener(type,()=>{userMoved=true},{once:true,passive:true});
if(entryHash) {
  function alignEntry(){
    if(userMoved || location.hash!==entryHash)return;
    const anchor=document.getElementById(decodeURIComponent(entryHash.slice(1)));
    anchor?.scrollIntoView({behavior:'instant'});queuePosition();
  }
  requestAnimationFrame(alignEntry);
  document.fonts.ready.then(alignEntry);
  window.addEventListener('load',()=>requestAnimationFrame(alignEntry),{once:true});
}
window.addEventListener('hashchange',queuePosition);

// Left "Sections" table of contents: highlights the chapter in view and opens its sub-sections.
{
  const toc=document.createElement('nav');
  toc.className='toc';toc.setAttribute('aria-label','Sections');
  const groups=[...chapters.map(c=>({id:c.id,label:c.label,subs:(contentsLinks[c.id]||[]).filter(([id])=>id!=='cite')})),{id:'cite',label:'Cite',subs:[]}];
  toc.innerHTML='<p class="toc-title">Sections</p><ol>'+groups.map(g=>'<li data-toc="'+g.id+'"><a href="#'+g.id+'">'+g.label+'</a>'+(g.subs.length?'<ol>'+g.subs.map(([id,l])=>'<li><a href="#'+id+'" data-toc-sub="'+id+'">'+l+'</a></li>').join('')+'</ol>':'')+'</li>').join('')+'</ol>';
  document.body.append(toc);
  const marks=groups.map(g=>({g,el:document.getElementById(g.id),subs:g.subs.map(([id])=>document.getElementById(id))}));
  const cover=document.getElementById('cover');
  let frame=0;
  function spy(){
    frame=0;
    const line=innerHeight*.35;
    toc.classList.toggle('toc-on',!cover||cover.getBoundingClientRect().bottom<innerHeight*.5);
    let cur=marks[0];
    for(const m of marks) if(m.el&&m.el.getBoundingClientRect().top<=line) cur=m;
    let sub=null;
    cur.subs.forEach(s=>{if(s&&s.getBoundingClientRect().top<=line)sub=s.id});
    for(const li of toc.querySelectorAll('[data-toc]')){const on=li.dataset.toc===cur.g.id;li.classList.toggle('active',on);li.querySelector('a').toggleAttribute('aria-current',on);}
    for(const a of toc.querySelectorAll('[data-toc-sub]'))a.classList.toggle('active',a.dataset.tocSub===sub);
  }
  addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(spy)},{passive:true});
  addEventListener('resize',spy);
  setTimeout(spy,300);
}
