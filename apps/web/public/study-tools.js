// Side-by-side view, flashcards with spaced repetition and audio recording for notebook-editor.html.
(()=>{
const css=document.createElement('style');css.textContent=`
#cards{position:fixed;inset:0;z-index:25;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;direction:rtl}
#cards canvas{position:static;max-width:100%;max-height:60vh;border-radius:12px}#cards .row{justify-content:center}
#audio{position:fixed;z-index:8;bottom:calc(env(safe-area-inset-bottom,0px) + 8px);left:50%;translate:-50% 0;display:flex;align-items:center;gap:8px;padding:4px 10px;border-radius:24px;background:rgba(72,72,76,.95);color:#fff;direction:rtl;max-width:96vw}
#audio input{width:min(240px,35vw)}#audio select{max-width:120px;font-size:14px}#audio .dotrec{width:12px;height:12px;border-radius:50%;background:#ff3b30}`;
document.head.append(css);

/* Flashcards: every tape is a card. The schedule is kept on the tape, so backup and sync carry it. */
const DAY=864e5;
const schedule=(sr,grade,now)=>{let{interval=0,ease=2.5}=sr||{};
  if(grade=='again')return{interval:0,ease:Math.max(1.3,ease-.2),due:now+10*6e4};
  if(grade=='easy'){ease+=.15;interval=interval?Math.round(interval*ease*1.3):4}else interval=interval?Math.round(interval*ease):1;
  return{interval,ease,due:now+interval*DAY}};
const allCards=()=>Object.keys(pages).flatMap(p=>(pages[p]||[]).filter(o=>o.t=='tape').map(o=>({p:+p,o})));
async function cardImage(p,tape,open){
  const X=tape.q.map(a=>a[0]),Y=tape.q.map(a=>a[1]),l=Math.max(0,Math.min(...X)-180),t=Math.max(0,Math.min(...Y)-160),
    w=Math.max(460,Math.min(1000,Math.max(...X)+180)-l),h=Math.max(320,Math.min(1414,Math.max(...Y)+160)-t);
  const full=await renderPage(p,1400,list=>list.map(o=>o.t=='tape'?{...o,open:open&&o===tape}:o)),k=1.4,c=document.createElement('canvas');
  c.width=w*k;c.height=h*k;c.getContext('2d').drawImage(full,l*k,t*k,w*k,h*k,0,0,c.width,c.height);full.width=full.height=0;return c}
function review(){
  ed?.done();pop.style.display='none';const all=allCards();if(!all.length)return note('ضع شريط حفظ على الإجابات أولاً، فكل شريط يصبح بطاقة');
  const now=Date.now(),queue=all.filter(c=>!c.o.sr||c.o.sr.due<=now);
  if(!queue.length){const next=Math.min(...all.map(c=>c.o.sr.due));return note('لا بطاقات مستحقة الآن. أقرب مراجعة بعد '+Math.max(1,Math.ceil((next-now)/DAY))+' يوم')}
  const screen=document.createElement('div');screen.id='cards';document.body.append(screen);
  const show=async open=>{const card=queue[0];if(!card){screen.remove();return note('انتهت المراجعة')}
    const image=await cardImage(card.p,card.o,open),row=document.createElement('div');row.className='row';
    const add=(text,fn)=>row.append(btn(text,fn,'wide'));
    if(!open)add('إظهار الجواب',()=>show(true));else for(const[grade,text]of[['again','أعد'],['good','جيد'],['easy','سهل']])add(text,()=>{
      card.o.sr=schedule(card.o.sr,grade,Date.now());stamp();save();queue.shift();if(grade=='again')queue.push(card);show(false)});
    add('إنهاء',()=>screen.remove());
    const title=document.createElement('b');title.textContent=`البطاقات المتبقية: ${queue.length} | الصفحة ${card.p+1}`;screen.replaceChildren(title,image,row)};
  show(false)}

/* Audio recording linked to the writing: each new stroke remembers when it was written. */
const openAudio=()=>new Promise((done,fail)=>{const r=indexedDB.open('rander-audio',1);r.onupgradeneeded=()=>r.result.createObjectStore('c');r.onsuccess=()=>done(r.result);r.onerror=()=>fail(r.error)});
const store=async(mode,fn)=>{const db=await openAudio();try{return await new Promise((done,fail)=>{const t=db.transaction('c',mode),q=fn(t.objectStore('c'));t.oncomplete=()=>done(q?.result);t.onerror=t.onabort=()=>fail(t.error)})}finally{db.close()}};
const range=id=>IDBKeyRange.bound(ID+'|'+id+'|',ID+'|'+id+'|\uffff');
let list=[];try{list=JSON.parse(localStorage['nbA'+ID]||'[]')}catch(e){}
const saveList=()=>{try{localStorage['nbA'+ID]=JSON.stringify(list)}catch(e){}};
let rec=null,play=null,panel=null;
const clock=ms=>Math.floor(ms/6e4)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const bare=()=>{panel?.remove();panel=document.createElement('div');panel.id='audio';document.body.append(panel);return panel};
const redraw=()=>{for(const k in live)draw(+k)};
async function record(){
  pop.style.display='none';stopPlay();if(rec)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return note('التسجيل غير متاح في هذا المتصفح');
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){return note('لم يُسمح باستخدام الميكروفون')}
  const media=new MediaRecorder(stream),id='r'+Date.now().toString(36),start=Date.now();let seq=0;
  const meta={id,start,ms:0,type:media.mimeType};list.push(meta);
  media.ondataavailable=e=>{if(!e.data.size)return;const key=ID+'|'+id+'|'+String(seq++).padStart(6,'0');meta.ms=Date.now()-start;meta.type=e.data.type||meta.type;saveList();store('readwrite',s=>s.put(e.data,key)).catch(()=>note('تعذر حفظ التسجيل، تحقق من مساحة الجهاز'))};
  media.start(2000);
  const box=bare(),time=document.createElement('b');box.insertAdjacentHTML('beforeend','<span class="dotrec"></span>');box.append(time);
  const tick=setInterval(()=>time.textContent=clock(Date.now()-start),500);time.textContent='0:00';
  const stop=()=>{if(!rec)return;clearInterval(tick);rec=null;meta.ms=Date.now()-start;saveList();if(media.state!='inactive')media.stop();stream.getTracks().forEach(t=>t.stop());box.remove();if(panel==box)panel=null};
  box.append(btn('إيقاف التسجيل',stop,'wide'));rec={id,start,stop};addEventListener('pagehide',stop,{once:true})}
function stopPlay(){if(!play)return;play.audio.pause();URL.revokeObjectURL(play.audio.src);play=null;panel?.remove();panel=null;redraw()}
async function player(id){
  ed?.done();pop.style.display='none';rec?.stop();stopPlay();
  const meta=list.find(r=>r.id==id)||list.at(-1);if(!meta)return note('لا توجد تسجيلات في هذا الدفتر');
  const parts=await store('readonly',s=>s.getAll(range(meta.id)));if(!parts.length)return note('التسجيل غير موجود على هذا الجهاز');
  const audio=new Audio(URL.createObjectURL(new Blob(parts,{type:meta.type})));play={id:meta.id,audio,at:0};
  const box=bare(),seek=document.createElement('input'),time=document.createElement('span'),select=document.createElement('select'),toggle=btn('▶',()=>audio.paused?audio.play():audio.pause(),'','تشغيل أو إيقاف مؤقت');
  list.forEach((r,i)=>{const o=new Option(`تسجيل ${i+1} (${clock(r.ms)})`,r.id);select.add(o)});select.value=meta.id;select.onchange=()=>player(select.value);
  seek.type='range';seek.min=0;seek.max=meta.ms;seek.value=0;seek.ariaLabel='موضع التشغيل';time.textContent='0:00';
  seek.oninput=()=>{audio.currentTime=seek.value/1000;at(+seek.value)};
  const at=ms=>{time.textContent=clock(ms);if(Math.abs(ms-play.at)>=250){play.at=ms;redraw()}};
  audio.ontimeupdate=()=>{if(play?.audio!=audio)return;seek.value=audio.currentTime*1000;at(audio.currentTime*1000)};
  audio.onplay=()=>toggle.textContent='⏸';audio.onpause=audio.onended=()=>toggle.textContent='▶';
  box.append(toggle,seek,time,select,btn('🗑',async()=>{if(!confirm('حذف هذا التسجيل؟'))return;list=list.filter(r=>r.id!=meta.id);saveList();stopPlay();await store('readwrite',s=>s.delete(range(meta.id)))},'','حذف التسجيل'),btn('✕',stopPlay,'','إغلاق المشغل'));
  redraw()}
// While the player is open, tapping a written object jumps to the moment it was written.
view.addEventListener('pointerdown',e=>{if(!play||!e.target.dataset?.p)return;const c=e.target,r=c.getBoundingClientRect(),p=+c.dataset.p,m=[(e.clientX-r.left+c.ox)*1000/W,(e.clientY-r.top+c.oy)*1000/W];
  const hit=[...(pages[p]||[])].reverse().find(o=>o.au?.[0]==play.id&&near(o,m,18*1000/W));if(!hit)return;
  e.stopPropagation();e.preventDefault();play.audio.currentTime=hit.au[1]/1000;play.audio.play()},true);
const itemBase=item;item=function(x,o,p){if(play&&o.au?.[0]==play.id&&o.au[1]>play.at)return itemBase(x,{...o,a:o.a*.18},p);return itemBase(x,o,p)};
const commitBase=commit;commit=function(p,before){
  if(rec){const old=JSON.parse(before).length,a=pages[p]||[];for(const o of a.slice(old))if(!o.au)o.au=[rec.id,Math.max(0,Date.now()-rec.start-1000)]}
  commitBase(p,before)};

const split=()=>{ed?.done();save();location.href='split.html?a='+encodeURIComponent(location.search.slice(1))};
$('#hist [aria-label="المزيد"]').addEventListener('click',()=>{
  for(const[label,fn]of[['نافذة الكتابة المكبرة',()=>WritingWindow.open()],['عرض ملف أو دفتر بجانبه',split],['مراجعة البطاقات',review],['تسجيل صوتي',record],['تشغيل التسجيلات',()=>player()]])pop.append(btn(label,fn,'wide'))});
window.StudyTools={schedule};
})();
