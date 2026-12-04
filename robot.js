/* JX hologram: a small self-contained 3D renderer (perspective + depth sort) on Canvas 2D. */
const Robot = (() => {
  let cv, g, W = 0, H = 0, D = 1, low = false, born = 0, wave = 9, sprite;
  let target = 0, show = 0, yaw = 0, pitch = 0, lx = 0, ly = 0, speaking = false, nod = 0, blinkAt = 2, cx = .5;
  const faces = [];
  const parts = Array.from({length: 70}, () => ({a: Math.random()*6.28, r: 1.1+Math.random()*1.2, y: Math.random()*4-2, s: .1+Math.random()*.4}));

  // Lofted shell: list of [y, halfWidth, halfDepth, zOffset] rings joined into quads.
  function loft(rings, n, tone) {
    const pts = rings.map(([y,w,d,z=0]) => Array.from({length:n}, (_,i) => {
      const a = (i+.5)/n*Math.PI*2; return [Math.sin(a)*w, y, Math.cos(a)*d+z];
    }));
    for (let r=0;r<rings.length-1;r++) for (let i=0;i<n;i++) {
      const j=(i+1)%n; faces.push({p:[pts[r][i],pts[r][j],pts[r+1][j],pts[r+1][i]], tone});
    }
  }
  function build() {
    loft([[-1.25,.15,.18],[-1.12,.52,.55],[-.85,.74,.76],[-.45,.82,.84],[-.05,.76,.8],[.3,.68,.72,.03],[.62,.47,.55,.1],[.82,.24,.3,.2]], 16, 'shell');
    loft([[.72,.34,.34,-.08],[1.15,.3,.3,-.08]], 10, 'metal');
    loft([[1.12,.4,.38,-.08],[1.32,.95,.55,-.1],[1.55,1.5,.68,-.12],[1.95,1.42,.62,-.12],[2.15,.9,.5,-.1]], 14, 'torso');
    for (const s of [-1,1]) {
      const n=12, ring=(x,r)=>Array.from({length:n},(_,i)=>{const a=i/n*6.283;return [s*x, Math.sin(a)*r-.2, Math.cos(a)*r];});
      const A=ring(.76,.29), B=ring(.97,.23);
      for (let i=0;i<n;i++){const j=(i+1)%n;faces.push({p:[A[i],A[j],B[j],B[i]],tone:'metal'});}
      faces.push({p:B,tone:'metal'});
    }
  }
  function xf(p) {
    const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
    const x=p[0]*cy+p[2]*sy, z0=-p[0]*sy+p[2]*cy;
    return [x, p[1]*cp - z0*sp, p[1]*sp + z0*cp];
  }
  let S=1, OX=0, OY=0;
  const pr = q => { const k = 6/(6-q[2]); return [OX+q[0]*S*k, OY+q[1]*S*k]; };
  const P = p => pr(xf(p));
  function path(pts, close=true) { g.beginPath(); pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); if(close) g.closePath(); }
  function line3(list, color, w, close=false) { path(list.map(P), close); g.strokeStyle=color; g.lineWidth=w*D; g.stroke(); }
  function ring(y, r, tilt, spin, color, dash) {
    g.setLineDash(dash.map(v=>v*D)); g.lineDashOffset = -spin*40*D;
    const pts=[]; for(let i=0;i<=48;i++){const a=i/48*6.283; pts.push([Math.sin(a)*r, y+Math.cos(a+spin*.3)*tilt, Math.cos(a)*r]);}
    line3(pts, color, 1.4); g.setLineDash([]);
  }
  function resize() { D=Math.min(devicePixelRatio||1,low?1:1.5); W=cv.width=innerWidth*D; H=cv.height=innerHeight*D; }

  function draw(t, dt) {
    show += (target-show)*Math.min(1,dt*4);
    g.clearRect(0,0,W,H);
    born += dt; wave += dt;
    if (show < .01) return;
    const land = W>H, open = document.body.classList.contains('open');
    cx += ((land&&open ? .17 : .5) - cx)*Math.min(1,dt*5);
    S = Math.min(W*(land ? (open?.1:.15) : .22), H*(land?(open?.14:.17):.12))*(.5+.5*show);
    OX = W*cx; OY = H*(land?.4:.43) + Math.sin(t*1.4)*S*.06 - S*.2;
    nod = Math.max(0, nod-dt);
    yaw += (Math.sin(t*.5)*.35 + lx*.9 - yaw)*Math.min(1,dt*4);
    pitch += (Math.sin(t*.8)*.04 + ly*.45 + Math.sin(nod*14)*nod*.2 - pitch)*Math.min(1,dt*6);
    g.save(); g.globalAlpha = show * (open && !land ? .3 : 1);
    // base projector
    const gr=g.createRadialGradient(OX,OY+S*2.6,0,OX,OY+S*2.6,S*2.4);
    gr.addColorStop(0,'rgba(37,230,255,.35)'); gr.addColorStop(1,'rgba(37,230,255,0)');
    g.fillStyle=gr; g.fillRect(0,0,W,H);
    ring(2.4,2.1,0,t,'rgba(37,230,255,.7)',[14,8]); ring(2.55,1.6,0,-t,'rgba(22,119,255,.8)',[3,6]);
    // shaded translucent shell, far to near
    const list = faces.map((f,i) => {
      // Assembly: plates fly in from outside, bottom first; on dismiss they scatter again.
      const k = target ? Math.max(0,Math.min(1,born*1.5-(2.2-f.p[0][1])*.2-(i%7)*.015)) : show, off=(1-k)*(1-k);
      const q=f.p.map(v=>xf(off<.001?v:[v[0]*(1+off*1.8)+Math.sin(i*12.9)*off, v[1]+Math.cos(i*7.3)*off*1.4, v[2]*(1+off*1.8)])); return {q, tone:f.tone, z:q.reduce((a,v)=>a+v[2],0)/q.length}; }).sort((a,b)=>a.z-b.z);
    for (const f of list) {
      const [a,b,c]=f.q, u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
      const n=[u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
      const m=Math.hypot(...n)||1, facing=Math.abs(n[2]/m), light=Math.abs((n[0]*-.55+n[1]*-.6+n[2]*.58)/m);
      const rim=1-facing, front=f.z>0;
      const base = f.tone==='metal' ? [40,92,125] : f.tone==='torso' ? [12,55,95] : [20,78,118];
      path(f.q.map(pr));
      g.fillStyle=`rgba(${base.map((v,i)=>Math.min(255,v*(.25+light*1.25)+[10,60,80][i]*rim)|0)},${front?.78:.22})`; g.fill();
      g.strokeStyle=`rgba(70,230,255,${front?.14+rim*.5:.07})`; g.lineWidth=D; g.stroke();
    }
    // holographic interference band sliding down the plates
    g.save(); g.globalCompositeOperation='lighter';
    const band=OY+(((t*.45)%1)*4-1.7)*S;
    for (const f of list) { if (f.z<=0) continue; const q=f.q.map(pr), my=(q[0][1]+q[2][1])/2, k=1-Math.abs(my-band)/(S*.28); if (k>0) { path(q); g.fillStyle=`rgba(40,200,255,${k*.28})`; g.fill(); } }
    g.restore();
    if (Math.cos(yaw) > .2 && (!target || born>1.1)) face(t);
    // chest reactor
    const c=P([0,1.68,.58]), pulse=1+Math.sin(t*3)*.12+(speaking?Math.random()*.25:0);
    glow(c[0],c[1],S*.42*pulse);
    for (const r of [.14,.23]) { const pts=[]; for(let i=0;i<20;i++){const a=i/20*6.283+t;pts.push([Math.cos(a)*r,1.68+Math.sin(a)*r,.6]);} line3(pts,'#9ff6ff',1.5,true); }
    // scanning rings and sweep
    ring(-.2,1.35,.22,t*1.3,'rgba(37,230,255,.85)',[30,12]);
    ring(-.2,1.62,-.35,-t*.8,'rgba(22,119,255,.75)',[4,9]);
    ring(((t*.6)%1)*3.5-1.35,1.05,0,t,'rgba(160,250,255,.6)',[]);
    ring(1.4,1.95,.15,t*.5,'rgba(37,230,255,.4)',[50,30]);
    // orbiting data arcs and satellites
    for (let k=0;k<3;k++) {
      const r=2.15+k*.18, a=t*(k%2?-.7:.5)+k*2, y=.1+k*.55, arc=[];
      for (let i=0;i<=14;i++) arc.push([Math.sin(a+i*.075)*r, y+Math.cos(a+i*.075)*.25, Math.cos(a+i*.075)*r]);
      line3(arc,`rgba(120,240,255,${.75-k*.18})`,3-k*.6); const e=P(arc[14]); glow(e[0],e[1],S*.1);
    }
    if (wave<1) { g.strokeStyle=`rgba(160,250,255,${1-wave})`; g.lineWidth=(1-wave)*7*D; g.beginPath(); g.ellipse(OX,OY+S*.5,wave*S*5,wave*S*3.4,0,0,6.283); g.stroke(); }
    g.fillStyle='#8ef4ff';
    for (const p of low?parts.slice(0,25):parts) {
      p.y-=p.s*dt; if(p.y<-2) p.y=2.5;
      const q=P([Math.sin(p.a+t*p.s)*p.r, p.y, Math.cos(p.a+t*p.s)*p.r]); g.fillRect(q[0],q[1],2*D,2*D);
    }
    if (show<.95) { g.fillStyle='rgba(37,230,255,.5)'; for(let i=0;i<9;i++) g.fillRect(0,OY+(Math.random()*4-2)*S,W,D*2*(1-show)*3); }
    g.restore();
  }
  function glow(x,y,r) { if (r>0) g.drawImage(sprite,x-r,y-r,r*2,r*2); }
  function makeSprite() {
    sprite=document.createElement('canvas'); sprite.width=sprite.height=128; const c=sprite.getContext('2d'), q=c.createRadialGradient(64,64,0,64,64,64);
    q.addColorStop(0,'rgba(220,255,255,.95)'); q.addColorStop(.25,'rgba(37,230,255,.7)'); q.addColorStop(1,'rgba(37,230,255,0)'); c.fillStyle=q; c.fillRect(0,0,128,128);
  }
  function face(t) {
    const blink = t>blinkAt ? (t>blinkAt+.14 ? (blinkAt=t+2+Math.random()*3, 1) : .1) : 1;
    line3([[-.66,-.42,.62],[-.3,-.5,.86],[0,-.4,.9],[.3,-.5,.86],[.66,-.42,.62]],'#bdf9ff',2.2);
    for (const s of [-1,1]) {
      const e=[[s*.55,-.27,.72],[s*.36,-.27-.1*blink,.86],[s*.13,-.17,.89],[s*.35,-.17+.07*blink,.87]].map(P);
      g.save(); g.shadowColor='#25e6ff'; g.shadowBlur=low?0:22*D; path(e); g.fillStyle='#d9ffff'; g.fill(); g.restore();
      const m=P([s*.33,-.2,.89]); glow(m[0],m[1],S*.2*blink);
      line3([[s*.7,-.12,.5],[s*.52,.12,.72],[s*.2,.2,.86],[s*.14,.5,.8]],'rgba(120,240,255,.75)',1.3);
      line3([[s*.62,.3,.5],[s*.34,.62,.68],[s*.1,.78,.62]],'rgba(120,240,255,.6)',1.2);
      glow(...P([s*1,-.2,0]),S*.13);
    }
    line3([[0,-.12,.9],[0,.13,.95],[-.07,.19,.9],[.07,.19,.9],[0,.13,.95]],'rgba(120,240,255,.7)',1.2);
    line3([[0,-1.2,.3],[0,-.9,.74],[0,-.5,.88]],'rgba(120,240,255,.8)',1.5);
    for (let i=-4;i<=4;i++) { // voice-reactive mouth
      const h = speaking ? .015+Math.abs(Math.sin(t*17+i*1.7)*Math.sin(t*7.3+i))*.13*(1-Math.abs(i)/6) : .012;
      line3([[i*.05,.44-h,.84-Math.abs(i)*.012],[i*.05,.44+h,.84-Math.abs(i)*.012]],'#aefaff',2);
    }
  }
  return {
    init(canvas){cv=canvas;g=cv.getContext('2d');makeSprite();build();resize();addEventListener('resize',resize);},
    draw, resize,
    summon(){if(!target){born=0;wave=0}target=1},
    quality(v){if(v!==low){low=v;resize()}}, dismiss(){target=0},
    get active(){return target===1},
    look(x,y){lx=x;ly=y}, speak(v){speaking=v}, nod(){nod=1}
  };
})();
