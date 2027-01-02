// Stickers, page templates, shape fill, mirrored drawing and movable geometry tools for notebook-editor.html.
(()=>{
const css=document.createElement('style');css.textContent=`
.geo text{pointer-events:none}#pop>.wide{width:100%;margin:0 0 6px}
.stk{width:64px;height:64px;border-radius:12px;background:#fff;padding:6px}.stk img{width:100%;height:100%;object-fit:contain}
.geo{position:fixed;z-index:4;left:0;top:0;width:0;height:0;color:#1c6fd0;direction:ltr}.geo svg{position:absolute;overflow:visible;width:1px;height:1px;pointer-events:none;stroke-width:1}
.geo .grab{pointer-events:auto;touch-action:none;cursor:move;fill:transparent;stroke:none}.geo .body{fill:#9cc4ef33;stroke:currentColor}.geo text{font:11px system-ui;fill:currentColor;stroke:none;text-anchor:middle}
.geo button{position:absolute;translate:-50% -50%;width:36px;height:36px;background:#1c6fd0;color:#fff;touch-action:none}.geo .label{position:absolute;translate:-50% -50%;font:13px system-ui;white-space:nowrap;pointer-events:none}
.chipbar{position:fixed;z-index:8;top:calc(env(safe-area-inset-top,0px) + 60px);left:50%;translate:-50% 0;display:flex;gap:6px;align-items:center;padding:4px 12px;border-radius:22px;background:var(--pop);box-shadow:0 6px 20px var(--sh);direction:rtl;white-space:nowrap}`;
document.head.append(css);
const redraw=()=>{for(const k in live)draw(+k)};
const menu=(title)=>{pop.className='';pop.style.display='block';pop.innerHTML='';const b=document.createElement('b');b.textContent=title;pop.append(b);const row=document.createElement('div');row.className='row';pop.append(row);return row};
const bounds=q=>{const X=q.map(a=>a[0]),Y=q.map(a=>a[1]);return[Math.min(...X),Math.min(...Y),Math.max(...X),Math.max(...Y)]};
// Page units of the middle of what is on screen.
const centre=()=>[(view.scrollLeft+view.clientWidth/2)*1000/W,Math.max(100,Math.min(1300,(view.scrollTop+view.clientHeight/2-cur*(H+G))*1000/W))];

/* Stickers and own elements */
const svg=body=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">${body}</svg>`);
const tag=(text,color)=>svg(`<rect x="1" y="6" width="22" height="12" rx="3" fill="${color}"/><text x="12" y="14.6" font-size="7" font-family="system-ui,sans-serif" font-weight="bold" text-anchor="middle" fill="#fff">${text}</text>`);
const STICKERS=[
  ['نجمة',svg('<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.5 5.8 21l1.4-7L2 9.3l7-.8z" fill="#ffd33d" stroke="#b98900"/>')],
  ['صح',svg('<circle cx="12" cy="12" r="10" fill="#2e9d62"/><path d="M7 12.5l3.5 3.5L17 9" stroke="#fff" stroke-width="2.6"/>')],
  ['خطأ',svg('<circle cx="12" cy="12" r="10" fill="#d64545"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.6"/>')],
  ['قلب',svg('<path d="M12 21C4 15 2 11 3 7.5 4.500 3 10 3 12 7c2-4 7.500-4 9 .5 1 3.500-1 7.500-9 13.500z" fill="#e8577e"/>')],
  ['فكرة',svg('<path d="M12 2a7 7 0 00-4 12.700V17h8v-2.300A7 7 0 0012 2z" fill="#ffe27a" stroke="#a87b00"/><path d="M9 20h6M10 22.500h4" stroke="#555"/>')],
  ['سؤال',svg('<circle cx="12" cy="12" r="10" fill="#2f6df6"/><path d="M9 9a3 3 0 115 2.300c-1.300.900-2 1.400-2 2.900M12 17.500v.1" stroke="#fff" stroke-width="2.4"/>')],
  ['تنبيه',svg('<path d="M12 2L23 21H1z" fill="#eca23a"/><path d="M12 9v5M12 17.500v.1" stroke="#fff" stroke-width="2.4"/>')],
  ['سهم',svg('<path d="M3 9h10V4l9 8-9 8v-5H3z" fill="#5bc4da" stroke="#27798c"/>')],
  ['مهم',tag('مهم','#d64545')],['راجع',tag('راجع','#2f6df6')],['ممتاز',tag('ممتاز','#2e9d62')],['تعريف',tag('تعريف','#7b5cd6')]];
const place=(items)=>{const p=cur,before=snap(p);(pages[p]||=[]).push(...items);sel=items;commit(p,before);pop.style.display='none';if(S.tool!='lasso'){S.tool='lasso';save();bar()}};
let elements=[];try{elements=JSON.parse(localStorage.nbE||'[]')}catch(e){}
const saveElements=()=>{try{localStorage.nbE=JSON.stringify(elements);return true}catch(e){note('لا توجد مساحة لحفظ العنصر');return false}};
function stickers(){ed?.done();const row=menu('ملصقات وعناصر');
  for(const[label,src]of STICKERS)row.append(btn(`<img src="${src}" alt="">`,()=>{const[x,y]=centre();place([{t:'image',layer:S.layer,src,a:1,q:[[x-60,y-60],[x+60,y+60]]}])},'stk',label));
  const own=menu_('عناصري');
  elements.forEach((el,i)=>{own.append(btn(`عنصر ${i+1}`,()=>{const[x,y]=centre();place(structuredClone(el).map(o=>({...o,layer:S.layer,q:o.q.map(([a,b,r])=>[a+x,b+y,r])})))},'wide'),
    btn('✕',()=>{elements.splice(i,1);saveElements();stickers()},'',`حذف العنصر ${i+1}`))});
  own.append(btn('حفظ التحديد الحالي كعنصر',()=>{const chosen=sel.filter(o=>o.t!='tpl');if(!chosen.length)return note('حدد رسماً بأداة «تحديد ونقل» أولاً');
    const[l,t,r,b]=bounds(chosen.flatMap(o=>o.q)),cx=(l+r)/2,cy=(t+b)/2;elements.push(chosen.map(({au,sr,...o})=>({...o,q:o.q.map(([a,b,p])=>[a-cx,b-cy,p])})));if(saveElements())stickers()},'wide'))}
const menu_=title=>{const b=document.createElement('b');b.textContent=title;const row=document.createElement('div');row.className='row';pop.append(b,row);return row};

/* Page templates: a locked background kept with the page */
const L=(x,a,b,c,d,col='#b9c3d6',w=1.5)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(a,b);x.lineTo(c,d);x.stroke()};
const title=(x,text,at,y)=>{x.fillStyle='#5b6880';x.font='bold 22px system-ui';x.textAlign='center';x.textBaseline='middle';x.direction='rtl';x.fillText(text,at,y)};
const TEMPLATES={
  cornell:['كورنيل',x=>{L(x,40,130,960,130);L(x,700,130,700,1100);L(x,40,1100,960,1100);title(x,'الأسئلة والكلمات المفتاحية',830,155);title(x,'الملاحظات',370,155);title(x,'الخلاصة',500,1130)}],
  todo:['قائمة مهام',x=>{title(x,'المهام',500,90);for(let y=170;y<1360;y+=62){L(x,60,y,880,y,'#d5dbe6');x.strokeStyle='#8795ad';x.strokeRect(905,y-34,26,26)}}],
  week:['جدول أسبوعي',x=>{['السبت','الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة'].forEach((d,i)=>{const y=70+i*185;L(x,40,y,960,y);title(x,d,890,y+30)});L(x,40,1365,960,1365);L(x,820,70,820,1365)}],
  music:['مدرج موسيقي',x=>{for(let s=90;s<1330;s+=130)for(let i=0;i<5;i++)L(x,60,s+i*16,940,s+i*16,'#8795ad',1)}],
  story:['لوحة قصة',x=>{for(let r=0;r<3;r++)for(const cx of[60,520]){x.strokeStyle='#8795ad';x.lineWidth=2;const y=80+r*440;x.strokeRect(cx,y,420,300);for(const dy of[340,375])L(x,cx,y+dy,cx+420,y+dy,'#d5dbe6')}}]};
function templates(){ed?.done();if(PDF)return note('القوالب للدفاتر، لا لملفات PDF');const row=menu('قالب الصفحة '+(cur+1));
  const set=key=>{const p=cur,before=snap(p),rest=(pages[p]||[]).filter(o=>o.t!='tpl');if(key)rest.unshift({t:'tpl',k:key,layer:1,c:'#000000',s:1,a:1,q:[[-9999,-9999]]});pages[p]=rest;sel=[];commit(p,before);pop.style.display='none'};
  for(const[key,[label]]of Object.entries(TEMPLATES))row.append(btn(label,()=>set(key),'wide'));row.append(btn('بدون قالب',()=>set(null),'wide'))}

/* Fill for closed shapes */
const outline=o=>{if(!o.poly&&['rect','ellipse','tri'].includes(o.t)){const[a,b]=o.q[0],[c,d]=o.q.at(-1);
    return o.t=='rect'?[[a,b],[c,b],[c,d],[a,d]]:o.t=='tri'?[[(a+c)/2,b],[c,d],[a,d]]:Array.from({length:60},(_,i)=>[(a+c)/2+Math.abs(c-a)/2*Math.cos(i/30*Math.PI),(b+d)/2+Math.abs(d-b)/2*Math.sin(i/30*Math.PI)])}
  if(!FREE.includes(o.t)||o.t=='hl'||o.q.length<3)return null;
  const[l,t,r,b]=bounds(o.q),size=Math.hypot(r-l,b-t),gap=Math.hypot(o.q[0][0]-o.q.at(-1)[0],o.q[0][1]-o.q.at(-1)[1]);
  return size>30&&gap<=Math.max(20,size*.15)?o.q:null};
const itemBase=item;item=function(x,o,p){
  if(o.t=='tpl'){x.save();x.setLineDash([]);x.globalAlpha=1;TEMPLATES[o.k]?.[1](x);x.restore();return}
  const shape=o.fill&&outline(o);if(shape){x.save();x.globalAlpha=.55;x.globalCompositeOperation='multiply';x.fillStyle=o.fill;x.beginPath();shape.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();x.restore()}
  itemBase(x,o,p)};
let bucket=null,chip=null;
const endBucket=()=>{bucket=null;chip?.remove();chip=null};
function fill(){ed?.done();pop.style.display='none';stopSymmetryChip();endBucket();bucket='#ffd60a';chip=document.createElement('div');chip.className='chipbar';
  chip.append('المس داخل الشكل');
  for(const color of['#ffd60a','#5bc4da','#7fd68a','#f59ac0','#da4733','#2f6df6','']){const b=btn(color?'':'∅',()=>{bucket=color||'none';chip.querySelectorAll('.dot').forEach(d=>d.classList.toggle('sel',d==b))},'dot'+(color==bucket?' sel':''),color||'إزالة التعبئة');b.style.background=color;chip.append(b)}
  chip.append(btn('تم',endBucket,'wide'));document.body.append(chip)}
view.addEventListener('pointerdown',e=>{if(!bucket||!e.target.dataset?.p)return;e.stopPropagation();e.preventDefault();
  const c=e.target,r=c.getBoundingClientRect(),p=+c.dataset.p,m=[(e.clientX-r.left+c.ox)*1000/W,(e.clientY-r.top+c.oy)*1000/W];
  const hit=[...visible(pages[p]||[])].reverse().find(o=>layerOf(o)==S.layer&&outline(o)&&inside(m,outline(o)));if(!hit)return;
  const before=snap(p);if(bucket=='none')delete hit.fill;else hit.fill=bucket;commit(p,before)},true);

/* Mirrored drawing around the page's middle lines */
let sym=null,symChip=null;
const MIRRORS={v:[[-1,1]],h:[[1,-1]],both:[[-1,1],[1,-1],[-1,-1]]};
const mirrored=o=>MIRRORS[sym].map(([sx,sy])=>({...structuredClone(o),q:o.q.map(([a,b,r])=>[sx<0?1000-a:a,sy<0?1414-b:b,r])}));
const drawable=o=>!['image','text','sticky','tpl','laser'].includes(o.t);
const stopSymmetryChip=()=>{sym=null;symChip?.remove();symChip=null;redraw()};
function symmetry(){ed?.done();const row=menu('الرسم المتماثل');
  for(const[key,label]of[['v','يمين ويسار'],['h','أعلى وأسفل'],['both','أربع جهات']])row.append(btn(label,()=>{endBucket();stopSymmetryChip();sym=key;pop.style.display='none';
    symChip=document.createElement('div');symChip.className='chipbar';symChip.append('التماثل: '+label,btn('إيقاف',stopSymmetryChip,'wide'));document.body.append(symChip);redraw()},'wide'))}

/* Movable ruler, set square, protractor and compass */
const tools=new Set();
const rotate=([x,y],a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
// Same centimetre as the editor's own measuring line: 47.6 page units.
const ticks=(from,to,y,dir)=>{let out='';const gap=47.6*W/1000/5;for(let i=0,x=from;x<=to;x+=gap,i++)out+=`<path d="M${x} ${y}v${dir*(i%5?7:12)}" stroke="currentColor"/>`+(i%5||!i?'':`<text x="${x}" y="${y+dir*23}">${i/5}</text>`);return out};
function geometry(kind){
  pop.style.display='none';const el=document.createElement('div');el.className='geo';document.body.append(el);
  const g={el,x:view.clientWidth/2,y:view.clientHeight/2,a:0,edges:[],r:120};tools.add(g);
  const art=document.createElementNS('http://www.w3.org/2000/svg','svg');el.append(art);
  const handle=(text,label,at,move)=>{const b=btn(text,null,'',label);el.append(b);g.handles.push([b,at]);if(move){b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);b.on=true};b.onpointermove=e=>{if(b.on)move(e)};b.onpointerup=b.onpointercancel=()=>b.on=false}return b};
  g.handles=[];const label=document.createElement('span');label.className='label';el.append(label);
  const turn=e=>{let deg=Math.round(Math.atan2(e.clientY-g.y,e.clientX-g.x)*180/Math.PI);const near15=Math.round(deg/15)*15;if(Math.abs(deg-near15)<3)deg=near15;g.a=deg*Math.PI/180;update()};
  if(kind=='ruler'){art.innerHTML=`<rect class="body" x="-285" y="-36" width="570" height="72"/><rect class="grab" x="-285" y="-22" width="570" height="44"/>${ticks(-266,266,-36,1)}`;g.edges=[[[-285,-36],[285,-36]],[[-285,36],[285,36]]];handle('⟳','تدوير المسطرة',[250,0],turn)}
  if(kind=='square'){art.innerHTML=`<path class="body" d="M-130 90H170L-130 -210Z"/><path class="grab" d="M-112 72H126L-112 -166Z"/>${ticks(-130,150,90,-1)}`;g.edges=[[[-130,90],[170,90]],[[-130,90],[-130,-210]],[[-130,-210],[170,90]]];handle('⟳','تدوير المثلث',[90,55],turn)}
  if(kind=='protractor'){let marks='';for(let d=0;d<=180;d+=10){const[a,b]=rotate([200,0],-d*Math.PI/180);marks+=`<path d="M${a} ${b}L${a*.92} ${b*.92}" stroke="currentColor"/>`+(d%30?'':`<text x="${a*.82}" y="${b*.82}">${d}</text>`)}
    art.innerHTML=`<path class="body" d="M-200 0A200 200 0 01200 0Z"/><path class="grab" d="M-180 -16A180 180 0 01180 -16Z"/>${marks}<path d="M0 -10V10M-10 0H10" stroke="currentColor"/>`;g.edges=[[[-200,0],[200,0]]];handle('⟳','تدوير المنقلة',[0,-60],turn)}
  if(kind=='compass'){handle('✛','تحريك مركز الفرجار',[0,0],e=>{g.x=e.clientX;g.y=e.clientY;update()});
    handle('↔','تغيير نصف القطر',null,e=>{g.r=Math.max(25,Math.min(500,Math.hypot(e.clientX-g.x,e.clientY-g.y)));g.a=Math.atan2(e.clientY-g.y,e.clientX-g.x);update()});
    handle('○','رسم الدائرة',[0,44],null).onclick=()=>{const c=live[cur];if(!c)return;const r=c.getBoundingClientRect(),cx=(g.x-r.left+c.ox)*1000/W,cy=(g.y-r.top+c.oy)*1000/W,rr=g.r*1000/W,k=cfg('ellipse'),before=snap(cur);
      (pages[cur]||=[]).push({t:'ellipse',layer:S.layer,c:k.c,s:k.s,a:k.a,q:[[cx-rr,cy-rr],[cx+rr,cy+rr]]});commit(cur,before)}}
  handle('✕','إغلاق الأداة',kind=='compass'?[0,-44]:kind=='protractor'?[0,-28]:[kind=='ruler'?-250:-60,kind=='ruler'?0:40]).onclick=()=>{tools.delete(g);el.remove()};
  function update(){el.style.transform=`translate(${g.x}px,${g.y}px)`;art.style.transform=kind=='compass'?'':`rotate(${g.a}rad)`;
    for(const[b,at]of g.handles){const[x,y]=at?(kind=='compass'?at:rotate(at,g.a)):rotate([g.r,0],g.a);b.style.left=x+'px';b.style.top=y+'px'}
    if(kind=='compass'){art.innerHTML=`<circle r="${g.r}" fill="none" stroke="currentColor" stroke-dasharray="6 6"/><path d="M0 0L${rotate([g.r,0],g.a)}" stroke="currentColor"/>`}
    const[tx,ty]=kind=='compass'?[0,-g.r-16]:rotate([0,kind=='protractor'?-110:kind=='square'?20:0],g.a);label.style.left=tx+'px';label.style.top=ty+'px';
    label.textContent=kind=='compass'?(g.r*1000/W/47.6).toFixed(1)+' cm':((-Math.round(g.a*180/Math.PI)%360+360)%360)+'°'}
  let last=null;art.addEventListener('pointerdown',e=>{if(!e.target.classList.contains('grab'))return;e.preventDefault();e.target.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY]});
  art.addEventListener('pointermove',e=>{if(!last)return;g.x+=e.clientX-last[0];g.y+=e.clientY-last[1];last=[e.clientX,e.clientY];update()});
  for(const n of['pointerup','pointercancel'])art.addEventListener(n,()=>last=null);
  update()}
// A freehand stroke drawn along a tool's edge is laid exactly on that edge.
function along(p,o){const c=live[p];if(!c||!tools.size||!FREE.includes(o.t)||o.q.length<2)return null;
  const r=c.getBoundingClientRect(),k=W/1000,screen=o.q.map(([a,b])=>[r.left-c.ox+a*k,r.top-c.oy+b*k]);
  for(const g of tools)for(const edge of g.edges){const[[ax,ay],[bx,by]]=edge.map(pt=>{const[x,y]=rotate(pt,g.a);return[x+g.x,y+g.y]}),dx=bx-ax,dy=by-ay,len=dx*dx+dy*dy;
    const project=([x,y])=>{const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/len));return[ax+t*dx,ay+t*dy]};
    if(!screen.every(s=>{const q=project(s);return Math.hypot(s[0]-q[0],s[1]-q[1])<30}))continue;
    const unit=([x,y],i)=>[(x-r.left+c.ox)/k,(y-r.top+c.oy)/k,o.q[i][2]];
    return{...o,poly:true,shape:'line',q:[unit(project(screen[0]),0),unit(project(screen.at(-1)),o.q.length-1)]}}
  return null}
function geometryMenu(){ed?.done();const row=menu('أدوات هندسية');for(const[key,label]of[['ruler','مسطرة'],['square','مثلث قائم'],['protractor','منقلة'],['compass','فرجار']])row.append(btn(label,()=>geometry(key),'wide'))}

// New strokes are straightened against a tool, then mirrored.
const commitBase=commit;commit=function(p,before){const old=JSON.parse(before).length,a=pages[p]||[];
  if(a.length==old+1&&drawable(a.at(-1))){const snapped=along(p,a.at(-1));if(snapped)a[a.length-1]=snapped;if(sym){const copies=mirrored(a.at(-1));a.push(...copies);commitBase(p,before);return}}
  commitBase(p,before)};
const drawBase=draw;draw=function(p,extra){const snapped=extra&&tools.size?along(p,extra):null,shown=snapped||extra;drawBase(p,shown);const c=live[p];if(!c||!sym)return;const x=c.getContext('2d');
  if(shown&&drawable(shown))for(const m of mirrored(shown))item(x,m,p);
  x.save();x.globalAlpha=.6;x.setLineDash([10,10]);x.strokeStyle='#1c6fd0';x.lineWidth=1.5;x.beginPath();if(sym!='h'){x.moveTo(500,0);x.lineTo(500,1414)}if(sym!='v'){x.moveTo(0,707);x.lineTo(1000,707)}x.stroke();x.restore()};

$('#hist [aria-label="المزيد"]').addEventListener('click',()=>{
  for(const[label,fn]of[['ملصقات وعناصر',stickers],['قالب الصفحة',templates],['تعبئة الأشكال',fill],['الرسم المتماثل',symmetry],['أدوات هندسية',geometryMenu]])pop.append(btn(label,fn,'wide'))});
})();
