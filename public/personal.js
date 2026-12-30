(() => {
  'use strict';
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{
    status('Offline startup unavailable. Reopen online to retry.');
  });
  const $ = id => document.getElementById(id);
  const panel = $('personal'), body = $('personalBody'), audio = $('audioEl');
  const moods = ['Happy','Chill','Sad','Energetic','Focus','Night'];
  const status = message => { $('personalStatus').textContent = message; };
  const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2,'0')).join('');
  let view = 'Songs', active = '', playlist = '', category = 'All', importing = false;
  const key = 'mw:device-library:v1';
  const state = (() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { tracks: parsed.tracks || {}, local: parsed.local || {}, ...(parsed.mood ? { mood: parsed.mood } : {}) };
      }
    } catch {}
    return { tracks: {}, local: {} };
  })();
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      status('Browser storage is full — export a backup or remove unused copies.');
    }
  };
  const db = new Promise((resolve,reject) => {
    const request = indexedDB.open('mw-personal',1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  async function file(id, blob) {
    const path = key + ':' + id;
    const store = await db;
    return new Promise((resolve,reject) => {
      const tx = store.transaction('files',blob !== undefined ? 'readwrite' : 'readonly');
      const files = tx.objectStore('files');
      const op = blob === null ? files.delete(path) : blob ? files.put(blob,path) : files.get(path);
      tx.oncomplete = () => resolve(op.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  function change(field,value,id) {
    if (field === 'mood') {
      state.mood = value;
      window.personalDeck.applyMood(value);
    } else if (field !== 'import') state.tracks[id][field] = value;
    save();
  }

  // Read bounded ID3v2.3/4 text and cover frames. Never resolve linked artwork.
  function tags(bytes) {
    const data = new Uint8Array(bytes);
    const result = {};
    const decode = (a,b) => new TextDecoder('latin1').decode(data.subarray(a,b));
    if (decode(0,3)!=='ID3' || ![3,4].includes(data[3]) || data[5]) return result;
    const size = (i,base) => data.subarray(i,i+4).reduce((n,x)=>n*base+x,0);
    const end = Math.min(data.length,10+size(6,128),5000000);
    for (let i=10; i+10<=end;) {
      const type = decode(i,i+4);
      const length = size(i+4,data[3]===4?128:256);
      i += 10;
      if (!length || i+length>end) break;
      const frame = data.subarray(i,i+length);
      i += length;
      if (type==='TIT2' || type==='TPE1') {
        const encoding = ['latin1','utf-16','utf-16be','utf-8'][frame[0]];
        if (encoding) result[type] = new TextDecoder(encoding).decode(frame.subarray(1,512)).replace(/[\x00-\x1f]/g,'').trim().slice(0,120);
      }
      if (type==='APIC' && length<2000000) {
        const sep = frame.indexOf(0,1);
        if (sep<2) continue;
        const mime = new TextDecoder().decode(frame.subarray(1,sep));
        if (!['image/jpeg','image/png'].includes(mime)) continue;
        const step = [1,2].includes(frame[0])?2:1;
        for (let p=sep+2;p+step<length;p+=step) {
          if (!frame[p] && (step===1 || !frame[p+1])) {
            result.art = new Blob([frame.subarray(p+step)],{type:mime});
            break;
          }
        }
      }
    }
    return result;
  }

  // A short mono sample keeps analysis local. The tempo is an estimate from onset spacing.
  function features(buffer) {
    const data = buffer.getChannelData(0), rate = buffer.sampleRate;
    const hop = Math.round(rate/50), envelope = [];
    let squares = 0, crossings = 0, last = 0, peak = 0;
    const count = Math.min(data.length,rate*30);
    for (let i=0;i<count;i+=hop) {
      let sum = 0;
      for (let j=i;j<Math.min(count,i+hop);j++) {
        sum += data[j]*data[j];
        if (data[j]*data[j-1]<0) crossings++;
      }
      const rms = Math.sqrt(sum/hop);
      envelope.push(Math.max(0,rms-last));
      last = rms;
      peak = Math.max(peak,rms);
      squares += sum;
    }
    let score = 0, bpm = 0;
    for (let lag=16;lag<=50;lag++) {
      let correlation = 0;
      for (let i=lag;i<envelope.length;i++) correlation += envelope[i]*envelope[i-lag];
      if (correlation > score) { score = correlation; bpm = Math.round(3000/lag); }
    }
    const energy = Math.sqrt(squares/count);
    return {bpm:score>0.01?bpm:0, energy, loudness:20*Math.log10(energy+1e-6),
      brightness:crossings/count, dynamics:peak-energy};
  }
  function match(id) {
    const tag = state.tracks[id].tag, mood = document.body.dataset.mood;
    if (tag) return tag === mood ? 10 : -1;
    const f = state.local[id];
    if (!f) return -2;
    const drive = {Happy:.7,Chill:.3,Sad:.2,Energetic:1,Focus:.45,Night:.15}[mood] ?? .5;
    const amount = Math.min(1,f.energy*2 + f.brightness + f.dynamics*.25 + (f.loudness+60)/240);
    return -Math.abs(drive-amount) - (f.bpm ? Math.abs(f.bpm-65-drive*100)/250 : 0);
  }
  async function importFiles(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (importing || !files.length) return;
    if (!crypto.subtle) return status('Use HTTPS or localhost for private imports.');
    importing = true;
    let added = 0, skipped = 0, failed = 0;
    try {
      const decoder = new OfflineAudioContext(1,1,16000);
      for (const item of files) {
        status('Checking file ' + (added+skipped+failed+1) + ' of ' + files.length);
        try {
          if (item.size > 64000000 || !(/^audio\//.test(item.type) || /\.(mp3|ogg|flac|wav|aac|m4a|opus)$/i.test(item.name))) throw Error();
          const bytes = await item.arrayBuffer();
          const id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
          if (state.local[id] && await file(id)) { skipped++; continue; }
          const meta = tags(bytes);
          const buffer = await decoder.decodeAudioData(bytes);
          if (!(buffer.duration > 0 && buffer.duration < 86400)) throw Error();
          const title = item.name.replace(/\.[^.]+$/,'').normalize('NFC').replace(/[\\/\x00-\x1f]/g,' ').trim().slice(0,120) || 'Untitled';
          const value = {title:meta.TIT2 || title,artist:meta.TPE1,duration:buffer.duration,art:!!meta.art};
          if (meta.art) await file('art:'+id,meta.art);
          await file(id,item.slice(0,item.size,item.type));
          state.local[id] = features(buffer);
          state.tracks[id] ||= {...value,lists:[]};
          change('import',value,id);
          added++;
        } catch { failed++; }
      }
    } finally {
      importing = false;
      render();
      status(added+' added · '+skipped+' duplicates · '+failed+' skipped'+(failed?' — check permissions, audio format, 64 MB limit and storage.':''));

    }
  }
  $('localFile').onchange = $('localFolder').onchange = importFiles;
  function paintFavorite() {
    if (!active) return;
    const saved = !!state.tracks[active]?.favorite;
    $('favBtn').textContent = saved?'♥ Saved':'♡ Save';
    $('favBtn').setAttribute('aria-pressed',String(saved));
  }
  function progress() {
    if (!active || !Number.isFinite(audio.duration)) return;
    const position = audio.ended ? 0 : Math.floor(audio.currentTime);
    if (state.tracks[active]?.position !== position) change('position',position,active);
  }
  function leave() { progress(); active = ''; }
  let selection = 0, queuePlaylist = '';
  function playable() {
    const ids = ordered().filter(id=>state.local[id]);
    if (queuePlaylist && queuePlaylist.startsWith('cat:')) {
      const cat = queuePlaylist.slice(4);
      const members = ids.filter(id => cat === 'All' ? true : cat === 'Untagged' ? !state.tracks[id].tag : state.tracks[id].tag === cat);
      if (members.length) return members;
    }
    const members = ids.filter(id=>state.tracks[id].lists.includes(queuePlaylist));
    return members.length ? members : ids;
  }
  async function select(id, play=false, scope=queuePlaylist) {
    const request = ++selection;
    const blob = await file(id);
    if (request !== selection || !state.tracks[id]) return;
    if (!blob) { delete state.local[id]; save(); render(); return status('Copy missing. Import this file again.'); }
    leave();
    const track = state.tracks[id];
    window.personalDeck.load(blob,track.title,track.position,track.artist);
    active = id;
    queuePlaylist = scope;
    paintFavorite();
    if (play) {
      panel.close();
      window.personalDeck.playLoaded?.();
    }
  }
  function favorite(id=active) {
    change('favorite',!state.tracks[id].favorite,id);
    paintFavorite();
    if (panel.open) render();
  }
  window.personalLibrary = {leave,favorite,queue(list,count,close) {
    const ids = playable();
    if (!ids.length) return false;
    count.textContent = ids.length+' local';
    list.replaceChildren();
    ids.forEach((id,i)=>{
      const item = button(list,'',()=>{close();return select(id,true);});
      item.className = 'q-item'+(id===active?' active':'');
      el(item,'span',String(i+1),{className:'q-num'});
      el(item,'span',state.tracks[id].title,{className:'q-title'});
    });
    return true;
  },step(dir,shuffle,forcePlay=false) {
    const ids = playable();
    if (!ids.length) return;
    const offset = shuffle && ids.length>1 ? 1+Math.floor(Math.random()*(ids.length-1)) : dir;
    const index = ids.indexOf(active);
    select(ids[index < 0 ? 0 : (index+offset+ids.length)%ids.length],forcePlay || !audio.paused).catch(()=>status('Could not open local copy.'));
  }};
  audio.addEventListener('pause',progress);
  audio.addEventListener('ended',progress);
  addEventListener('pagehide',progress);
  setInterval(()=>{ if (!audio.paused) progress(); },15000);
  function ordered() {
    return Object.keys(state.tracks).map(id=>({id,score:match(id)}))
      .sort((a,b)=>b.score-a.score || state.tracks[a.id].title.localeCompare(state.tracks[b.id].title))
      .map(item=>item.id);
  }
  function el(parent,type,text,props={}) {
    const node = Object.assign(document.createElement(type),{textContent:text},props);
    parent.append(node);
    return node;
  }
  function button(parent,text,action) {
    return el(parent,'button',text,{type:'button',onclick:async()=>{try {await action();} catch(e){status(e.message);}}});
  }
  function options(parent,title,items,current,action) {
    const node = el(parent,'select','');
    node.setAttribute('aria-label',title);
    items.forEach(value=>el(node,'option',value||'Untagged',{value,selected:value===current}));
    node.onchange = ()=>action(node.value);
  }
  async function folder(rescan) {
    try {
      const handle = rescan ? await file('folder') : await window.showDirectoryPicker({mode:'read'});
      if (!handle || await handle.requestPermission({mode:'read'}) !== 'granted')
        return status('Allow read access or choose the folder again.');
      await file('folder',handle);
      const files = [];
      async function walk(dir) {
        for await (const child of dir.values()) {
          if (child.kind==='directory') await walk(child);
          else if (/\.(mp3|ogg|flac|wav|aac|m4a|opus)$/i.test(child.name)) files.push(await child.getFile());
        }
      }
      status('Looking for audio in the selected folder…');
      await walk(handle);
      if (!files.length) return status('No supported audio found in this folder.');
      await importFiles({target:{files}});
    } catch(err) {
      if (err.name!=='AbortError') status('Folder unavailable. Choose it again or import individual files.');
    }
  }
  const covers = new Set();
  function clearCovers() {
    covers.forEach(url=>URL.revokeObjectURL(url));
    covers.clear();
  }
  panel.addEventListener('close',clearCovers);
  const search = $('librarySearch');
  search.oninput = render;
  function render() {
    clearCovers();
    body.replaceChildren();
    panel.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));

    const actions = el(body,'div','',{className:'actions'});
    button(actions,'Import files',()=>$('localFile').click());
    if (window.showDirectoryPicker) {
      button(actions,'Choose folder',()=>folder(false));
      button(actions,'Rescan',()=>folder(true));
    } else if ('webkitdirectory' in $('localFolder')) button(actions,'Choose folder',()=>$('localFolder').click());
    options(actions,'Listening mood',moods,document.body.dataset.mood,m=>{change('mood',m);render();});
    if (Object.keys(state.tracks).length) {
      button(actions,'Export backup',()=>{
        const blob = new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),tracks:state.tracks,mood:state.mood},null,2)],{type:'application/json'});
        const a = Object.assign(document.createElement('a'),{href:URL.createObjectURL(blob),download:'moodwave-library-backup.json'});
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),1000);
        status('Backup downloaded (metadata, tags, favorites & playlists).');
      });
    }
    search.hidden = !Object.keys(state.tracks).length;
    if (search.hidden) search.value = '';
    el(body,'p',search.hidden
      ? 'Choose music you own or have permission to play. Only selected files are copied into this browser. No uploads or automatic device scans.'
      : 'Saved on this device · Ranked by mood tags and sound similarity');
    if (view==='Categories') {
      const catRow = el(body,'div','',{className:'actions mw-cat-row'});
      const allIds = Object.keys(state.tracks).filter(id=>state.local[id]);
      const countOf = (c) => allIds.filter(id => c==='All' ? true : c==='Untagged' ? !state.tracks[id].tag : state.tracks[id].tag===c).length;
      ['All',...moods,'Untagged'].forEach(c => {
        const b = button(catRow, `${c} (${countOf(c)})`, () => { category = c; render(); });
        b.setAttribute('aria-pressed', String(category === c));
      });
      const playMoodBtn = button(actions, category==='All' ? '▶ Play All' : `▶ Play ${category}`, () => {
        const pool = allIds.filter(id => category==='All' ? true : category==='Untagged' ? !state.tracks[id].tag : state.tracks[id].tag===category);
        if (!pool.length) return status(`No songs in ${category} yet. Use the mood dropdown on any song to categorize it.`);
        if (moods.includes(category)) change('mood', category);
        return select(pool[0], true, `cat:${category}`);
      });
      playMoodBtn.className = 'mw-play-cat';
    }
    if (view==='Playlists') {
      const lists = [...new Set(Object.values(state.tracks).flatMap(t=>t.lists))];
      if (!lists.includes(playlist)) playlist = lists[0];
      if (lists.length) options(body,'Playlist',lists,playlist,p=>{playlist=p;render();});
    }
    const query = search.value.trim().toLocaleLowerCase();
    const ids = ordered().filter(id=>{
      const track = state.tracks[id];
      const matchesView = view==='Songs'
        || (view==='Categories' && (category==='All' || (category==='Untagged' ? !track.tag : track.tag===category)))
        || (view==='Favorites' && track.favorite)
        || (view==='Playlists' && track.lists.includes(playlist));
      return matchesView && [track.title,track.artist].some(value=>value?.toLocaleLowerCase().includes(query));
    });
    if (!ids.length) el(body,'p',query?'No matches in this view.':view==='Categories'?`No songs tagged ${category} yet. Import files, then pick a mood from each song's dropdown.`:view==='Playlists'?'Use Playlists on a song to add it to a list.':'No songs here yet.');
    for (const id of ids) {
      const track = state.tracks[id], row = el(body,'article','');
      el(row,'strong',track.title);
      if (track.art) file('art:'+id).then(blob=>{
        if (!blob || !row.isConnected || !panel.open) return;
        const src = URL.createObjectURL(blob);
        covers.add(src);
        row.prepend(Object.assign(new Image(54,54),{src,alt:''}));
      });
      const duration = Math.floor(track.duration);
      const tagLabel = track.tag ? track.tag : (state.local[id] ? 'Auto-estimated' : 'Untagged');
      el(row,'p',[Math.floor(duration/60)+':'+String(duration%60).padStart(2,'0'),tagLabel,state.local[id]?'On this device':'Import here to listen',track.artist].filter(Boolean).join(' · '));
      if (state.local[id]) button(row,track.position?'▶ Resume':'▶ Play',()=>select(id,true,view==='Playlists'?playlist:view==='Categories'?`cat:${category}`:''));
      else button(row,'Import copy',()=>$('localFile').click());
      button(row,track.favorite?'♥ Saved':'♡ Save',()=>favorite(id));
      options(row,'Mood tag for '+track.title,['',...moods],track.tag||'',m=>{change('tag',m,id);render();});
      button(row,'Remove',async()=>{
        if (!confirm('Remove this browser copy and its saved details? The original file stays on your device.')) return;
        if (active===id) { leave(); window.personalDeck.clear(); }
        await file(id,null);
        if (track.art) await file('art:'+id,null);
        delete state.local[id];
        delete state.tracks[id];
        save(); render();
      });
      const plWrap = el(row,'div','',{className:'mw-pl-inline'});
      const existing = track.lists || [];
      existing.forEach((plName) => {
        const chip = button(plWrap, `${plName} ×`, () => {
          change('lists', existing.filter((x) => x !== plName), id);
          render();
        });
        chip.className = 'mw-pl-chip';
        chip.setAttribute('aria-label', `Remove ${track.title} from playlist ${plName}`);
      });
      const plInput = el(plWrap,'input','',{type:'text',placeholder:'Add to playlist…',maxLength:60});
      plInput.setAttribute('aria-label', `New playlist name for ${track.title}`);
      const addPl = () => {
        const name = plInput.value.trim();
        if (!name) return;
        if (name.length > 60 || /[\\/\x00-\x1f]/.test(name)) return status('Use a short playlist name without slashes.');
        if (existing.length >= 20) return status('Up to 20 playlists per song.');
        if (!existing.includes(name)) change('lists', [...existing, name], id);
        render();
      };
      plInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addPl(); } });
      const addBtn = button(plWrap, '+ Add', addPl);
      addBtn.className = 'mw-pl-add';
    }
  }
  $('openPersonal').onclick = ()=>{ render(); panel.showModal(); };
  $('closePersonal').onclick = ()=>panel.close();
  panel.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;render();});
  if (window.personalDeck.requestedMood) change('mood',window.personalDeck.requestedMood);
  else if (state.mood) window.personalDeck.applyMood(state.mood);
  window.personalLibrary.first = () => {
    const id = ordered().find(id=>state.local[id]);
    if (!id) return false;
    select(id,true).catch(()=>status('Import the file again.'));
    return true;
  };
})();
