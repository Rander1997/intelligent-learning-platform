// Magnified writing window for notebook-editor.html: write large at the bottom, it lands small on the page.
(()=>{
const css=document.createElement('style');css.textContent=`
#zw{position:fixed;left:0;right:0;bottom:0;z-index:8;height:min(36vh,340px);display:flex;flex-direction:column;background:var(--pop);box-shadow:0 -6px 24px var(--sh);padding-bottom:env(safe-area-inset-bottom,0px);direction:rtl}
#zw .row{margin:4px 8px;flex-wrap:nowrap;overflow-x:auto}#zw canvas{position:static;flex:1;width:100%;min-height:0;touch-action:none;box-shadow:none}
#zwmark{position:absolute;z-index:2;border:2px solid #1c6fd0;background:#1c6fd014;pointer-events:none}
#zwmark b{position:absolute;top:-13px;left:-13px;width:26px;height:26px;border-radius:50%;background:#1c6fd0;pointer-events:auto;touch-action:none}`;
document.head.append(css);
let z=null;
function open(){if(z)return;ed?.done();pop.style.display='none';
  const panel=document.createElement('div');panel.id='zw';const row=document.createElement('div');row.className='row';
  const canvas=document.createElement('canvas'),mark=document.createElement('div');mark.id='zwmark';mark.innerHTML='<b aria-label="تحريك منطقة الكتابة"></b>';
  panel.append(row,canvas);document.body.append(panel);space.append(mark);
  const back=document.createElement('canvas');
  z={p:cur,rw:420,rtl:S.dir=='rtl'||/arabic|عربي/i.test(P),ox:0,oy:0};
  let rh=150,k=1,o=null,before=null,pid=null,timer=0;
  const startX=()=>z.rtl?1000-z.rw-40:40;
  z.ox=startX();z.oy=Math.max(40,Math.min(1414-rh,(view.scrollTop%(H+G))*1000/W+120));
  const show=()=>{const x=canvas.getContext('2d');x.setTransform(1,0,0,1,0,0);x.drawImage(back,0,0);
    if(o){x.setTransform(k,0,0,k,-z.ox*k,-z.oy*k);item(x,o,z.p);x.globalAlpha=1;x.setLineDash([]);x.globalCompositeOperation='source-over'}};
  const render_=()=>{if(!z)return;const d=Math.min(devicePixelRatio,2),w=Math.round(canvas.clientWidth*d),h=Math.round(canvas.clientHeight*d);
    canvas.width=back.width=w;canvas.height=back.height=h;k=w/z.rw;rh=h/k;z.ox=Math.max(0,Math.min(1000-z.rw,z.ox));z.oy=Math.max(0,Math.min(1414-rh,z.oy));
    const x=back.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.setTransform(k,0,0,k,-z.ox*k,-z.oy*k);const keep=sel;sel=[];paper(x,z.p);
    for(const s of visible(pages[z.p]||[]))item(x,s,z.p);sel=keep;x.globalAlpha=1;x.setLineDash([]);
    const s=W/1000;Object.assign(mark.style,{left:z.ox*s+'px',top:z.p*(H+G)+z.oy*s+'px',width:z.rw*s+'px',height:rh*s+'px'});show()};
  const reveal=()=>{const top=z.p*(H+G)+z.oy*W/1000,free=view.clientHeight-panel.offsetHeight;if(top<view.scrollTop+70||top+rh*W/1000>view.scrollTop+free)view.scrollTop=Math.max(0,top-100)};
  const line=()=>{z.ox=startX();z.oy+=rh*.8;if(z.oy+rh>1414){if(z.p<N-1){z.p++;z.oy=60}else z.oy=1414-rh}};
  const step=dir=>{const move=z.rw*.65*dir,next=z.ox+(z.rtl?-move:move);
    if(dir>0&&(z.rtl?z.ox<=1:z.ox>=1000-z.rw-1))line();else z.ox=Math.max(0,Math.min(1000-z.rw,next));render_();reveal()};
  const button=(text,label,fn)=>row.append(btn(text,fn,'wide',label));
  button('إغلاق','إغلاق نافذة الكتابة',close);
  button('◀ التالي','الجزء التالي',()=>step(1));button('السابق ▶','الجزء السابق',()=>step(-1));
  button('سطر جديد','سطر جديد',()=>{line();render_();reveal()});
  button('تكبير +','تكبير الكتابة',()=>{z.rw=Math.max(240,z.rw-60);render_()});
  button('تصغير −','تصغير الكتابة',()=>{z.rw=Math.min(760,z.rw+60);render_()});
  button('اتجاه الكتابة','تبديل اتجاه الكتابة',()=>{z.rtl=!z.rtl;z.ox=startX();render_()});
  const point=e=>{const r=canvas.getBoundingClientRect();return[z.ox+(e.clientX-r.left)*(canvas.width/r.width)/k,z.oy+(e.clientY-r.top)*(canvas.height/r.height)/k,e.pressure||.5]};
  const rub=m=>{pages[z.p]=rubOut(pages[z.p]||[],m,cfg('eraser').s,near);render_();draw(z.p)};
  canvas.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  canvas.onpointerdown=e=>{if(e.pointerType=='pen'&&!S.chose&&S.fw){S.fw=false;save()}if(e.pointerType=='touch'&&(!S.fw||penBusy()))return;
    e.preventDefault();clearTimeout(timer);canvas.setPointerCapture(e.pointerId);pid=e.pointerId;before=snap(z.p);
    if(S.tool=='eraser'){o=null;rub(point(e));return}
    const t=FREE.includes(S.tool)?S.tool:'ball',c=cfg(t);o={t,layer:S.layer,blend:S.blend,c:c.c,s:c.s,a:c.a,q:[point(e)]};show()};
  canvas.onpointermove=e=>{if(e.pointerId!==pid)return;if(!o)return rub(point(e));
    const more=e.getCoalescedEvents?.()||[],pull=1-(S.stab||0)/12;
    for(const ev of more.length?more:[e]){const n=point(ev),a=o.q.at(-1);o.q.push([a[0]+(n[0]-a[0])*pull,a[1]+(n[1]-a[1])*pull,n[2]])}show()};
  canvas.onpointerup=canvas.onpointercancel=e=>{if(e.pointerId!==pid)return;pid=null;const p=z.p;
    if(o){if(o.q.length<2)o.q.push([o.q[0][0]+.5,o.q[0][1]+.5,o.q[0][2]]);(pages[p]||=[]).push(o);o=null;commit(p,before)}
    else if(snap(p)!=before){commit(p,before);afterErase()}
    render_();
    // Writing reached the far edge: move on after a short pause.
    const r=canvas.getBoundingClientRect(),at=(e.clientX-r.left)/r.width;
    if(S.tool!='eraser'&&(z.rtl?at<.22:at>.78))timer=setTimeout(()=>z&&step(1),900)};
  const grip=mark.firstChild;let last=null;
  grip.onpointerdown=e=>{e.preventDefault();e.stopPropagation();grip.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY]};
  grip.onpointermove=e=>{if(!last)return;z.ox+=(e.clientX-last[0])*1000/W;z.oy+=(e.clientY-last[1])*1000/W;last=[e.clientX,e.clientY];render_()};
  grip.onpointerup=grip.onpointercancel=()=>last=null;
  const refresh=()=>{if(!o&&pid===null)render_()};
  // Undo, redo and page changes made outside the window must show up inside it.
  for(const id of['#hist','#strip'])$(id).addEventListener('click',refresh);
  addEventListener('resize',refresh);
  z.close=()=>{clearTimeout(timer);for(const id of['#hist','#strip'])$(id).removeEventListener('click',refresh);removeEventListener('resize',refresh);panel.remove();mark.remove()};
  render_();reveal()}
function close(){z?.close();z=null}
window.WritingWindow={open,close};
})();
