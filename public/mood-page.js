const { mood: MOOD, accent: ACCENT } = document.body.dataset;

const starsC = document.getElementById('starsContainer');
for (let i = 0; starsC && i < 80; i++) {
  const s = document.createElement('div');
  const sz = Math.random() * 2.5 + 0.5;
  s.className = 'star';
  s.style.cssText = `width:${sz}px;height:${sz}px;top:${Math.random() * 100}%;left:${Math.random() * 100}%;--d:${(Math.random() * 3 + 1).toFixed(1)}s;opacity:.${Math.floor(Math.random() * 5 + 1)}`;
  starsC.appendChild(s);
}

let tracks=[],currentIdx=0,isPlaying=false,isLoop=false,isShuffle=false;
const audioEl=document.getElementById('audioEl'),trackList=document.getElementById('trackList'),mainPlayBtn=document.getElementById('mainPlayBtn'),heroPlayBtn=document.getElementById('heroPlayBtn'),prevBtn=document.getElementById('prevBtn'),nextBtn=document.getElementById('nextBtn'),shuffleBtn=document.getElementById('shuffleBtn'),loopBtn=document.getElementById('loopBtn'),loopAllBtn=document.getElementById('loopAllBtn'),progressFill=document.getElementById('progressFill'),progressBg=document.getElementById('progressBg'),timeElapsed=document.getElementById('timeElapsed'),timeDuration=document.getElementById('timeDuration'),volSlider=document.getElementById('volSlider'),npTitle=document.getElementById('npTitle'),npArtist=document.getElementById('npArtist'),vizCanvas=document.getElementById('vizCanvas'),ctx2d=vizCanvas.getContext('2d');
let analyser,dataArr,audioCtx;
function toggleLoop(){isLoop=!isLoop;if(loopAllBtn)loopAllBtn.classList.toggle('active',isLoop);}
function initViz(){if(audioCtx)return;audioCtx=new(window.AudioContext||window.webkitAudioContext)();analyser=audioCtx.createAnalyser();analyser.fftSize=128;dataArr=new Uint8Array(analyser.frequencyBinCount);const s=audioCtx.createMediaElementSource(audioEl);s.connect(analyser);analyser.connect(audioCtx.destination);}
function drawViz(){requestAnimationFrame(drawViz);if(!analyser){vizCanvas.width=vizCanvas.offsetWidth;vizCanvas.height=60;return}vizCanvas.width=vizCanvas.offsetWidth;vizCanvas.height=60;analyser.getByteFrequencyData(dataArr);ctx2d.clearRect(0,0,vizCanvas.width,60);const bw=vizCanvas.width/dataArr.length;for(let i=0;i<dataArr.length;i++){const h=(dataArr[i]/255)*55;ctx2d.fillStyle=ACCENT;ctx2d.globalAlpha=0.7;ctx2d.fillRect(i*bw,60-h,bw-1,h);}ctx2d.globalAlpha=1;}
drawViz();
function fmt(s){const m=Math.floor(s/60);return m+':'+(Math.floor(s%60)+'').padStart(2,'0')}
const syncDot=document.getElementById('syncDot');
let lastPayload='';
async function loadTracks(isRefresh){
  try{
    const res=await fetch('/songs?mood='+MOOD+'&t='+Date.now());
    if(!res.ok)throw new Error(res.status);
    const data=await res.json();
    if(syncDot)syncDot.className='db-sync-dot';
    const payload=JSON.stringify(data);
    if(isRefresh&&payload===lastPayload)return;
    lastPayload=payload;
    const playingId=tracks[currentIdx]?.id;
    tracks=data.filter(s=>(s.mood||'').toLowerCase()===MOOD.toLowerCase());
    currentIdx=Math.max(tracks.findIndex(s=>s.id===playingId),0);
  }catch(e){
    if(syncDot)syncDot.className='db-sync-dot error';
    if(isRefresh)return;
  }
  renderList();
  if(!isRefresh&&tracks.length)loadTrack(0);
}
function renderList(){trackList.innerHTML=tracks.map((t,i)=>`<div class="track-item${i===currentIdx?' active':''}" data-i="${i}"><div class="track-num">${String(i+1).padStart(2,'0')}</div><div class="track-info"><div class="track-name">${esc(t.title)}</div><div class="track-artist">${esc(t.artist)}</div></div><div class="track-mood-tag">${esc(t.mood)}</div><div class="track-dur" id="dur-${i}">${t.dur||'—'}</div></div>`).join('');trackList.querySelectorAll('.track-item').forEach(el=>{el.addEventListener('click',()=>{loadTrack(+el.dataset.i);play();});});}
function loadTrack(i){currentIdx=i;const t=tracks[i];if(!t)return;audioEl.src=t.audio_url;npTitle.textContent=t.title;npArtist.textContent=t.artist||'';document.title=`${t.title} — MoodWave`;progressFill.style.width='0%';timeElapsed.textContent='0:00';timeDuration.textContent='0:00';renderList();audioEl.load();audioEl.addEventListener('loadedmetadata',()=>{timeDuration.textContent=fmt(audioEl.duration);const el=document.getElementById('dur-'+i);t.dur=fmt(audioEl.duration);if(el)el.textContent=t.dur;},{once:true});}
function play(){initViz();if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume();if(!audioEl.getAttribute('src'))return;audioEl.play().catch(()=>pause());isPlaying=true;mainPlayBtn.textContent='⏸';heroPlayBtn.classList.add('playing');}
function pause(){audioEl.pause();isPlaying=false;mainPlayBtn.textContent='▶';heroPlayBtn.classList.remove('playing');}
mainPlayBtn.addEventListener('click',()=>{if(isPlaying)pause();else play();});heroPlayBtn.addEventListener('click',()=>{if(tracks.length){if(isPlaying)pause();else play();}});
prevBtn.addEventListener('click',()=>{loadTrack((currentIdx-1+tracks.length)%tracks.length);play();});nextBtn.addEventListener('click',()=>{loadTrack((currentIdx+1)%tracks.length);play();});
audioEl.addEventListener('ended',()=>{if(isLoop){audioEl.currentTime=0;play();}else if(isShuffle){loadTrack(Math.floor(Math.random()*tracks.length));play();}else if(currentIdx<tracks.length-1){loadTrack(currentIdx+1);play();}else{isPlaying=false;mainPlayBtn.textContent='▶';heroPlayBtn.classList.remove('playing');}});
audioEl.addEventListener('timeupdate',()=>{if(!audioEl.duration)return;progressFill.style.width=(audioEl.currentTime/audioEl.duration*100)+'%';timeElapsed.textContent=fmt(audioEl.currentTime);});
progressBg.addEventListener('click',e=>{if(!audioEl.duration)return;const r=progressBg.getBoundingClientRect();audioEl.currentTime=((e.clientX-r.left)/r.width)*audioEl.duration;});
volSlider.addEventListener('input',()=>{audioEl.volume=volSlider.value;});
loopBtn.addEventListener('click',()=>{audioEl.currentTime=0;play();});
if(loopAllBtn)loopAllBtn.addEventListener('click',toggleLoop);
shuffleBtn.addEventListener('click',()=>{isShuffle=!isShuffle;shuffleBtn.style.color=isShuffle?ACCENT:'';});
document.getElementById('shuffleAllBtn').addEventListener('click',()=>{isShuffle=true;shuffleBtn.style.color=ACCENT;loadTrack(Math.floor(Math.random()*tracks.length));play();});
loadTracks();
setInterval(()=>{if(!document.hidden)loadTracks(true);},15000);
