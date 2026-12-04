/* JX core: interface, modules, voice, audio and gesture actions. */
const $=s=>document.querySelector(s), video=$('#cam');
const store={get(k,v){try{const x=localStorage.getItem('jx.'+k);return x===null?v:JSON.parse(x)}catch{return v}},set(k,v){try{localStorage.setItem('jx.'+k,JSON.stringify(v))}catch{}}};
const cfg=Object.assign({sfx:true,tts:true,saver:false,wake:false,swap:false,conf:.75,land:true,two:true,hold:1,camop:.75,ai:'',city:null},store.get('cfg',{}));
const save=()=>{store.set('cfg',cfg);document.documentElement.style.setProperty('--camop',cfg.camop)};
if(cfg.land===undefined)cfg.land=true;
Vision.state.numHands=cfg.two?2:1;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const kv=(k,v)=>`<div class="kv"><span>${esc(k)}</span><b>${esc(v??'UNSUPPORTED')}</b></div>`;
const history=[];
function log(who,text){history.push([who,text]);if(history.length>40)history.shift();const e=document.createElement('div');e.className=who==='JX'?'jx':'';e.textContent=who+': '+text;$('#log').append(e);while($('#log').children.length>3)$('#log').firstChild.remove();}
let toastT;function toast(m,ms=2600){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),ms);}

/* ---------- audio ---------- */
let ac;
function audio(){ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();return ac;}
function tone(f,dur=.12,type='sine',vol=.08,to=f,delay=0,dest){const a=audio(),o=a.createOscillator(),g=a.createGain(),t=a.currentTime+delay;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+dur);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(dest||a.destination);o.start(t);o.stop(t+dur+.05);}
function sfx(n){if(!cfg.sfx)return;try{({click:()=>tone(1100,.08,'square',.04,1800),open:()=>tone(300,.3,'sawtooth',.04,900),close:()=>tone(900,.25,'sawtooth',.04,200),
 summon:()=>[220,330,440,660,880].forEach((f,i)=>tone(f,.5,'sine',.06,f*1.5,i*.09)),ok:()=>{tone(660,.15,'sine',.1);tone(990,.3,'sine',.1,990,.12)},boot:()=>tone(80,2.8,'sawtooth',.05,640),tick:()=>tone(1500,.04,'square',.02)})[n]?.();}catch{}}

/* ---------- speech ---------- */
let speaking=false, rec=null, micOn=false, micState='OFF';
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function say(text){
  log('JX',text);Robot.nod();
  const done=()=>{speaking=false;Robot.speak(false);if(micOn)setTimeout(listen,350);};
  if(!cfg.tts||!window.speechSynthesis){speaking=true;Robot.speak(true);clearTimeout(say.t);say.t=setTimeout(done,Math.min(5000,text.length*55));return;}
  speechSynthesis.cancel();try{rec?.abort()}catch{}
  const u=new SpeechSynthesisUtterance(text.replace(/\bJX\b/g,'J X'));u.lang='en-US';u.pitch=.8;u.rate=1.02;
  speaking=true;Robot.speak(true);
  const guard=setTimeout(done,2500+text.length*110);
  u.onend=u.onerror=()=>{if(say.u!==u)return;clearTimeout(guard);done();};
  clearTimeout(say.guard);say.guard=guard;say.u=u;speechSynthesis.speak(u);
}
function listen(){if(!micOn||speaking||!rec)return;try{rec.start()}catch{}}
function setMic(v){
  if(v&&!SR){toast('Speech recognition is not supported in this browser. Type commands in the Voice module.',4500);openModule('voice');return;}
  micOn=v;$('#micBtn').classList.toggle('live',v);micState=v?'LISTENING':'OFF';
  if(v){
    if(!rec){rec=new SR();rec.lang='en-US';rec.continuous=true;rec.interimResults=false;
      rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal&&!speaking)command(e.results[i][0].transcript,true);};
      rec.onerror=e=>{if(['not-allowed','service-not-allowed','audio-capture'].includes(e.error)){setMic(false);micState='BLOCKED';toast('Microphone blocked. Allow it in Chrome site settings.',4500);}else if(e.error==='network')toast('Voice service needs an internet connection.');};
      rec.onstart=()=>{rec.at=Date.now()};
      rec.onend=()=>{rec.fails=Date.now()-(rec.at||0)<1500?Math.min(6,(rec.fails||0)+1):0;if(micOn&&!speaking){clearTimeout(rec.t);rec.t=setTimeout(listen,400*2**rec.fails);}};}
    listen();
  }else try{rec?.abort()}catch{}
}

/* ---------- commands ---------- */
const WAKE=/\b(jx|j\.?\s?x\.?|jay ?ex|jay ?x|jex|jax)\b[,.!]?/i;
function command(raw,voice=false){
  const has=WAKE.test(raw); if(voice&&cfg.wake&&!has)return;
  const q=raw.toLowerCase().replace(WAKE,'').replace(/[?!.,]/g,'').trim();
  log('USER',raw.trim());
  // Without the wake word, background talk must not trigger replies or paid AI calls.
  const ambient=voice&&!has;
  const m=(re)=>re.test(q);
  if(m(/(stop|end) listening|mute( the)? (mic|microphone)|(microphone|mic) off/)){setMic(false);return say('Voice input offline.');}
  if(m(/voice assistant/)){openModule('voice');return say('Opening voice assistant.');}
  if(m(/full ?screen/)){say('Tap the full screen button. The browser requires a touch.');return;}
  if(!q||m(/online|are you there|^hello|^hi\b/))return say('All systems operational. JX is ready.');
  if(m(/(deactivate|dismiss|hide|close).*(hologram|assistant|robot)|^deactivate/)){dismiss();return say('Hologram deactivated.');}
  if(m(/summon|show.*(assistant|robot|hologram)|^activate$|wake up/)){summon();return say('Assistant online. At your command.');}
  if(m(/(deactivate|stop|close|turn off).*camera|camera off/)){camera(false);return say('Camera offline.');}
  if(m(/(activate|start|open|turn on).*camera|camera on/)){openModule('camera');camera(true);return say('Activating optical sensors.');}
  if(m(/status|diagnostic/)){openModule('diag');return say('Displaying system diagnostics. Camera '+(Vision.state.on?'online':'offline')+'. Network '+(navigator.onLine?'connected':'disconnected')+'.');}
  if(m(/dashboard|home/)){openModule('dash');return say('Opening the main dashboard.');}
  if(m(/weather|temperature/)){openModule('weather');say('Retrieving atmospheric data.');return;}
  if(m(/^(calculate|what is|what's) [-\d(]/)){const ex=q.replace(/^(calculate|what is|what's) /,'').replace(/plus/g,'+').replace(/minus/g,'-').replace(/times|multiplied by| x /g,'*').replace(/divided by|over/g,'/');try{const r=calculate(ex);openModule('calc');return say('The result is '+r+'.');}catch{}}
  if(m(/calculator/)){openModule('calc');return say('Calculator ready.');}
  if(m(/\b(stop|pause)\b( the)?( music| song| audio)?$/)){Music.pause();return say('Audio paused.');}
  if(m(/next (track|song)/)){Music.next();return say('Next track.');}
  if(m(/\bplay\b|\bmusic\b/)){openModule('music');if(m(/\bplay\b/))Music.play();return say('Audio system engaged.');}
  if(m(/\b(time|clock|date)\b/)){openModule('clock');return say('It is '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+'.');}
  const map={settings:'settings',tracking:'hand',voice:'voice',device:'device',camera:'camera'};
  for(const k in map)if(m(new RegExp(k))){openModule(map[k]);return say('Opening '+k+' module.');}
  if(m(/control|menu/)){menu(true);return say('Control center open.');}
  if(m(/\bnext\b/)){step(1);return;} if(m(/\b(previous|back)\b/)){step(-1);return;}
  if(m(/close|exit/)){closeAll();return say('Returning to main interface.');}
  if(ambient){log('JX','(ignored: say "JX" first for open questions)');return;}
  if(cfg.ai)return askAI(raw.replace(WAKE,'').trim());
  say('That command is not in my local library. Connect an AI endpoint in Settings for open conversation.');
}
async function askAI(text){
  log('JX','Processing...');
  try{const r=await fetch(cfg.ai,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text}),signal:AbortSignal.timeout(20000)});
    const j=await r.json();if(!r.ok||!j.reply)throw 0;openModule('voice');say(j.reply);}
  catch{say('The AI endpoint did not respond. Please check the address in Settings.');}
}

/* ---------- calculator ---------- */
function calculate(src){
  const s=src.replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/\s/g,'');let i=0;
  const expr=()=>{let v=term();while(s[i]==='+'||s[i]==='-')v=s[i++]==='+'?v+term():v-term();return v;};
  const term=()=>{let v=unary();while(s[i]==='*'||s[i]==='/')v=s[i++]==='*'?v*unary():v/unary();return v;};
  const unary=()=>s[i]==='-'?(i++,-unary()):s[i]==='+'?(i++,unary()):post();
  const post=()=>{let v=atom();while(s[i]==='%'){i++;v/=100;}return v;};
  const atom=()=>{if(s[i]==='('){i++;const v=expr();if(s[i++]!==')')throw Error();return v;}const m=/^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));if(!m)throw Error();i+=m[0].length;return +m[0];};
  const v=expr();if(i!==s.length||!isFinite(v))throw Error();return +v.toPrecision(12);
}

/* ---------- music: generated synth tracks + local files ---------- */
const Music=(()=>{
  const synth=[['ARC REACTOR',[110,165,220,330,247,165],420,'sine'],['NIGHT PROTOCOL',[98,147,196,233,294,233],300,'triangle'],['HYPERDRIVE',[131,196,262,196,311,392,262,196],170,'square']];
  let files=[],i=0,on=false,timer,n=0,gain,el=new Audio(),vol=.5;
  const list=()=>[...synth.map(s=>s[0]),...files.map(f=>f.name)];
  function stop(){clearInterval(timer);el.pause();on=false;}
  function play(){stop();on=true;el.volume=vol;
    if(i<synth.length){const [,notes,ms,type]=synth[i],a=audio();gain=gain||a.createGain();gain.connect(a.destination);gain.gain.value=vol;
      timer=setInterval(()=>{const f=notes[n++%notes.length];tone(f,ms/450,type,type==='square'?.05:.16,f,0,gain);if(n%4===1)tone(f/2,ms/200,'sine',.18,f/2,0,gain);},ms);}
    else{const url=files[i-synth.length].url;if(el.dataset.u!==url){el.src=url;el.dataset.u=url;}el.play().catch(()=>{on=false;toast('Cannot play this file.')});}
    refresh();}
  el.onended=()=>api.next();
  const api={play,pause(){stop();refresh()},toggle(){on?api.pause():play()},next(d=1){const L=list().length;i=(i+d+L)%L;on?play():refresh()},
    add(fl){const first=list().length;for(const f of fl)files.push({name:f.name,url:URL.createObjectURL(f)});if(fl.length){i=first;play();}},
    volume(v){vol=v;el.volume=v;if(gain)gain.gain.value=v},get info(){return{name:list()[i],on,vol}}};
  function refresh(){if(current==='music')render();}
  return api;
})();

/* ---------- camera ---------- */
async function camera(v){
  if(!v){Vision.stop(video);filter.reset();$('#camBtn').classList.remove('live');hideCursor();clearHands();render();return;}
  try{await Vision.start(video);if(!Vision.state.on)return;$('#camBtn').classList.add('live');render();loadTracking();}
  catch(e){const m=e.name==='NotAllowedError'?'Camera permission denied. Allow it in Chrome site settings.':e.name==='NotReadableError'?'Camera is in use by another app.':'Camera error: '+e.message;toast(m,6000);log('JX',m);}
  render();
}
function loadTracking(){
  if(Vision.state.model==='ready')return;toast('Loading hand-tracking model (internet needed the first time)...',5000);
  Vision.loadModel().then(()=>toast('Hand tracking online. Show your palm.')).catch(()=>{const m='Hand-tracking model failed to load. Check internet, then restart the camera.';toast(m,6000);log('JX',m);});
}
async function flip(){if(!Vision.state.on)return camera(true);try{await Vision.flip(video);toast(video.classList.contains('mirror')?'Front camera':'Rear camera');}catch{toast('Camera switching is not available on this device.')}render();}

/* ---------- weather (Open-Meteo, no API key) ---------- */
let wx={msg:'Choose a location.'},wxBusy=false;
const WC={0:'Clear',1:'Mostly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Rime fog',51:'Light drizzle',53:'Drizzle',55:'Heavy drizzle',61:'Light rain',63:'Rain',65:'Heavy rain',71:'Light snow',73:'Snow',75:'Heavy snow',80:'Rain showers',81:'Rain showers',82:'Violent showers',95:'Thunderstorm',96:'Thunderstorm, hail',99:'Thunderstorm, hail'};
async function weather(place){
  cfg.city=place;save();wxBusy=true;wx={msg:'Retrieving...'};render();
  try{const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`,{signal:AbortSignal.timeout(12000)});
    if(!r.ok)throw 0;wx={data:await r.json(),name:place.name,at:Date.now()};}
  catch{wx={msg:'Weather unavailable. Check your connection.'};}
  wxBusy=false;render();
}
async function searchCity(n){if(!n.trim())return;try{const j=await(await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name='+encodeURIComponent(n))).json(),c=j.results?.[0];if(!c)return toast('City not found.');weather({lat:c.latitude,lon:c.longitude,name:c.name+', '+(c.country||'')});}catch{toast('Search failed. Check your connection.')}}
function locate(){if(!navigator.geolocation)return toast('Location unsupported. Search a city.');navigator.geolocation.getCurrentPosition(p=>weather({lat:p.coords.latitude.toFixed(3),lon:p.coords.longitude.toFixed(3),name:'Current location'}),()=>toast('Location denied. Search a city instead.'),{timeout:10000});}

/* ---------- device data (real values only) ---------- */
let battery=null,storage=null,fpsUI=0;const fpsHist=[];
navigator.getBattery?.().then(b=>battery=b).catch(()=>{});
navigator.storage?.estimate?.().then(s=>storage=s).catch(()=>{});
const MB=n=>(n/1048576).toFixed(0)+' MB';
const net=()=>{const c=navigator.connection;return navigator.onLine?'ONLINE'+(c?.effectiveType?' · '+c.effectiveType.toUpperCase()+' est.':''):'OFFLINE'};
const hands=()=>Vision.state.hands.length?Vision.state.hands.map(h=>h.side).join(' + '):'None';

/* ---------- modules ---------- */
let calcText='',lastGesture='NO HAND',current=null;
const row=(...b)=>`<div class="row">${b.map(([a,l,sel])=>`<button data-a="${a}" class="${sel?'sel':''}">${l}</button>`).join('')}</div>`;
const M={
 dash:['MAIN DASHBOARD','⬢',()=>`<div class="huge">${new Date().toLocaleTimeString()}</div>`,()=>kv('Camera',Vision.state.on?'ONLINE':'OFF')+kv('Microphone',micState)+kv('Hands detected',hands())+kv('Network',net())+kv('Assistant',Robot.active?'SUMMONED':'STANDBY'),()=>row(['summon','SUMMON'],['go:weather','WEATHER'],['go:diag','DIAGNOSTICS'])],
 camera:['CAMERA CONTROL','◉',()=>row(['cam',Vision.state.on?'CAMERA OFF':'CAMERA ON'],['flip','FRONT / REAR'])+`<div class="note">Preview opacity</div><input type="range" min="0.1" max="1" step="0.05" value="${cfg.camop}" data-s="camop">`,()=>{const s=video.srcObject?.getVideoTracks()[0]?.getSettings();return kv('Status',Vision.state.on?'ONLINE':'OFF')+kv('Lens',s?(video.classList.contains('mirror')?'Front / default':'Rear'):'—')+kv('Resolution',s?s.width+' × '+s.height:'—')+kv('Tracking model',Vision.state.model)}],
 hand:['HAND TRACKING','✋',null,()=>kv('Current gesture',lastGesture)+kv('Hands',hands())+Vision.state.hands.map(h=>{const f=Gestures.classify(h.lm,false,aspect()).fingers;return kv(h.side+' fingers up',['Thumb','Index','Middle','Ring','Pinky'].filter((_,i)=>f[i]).join(', ')||'None')+kv(h.side+' handedness score',Math.round(h.score*100)+'%')}).join('')+kv('Inference',Vision.state.ms?Vision.state.ms.toFixed(0)+' ms · '+Vision.state.fps+' fps · '+Vision.state.delegate:'idle'),()=>'<div class="note">✋ Hold open palm: summon<br>✊ Hold fist: dismiss and go home<br>☝ Index: cursor<br>🤏 Pinch and release: select. Pinch and drag: scroll or move sliders<br>✌ Two fingers: control center<br>👍 Thumbs up: confirm<br>⇆ Quick open-hand swipe: previous / next module</div>'],
 voice:['VOICE ASSISTANT','🎙',()=>row(['mic',micOn?'STOP LISTENING':'START LISTENING'])+'<input id="cmd" placeholder="Or type a command..." enterkeyhint="send">'+row(['send','SEND'],['cmd:show system status','STATUS'],['cmd:are you online','ONLINE?']),()=>kv('Recognition',SR?micState:null)+kv('Speech output',window.speechSynthesis?'AVAILABLE':null)+kv('AI conversation',cfg.ai?'ENDPOINT SET':'LOCAL COMMANDS ONLY')+history.slice(-8).map(([w,t])=>`<div class="note"><b>${esc(w)}:</b> ${esc(t)}</div>`).join('')],
 diag:['SYSTEM DIAGNOSTICS','⚙',null,()=>kv('Interface frame rate',fpsUI+' fps')+kv('Hand inference',Vision.state.ms?Vision.state.ms.toFixed(0)+' ms':'idle')+kv('Camera',Vision.state.on?'CONNECTED':'DISCONNECTED')+kv('Microphone',micState)+kv('Network',net())+kv('JS heap used',performance.memory?MB(performance.memory.usedJSHeapSize):null)+kv('Device RAM (browser approx.)',navigator.deviceMemory?'~'+navigator.deviceMemory+' GB':null)+kv('Free RAM',null)+kv('CPU temperature',null)+kv('Battery',battery?Math.round(battery.level*100)+'%'+(battery.charging?' charging':''):null)+kv('Site storage used',storage?MB(storage.usage):null)+'<canvas class="graph" id="graph" width="300" height="70"></canvas>'],
 clock:['DIGITAL CLOCK','◷',null,()=>{const d=new Date();return `<div class="huge">${d.toLocaleTimeString([],{hour12:false})}</div><div class="note" style="text-align:center">${d.toDateString()}</div>`+kv('Time zone',Intl.DateTimeFormat().resolvedOptions().timeZone)+kv('UTC',d.toISOString().slice(11,19))+kv('Session uptime',new Date(performance.now()).toISOString().slice(11,19))}],
 weather:['WEATHER','☁',()=>{if(!wxBusy&&cfg.city&&(!M.tried||(wx.at&&Date.now()-wx.at>9e5))){M.tried=1;wx.at=0;setTimeout(()=>weather(cfg.city))}let h='<input id="city" placeholder="City name" enterkeyhint="search">'+row(['search','SEARCH'],['locate','MY LOCATION'],['manila','MANILA'],['davao','DAVAO']);if(!wx.data)return h+`<div class="note">${esc(wx.msg)}</div>`;const c=wx.data.current,d=wx.data.daily;return h+`<div class="huge">${Math.round(c.temperature_2m)}°C</div><div class="note" style="text-align:center">${esc(wx.name)} · ${WC[c.weather_code]||'Code '+c.weather_code}</div>`+kv('Feels like',c.apparent_temperature+'°C')+kv('Humidity',c.relative_humidity_2m+'%')+kv('Wind',c.wind_speed_10m+' km/h')+d.time.map((t,i)=>kv(t,Math.round(d.temperature_2m_min[i])+'–'+Math.round(d.temperature_2m_max[i])+'°C · rain '+(d.precipitation_probability_max[i]??'?')+'%')).join('')+'<div class="note">Source: Open-Meteo</div>'}],
 calc:['CALCULATOR','∑',()=>`<div id="calc"><div id="disp">${esc(calcText||'0')}</div>${['C','(',')','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','%','⌫'].map(k=>`<button data-a="k:${k}">${k}</button>`).join('')}<button data-a="k:=" style="grid-column:1/-1">=</button></div>`],
 music:['MUSIC CONTROL','♫',()=>{const i=Music.info;return `<div class="huge">${i.on?'▮▮▮':'♫'}</div><div class="note" style="text-align:center">${esc(i.name)}</div>`+row(['mprev','⏮'],['mtoggle',i.on?'PAUSE':'PLAY'],['mnext','⏭'])+`<div class="note">Volume</div><input type="range" min="0" max="1" step="0.05" value="${i.vol}" data-s="vol"><div class="note">Add songs from your phone. JX cannot control other music apps from the browser.</div><input type="file" accept="audio/*" multiple data-s="files">`}],
 device:['DEVICE INFORMATION','▣',null,()=>kv('Browser',navigator.userAgentData?.brands?.filter(b=>!/Not/.test(b.brand)).map(b=>b.brand+' '+b.version).join(', ')||navigator.userAgent)+kv('Platform',navigator.userAgentData?.platform||navigator.platform)+kv('Screen',screen.width+' × '+screen.height+' @'+devicePixelRatio.toFixed(2)+'x')+kv('Viewport',innerWidth+' × '+innerHeight)+kv('Orientation',innerWidth>innerHeight?'Landscape':'Portrait')+kv('Logical CPU cores',navigator.hardwareConcurrency)+kv('Touch points',navigator.maxTouchPoints)+kv('Language',navigator.language)+kv('Secure context',isSecureContext?'YES':'NO')+kv('Downlink estimate',navigator.connection?.downlink?navigator.connection.downlink+' Mb/s':null)],
 settings:['SETTINGS','☰',()=>[['land','Lock landscape'],['two','Track two hands (off = faster)'],['sfx','Sound effects'],['tts','Spoken replies'],['saver','Battery saver'],['wake','Require "JX" before voice commands'],['swap','Swap left / right hand labels']].map(([k,l])=>row(['t:'+k,l+': '+(cfg[k]?'ON':'OFF'),cfg[k]])).join('')+`<div class="note">Gesture hold time</div><input type="range" min="0.6" max="1.8" step="0.1" value="${cfg.hold}" data-s="hold"><div class="note">Gesture confidence threshold</div><input type="range" min="0.6" max="0.9" step="0.05" value="${cfg.conf}" data-s="conf"><div class="note">AI endpoint URL (your own secure server; never paste an API key here)</div><input id="ai" value="${esc(cfg.ai)}" placeholder="https://...workers.dev">`+row(['saveai','SAVE ENDPOINT'])],
 bot:['JX ASSISTANT','◈',()=>row(['summon','SUMMON'],['dismiss','DISMISS'])+row(['cmd:are you online','SYSTEM CHECK'],['intro','INTRODUCE'],['mic','VOICE'])+'<div class="note">The hologram turns to follow your hand or finger.</div>']
};
const ORDER=Object.keys(M);
// A module has a fixed part (re-rendered on actions) and an optional live part (refreshed twice a second).
function render(){
  if(!current)return;const [title,,fixed,live,tail]=M[current];$('#title').textContent=title;
  const b=$('#body'),y=b.scrollTop,keep={};b.querySelectorAll('input[id]').forEach(i=>{if(b.dataset.m===current)keep[i.id]=i.value});
  b.dataset.m=current;b.innerHTML=(fixed?fixed():'')+'<div id="live"></div>'+(tail?tail():'');refreshLive();
  for(const id in keep)if($('#'+id))$('#'+id).value=keep[id];b.scrollTop=y;
}
function refreshLive(){
  if(!current)return;const f=M[current][3];if(f&&$('#live'))$('#live').innerHTML=f();
  if(current==='dash'){const h=$('#body .huge');if(h)h.textContent=new Date().toLocaleTimeString();}
  const c=$('#graph');if(c){const g=c.getContext('2d');g.clearRect(0,0,300,70);g.strokeStyle='#25e6ff';g.beginPath();fpsHist.forEach((v,i)=>g.lineTo(i*5,68-Math.min(v,60)));g.stroke();}
}
function openModule(id){current=id;$('#menu').classList.add('hide');$('#panel').classList.remove('hide');document.body.classList.add('open');$('#body').scrollTop=0;render();$('#body').scrollTop=0;const p=$('#panel');p.style.animation='none';p.offsetWidth;p.style.animation='';sfx('open');}
function menu(v=$('#menu').classList.contains('hide')){$('#menu').classList.toggle('hide',!v);$('#panel').classList.add('hide');if(v)current=null;document.body.classList.toggle('open',v);sfx(v?'open':'close');}
function closeAll(){current=null;$('#panel').classList.add('hide');$('#menu').classList.add('hide');document.body.classList.remove('open');sfx('close');}
function step(d){const i=current?ORDER.indexOf(current):(d>0?-1:0);openModule(ORDER[(i+d+ORDER.length)%ORDER.length]);}
function summon(){closeAll();if(!Robot.active){Robot.summon();document.body.classList.add('summoned');flash('');sfx('summon');}}
function dismiss(){Robot.dismiss();document.body.classList.remove('summoned');sfx('close');}
function flash(t){const f=$('#flash');f.textContent=t;f.classList.remove('go');f.offsetWidth;f.classList.add('go');}

function action(a){
  const [k,...r]=a.split(':'),v=r.join(':');
  if(k==='go')openModule(v);else if(k==='cmd')command(v);
  else if(k==='t'){cfg[v]=!cfg[v];save();if(v==='tts')window.speechSynthesis?.cancel();if(v==='two')Vision.setHands(cfg.two?2:1);if(v==='land'){portraitOK=false;fullscreen(true);orient();}render();}
  else if(k==='k'){if(v==='C')calcText='';else if(v==='⌫')calcText=calcText.slice(0,-1);else if(v==='='){try{calcText=String(calculate(calcText))}catch{toast('Invalid expression')}}else if(calcText.length<60)calcText+=v;$('#disp').textContent=calcText||'0';}
  else ({summon,dismiss,flip,cam:()=>camera(!Vision.state.on),mic:()=>{setMic(!micOn);render()},
    send:()=>{const i=$('#cmd'),t=i.value;i.value='';if(t.trim()){command(t);render();}},
    search:()=>searchCity($('#city').value),locate,manila:()=>weather({lat:14.6,lon:120.98,name:'Manila, Philippines'}),davao:()=>weather({lat:7.07,lon:125.61,name:'Davao, Philippines'}),
    mtoggle:()=>Music.toggle(),mnext:()=>Music.next(1),mprev:()=>Music.next(-1),
    saveai:()=>{const u=$('#ai').value.trim();if(u&&!/^https:\/\//.test(u))return toast('Endpoint must start with https://');cfg.ai=u;save();toast(u?'Endpoint saved':'Endpoint cleared');},
    intro:()=>{summon();say('I am JX, your holographic assistant. Your world. Your command.')}})[k]?.();
}
$('#body').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b){sfx('click');action(b.dataset.a);}});
$('#body').addEventListener('input',e=>{const k=e.target.dataset.s;if(!k||k==='files')return;if(k==='vol')Music.volume(+e.target.value);else{cfg[k]=+e.target.value;save();}});
$('#body').addEventListener('change',e=>{if(e.target.dataset.s==='files')Music.add([...e.target.files]);});
$('#body').addEventListener('keydown',e=>{if(e.key==='Enter')action({cmd:'send',city:'search',ai:'saveai'}[e.target.id]||'');});
for(const id of ORDER){const b=document.createElement('button');b.dataset.id=id;b.innerHTML=`<em>${M[id][1]}</em>${M[id][0]}`;b.onclick=()=>{sfx('click');openModule(id)};$('#grid').append(b);}

/* ---------- full screen + landscape ---------- */
let wantFs=true,portraitOK=false;
async function lockLandscape(){try{if(cfg.land)await screen.orientation.lock('landscape');else screen.orientation.unlock();}catch{}}
function orient(){const show=cfg.land&&!portraitOK&&innerHeight>innerWidth&&navigator.maxTouchPoints>0&&$('#start').classList.contains('hide');$('#rotate').classList.toggle('hide',!show);}
async function fullscreen(on){
  try{if(on&&!document.fullscreenElement)await document.documentElement.requestFullscreen({navigationUI:'hide'});else if(!on&&document.fullscreenElement)await document.exitFullscreen();}
  catch{if(!matchMedia('(display-mode: fullscreen)').matches)toast('Full screen was refused. Tap ⛶, or install JX with Chrome ⋮ → Add to Home screen.',4000)}
  if(on)await lockLandscape();orient();
}
let wakeLock;async function keepAwake(){try{wakeLock=await navigator.wakeLock?.request('screen')}catch{}}
$('#fsBtn').onclick=()=>{wantFs=!document.fullscreenElement;fullscreen(wantFs)};
$('#portraitBtn').onclick=()=>{portraitOK=true;try{screen.orientation.unlock()}catch{}orient()};
// Android drops full screen on Back or app switching: restore it on the next real tap.
addEventListener('click',e=>{if(e.isTrusted&&wantFs&&!document.fullscreenElement&&!$('#hud').classList.contains('hide')&&!e.target.closest('#fsBtn,input')&&document.documentElement.requestFullscreen&&!matchMedia('(display-mode: fullscreen)').matches)fullscreen(true);});
addEventListener('resize',orient);addEventListener('fullscreenchange',orient);
if(!document.documentElement.requestFullscreen)$('#fsBtn').classList.add('hide');

/* ---------- boot ---------- */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
$('#initBtn').onclick=async()=>{
  fullscreen(true);keepAwake();try{audio()}catch{}sfx('boot');
  $('#start').classList.add('hide');$('#boot').classList.remove('hide');orient();
  const lines=['JX KERNEL ............ START','HOLOGRAPHIC RENDERER . OK','SECURE CONTEXT ....... '+(isSecureContext?'YES':'NO'),'CAMERA API ........... '+(navigator.mediaDevices?'AVAILABLE':'UNAVAILABLE'),'SPEECH INPUT ......... '+(SR?'AVAILABLE':'UNSUPPORTED'),'NETWORK .............. '+(navigator.onLine?'ONLINE':'OFFLINE'),'INITIALIZATION COMPLETE'];
  for(let i=0;i<lines.length;i++){$('#bootLog').textContent=lines.slice(Math.max(0,i-5),i+1).join('\n');$('#bootBar').style.width=(i+1)/lines.length*100+'%';sfx('tick');await wait(420);}
  Vision.loadModel().catch(()=>{});
  Robot.summon();$('#boot').style.background='rgba(2,6,15,.15)';$('#boot').style.justifyContent='flex-end';$('#boot .logo').classList.add('hide');
  $('#bootLog').textContent='> Good day. I am JX, your personal AI system.';say('Good day. I am JX, your personal A I system.');
  await wait(3200);Robot.dismiss();$('#boot').classList.add('hide');$('#perm').classList.remove('hide');
};
async function enter(sensors){
  $('#perm').classList.add('hide');$('#hud').classList.remove('hide');fullscreen(true);
  if(sensors){
    await camera(true);
    try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());setMic(!!SR);if(!SR)toast('Voice input unsupported here.');}
    catch{micState='BLOCKED';toast('Microphone not granted. Typed commands still work.')}
  }
  say('All systems operational. JX is ready.');
}
$('#permBtn').onclick=()=>enter(true);$('#skipBtn').onclick=()=>enter(false);
$('#coreBtn').onclick=$('#botBtn').onclick=()=>{if(Robot.active&&!current){dismiss()}else{summon();say('Assistant online.')}};
$('#micBtn').onclick=()=>{sfx('click');setMic(!micOn)};
$('#camBtn').onclick=()=>{sfx('click');camera(!Vision.state.on)};
$('#menuBtn').onclick=()=>menu();
document.querySelectorAll('#wingL button').forEach(b=>b.onclick=()=>{sfx('click');openModule(b.dataset.m)});
$('#closeBtn').onclick=closeAll;$('#prevBtn').onclick=()=>step(-1);$('#nextBtn').onclick=()=>step(1);

/* ---------- gestures -> actions ---------- */
const filter=Gestures.createFilter({hold:()=>cfg.hold,conf:()=>cfg.conf}),smooth=Gestures.createSmoother();
const aspect=()=>(video.videoWidth||16)/(video.videoHeight||9);
let control=null;
const hc=$('#hands'),hg=hc.getContext('2d'),bg=$('#bg'),bgx=bg.getContext('2d');
const cur={x:innerWidth/2,y:innerHeight/2,until:0};let pinch=null,hover=null,pinching=false,lastSeen=0;
function size(){hc.width=bg.width=innerWidth;hc.height=bg.height=innerHeight;}size();addEventListener('resize',size);
// Landmark (video space) to screen space, matching object-fit: cover and mirroring.
function screenPt(p){const vw=video.videoWidth||640,vh=video.videoHeight||480,s=Math.max(innerWidth/vw,innerHeight/vh),x=video.classList.contains('mirror')?1-p.x:p.x;return[(x-.5)*vw*s+innerWidth/2,(p.y-.5)*vh*s+innerHeight/2];}
const clearHands=()=>hg.clearRect(0,0,hc.width,hc.height);
function hideCursor(){cur.until=0;pinch=null;pinching=false;$('#cursor').classList.add('hide');hover?.classList.remove('hover');hover=null;}
const BONES=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
function drawHands(list,t,progress){
  clearHands();
  list.forEach((h,n)=>{const p=h.lm.map(screenPt);hg.strokeStyle='rgba(37,230,255,.85)';hg.lineWidth=2;
    for(const c of BONES){hg.beginPath();c.forEach((i,k)=>k?hg.lineTo(...p[i]):hg.moveTo(...p[i]));hg.stroke();}
    p.forEach((q,i)=>{hg.fillStyle=i%4===0&&i?'#fff':'#25e6ff';hg.beginPath();hg.arc(q[0],q[1],i%4===0&&i?4.5:3,0,7);hg.fill();});
    const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),x0=Math.min(...xs)-16,x1=Math.max(...xs)+16,y0=Math.min(...ys)-16,y1=Math.max(...ys)+16,L=16;
    hg.beginPath();for(const[x,y,a,b]of[[x0,y0,1,1],[x1,y0,-1,1],[x0,y1,1,-1],[x1,y1,-1,-1]]){hg.moveTo(x+a*L,y);hg.lineTo(x,y);hg.lineTo(x,y+b*L);}hg.stroke();
    const sy=y0+(t/900%1)*(y1-y0);hg.fillStyle='rgba(37,230,255,.35)';hg.fillRect(x0,sy,x1-x0,2);
    hg.setLineDash([8,10]);hg.lineDashOffset=-t/30;hg.beginPath();hg.arc(...p[9],(y1-y0)*.62,0,7);hg.stroke();hg.setLineDash([]);
    hg.fillStyle='#cff8ff';hg.font='11px monospace';hg.fillText(h.side.toUpperCase()+' HAND',x0,y0-6);
    if(!n&&progress){hg.lineWidth=5;hg.beginPath();hg.arc(...p[9],30,-1.57,-1.57+progress*6.283);hg.stroke();}
  });
}
function onGesture(e){
  log('GESTURE',e);sfx('click');
  if(e==='OPEN PALM'){if(!Robot.active){summon();say('Assistant online.')}}
  else if(e==='FIST'){if(Robot.active||current||document.body.classList.contains('open')){dismiss();closeAll();toast('Returned to main interface')}}
  else if(e==='TWO FINGERS')menu(true);
  else if(e==='THUMBS UP'){flash('✔');sfx('ok');Robot.nod();say('Confirmed.')}
  else if(e==='SWIPE LEFT')step(-1);else if(e==='SWIPE RIGHT')step(1);
}
function moveCursor(g,lm,t){
  const near=g.name==='PINCH'||g.name==='POINT';
  if(near)cur.until=t+700;
  if(t>cur.until){if(pinch||!$('#cursor').classList.contains('hide'))hideCursor();return;}
  // The middle 65% of the camera view maps to the whole screen, so edges are reachable.
  const tip=g.name==='PINCH'?{x:(lm[4].x+lm[8].x)/2,y:(lm[4].y+lm[8].y)/2}:lm[8];
  const mx=video.classList.contains('mirror')?1-tip.x:tip.x,clamp=v=>Math.max(0,Math.min(1,v));
  const tx=clamp((mx-.175)/.65)*(innerWidth-2),ty=clamp((tip.y-.175)/.65)*(innerHeight-2);
  const closing=g.ratio<.6&&g.name!=='PINCH'&&!pinch;
  const k=closing?.06:g.name==='PINCH'&&!pinch?.05:Math.min(.8,.18+Math.hypot(tx-cur.x,ty-cur.y)/250);
  const py=cur.y;cur.x+=(tx-cur.x)*k;cur.y+=(ty-cur.y)*k;
  const el=$('#cursor');el.classList.remove('hide');el.style.left=cur.x+'px';el.style.top=cur.y+'px';
  const under=document.elementFromPoint(cur.x,cur.y)?.closest('button,input')||null;
  if(under!==hover){hover?.classList.remove('hover');hover=under;hover?.classList.add('hover');}
  if(g.name==='PINCH'){
    if(!pinch)pinch={t,x:cur.x,y:cur.y,el:under,drag:false};
    const slider=pinch.el?.type==='range';
    if(Math.hypot(cur.x-pinch.x,cur.y-pinch.y)>28)pinch.drag=true;
    if(slider)setRange(pinch.el);
    else if(pinch.drag){const s=$('#body').offsetParent?$('#body'):$('#grid');s.scrollTop-=cur.y-py;}
  }else if(pinch){
    // Select on release, so that dragging to scroll never clicks by accident.
    if(!pinch.drag&&t-pinch.t>90&&t-(moveCursor.last||0)>500){moveCursor.last=t;press(pinch.el);}
    pinch=null;
  }
  el.classList.toggle('pinch',g.name==='PINCH');
}
function setRange(el){const r=el.getBoundingClientRect();el.value=+el.min+Math.max(0,Math.min(1,(cur.x-r.left)/r.width))*(el.max-el.min);el.dispatchEvent(new Event('input',{bubbles:true}));}
function press(el){
  flashAt(cur.x,cur.y);if(!el||!el.isConnected)return;sfx('ok');
  if(el.type==='range')setRange(el);
  else if(el.type==='file')toast('Chrome requires a real finger tap to open files.');
  else if(el.id==='fsBtn')toast('Chrome requires a real tap for full screen.');
  else if(el.tagName==='INPUT')el.focus();else el.click();
}
const ripples=[];const flashAt=(x,y)=>ripples.push({x,y,a:1});
function processHands(t){
  const list=Vision.state.hands.map(h=>({...h,side:cfg.swap?h.side:h.side==='Left'?'Right':h.side==='Right'?'Left':h.side})).map((h,i,a)=>({...h,lm:smooth(h.side+(a.findIndex(o=>o.side===h.side)<i?i:''),h.lm,t)}));
  if(!list.length){if(t-lastSeen>350){filter.reset();hideCursor();Robot.look(0,0);lastGesture='NO HAND';}clearHands();return;}
  lastSeen=t;
  // With two hands, the hand already in control keeps it while it is still gesturing.
  const all=list.map(h=>({h,g:Gestures.classify(h.lm,pinching&&h.side===control,aspect())}));
  const {h,g}=all.find(a=>a.h.side===control&&a.g.name!=='NONE')||all.find(a=>a.g.name!=='NONE')||all[0];
  control=h.side;list.sort((a,b)=>(b===h)-(a===h));
  pinching=g.name==='PINCH';
  const mir=video.classList.contains('mirror'),x=mir?1-h.lm[9].x:h.lm[9].x,y=h.lm[9].y;
  Robot.look((x-.5)*1.4,(y-.5));
  const out=filter.update(g,x,y,t);lastGesture=g.name==='NONE'?'TRACKING':g.name;
  out.events.forEach(onGesture);moveCursor(g,h.lm,t);drawHands(list,t,out.progress);
}

/* ---------- main loop ---------- */
Robot.init($('#bot'));save();
const dots=Array.from({length:45},()=>[Math.random(),Math.random(),Math.random()*.03+.008]);
let prev=performance.now(),frames=0,mark=prev,lastDraw=0;
function loop(t){
  requestAnimationFrame(loop);
  if(Vision.detect(video,t,cfg.saver?15:30))try{processHands(t)}catch(e){console.error(e)}
  if(t-lastDraw<(cfg.saver?48:30))return;const dt=Math.min(.1,(t-lastDraw)/1000);lastDraw=t;frames++;
  if(t-mark>1000){fpsUI=Math.round(frames*1000/(t-mark));frames=0;mark=t;fpsHist.push(fpsUI);if(fpsHist.length>60)fpsHist.shift();govern();}
  const W=bg.width,H=bg.height;bgx.clearRect(0,0,W,H);
  bgx.strokeStyle='rgba(22,119,255,.12)';bgx.beginPath();for(let x=W/2%46;x<W;x+=46){bgx.moveTo(x,0);bgx.lineTo(x,H);}for(let y=(t/60)%46;y<H;y+=46){bgx.moveTo(0,y);bgx.lineTo(W,y);}bgx.stroke();
  bgx.fillStyle='rgba(37,230,255,.6)';for(const d of dots.slice(0,cfg.saver?15:45)){d[1]=(d[1]-d[2]*dt+1)%1;bgx.fillRect(d[0]*W,d[1]*H,2,2);}
  bgx.fillStyle='rgba(37,230,255,.07)';bgx.fillRect(0,(t/5000%1)*H,W,3);
  for(let i=ripples.length-1;i>=0;i--){const r=ripples[i];r.a-=dt*2.5;if(r.a<=0){ripples.splice(i,1);continue;}bgx.strokeStyle=`rgba(160,250,255,${r.a})`;bgx.beginPath();bgx.arc(r.x,r.y,(1-r.a)*60+8,0,7);bgx.stroke();}
  Robot.draw(t/1000,dt);
}
let slow=0,fast=0;
// Lower render quality when the phone struggles, restore it after a sustained recovery.
function govern(){const bad=fpsUI<22||(Vision.state.ms||0)>55;slow=bad?slow+1:0;fast=bad?0:fast+1;if(cfg.saver||slow>=3){Robot.quality(true);document.body.classList.add('lite')}else if(fast>=20){Robot.quality(false);document.body.classList.remove('lite')}}
function telemetry(){
  if(!$('#wingR').offsetParent)return;
  $('#tele').innerHTML=kv('Camera',Vision.state.on?'ONLINE':'OFF')+kv('Tracking',Vision.state.model==='ready'?(Vision.state.on?Vision.state.fps+' fps':'ready'):Vision.state.model)+kv('Hands',hands())+kv('Mic',micState)+kv('Network',navigator.onLine?'ONLINE':'OFFLINE')+kv('Battery',battery?Math.round(battery.level*100)+'%':null)+kv('Render',fpsUI+' fps');
  const c=$('#spark').getContext('2d');c.clearRect(0,0,200,40);c.fillStyle='#25e6ff';fpsHist.slice(-40).forEach((v,i)=>c.fillRect(i*5,40-Math.min(40,v*1.2),3,Math.min(40,v*1.2)));
}
requestAnimationFrame(loop);
setInterval(()=>{
  const d=new Date();$('#time').textContent=d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});$('#date').textContent=d.toDateString().toUpperCase();
  $('#cCam').classList.toggle('ok',Vision.state.on);$('#cMic').classList.toggle('ok',micOn);$('#cHand').classList.toggle('ok',!!Vision.state.hands.length);$('#cNet').classList.toggle('ok',navigator.onLine);
  $('#gesture').textContent=!Vision.state.on?'TOUCH MODE':Vision.state.model!=='ready'?'TRACKING MODEL: '+Vision.state.model.toUpperCase():lastGesture;
  refreshLive();telemetry();
},500);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){loop.cam=Vision.state.on;loop.mic=micOn;if(loop.cam)camera(false);if(loop.mic)setMic(false);Music.pause();window.speechSynthesis?.cancel();}
  else if(!$('#hud').classList.contains('hide')){keepAwake();if(loop.cam)camera(true);if(loop.mic)setMic(true);}
});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
