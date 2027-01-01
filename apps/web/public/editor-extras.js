// Study tools for notebook-editor.html: layers, arrows that follow, organise, search, autocorrect.
let hidden=[];try{hidden=JSON.parse(localStorage['nbH'+ID]||'[]')}catch(e){}
S.layer=S.layer||1;
const layerOf=s=>s.layer||1;
const visible=list=>list.filter(s=>!hidden.includes(layerOf(s))).sort((a,b)=>layerOf(a)-layerOf(b));
const isLink=s=>['line','arrow'].includes(s.shape)||['line','arrow'].includes(s.t);
const isBox=s=>(s.shape&&!['line','arrow','arc','curve'].includes(s.shape))||['rect','ellipse','tri'].includes(s.t);
const bounds=s=>{const X=s.q.map(a=>a[0]),Y=s.q.map(a=>a[1]);return{l:Math.min(...X),r:Math.max(...X),u:Math.min(...Y),d:Math.max(...Y)}};

// Line and arrow ends that touch a moved shape travel with it.
function linksOf(p,moved){const boxes=moved.filter(isBox).map(bounds),out=[];
for(const s of pages[p]||[]){if(!isLink(s)||moved.includes(s))continue;const tip=s.shape=='arrow'?1:s.q.length-1;
for(const end of[0,tip]){const[x,y]=s.q[end];if(boxes.some(b=>x>=b.l-20&&x<=b.r+20&&y>=b.u-20&&y<=b.d+20))out.push({s,idx:s.shape=='arrow'&&end==1?[1,2,3,4]:s.t=='arrow'&&end?[s.q.length-1]:[end]})}}
return out}
const shift=(s,idx,dx,dy)=>idx.forEach(i=>{s.q[i]=[s.q[i][0]+dx,s.q[i][1]+dy,s.q[i][2]]});

function organise(p){const boxes=(pages[p]||[]).filter(s=>isBox(s)&&!hidden.includes(layerOf(s)));
if(boxes.length<2)return note('ارسم شكلين على الأقل');
const before=snap(p),mid=boxes.map(s=>{const b=bounds(s);return[(b.l+b.r)/2,(b.u+b.d)/2]});
const cluster=k=>{const order=mid.map((_,i)=>i).sort((a,b)=>mid[a][k]-mid[b][k]),out=[];let g=[];const done=()=>{const m=g.reduce((n,i)=>n+mid[i][k],0)/g.length;g.forEach(i=>out[i]=m);g=[]};for(const i of order){if(g.length&&mid[i][k]-mid[g[0]][k]>60)done();g.push(i)}done();return out};
const X=cluster(0),Y=cluster(1);
boxes.forEach((s,i)=>{const dx=X[i]-mid[i][0],dy=Y[i]-mid[i][1],links=linksOf(p,[s]);s.q.forEach((a,j)=>s.q[j]=[a[0]+dx,a[1]+dy,a[2]]);links.forEach(l=>shift(l.s,l.idx,dx,dy))});
commit(p,before)}

function studyMenu(){ed?.done();pop.className='';pop.style.display='block';pop.innerHTML='';
const row=()=>{const d=document.createElement('div');d.className='row';pop.append(d);return d},a=row(),b=row();
const redraw=()=>{try{localStorage['nbH'+ID]=JSON.stringify(hidden)}catch(e){}sel=[];save();for(const k in live)draw(+k);studyMenu()};
for(const n of[1,2,3]){a.append(btn((S.layer==n?'● ':'')+'طبقة '+n,()=>{S.layer=n;hidden=hidden.filter(h=>h!=n);redraw()},'wide'));
if(S.layer!=n)a.append(btn(hidden.includes(n)?'إظهار '+n:'إخفاء '+n,()=>{hidden=hidden.includes(n)?hidden.filter(h=>h!=n):[...hidden,n];redraw()},'wide'))}
b.append(btn(S.blend?'✓ مزج الألوان':'مزج الألوان',()=>{S.blend=!S.blend;redraw()},'wide'),btn('ترتيب المخطط',()=>organise(cur),'wide'));
const input=document.createElement('input'),results=document.createElement('div');input.placeholder='ابحث في نص الدفتر';input.style.cssText='width:100%;font-size:16px;padding:8px';
input.oninput=()=>{results.innerHTML='';const needle=SmartShapes.normalizeForSearch(input.value);if(!needle)return;
for(const p in pages)for(const s of visible(pages[p]))if(s.v&&SmartShapes.normalizeForSearch(s.v).includes(needle))results.append(btn(`ص ${+p+1}: ${s.v.slice(0,40).replace(/</g,'&lt;')}`,()=>{pop.style.display='none';go(+p)},'wide'));
if(!results.children.length)results.textContent='لا نتائج'};
pop.append(input,results)}
$('#hist').append(btn('☰',studyMenu,'','أدوات الدراسة'));

// Autocorrect and word suggestions inside text boxes.
const openBox=write;
write=function(...args){openBox(...args);const ta=$('#box .ta'),bar=$('#box #tb');if(!ta)return;
for(const p in pages)for(const s of pages[p])if(s.v)SmartShapes.learnWords(s.v);
let previous=ta.innerText;const hints=document.createElement('span');bar.append(hints);
const set=text=>{ta.innerText=text;const r=document.createRange();r.selectNodeContents(ta);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r);previous=text};
ta.addEventListener('input',()=>{const now=ta.innerText.replace(/\u00a0/g,' '),fixed=SmartShapes.autoCorrect(previous,now);if(fixed!=now)set(fixed);else previous=now;
hints.innerHTML='';for(const word of SmartShapes.suggestWords(previous)){const h=btn(word,()=>{set(SmartShapes.completeWord(previous,word));hints.innerHTML=''});h.onpointerdown=e=>e.preventDefault();hints.append(h)}})};
