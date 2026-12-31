(() => {

function lightTheme(surface) {
  const scheme = getComputedStyle(surface).colorScheme;
  if (scheme === 'light' || scheme === 'dark') return scheme === 'light';
  const theme = surface.closest('.light,.dark,[data-theme="light"],[data-theme="dark"]');
  return theme ? theme.matches('.light,[data-theme="light"]') : matchMedia('(prefers-color-scheme: light)').matches;
}

function mountNeuralBackground(surface){
const canvas=document.createElement('canvas');
const originalPosition=surface.style.position, originalIsolation=surface.style.isolation;
if(getComputedStyle(surface).position==='static')surface.style.position='relative';
surface.style.isolation='isolate';
Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:'-1',pointerEvents:'none',opacity:'0.7'});
canvas.setAttribute('aria-hidden','true');
canvas.dataset.codexNeuralBackground = '';
surface.prepend(canvas);
const layoutSeed=crypto.getRandomValues(new Uint32Array(1))[0];
let animation;
let count, interactions = 0;
const ctx = canvas.getContext('2d');
const staticLayer = document.createElement('canvas');
const ink = staticLayer.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let width, height, nodes, edges, waves = [], nextIdle = 0, lastScale, lastLight;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function resize(force=false) {
  const w=surface.clientWidth,h=surface.clientHeight;
  if(!w || !h) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  const light=lightTheme(surface);
  if(force!==true && width===w && height===h && scale===lastScale && light===lastLight) return;
  width=w; height=h; lastScale=scale; lastLight=light;
  canvas.width = staticLayer.width = Math.round(width * scale);
  canvas.height = staticLayer.height = Math.round(height * scale);
  ctx.setTransform(canvas.width/width, 0, 0, canvas.height/height, 0, 0);
  ink.setTransform(canvas.width/width, 0, 0, canvas.height/height, 0, 0);
  // The cache only draws vectors. A 2D reset restores smoothing to true,
  // so this also detects a discarded backing store at 1x without readback.
  ink.imageSmoothingEnabled=false;
  let seed = layoutSeed;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const columns=clamp(Math.round(width/64),6,25);
  const rows=clamp(Math.round(height/58),6,18);
  const pitchX=width/columns,pitchY=height/rows;
  const minGap=.51*Math.min(pitchX,pitchY);
  nodes=[];
  // Regional caps and minimum spacing keep the branching texture fairly open.
  for(let row=0;row<rows;row++){
    for(let col=0;col<columns;col++){
      const right=(col+.5)/columns;
      if(random()>.58+.40*right) continue;
      const x=(col+.14+.72*random())*pitchX,y=(row+.14+.72*random())*pitchY;
      if(nodes.some(p=>Math.hypot(p.x-x,p.y-y)<minGap))continue;
      nodes.push({x,y,z:random(),links:[]});
    }
  }
  if(nodes.length<3)nodes=[{x:width*.2,y:height*.35,z:.4,links:[]},{x:width*.5,y:height*.6,z:.6,links:[]},{x:width*.8,y:height*.4,z:.8,links:[]}];
  count=nodes.length;
  edges = [];
  const unique = new Set();
  const metric = (a,b) => Math.hypot((a.x-b.x)/width, (a.y-b.y)/height, (a.z-b.z)*.115);
  function connect(i,j) {
    const key = Math.min(i,j)*count+Math.max(i,j);
    if (unique.has(key)) return;
    unique.add(key);
    const a=nodes[i], b=nodes[j], dx=b.x-a.x, dy=b.y-a.y;
    const depth=(a.z+b.z)*.5;
    const bend=(random()-.5)*.73;
    const duration=clamp(Math.hypot(dx,dy)/Math.max(140,width*.22),.085,.83);
    const edge={i,j,a,b,dx,dy,bend,duration,depth};
    edges.push(edge);
    a.links.push([j,duration]);
    b.links.push([i,duration]);
  }
  nodes.forEach((a,i) => {
    const nearby = nodes.map((b,j)=>[j,metric(a,b)]).filter(([j])=>j!==i).sort((a,b)=>a[1]-b[1]);
    const earlier=nearby.find(([j])=>j<i);
    if (earlier) connect(i,earlier[0]);
    nearby.slice(0,2+Math.floor(random()*3)).forEach(([j])=>connect(i,j));
    if (i%8===0) connect(i,nearby[Math.min(nearby.length-1,7+Math.floor(random()*5))][0]);
  });
  ink.fillStyle=light?'#f7f9fb':'#090f17';
  ink.fillRect(0,0,width,height);
  for (let i=0;i<900;i++) {
    const x=random()*width, y=random()*height;
    ink.fillStyle='rgba(106,155,178,'+(.012+random()*.10*x/width)+')';
    ink.fillRect(x,y,random()>.92?1.5:1,1);
  }
  for (const edge of [...edges].sort((a,b)=>a.depth-b.depth)) {
    ink.strokeStyle='rgba(87,160,177,'+((.024+edge.depth*.13)*(.72+.28*(edge.a.x+edge.b.x)/(2*width)))+')';
    ink.lineWidth=.45+edge.depth*.45;
    drawPath(ink,edge,0,1,10);
    if (edge.depth>.67 && edge.duration>.24) {
      ink.strokeStyle='rgba(94,125,170,.065)';
      drawPath(ink,{...edge,bend:edge.bend+.085},0,1,10);
    }
  }
  nodes.forEach(n=>{
    ink.fillStyle='rgba(111,170,186,'+(.10+n.z*.20)+')';
    dot(ink,n.x,n.y,.55+n.z);
  });
  waves=[];
  paintBase();
}
function paintBase(){
  // Replace the entire physical bitmap, including transparent pixels. Restore
  // the CSS-to-device transform on every frame before drawing the pulses.
  ctx.resetTransform();
  ctx.globalCompositeOperation='copy';
  ctx.drawImage(staticLayer,0,0);
  ctx.globalCompositeOperation='source-over';
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
}
function position(edge,t) {
  const {a,dx,dy,bend}=edge;
  const curve=Math.sin(t*Math.PI)*(1+.24*Math.sin(t*6.283))*bend;
  return [a.x+dx*t-dy*curve,a.y+dy*t+dx*curve];
}
function drawPath(target,edge,start,end,steps) {
  target.beginPath();
  target.moveTo(...position(edge,start));
  for(let k=1;k<=steps;k++) target.lineTo(...position(edge,start+(end-start)*k/steps));
  target.stroke();
}
function dot(target,x,y,r) { target.beginPath(); target.arc(x,y,r,0,Math.PI*2); target.fill(); }
function excite(x,y,interactive) {
  const source=nodes.reduce((best,n,i)=>Math.hypot(n.x-x,n.y-y)<Math.hypot(nodes[best].x-x,nodes[best].y-y)?i:best,0);
  const arrivals=Array(count).fill(Infinity);
  const visited=new Set();
  arrivals[source]=0;
  for(let step=0;step<count;step++){
    let v=-1;
    for(let i=0;i<count;i++) if(!visited.has(i)&&(v<0||arrivals[i]<arrivals[v])) v=i;
    visited.add(v);
    for(const [j,duration] of nodes[v].links) arrivals[j]=Math.min(arrivals[j],arrivals[v]+duration);
  }
  if (interactive) interactions++;
  waves.push({x,y,source,arrivals,start:performance.now()/1000,interactive});
  if(waves.length>7) waves.shift();
}
function render(ms) {
  animation=requestAnimationFrame(render);
  if(!nodes || ctx.isContextLost?.() || ink.isContextLost?.()) return;
  if(ink.imageSmoothingEnabled || lastScale!==Math.min(devicePixelRatio||1,2) ||
     staticLayer.width!==canvas.width || staticLayer.height!==canvas.height){
    resize(true);
    return;
  }
  const now=ms/1000;
  if (!reducedMotion.matches && now>=nextIdle) {
    const point=nodes[Math.floor(Math.random()*count)];
    excite(point.x,point.y,false);
    nextIdle=now+1.35+Math.random()*1.65;
  }
  paintBase();
  waves=waves.filter(w=>now-w.start<(w.interactive?5:2.8));
  for (const w of waves) {
    const age=Math.max(0,now-w.start);
    const peak=w.interactive?.85:.35;
    if(w.interactive && age<.65){
      const a=(1-age/.65)**2;
      ctx.fillStyle='rgba(177,249,243,'+a*.78+')';
      dot(ctx,w.x,w.y,2.2);
      if(!reducedMotion.matches){
        const source=nodes[w.source];
        ctx.strokeStyle='rgba(125,221,235,'+a*.6+')';
        ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(w.x,w.y);ctx.lineTo(source.x,source.y);ctx.stroke();
        ctx.beginPath();ctx.arc(w.x,w.y,3+age*34,0,Math.PI*2);ctx.stroke();
      }
    }
    edges.forEach(edge=>{
      const earlier=Math.min(w.arrivals[edge.i],w.arrivals[edge.j]);
      const t=(age-earlier)/edge.duration;
      if(t<0||t>1.9||reducedMotion.matches) return;
      const reverse=w.arrivals[edge.j]<w.arrivals[edge.i];
      const progress=clamp(t,0,1), tail=clamp(t-.49,0,1);
      const strength=peak*Math.exp(-earlier*.72)*Math.max(0,1-Math.max(0,t-1));
      if(tail<progress){
        ctx.lineWidth=1.1+edge.depth*.55;
        ctx.strokeStyle='rgba(62,157,181,'+strength*.26+')';
        drawPath(ctx,edge,reverse?1-tail:tail,reverse?1-progress:progress,6);
        ctx.lineWidth=.65+edge.depth*.5;
        ctx.strokeStyle='rgba(137,222,226,'+strength*.78+')';
        const tip=clamp(t-.19,0,1);
        drawPath(ctx,edge,reverse?1-tip:tip,reverse?1-progress:progress,4);
      }
    });
    nodes.forEach((n,i)=>{
      const t=age-w.arrivals[i];
      if(t<0||t>.56||(reducedMotion.matches&&i!==w.source))return;
      const a=peak*Math.exp(-t*6-w.arrivals[i]*.64);
      ctx.fillStyle='rgba(97,196,207,'+a*.16+')';dot(ctx,n.x,n.y,4+n.z*2);
      ctx.fillStyle='rgba(187,240,230,'+a*.86+')';dot(ctx,n.x,n.y,1+n.z);
    });
  }
}

function onPointer(event) {
  if (event.button !== 0 || event.composedPath().some(node => node?.dataset?.codexNeuralPet !== undefined)) return;
  pulseAt(event.clientX, event.clientY);
}
function pulseAt(clientX, clientY) {
  const rect = surface.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  if (rect.width && rect.height && x >= 0 && x <= rect.width && y >= 0 && y <= rect.height)
    excite(x*width/rect.width,y*height/rect.height,true);
}
surface.addEventListener('pointerdown', onPointer, {capture: true, passive: true});
const themeObserver = new MutationObserver(resize);
for(const node of [document.documentElement, document.body,surface])
  themeObserver.observe(node,{attributes:true,attributeFilter:['class','style','data-theme']});
const observer = new ResizeObserver(resize);
observer.observe(surface);
const restoreLayer=()=>resize(true);
canvas.addEventListener('contextrestored',restoreLayer);
staticLayer.addEventListener('contextrestored',restoreLayer);
window.addEventListener('resize',resize);
resize();
animation = requestAnimationFrame(render);
return {
  canvas,resize,
  pulseAt,
  status: () => ({ seed: layoutSeed, nodes: count, edges: edges.length, interactions, width, height }),
  dispose() {
    window.removeEventListener('resize',resize);
    canvas.removeEventListener('contextrestored',restoreLayer);
    staticLayer.removeEventListener('contextrestored',restoreLayer);
    observer.disconnect();
    themeObserver.disconnect();
    cancelAnimationFrame(animation);
    surface.removeEventListener('pointerdown', onPointer, true);
  canvas.remove();
  surface.style.position=originalPosition;
    surface.style.isolation = originalIsolation;
  }
};
}

let petFiles=typeof initialPet==='undefined'?{}:initialPet;
function mountPet(perch, composer, pulseAt) {
let source={};
try{source=JSON.parse(petFiles.source)||{}}catch{}
const number=(key,def,min,max)=>Number.isFinite(source[key])?Math.min(max,Math.max(min,source[key])):def;
const height=number('height',36,12,72), speed=number('speed',64,0,240);
const rest=number('restMs',850,0,60000),walk=number('walkMs',3800,100,60000);
const frameMs=number('frameMs',180,50,4000);
const frames=source.frames||{}, palette=source.palette||{};
const valid=f=>Array.isArray(f)&&f.length>0&&f.length<=96&&f.every(r=>typeof r==='string'&&r.length===f[0].length&&r.length>0&&r.length<=128&&
  [...r].every(c=>c==='.'||/^#[a-f0-9]{6}$/i.test(palette[c])))&&f.some(r=>/[^.]/.test(r));
const custom=valid(frames.idle);
const sequence=custom&&Array.isArray(frames.walk)?frames.walk.filter(valid):[];
const name=typeof source.name==='string'?source.name.trim().slice(0,40):'';
perch.title=name||'Axolotl';
perch.setAttribute('aria-label',perch.title);
const images={};
let removed=false, active, visualWidth=57, state='idle', lastStep=-1;
function fit(el,w,h){
  const scale=Math.min(height/h,110/w);
  visualWidth=Math.max(1,Math.round(w*scale));
  el.style.width=visualWidth+'px';el.style.height=Math.round(h*scale)+'px';
  perch.style.width=visualWidth+3+'px';perch.style.height=height+4+'px';
}
function display(){
  const view=(state==='click'?images.click:null)||(state==='idle'?images.idle:null)||images.pet||petCanvas;
  if(active!==view){
    if(active)active.style.display='none';
    active=view;
    active.style.display='block';
    fit(view,view.naturalWidth||view.width,view.naturalHeight||view.height);
  }
  return view;
}
for(const key of ['pet','idle','click']){
  if(!petFiles[key])continue;
  const image=new Image();
  image.className='pet-pixels';image.alt='';image.draggable=false;
  image.onload=()=>{
    if(removed||!image.naturalWidth||!image.naturalHeight)return;
    image.style.display='none';perch.append(image);images[key]=image;display();
  };
  image.src=petFiles[key];
}



const petCanvas=perch.querySelector('canvas');
const pixel=petCanvas.getContext('2d');
function drawPet({alert=false,blink=false,tailUp=false,step=-1}={}){
  if(custom){
    const special=tailUp?frames.tail:alert?frames.alert:blink?frames.blink:sequence[step];
    const art=valid(special)?special:frames.idle;
    petCanvas.width=art[0].length;petCanvas.height=art.length;
    for(let y=0;y<art.length;y++)for(let x=0;x<art[y].length;x++){
      const c=art[y][x];if(c==='.')continue;
      pixel.fillStyle=palette[c];pixel.fillRect(x,y,1,1);
    }
    if(active===petCanvas)fit(petCanvas,petCanvas.width,petCanvas.height);
    return;
  }
  const fill=(color,x,y,w,h)=>{pixel.fillStyle=color;pixel.fillRect(x,y,w,h);};
  const shift=alert?-1:0;
  pixel.clearRect(0,0,19,12);
  fill('#110e13',1,11,17,1);
  fill('#a34e43',tailUp?0:1,tailUp?5:8,4,2);
  fill('#e27c5b',3,7,10,3);
  fill('#c55b48',5,9,9,2);
  fill('#e98a65',7,10,2,1);
  fill('#e98a65',13,10,2,1);
  fill('#c35961',7,4+shift,3,1);
  fill('#e87c81',6,2+shift,2,1);
  fill('#d1666e',7,3+shift,3,1);
  fill('#d1666e',7,5+shift,3,1);
  fill('#f29770',10,3+shift,6,1);
  fill('#fab383',9,4+shift,8,4);
  fill('#ee936f',10,8+shift,6,1);
  fill('#2a252c',14,5+shift,blink?2:1,blink?1:2);
  fill('#e87e77',15,7+shift,2,1);
}
let petTimers=[];
let lastPetClick=-Infinity;
let frame, blinkTimer;
const petMotion=matchMedia('(prefers-reduced-motion: reduce)');
let distance=0, previousTime, resumeAt=0, restAt=0, initialized=false;
function upperEdgePose(width, travel){
  const margin=Math.min(Math.ceil(visualWidth/2)+6,width/2);
  const span=Math.max(1,width-2*margin);
  const phase=((travel%(2*span))+2*span)%(2*span);
  return {x:margin+(phase<=span?phase:2*span-phase),facing:phase<span?1:-1,length:2*span};
}
function crawl(time){
  const width=composer.clientWidth;
  if(!initialized){
    distance=Math.max(0,width-74);
    resumeAt=time+1400;
    restAt=resumeAt+walk;
    initialized=true;
  }
  const elapsed=Math.min(.05,(time-(previousTime??time))/1000);
  previousTime=time;
  const paused=petMotion.matches||perch.matches(':hover, :focus-visible, :active')||time-lastPetClick<750;
  if(!paused&&time>=resumeAt){
    if(time>=restAt){
      resumeAt=time+rest*(1+Math.random()*1.4);
      restAt=resumeAt+walk*(1+Math.random());
    }else distance+=elapsed*speed;
  }
  const pose=upperEdgePose(width,distance);
  distance%=pose.length;
  perch.style.left=pose.x+'px';
  const clicked=time-lastPetClick<580;
  state=clicked?'click':paused||time<resumeAt||!speed?'idle':'walk';
  const step=state==='walk'&&sequence.length?Math.floor(time/frameMs)%sequence.length:-1;
  if(step!==lastStep){lastStep=step;if(!clicked)drawPet({step})}
  const view=display();
  const lift=clicked&&!petMotion.matches&&view!==petCanvas?Math.round(5*Math.sin(Math.PI*(time-lastPetClick)/580)):0;
  view.style.transform='translateY('+(-lift)+'px) scaleX('+(pose.facing*(source.facing==='left'?-1:1))+')';
  frame = requestAnimationFrame(crawl);
}
frame = requestAnimationFrame(crawl);
drawPet();display();
function react(){
  lastPetClick=performance.now();
  petTimers.forEach(clearTimeout);
  drawPet({alert:true,tailUp:true});
  const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  petTimers=motion ? [
    setTimeout(()=>drawPet({alert:true}),145),
    setTimeout(()=>drawPet({alert:true,tailUp:true}),275),
    setTimeout(()=>drawPet(),580)
  ] : [setTimeout(()=>drawPet(),580)];
}

function onPetClick() {
  react();
  const rect = perch.getBoundingClientRect();
  pulseAt(rect.left + rect.width / 2, rect.bottom - 6);
}
perch.addEventListener('click', onPetClick);
const blinkInterval = setInterval(()=>{
  if(petTimers.length&&performance.now()-lastPetClick<650)return;
  drawPet({blink:true});
  blinkTimer = setTimeout(()=>{if(performance.now()-lastPetClick>=650)drawPet();},145);
},number('blinkMs',3900,600,60000));


return () => {
  removed=true;
  for(const image of Object.values(images))image.remove();
  petCanvas.style.display='block';petCanvas.width=19;petCanvas.height=12;
  cancelAnimationFrame(frame);
  clearInterval(blinkInterval);
  clearTimeout(blinkTimer);
  petTimers.forEach(clearTimeout);
  perch.removeEventListener('click', onPetClick);
};
}
const petStyles = ".perch{position:absolute;left:calc(100% - 38px);top:0;transform:translate(-50%,-100%);transform-origin:50% 100%;width:60px;height:40px;display:grid;place-items:end center;background:none;border:0;padding:0;overflow:visible;cursor:pointer}\n.perch:focus-visible{outline:1px solid #8fabaf;outline-offset:3px;border-radius:4px}\n.pet-pixels{width:57px;height:36px;image-rendering:pixelated;transform-origin:50% 100%;pointer-events:none}";
const key = Symbol.for('local.codex-neural-background');
window[key]?.dispose();
window[Symbol.for('local.codex-axolotl')]?.dispose();

let current;
let pendingFrame;
let disposed = false;
const activity = activityController(lightTheme);
let entries=0, refreshes=0, lastRead=0;

function findAnchors() {
  const transcripts = document.querySelectorAll(
    '[data-request-input-activity-root] > [data-app-action-timeline-scroll][data-mcp-app-scroll-host]');
  for (const transcript of transcripts) {
    if (!transcript.offsetWidth || !transcript.offsetHeight) continue;
    const footer = transcript.querySelector('[data-thread-scroll-footer]');
    const composerRoot = footer?.querySelector(
      '[data-codex-composer-root][data-composer-placement="thread"], form[data-thread-find-composer][data-composer-placement="thread"]');
    const composer = [...(composerRoot?.querySelectorAll('[data-composer-layout][data-composer-density]') ?? [])]
      .find(node => node.offsetWidth && node.offsetHeight);
    if (!composer) continue;
    let anchor = composer.parentElement;
    while (anchor !== composerRoot && getComputedStyle(anchor).position !== 'relative') {
      anchor = anchor.parentElement;
    }
    if (getComputedStyle(anchor).position !== 'relative') continue;
    const conversationId = composerRoot.querySelector('[data-above-composer-conversation-id]')
      ?.dataset.aboveComposerConversationId ?? location.pathname;
    return { surface: transcript.parentElement, composer, anchor, conversationId,
      mode: composerRoot.matches('form') ? 'chatgpt' : 'codex' };
  }

  // Fallback for Home / New Chat landing page (data-composer-placement="home")
  const homeRoots = document.querySelectorAll(
    '[data-codex-composer-root][data-composer-placement="home"], form[data-thread-find-composer][data-composer-placement="home"]');
  for (const composerRoot of homeRoots) {
    if (!composerRoot.offsetWidth || !composerRoot.offsetHeight) continue;
    const composer = [...composerRoot.querySelectorAll('[data-composer-layout][data-composer-density]')]
      .find(node => node.offsetWidth && node.offsetHeight);
    if (!composer) continue;
    let anchor = composer.parentElement;
    while (anchor && anchor !== composerRoot && getComputedStyle(anchor).position !== 'relative') {
      anchor = anchor.parentElement;
    }
    if (!anchor || getComputedStyle(anchor).position !== 'relative') continue;
    const surface = composerRoot.closest('[role="main"]') || composerRoot.closest('main');
    if (!surface || !surface.offsetWidth || !surface.offsetHeight) continue;
    return {
      surface,
      composer,
      anchor,
      conversationId: 'home:' + location.pathname,
      mode: composerRoot.matches('form') ? 'chatgpt-home' : 'codex-home'
    };
  }
  return {};
}

function inspect() {
  if (!current) return { attached: false };
  const { surface, composer, petHost, pet, background, mode } = current;
  const bounds = element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  };
  return {
    attached: surface.isConnected && petHost.isConnected,
    mode,
    entries, refreshes, lastRead,
    ...background.status(),
    canvasCount: document.querySelectorAll('[data-codex-neural-background]').length,
    petCount: document.querySelectorAll('[data-codex-neural-pet]').length,
    surface: bounds(surface),
    composer: bounds(composer),
    pet: bounds(pet),
  };
}

// The home scroller reserves gutters on both sides. Paint on the matching
// non-scrolling panel only when it covers precisely the same chat region.
function backdrop(surface,mode){
  if(!surface || !mode.endsWith('-home')) return surface;
  const parent=surface.parentElement;
  if(!parent || parent===document.body || !/auto|scroll/.test(getComputedStyle(surface).overflowY)) return surface;
  const a=surface.getBoundingClientRect(), b=parent.getBoundingClientRect();
  return ['left','right','top','bottom'].every(k=>Math.abs(a[k]-b[k])<1) ? parent : surface;
}

function attach() {
  pendingFrame = undefined;

  const { surface, composer, anchor, conversationId, mode } = findAnchors();
  const panel=backdrop(surface,mode);
  if (current && current.surface === surface && current.composer === composer &&
      current.conversationId === conversationId && current.petHost.parentElement === anchor &&
      current.background.canvas.parentElement===panel) return;

  current?.dispose();
  current = undefined;
  if (!anchor) return;

  const petHost = document.createElement('div');
  petHost.dataset.codexNeuralPet = '';
  const shadow = petHost.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { position: absolute; inset: 0 0 auto; display: block; height: 0; z-index: 1; pointer-events: none; }
      ${petStyles}
      .perch { pointer-events: auto; }
    </style>
    <button class="perch" type="button" aria-label="摸摸像素蝾螈" title="摸摸蝾螈">
      <canvas class="pet-pixels" width="19" height="12" aria-hidden="true"></canvas>
    </button>`;
  const pet = shadow.querySelector('.perch');
  const background = mountNeuralBackground(panel);
  anchor.append(petHost);
  let disposePet = mountPet(pet, composer, background.pulseAt);
  let removeCalendar;
  if(mode.endsWith('-home')) entries++;
  function refresh() {
    if(!mode.endsWith('-home')) return;
    if(!usageRows.length) { removeCalendar?.(); removeCalendar=null; return; }
    if(removeCalendar) { removeCalendar.refresh(); return; }
    try { removeCalendar = activity.mount(surface, composer); }
    catch { surface.querySelector(':scope > [data-axolotl-usage]')?.remove(); }
  }
  refresh();
  current = { surface, composer, conversationId, petHost, pet, background, mode, refresh, changePet(){
    disposePet();
    disposePet=mountPet(pet,composer,background.pulseAt);
  }, dispose() {
    removeCalendar?.();
    disposePet();
    petHost.remove();
    background.dispose();
  } };
}

function scheduleAttach() {
  if (!disposed && pendingFrame === undefined) pendingFrame = requestAnimationFrame(attach);
}

const observer = new MutationObserver(scheduleAttach);
observer.observe(document.body, {
  childList: true, subtree: true, attributes: true,
  attributeFilter: ['data-above-composer-conversation-id', 'data-composer-placement'],
});
window.addEventListener('resize', scheduleAttach);
function resume(){
  if(document.hidden || disposed) return;
  cancelAnimationFrame(pendingFrame);
  attach();
  current?.background.resize();
}
document.addEventListener('visibilitychange',resume);
window[key] = { inspect,
  setPet(files){petFiles=files;current?.changePet()},
  get homeEntry(){ return current?.mode.endsWith('-home') ? entries : 0; },
  update(rows,bytes) {
    lastRead=bytes;
    refreshes++;
    usageRows.length=0;
    for(const row of rows) usageRows.push(row);
    current?.refresh();
  },
  dispose() {
  disposed = true;
  observer.disconnect();
  cancelAnimationFrame(pendingFrame);
  window.removeEventListener('resize', scheduleAttach);
  document.removeEventListener('visibilitychange',resume);

  current?.dispose();
  delete window[key];
} };
attach();
return 'installed';

})()
