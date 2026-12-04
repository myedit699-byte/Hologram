/* Camera, MediaPipe hand tracking and gesture recognition. */
const Gestures = (() => {
  const d = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, (a.z||0)-(b.z||0));
  function classify(raw, wasPinch=false, aspect=1) {
    // Landmarks are normalised per axis, so restore the frame's aspect ratio before measuring.
    const lm = raw.map(p => ({x:p.x*aspect, y:p.y, z:(p.z||0)*aspect}));
    const palm = d(lm[0],lm[9]) || 1e-6;
    const reach = [[8,6],[12,10],[16,14],[20,18]].map(([t,p]) => d(lm[t],lm[0]) / (d(lm[p],lm[0])||1e-6));
    const ext = reach.map(v => v > 1.15);
    // Confidence: how clearly each finger is open or closed (0.6 borderline, 1 unambiguous).
    const sure = .6 + .4*reach.reduce((a,v)=>a+Math.min(1,Math.abs(v-1.15)/.15),0)/4;
    const thumb = d(lm[4],lm[17]) > d(lm[3],lm[17])*1.08 && d(lm[4],lm[5]) > palm*.45;
    const ratio = d(lm[4],lm[8])/palm;
    const n = ext.filter(Boolean).length, [i,m,r,p] = ext;
    let name='NONE', conf=0;
    if (ratio < (wasPinch?.45:.28) && d(lm[8],lm[0]) > palm*1.2) { name='PINCH'; conf=Math.min(1,1.05-ratio); }
    else if (n===0 && thumb && lm[4].y < lm[3].y && lm[3].y < lm[2].y && lm[4].y < lm[5].y - palm*.35) { name='THUMBS UP'; conf=sure; }
    else if (n===0) { name='FIST'; conf=sure; }
    else if (n===4 && thumb) { name='OPEN PALM'; conf=sure; }
    else if (i&&m&&!r&&!p) { name='TWO FINGERS'; conf=sure; }
    else if (i&&!m&&!r&&!p) { name='POINT'; conf=sure; }
    return {name, conf, ratio, palm, fingers:[thumb,...ext]};
  }
  // Stability + cooldown + must-release filter, plus swipe detection.
  function createFilter(opt) {
    let cand='NONE', since=0, fired=null, last=-1e9, trail=[], lastSwipe=-1e9;
    const hold = {'OPEN PALM':450,'FIST':450,'TWO FINGERS':500,'THUMBS UP':600};
    return {
      update(g, x, y, t) {
        const k = opt.hold(), out=[];
        if (g.name!=='PINCH' && (g.name==='OPEN PALM' || g.fingers.slice(1).filter(Boolean).length>=3)) {
          trail.push({x,y,t}); trail=trail.filter(s=>t-s.t<400);
          const a=trail[0], dx=x-a.x, dy=y-a.y;
          if (t-lastSwipe>1100 && t-a.t>90 && Math.abs(dx)>.22 && Math.abs(dy)<Math.abs(dx)*.6) {
            out.push(dx<0?'SWIPE LEFT':'SWIPE RIGHT'); lastSwipe=last=t; trail=[]; since=t; fired=g.name;
          }
          if (Math.abs(dx)>.07) since=t; // moving palm must not count as a held palm
        } else trail=[];
        if (g.name!==cand) { cand=g.name; since=t; }
        if (cand!==fired && t-since>150) { if (cand==='NONE') fired=null; else if (!hold[cand]) fired=null; }
        if (hold[cand] && fired!==cand && g.conf>=opt.conf() && t-since>=hold[cand]*k && t-last>1000) {
          fired=cand; last=t; out.push(cand);
        }
        return {events:out, progress: hold[cand] && fired!==cand ? Math.min(1,(t-since)/(hold[cand]*k)) : 0};
      },
      reset(){cand='NONE';fired=null;trail=[];}
    };
  }
  // One Euro filter: heavy smoothing when the hand is still, almost none when it moves fast.
  function createSmoother() {
    const mem = new Map(), alpha = (cut,dt) => 1/(1+1/(6.2832*cut*dt));
    return (key, lm, t) => {
      let s = mem.get(key);
      if (!s || t-s.t>300 || Math.hypot(lm[0].x-s.p[0].x, lm[0].y-s.p[0].y)>.3) { mem.set(key,{t,p:lm.map(a=>({...a})),v:lm.map(()=>({x:0,y:0,z:0}))}); return lm; }
      const dt = Math.max(.001,(t-s.t)/1000); s.t=t;
      lm.forEach((a,i) => { for (const k of ['x','y','z']) {
        const dv = ((a[k]||0)-s.p[i][k])/dt; s.v[i][k] += (dv-s.v[i][k])*alpha(1,dt);
        s.p[i][k] += ((a[k]||0)-s.p[i][k])*alpha(1.7+12*Math.abs(s.v[i][k]),dt);
      }});
      return s.p.map(a=>({...a}));
    };
  }
  return {classify, createFilter, createSmoother};
})();

const Vision = (() => {
  const VER='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  let stream=null, landmarker=null, loading=null, facing='user';
  const state={on:false, model:'not loaded', ms:null, fps:0, hands:[], delegate:null, numHands:2};
  let make=null, errors=0, lastHand=0, queue=Promise.resolve();
  async function loadModel() {
    if (landmarker) return;
    if (loading) return loading;
    loading=(async()=>{
      state.model='loading';
      try {
        const m=await import(VER+'/vision_bundle.mjs');
        const files=await m.FilesetResolver.forVisionTasks(VER+'/wasm');
        make=delegate=>m.HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate},runningMode:'VIDEO',numHands:state.numHands,
          minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.5});
        try { landmarker=await make('GPU'); state.delegate='GPU'; } catch { landmarker=await make('CPU'); state.delegate='CPU'; }
        state.model='ready';
      } catch(e) { state.model='failed'; loading=null; throw e; }
    })();
    return loading;
  }
  const serial=fn=>{const r=queue.then(fn);queue=r.catch(()=>{});return r;};
  let wanted=0;
  const start=video=>{const id=++wanted;return serial(async()=>{if(id!==wanted)return;await open(video);if(id!==wanted)close(video);});};
  const stop=video=>{wanted++;close(video);};
  async function open(video) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera needs HTTPS (or localhost) and a supported browser');
    close(video);
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:640},height:{ideal:360},frameRate:{ideal:30,max:30}}});
    video.srcObject=stream; await video.play();
    const actual=stream.getVideoTracks()[0].getSettings().facingMode || facing;
    video.classList.toggle('mirror', actual!=='environment'); video.classList.add('on'); state.on=true;
    stream.getVideoTracks()[0].onended=()=>{state.on=false;video.classList.remove('on');};
  }
  function close(video) {
    stream?.getTracks().forEach(t=>t.stop()); stream=null; video.srcObject=null;
    video.classList.remove('on'); state.on=false; state.hands=[]; state.fps=0;
  }
  async function flip(video) {
    const old=facing; facing=facing==='user'?'environment':'user';
    try { await start(video); } catch(e) { facing=old; await start(video); throw e; }
  }
  let lastRun=0, lastTime=-1, count=0, mark=0;
  function detect(video, t, maxFps) {
    if (!state.on || !landmarker || video.readyState<2 || video.currentTime===lastTime) return false;
    // Adaptive rate: idle scan when no hand is visible, and never let inference use more than ~60% of the main thread.
    const fps = t-lastHand>1500 ? Math.min(10,maxFps) : maxFps;
    if (t-lastRun < Math.max(1000/fps, (state.ms||0)*1.7) - 4) return false;
    lastRun=t; lastTime=video.currentTime;
    let r;
    try { const a=performance.now(); r=landmarker.detectForVideo(video,t); const ms=performance.now()-a; state.ms=state.ms?state.ms*.8+ms*.2:ms; errors=0; }
    catch(e) { if (++errors===5) recover(); return false; }
    state.hands=(r.landmarks||[]).map((lm,i)=>{const h=r.handedness?.[i]?.[0]||r.handednesses?.[i]?.[0]; return {lm, side:h?.categoryName||'?', score:h?.score||0};});
    if (state.hands.length) lastHand=t;
    count++; if(t-mark>1000){state.fps=Math.round(count*1000/(t-mark));count=0;mark=t;}
    return true;
  }
  async function recover() {
    const old=landmarker; landmarker=null; state.model='restarting on CPU';
    try { old?.close(); } catch {}
    try { landmarker=await make('CPU'); state.delegate='CPU'; state.model='ready'; errors=0; } catch { state.model='failed'; loading=null; }
  }
  async function setHands(n) { state.numHands=n; try { await landmarker?.setOptions({numHands:n}); } catch {} }
  return {state, start, stop, flip, loadModel, detect, setHands, get facing(){return facing}};
})();
