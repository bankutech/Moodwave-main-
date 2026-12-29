const { mood: MOOD, accent: ACCENT } = document.body.dataset;

const starsC = document.getElementById('starsContainer');
for (let i = 0; starsC && i < 80; i++) {
  const s = document.createElement('div');
  const sz = Math.random() * 2.5 + 0.5;
  s.className = 'star';
  s.style.cssText = `width:${sz}px;height:${sz}px;top:${Math.random() * 100}%;left:${Math.random() * 100}%;--d:${(Math.random() * 3 + 1).toFixed(1)}s;opacity:.${Math.floor(Math.random() * 5 + 1)}`;
  starsC.appendChild(s);
}

let tracks=[],currentIdx=0,isPlaying=false,isLoop=false,isShuffle=false,userInitiatedPlay=false;
const audioEl=document.getElementById('audioEl'),trackList=document.getElementById('trackList'),mainPlayBtn=document.getElementById('mainPlayBtn'),heroPlayBtn=document.getElementById('heroPlayBtn'),prevBtn=document.getElementById('prevBtn'),nextBtn=document.getElementById('nextBtn'),shuffleBtn=document.getElementById('shuffleBtn'),loopBtn=document.getElementById('loopBtn'),loopAllBtn=document.getElementById('loopAllBtn'),progressFill=document.getElementById('progressFill'),progressBg=document.getElementById('progressBg'),timeElapsed=document.getElementById('timeElapsed'),timeDuration=document.getElementById('timeDuration'),volSlider=document.getElementById('volSlider'),npTitle=document.getElementById('npTitle'),npArtist=document.getElementById('npArtist'),vizCanvas=document.getElementById('vizCanvas'),ctx2d=vizCanvas.getContext('2d');
let analyser,dataArr,audioCtx,vizRaf=0;
function notify(msg){if(window.mwPlayer?.toast)window.mwPlayer.toast(msg);}
function setPlaybackUI(state){
  isPlaying=state==='playing';
  mainPlayBtn.textContent=state==='playing'?'⏸':state==='loading'?'…':'▶';
  mainPlayBtn.setAttribute('aria-pressed',String(isPlaying));
  mainPlayBtn.setAttribute('aria-busy',String(state==='loading'));
  if(heroPlayBtn)heroPlayBtn.classList.toggle('playing',isPlaying);
}
function sizeViz(){
  if(!vizCanvas)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(vizCanvas.offsetWidth,1);
  const h=60;
  vizCanvas.width=Math.floor(w*dpr);
  vizCanvas.height=Math.floor(h*dpr);
  ctx2d.setTransform(dpr,0,0,dpr,0,0);
}
function stopViz(){
  if(vizRaf){cancelAnimationFrame(vizRaf);vizRaf=0;}
}
function drawViz(){
  if(!isPlaying||document.hidden||!analyser){vizRaf=0;return;}
  vizRaf=requestAnimationFrame(drawViz);
  const w=vizCanvas.width/Math.min(window.devicePixelRatio||1,2);
  analyser.getByteFrequencyData(dataArr);
  ctx2d.clearRect(0,0,w,60);
  const bw=w/dataArr.length;
  ctx2d.fillStyle=ACCENT;
  ctx2d.globalAlpha=0.7;
  for(let i=0;i<dataArr.length;i++){
    const h=(dataArr[i]/255)*55;
    ctx2d.fillRect(i*bw,60-h,Math.max(bw-1,1),h);
  }
  ctx2d.globalAlpha=1;
}
function startViz(){
  if(vizRaf||!isPlaying||document.hidden||!analyser)return;
  sizeViz();
  vizRaf=requestAnimationFrame(drawViz);
}
function toggleLoop(){isLoop=!isLoop;if(loopAllBtn){loopAllBtn.classList.toggle('active',isLoop);loopAllBtn.setAttribute('aria-pressed',String(isLoop));}}
function initViz(){
  if(audioCtx)return;
  const AudioCtor=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtor)return;
  try{
    audioCtx=new AudioCtor();
    analyser=audioCtx.createAnalyser();
    analyser.fftSize=128;
    dataArr=new Uint8Array(analyser.frequencyBinCount);
    const s=audioCtx.createMediaElementSource(audioEl);
    s.connect(analyser);
    analyser.connect(audioCtx.destination);
    sizeViz();
  }catch{audioCtx=null;analyser=null;}
}
if(typeof ResizeObserver==='function'&&vizCanvas){new ResizeObserver(sizeViz).observe(vizCanvas);}else{window.addEventListener('resize',sizeViz);}
sizeViz();
function fmt(s){if(!Number.isFinite(s)||s<0)return'0:00';const m=Math.floor(s/60);return m+':'+(Math.floor(s%60)+'').padStart(2,'0')}
const syncDot=document.getElementById('syncDot');
let lastPayload='';
async function loadTracks(isRefresh){
  try{
    const res=await fetch('/songs?mood='+encodeURIComponent(MOOD)+'&t='+Date.now());
    if(!res.ok)throw new Error(res.status);
    const data=await res.json();
    if(syncDot)syncDot.className='db-sync-dot';
    const payload=JSON.stringify(data);
    if(isRefresh&&payload===lastPayload)return;
    lastPayload=payload;
    const playingId=tracks[currentIdx]?.id;
    tracks=data.filter(s=>(s.mood||'').toLowerCase()===MOOD.toLowerCase());
    currentIdx=Math.max(tracks.findIndex(s=>s.id===playingId),0);
    try{sessionStorage.setItem('mw:queue',JSON.stringify(tracks.map(t=>({src:t.audio_url,title:t.title,artist:t.artist||'',mood:t.mood||''}))));}catch{}
  }catch(e){
    if(syncDot)syncDot.className='db-sync-dot error';
    if(isRefresh)return;
  }
  renderList();
  if(!isRefresh&&tracks.length)loadTrack(0);
}
function renderList(){trackList.innerHTML=tracks.map((t,i)=>`<div class="track-item${i===currentIdx?' active':''}" data-i="${i}"><div class="track-num">${String(i+1).padStart(2,'0')}</div><div class="track-info"><div class="track-name">${esc(t.title)}</div><div class="track-artist">${esc(t.artist)}</div></div><div class="track-mood-tag">${esc(t.mood)}</div><div class="track-dur" id="dur-${i}">${t.dur||'—'}</div></div>`).join('');trackList.querySelectorAll('.track-item').forEach(el=>{el.addEventListener('click',()=>{loadTrack(+el.dataset.i);play();});});}
function loadTrack(i){
  if(!tracks.length)return;
  currentIdx=((i%tracks.length)+tracks.length)%tracks.length;
  const t=tracks[currentIdx];
  if(!t)return;
  audioEl.preload='none';
  audioEl.src=t.audio_url;
  npTitle.textContent=t.title;
  npArtist.textContent=t.artist||'';
  document.title=`${t.title} — MoodWave`;
  progressFill.style.width='0%';
  timeElapsed.textContent='0:00';
  timeDuration.textContent='0:00';
  renderList();
  const idx=currentIdx;
  audioEl.addEventListener('loadedmetadata',()=>{
    if(idx!==currentIdx||!Number.isFinite(audioEl.duration))return;
    timeDuration.textContent=fmt(audioEl.duration);
    const el=document.getElementById('dur-'+idx);
    t.dur=fmt(audioEl.duration);
    if(el)el.textContent=t.dur;
  },{once:true});
}
function pickShuffleIndex(){
  if(tracks.length<=1)return 0;
  return (currentIdx+1+Math.floor(Math.random()*(tracks.length-1)))%tracks.length;
}
function play(){
  userInitiatedPlay=true;
  if(!audioEl.getAttribute('src')){if(tracks.length)loadTrack(0);else return;}
  if(audioEl.networkState===0)audioEl.load();
  initViz();
  if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
  setPlaybackUI('loading');
  const p=audioEl.play();
  if(p&&typeof p.catch==='function'){
    p.catch((err)=>{
      setPlaybackUI('paused');
      stopViz();
      if(err?.name==='NotAllowedError')notify('Tap play to start audio');
    });
  }
}
function pause(){audioEl.pause();}
audioEl.addEventListener('waiting',()=>{setPlaybackUI('loading');});
audioEl.addEventListener('playing',()=>{setPlaybackUI('playing');startViz();});
audioEl.addEventListener('pause',()=>{setPlaybackUI('paused');stopViz();});
audioEl.addEventListener('error',()=>{setPlaybackUI('paused');stopViz();if(userInitiatedPlay)notify('Could not play this audio file');});
audioEl.addEventListener('ended',()=>{
  stopViz();
  if(isLoop){audioEl.currentTime=0;play();}
  else if(isShuffle&&tracks.length){loadTrack(pickShuffleIndex());play();}
  else if(currentIdx<tracks.length-1){loadTrack(currentIdx+1);play();}
  else{setPlaybackUI('paused');}
});
audioEl.addEventListener('timeupdate',()=>{
  if(!Number.isFinite(audioEl.duration)||audioEl.duration<=0)return;
  progressFill.style.width=(audioEl.currentTime/audioEl.duration*100)+'%';
  timeElapsed.textContent=fmt(audioEl.currentTime);
});
mainPlayBtn.addEventListener('click',()=>{if(isPlaying)pause();else play();});
if(heroPlayBtn)heroPlayBtn.addEventListener('click',()=>{if(tracks.length){if(isPlaying)pause();else play();}});
prevBtn.addEventListener('click',()=>{if(!tracks.length)return;loadTrack(currentIdx-1);play();});
nextBtn.addEventListener('click',()=>{if(!tracks.length)return;loadTrack(isShuffle?pickShuffleIndex():currentIdx+1);play();});
progressBg.addEventListener('click',e=>{
  if(!Number.isFinite(audioEl.duration)||audioEl.duration<=0)return;
  const r=progressBg.getBoundingClientRect();
  if(r.width<=0)return;
  const ratio=Math.min(Math.max((e.clientX-r.left)/r.width,0),1);
  audioEl.currentTime=ratio*audioEl.duration;
});
volSlider.addEventListener('input',()=>{
  const val=Number(volSlider.value);
  if(Number.isFinite(val)){audioEl.volume=Math.min(Math.max(val,0),1);audioEl.muted=audioEl.volume===0;}
});
loopBtn.addEventListener('click',()=>{audioEl.currentTime=0;play();});
if(loopAllBtn)loopAllBtn.addEventListener('click',toggleLoop);
shuffleBtn.addEventListener('click',()=>{isShuffle=!isShuffle;shuffleBtn.style.color=isShuffle?ACCENT:'';shuffleBtn.setAttribute('aria-pressed',String(isShuffle));});
document.getElementById('shuffleAllBtn').addEventListener('click',()=>{if(!tracks.length)return;isShuffle=true;shuffleBtn.style.color=ACCENT;shuffleBtn.setAttribute('aria-pressed','true');loadTrack(pickShuffleIndex());play();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopViz();else if(isPlaying)startViz();});
window.addEventListener('pagehide',()=>{stopViz();if(audioCtx&&audioCtx.state==='running')audioCtx.suspend().catch(()=>{});});
loadTracks();
setInterval(()=>{if(!document.hidden)loadTracks(true);},15000);
