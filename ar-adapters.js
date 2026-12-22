/* SANMODE Reality layer — DEVICE ADAPTERS
   Each adapter turns the same HUD packet (from ar-core.js) into what one device can show.
   status: 'implemented' = runs here for real; 'simulated' = an on-phone imitation of a device we can't run on;
   real glasses support needs their own SDKs (see `real` on each adapter) and physical testing. */
(function(){
'use strict';
const D2R=Math.PI/180;
/* ---------- drawing helpers (outdoor-readable: heavy weight, dark outline) ---------- */
function txt(c,s,x,y,o={}){c.save();c.font=(o.w||800)+' '+(o.size||16)+'px '+(o.font||'Inter,system-ui,sans-serif');c.textAlign=o.align||'center';c.textBaseline=o.base||'middle';c.globalAlpha=o.alpha??1;
  if(o.outline!==false){c.lineJoin='round';c.lineWidth=o.ol||Math.max(3,(o.size||16)/5);c.strokeStyle=o.olc||'rgba(0,0,0,.72)';c.strokeText(s,x,y)}c.fillStyle=o.color||'#fff';c.fillText(s,x,y);c.restore()}
function fit(c,s,maxW,size,w=800,font){c.font=w+' '+size+'px '+(font||'Inter,system-ui,sans-serif');if(c.measureText(s).width<=maxW)return s;while(s.length>3&&c.measureText(s+'…').width>maxW)s=s.slice(0,-1);return s+'…'}
function arrow(c,x,y,r,deg,color,o={}){c.save();c.translate(x,y);c.rotate(deg*D2R);c.beginPath();c.moveTo(0,-r);c.lineTo(r*.72,r*.62);c.lineTo(0,r*.28);c.lineTo(-r*.72,r*.62);c.closePath();
  if(o.outline!==false){c.lineWidth=4;c.strokeStyle='rgba(0,0,0,.6)';c.stroke()}c.fillStyle=color;c.fill();c.restore()}
const fmtD=m=>m>=1000?(m/1000).toFixed(m>=10000?0:1)+' km':Math.max(0,Math.round(m/5)*5)+' m';
const turnTxt=t=>t?(t.in_m<12?'Turn '+t.dir+' now':'Turn '+t.dir+' in '+fmtD(t.in_m)):'Straight on';
const ease=t=>1-Math.pow(1-Math.min(1,Math.max(0,t)),3);

/* ---------- shared: mission notices and pass animation ---------- */
function drawNotice(c,W,H,pk,box){const n=pk.notice;if(!n)return false;const age=(Date.now()-n.at)/1000,a=age<.3?age/.3:age>5?Math.max(0,(6-age)):1;
  const col=n.k==='pass'||n.k==='arrived'?'#ffdb50':n.k==='arrived-sim'?'#7fe7ff':'#c3f56f',head=n.k==='pass'?'MISSION PASSED':n.k==='arrived'?'ARRIVED':n.k==='arrived-sim'?'ARRIVED · SIMULATED':'NEW MISSION';
  const {x,y,w,big}=box;c.save();c.globalAlpha=a;
  if(big&&n.k==='pass'){const s=ease(age/.5);txt(c,head,W/2,H*.36,{size:Math.round(Math.min(W*.11,64)*(.6+.4*s)),font:'Speed,Arial Black,sans-serif',w:900,color:col,ol:8});txt(c,fit(c,n.title,W*.8,20),W/2,H*.36+Math.min(W*.08,48),{size:20});txt(c,n.msg,W/2,H*.36+Math.min(W*.14,86),{size:26,color:'#9ef0b8',w:900})}
  else{txt(c,head,x,y,{size:big?15:12,color:col,w:900,align:big?'center':'left'});txt(c,fit(c,n.title,w,big?20:15),x,y+(big?24:19),{size:big?20:15,align:big?'center':'left'});txt(c,n.msg,x,y+(big?48:37),{size:big?15:12,color:'#d7dbe2',w:700,align:big?'center':'left'})}
  c.restore();return a>.05}

/* ---------- MINIMAL HUD: head-locked, small, one corner (Ray-Ban Display style) ---------- */
function drawMinimal(c,W,H,pk,view){const s=Math.min(W*.46,280),x=W-s-Math.max(16,W*.04),y=(view.bottom||H-Math.max(90,H*.16))-s*.78-12,pad=14;
  /* the panel is light-on-transparent: on real see-through optics black is invisible, so no solid backgrounds */
  c.save();c.globalAlpha=.9;c.fillStyle='rgba(10,12,16,.38)';c.strokeStyle='rgba(255,255,255,.22)';c.lineWidth=1.5;c.beginPath();c.roundRect(x,y,s,s*.62,18);c.fill();c.stroke();c.restore();
  if(drawNotice(c,W,H,pk,{x:x+pad,y:y+pad+8,w:s-pad*2}))return;
  if(!pk.mission){txt(c,'No mission with a place',x+s/2,y+s*.31,{size:14,w:700});return}
  const n=pk.nav,col=pk.mission.color;
  txt(c,fit(c,pk.mission.title.toUpperCase(),s-pad*2,12,900),x+pad,y+pad+6,{size:12,w:900,color:col,align:'left',ol:3});
  if(!n)return;
  const ax=x+pad+26,ay=y+s*.31+6,big=n.arrival==='arrived'||n.arrival==='verifying';
  if(big){c.save();c.strokeStyle='#ffdb50';c.lineWidth=4;c.beginPath();c.arc(ax,ay,20,0,7);c.stroke();c.restore()}else arrow(c,ax,ay,22,n.turn&&n.turn.in_m<25?(n.turn.dir==='left'?-90:90):n.guide_rel,'#fff');
  txt(c,big?'HERE':fmtD(n.walk_m),x+pad+58,ay-6,{size:30,w:900,align:'left',font:'Speed,Arial Black,sans-serif'});
  txt(c,n.arrival==='verifying'?'Checking arrival…':n.arrival==='arrived'?'Arrived':n.arrival==='weak'?'GPS too weak to confirm':n.arrival==='no-signal'?'GPS lost · last known':turnTxt(n.turn),x+pad+58,ay+20,{size:12,w:700,align:'left',color:'#d7dbe2'});
  txt(c,(n.route_kind==='walk'?'walk':'route')+' '+fmtD(n.walk_m)+' · direct '+fmtD(n.dist_m),x+pad,y+s*.62-pad-17,{size:11,w:700,align:'left',color:'#c9ced6'});
  txt(c,'+'+SM.money(pk.mission.reward)+'  ·  '+n.eta_min+' min',x+pad,y+s*.62-pad,{size:12,w:800,align:'left',color:'#9ef0b8'})}

/* ---------- SPATIAL: world-anchored waypoint + route on the ground (Spectacles / phone AR style) ---------- */
const UNRELIABLE_M=35;
function drawSpatial(c,W,H,pk,view){const n=pk.nav,m=pk.mission,t=Date.now()/1000;
  if(n&&pk.gps&&(pk.gps.lost||pk.gps.acc_m>UNRELIABLE_M)){/* never draw a marker we can't place honestly */
    txt(c,m?fit(c,m.title.toUpperCase(),W*.7,13,900):'',W/2,view.top+18,{size:13,w:900,color:m?m.color:'#fff',ol:3});
    txt(c,pk.gps.lost?'Tracking lost · markers hidden':'GPS ±'+Math.round(pk.gps.acc_m)+' m · markers hidden until it improves',W/2,view.top+38,{size:14,w:800,color:'#ffb35c'});
    txt(c,'walk '+fmtD(n.walk_m)+' · direct '+fmtD(n.dist_m),W/2,view.top+58,{size:13,w:700,color:'#d7dbe2'});
    drawNotice(c,W,H,pk,{x:W/2,y:Math.max(view.top+80,H*.24),w:W*.8,big:true});return}
  if(n&&n.ahead&&n.ahead.length>1&&n.arrival!=='arrived'){/* chevrons along the walking route, every ~6 m, nearest 120 m */
    const U=ARCORE.util,pts=n.ahead.map(([la,lo])=>({x:lo,y:la}));let accum=0;
    for(let i=1;i<pts.length&&accum<120;i++){const a=pts[i-1],b=pts[i],L=U.dist(a,b),br=U.bearing(a,b);for(let s=(6-accum%6)%6;s<L&&accum+s<120;s+=6){const k=s/L,p={x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k},q=view.project(p,0);if(!q)continue;
      const sz=Math.max(5,Math.min(26,q.scale*1.1)),al=Math.max(.15,1-(accum+s)/130);c.save();c.globalAlpha=al*(.75+.25*Math.sin(t*4-(accum+s)/6));c.translate(q.x,q.y);c.rotate((br-view.head)*D2R);c.scale(1,.45);
      c.beginPath();c.moveTo(-sz,sz*.5);c.lineTo(0,-sz*.5);c.lineTo(sz,sz*.5);c.lineWidth=Math.max(2,sz/3.2);c.strokeStyle='rgba(0,0,0,.45)';c.stroke();c.lineWidth=Math.max(1.5,sz/4.5);c.strokeStyle=m?m.color:'#ffdb50';c.stroke();c.restore()}accum+=L}}
  if(m&&pk.target){const T={x:pk.target.lon,y:pk.target.lat},g=view.project(T,0),top=view.project(T,Math.min(40,8+n.dist_m*.05));
    const onScreen=g&&top&&top.x>-40&&top.x<W+40&&Math.abs(n.rel)<view.hfov/2+5;
    if(onScreen){const pulse=.5+.5*Math.sin(t*3);c.save();const gr=c.createLinearGradient(0,top.y,0,g.y);gr.addColorStop(0,m.color);gr.addColorStop(1,'rgba(255,255,255,0)');c.globalAlpha=.55;c.fillStyle=gr;const bw=Math.max(3,Math.min(18,top.scale*.6));c.fillRect(top.x-bw/2,top.y,bw,Math.max(0,g.y-top.y));c.restore();
      const r=Math.max(12,Math.min(34,top.scale*1.3));c.save();c.translate(top.x,top.y);c.rotate(Math.PI/4);c.fillStyle=m.color;c.strokeStyle='#fff';c.lineWidth=3;c.shadowColor=m.color;c.shadowBlur=14+10*pulse;c.fillRect(-r/2,-r/2,r,r);c.shadowBlur=0;c.strokeRect(-r/2,-r/2,r,r);c.restore();
      const ly=Math.max(view.top+86,top.y-r-14);txt(c,fmtD(n.dist_m),top.x,ly,{size:Math.max(15,Math.min(26,r*.9)),w:900,font:'Speed,Arial Black,sans-serif'});if(ly-22>view.top+60)txt(c,fit(c,m.title,220,13),top.x,ly-22,{size:13,w:700,color:'#e8ebf0'})}
    else{/* edge indicator when the objective is outside the field of view */
      const side=n.rel<0?-1:1,ex=side<0?34:W-34,ey=H*.48;arrow(c,ex,ey,20,side*90,m.color);txt(c,fmtD(n.dist_m),ex-side*4,ey+34,{size:14,w:900,align:side<0?'left':'right'});txt(c,'Objective',ex-side*4,ey+52,{size:11,w:700,align:side<0?'left':'right',color:'#d7dbe2'})}}
  /* top line: mission + next instruction, short */
  if(m&&n){txt(c,fit(c,m.title.toUpperCase(),W*.7,13,900),W/2,view.top+18,{size:13,w:900,color:m.color,ol:3});
    txt(c,n.arrival==='arrived'?'You’re there':n.arrival==='verifying'?'Checking arrival…':n.arrival==='no-signal'?'GPS lost · showing last known':n.arrival==='weak'?'GPS too weak to confirm arrival':turnTxt(n.turn)+' · '+fmtD(n.walk_m)+' walk',W/2,view.top+38,{size:15,w:800});if(n.route_kind==='walk')txt(c,'direct '+fmtD(n.dist_m),W/2,view.top+56,{size:11,w:700,color:'#c9ced6'})}
  drawNotice(c,W,H,pk,{x:W/2,y:Math.max(view.top+80,H*.24),w:W*.8,big:true})}

/* ---------- adapters ---------- */
const ADAPTERS={
 phone:{name:'iPhone · camera AR',status:'implemented',mode:'spatial',caps:{camera:'getUserMedia (rear camera, needs HTTPS and permission)',heading:'compass (DeviceOrientation)',position:'GPS (Geolocation API)',display:'full screen'},
   real:'Runs in Safari on iPhone. Inside claude.ai the camera and GPS are usually blocked, so it falls back to the 3D map view.',draw:drawSpatial},
 rayban:{name:'Meta Ray-Ban Display',status:'simulated',mode:'minimal',caps:{display:'small monocular in-lens display, head-locked (not world-anchored)',input:'Meta Neural Band gestures',position:'from the paired phone'},
   real:'Meta opened display access in developer preview (May 2026) via the Wearables Device Access Toolkit (native iOS/Android, display + camera + audio) and Web Apps (HTML/CSS/JS loaded by URL, no camera). This HUD is laid out for that kind of small head-locked panel; it has not run on the glasses.',draw:drawMinimal},
 spectacles:{name:'Snap Spectacles',status:'simulated',mode:'spatial',caps:{display:'see-through stereo AR, world-anchored content',position:'Location API (GNSS / fused), north-aligned orientation',nav:'Navigation Kit (distance and direction to places)'},
   real:'A real build is a Lens made in Lens Studio (TypeScript) using the Location API and Navigation Kit, fed the same packet. Not built or tested on Spectacles yet.',draw:drawSpatial},
 generic:{name:'Future glasses (adapter template)',status:'template',mode:'minimal',caps:{contract:'render(packet) · packet v1 JSON · optional: notify(), haptic()'},real:'Any new device implements draw/render for the v1 packet. Nothing else in SANMODE changes.',draw:drawMinimal}};
window.ARADAPTERS=ADAPTERS;window.ARDRAW={drawMinimal,drawSpatial,fmtD};
})();
