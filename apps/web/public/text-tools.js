// Text editing tools for notebook-editor.html: object toolbar, format bar above the keyboard,
// font picker and text-box settings. Loaded after editor-extras.js and replaces write().
(()=>{
const css=document.createElement('style');css.textContent=`
#box .ta{display:block;width:100%;border:0;background:transparent;resize:none;overflow:hidden;font-family:system-ui;line-height:1.35}
#obar{position:absolute;bottom:calc(100% + 36px);left:0;display:flex;gap:2px;padding:4px 8px;border-radius:16px;background:#48494d;color:#fff;box-shadow:0 6px 20px #0004;width:max-content;max-width:calc(100vw - 12px);overflow-x:auto}
#fbar{position:fixed;left:0;right:0;z-index:20;background:#3a3b40;color:#eee;border-radius:18px 18px 0 0;box-shadow:0 -4px 20px #0004;direction:ltr;padding-bottom:env(safe-area-inset-bottom,0px)}
#fbar .line{display:flex;align-items:center;gap:4px;padding:5px 8px;overflow-x:auto;scrollbar-width:none}
#fbar .line+.line{background:#222224;padding-block:2px}
#fbar button,#obar button{display:flex;align-items:center;justify-content:center;min-width:40px;width:auto;height:40px;border-radius:10px;padding:0 8px;font-size:15px}
#fbar button.act{background:#16212e;color:#55a4f8}
#fbar .chip,#fbar .stepper{background:#1f2026}#fbar .chip{min-width:110px;text-align:start}#fbar .stepper{display:flex;align-items:center;border-radius:10px;flex:none}
#fbar svg,#obar svg{width:24px;height:24px}
#obar .danger{color:#ff5470}
.tmenu{position:fixed;z-index:22;min-width:220px;max-height:50vh;overflow:auto;padding:8px;border-radius:18px;background:#3a3b40;color:#fff;box-shadow:0 10px 40px #0006;right:8px}
.tmenu button{display:block;width:100%;height:auto;min-height:42px;border-radius:10px;text-align:start;padding:6px 12px;font-size:16px}
.tmenu small{display:block;opacity:.6;font-size:12px}
.tmenu .dots{display:flex;flex-wrap:wrap;gap:8px;padding:6px}.tmenu .dots button{width:34px;min-height:34px;border-radius:50%;border:2px solid #fff6;padding:0}
#fontsheet{position:fixed;inset:0;z-index:30;background:#0006;display:grid;place-items:center}
#fontsheet>div{width:min(420px,94vw);height:min(640px,80vh);display:flex;flex-direction:column;background:#1c1c1e;color:#fff;border-radius:24px;padding:14px;direction:ltr}
#fontsheet header{display:flex;align-items:center;justify-content:space-between}
#fontsheet input{margin:10px 0;padding:10px 14px;border:0;border-radius:12px;background:#333;color:#fff;font-size:16px;user-select:text;-webkit-user-select:text}
#fontsheet .list{overflow:auto;flex:1}#fontsheet h4{margin:14px 8px 4px;opacity:.6;font-size:13px}
#fontsheet .list button{display:block;width:100%;height:44px;border-radius:0;border-bottom:1px solid #fff2;text-align:left;padding:0 12px;font-size:17px;background:#2c2c2e}`;
document.head.append(css);

const IC={pen:'M4 20l2-7 11-11 5 5-11 11zM13 6l5 5',style:'M12 3a9 9 0 100 18c2 0 1-3 3-3h3c2 0 3-2 3-5 0-5-4-10-9-10M7 12h.1M9 8h.1M14 7h.1M17 11h.1',dup:'M8 8h12v12H8zM4 16V4h12M14 11v6M11 14h6',cut:'M6 4l12 13M18 4L6 17M5 20a2 2 0 100-4 2 2 0 000 4M19 20a2 2 0 100-4 2 2 0 000 4',copy:'M9 9h11v11H9zM5 15H4V4h11v1',lock:'M6 11h12v9H6zM9 11V7a3 3 0 016 0v4',unlock:'M6 11h12v9H6zM9 11V7a3 3 0 016 0',front:'M12 3v10M8 7l4-4 4 4M4 15l8 5 8-5',back:'M12 13V3M8 9l4 4 4-4M4 15l8 5 8-5',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',dots:'M12 3a9 9 0 100 18 9 9 0 000-18M8 12h.1M12 12h.1M16 12h.1',
hl:'M8 14l8-10 5 4-8 10zM8 14l-2 4 3 2 4-2M3 21h9',link:'M10 14l4-4M8 12l-3 3a3 3 0 004 4l3-3M16 12l3-3a3 3 0 00-4-4l-3 3',check:'M12 3a9 9 0 100 18 9 9 0 000-18M8 12l3 3 5-6',bul:'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1',num:'M10 6h10M10 12h10M10 18h10M4 4h1v5M3 15h3l-3 4h3',quote:'M4 4v16M8 6h12M8 10h8M8 14h12M8 18h8',code:'M7 4h13v16H4V9M7 3L4 6l3 3',indent:'M4 5h16M11 10h9M11 14h9M4 19h16M4 9l3 3-3 3',outdent:'M4 5h16M11 10h9M11 14h9M4 19h16M7 9l-3 3 3 3',al:'M4 5h16M4 10h10M4 15h16M4 20h10',down:'M6 9l6 6 6-6',heart:'M12 20l-8-8c-3-4 3-9 8-4 5-5 11 0 8 4zM5 18v4M3 20h4',gear:'M12 8a4 4 0 100 8 4 4 0 000-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',undo:'M9 6l-5 5 5 5M4 11h10a6 6 0 016 6',redo:'M15 6l5 5-5 5M20 11H10a6 6 0 00-6 6',paste:'M8 5H5v16h14V5h-3M8 3h8v4H8z',hide:'M3 5h18v11H3zM7 9h.1M12 9h.1M17 9h.1M8 13h8M9 19l3 3 3-3'};
const svg=k=>`<svg viewBox="0 0 24 24"><path d="${IC[k]}"/></svg>`;
const SYSTEM=['Al Nile','American Typewriter','Avenir Next','Baghdad','Baskerville','Beirut','Chalkboard SE','Chalkduster','Copperplate','Courier New','Damascus','Farah','Futura','Geeza Pro','Georgia','Gill Sans','Helvetica Neue','Marker Felt','Noteworthy','Palatino','Times New Roman','Trebuchet MS','Verdana'];
const STYLE_KEYS=['c','s','f','b','i','u','x','hl','al','bg','border','quote','code'];
const pick_=o=>Object.fromEntries(STYLE_KEYS.map(k=>[k,o[k]]));
const isRtl=v=>/[\u0600-\u06ff]/.test(v);
const fontOf=o=>(o.i?'italic ':'')+(o.b?'bold ':'')+o.s*1.5+'px '+(o.code?'ui-monospace,monospace':(o.f?'"'+o.f+'",':'')+'system-ui');

// Canvas rendering of text and sticky objects, including all formatting.
const oldItem=item;
item=function(x,o,p){
  if(o.t!='text'&&o.t!='sticky')return oldItem(x,o,p);
  const[x0,y0]=o.q[0];x.save();x.globalAlpha=o.a??1;x.setLineDash([]);
  if(o.f&&!document.fonts.check('20px "'+o.f+'"')){SmartShapes.loadNoteFont(o.f);document.fonts.load('20px "'+o.f+'"',o.v).then(r=>r.length&&draw(p))}
  x.font=fontOf(o);x.textBaseline='top';
  const rtl=isRtl(o.v);x.direction=rtl?'rtl':'ltr';
  const al=o.al||(rtl?'right':'left'),lh=o.s*2.03,quote=o.quote?16:0,lines=[];
  for(const raw of o.v.split('\n')){
    const lead=raw.match(/^ */)[0],ind=x.measureText(lead).width,words=raw.slice(lead.length).split(' ');let cur='';
    for(const w of words){const n=cur?cur+' '+w:w;if(o.w&&cur&&x.measureText(n).width>o.w-20-ind-quote){lines.push([cur,ind]);cur=w}else cur=n}
    lines.push([cur,ind])}
  const W_=o.w||Math.max(0,...lines.map(([t,n])=>x.measureText(t).width+n))+20+quote,H_=Math.max(o.h||0,lines.length*lh+12);
  const bg=o.t=='sticky'?'#ffe98a':o.code?'#f0f1f4':o.bg;
  if(bg){x.fillStyle=bg;x.fillRect(x0,y0,W_,H_)}
  if(o.border){x.strokeStyle=o.c;x.lineWidth=2;x.strokeRect(x0,y0,W_,H_)}
  if(o.quote){x.fillStyle='#9aa0ad';x.fillRect(rtl?x0+W_-6:x0+2,y0+4,4,H_-8)}
  x.textAlign=al;
  lines.forEach(([t,ind],i)=>{
    const m=x.measureText(t).width,y=y0+6+i*lh;
    const tx=al=='center'?x0+W_/2:al=='right'?x0+W_-10-quote-(rtl?ind:0):x0+10+quote+(rtl?0:ind);
    const left=al=='center'?tx-m/2:al=='right'?tx-m:tx;
    if(o.hl&&t){x.fillStyle=o.hl;x.fillRect(left,y,m,o.s*1.8)}
    x.fillStyle=o.link?'#1c6fd0':o.c;x.fillText(t,tx,y);
    if((o.u||o.link)&&t)x.fillRect(left,y+o.s*1.55,m,Math.max(1,o.s/14));
    if(o.x&&t)x.fillRect(left,y+o.s*.85,m,Math.max(1,o.s/14))});
  if(sel.includes(o)){x.strokeStyle='#1c6fd0';x.lineWidth=2;x.setLineDash([8,6]);x.strokeRect(x0-6,y0-6,W_+12,H_+12)}
  x.restore()};

// The keyboard resizes the visual viewport of the top window, not of this iframe.
const viewport=()=>{try{return top.visualViewport||visualViewport}catch(e){return visualViewport}};

write=function(e,p,m,t,k,size){
  if(ed)return ed.done();
  const old=[...visible(pages[p]||[])].reverse().find(o=>(o.t=='text'||o.t=='sticky')&&m[0]>=o.q[0][0]-20&&m[0]<=o.q[0][0]+(o.w||400)&&m[1]>=o.q[0][1]-20&&m[1]<=o.q[0][1]+(o.h||80));
  const w=Math.max(160,Math.min(size?size.w:560,980-m[0]));
  const o=old?{...old,q:[[...old.q[0]]]}:{...(S.textStyle||{}),t,layer:S.layer,v:'',c:S.textStyle?.c||k.c,s:S.textStyle?.s||k.s,a:1,w,mh:size?size.h:0,q:[[Math.min(m[0],1000-w),m[1]]]};
  const before=snap(p),sc=W/1000;let z=null,menu=null,last='';
  for(const n in pages)for(const s of pages[n])if(s.v)SmartShapes.learnWords(s.v);

  const d=document.createElement('div');d.id='box';
  d.innerHTML='<div id="obar"></div><div id="grip">≡</div><textarea class="ta" rows="1" dir="auto" aria-label="مربع نص"></textarea>';
  const[obar,grip,ta]=d.children;ta.value=last=o.v;
  const fbar=document.createElement('div');fbar.id='fbar';

  const state=()=>JSON.stringify({...o,v:ta.value});
  const tu=[],tr=[];let saved=state();const opened=saved;
  const mark=()=>{const now=state();if(now!=saved){tu.push(saved);tr.length=0;saved=now}};
  const travel=(from,to)=>{const s=from.pop();if(!s)return;to.push(state());const n=JSON.parse(s);for(const key in o)delete o[key];Object.assign(o,n);ta.value=last=o.v;saved=s;refresh()};

  const place=()=>{
    d.style.left=o.q[0][0]*sc+'px';d.style.top=top0()+p*(H+G)+o.q[0][1]*sc+'px';d.style.width=(o.w||400)*sc+'px';
    SmartShapes.loadNoteFont(o.f);
    Object.assign(ta.style,{font:fontOf({...o,s:o.s*sc}),lineHeight:'1.35',color:o.link?'#1c6fd0':o.c,padding:`${6*sc}px ${10*sc}px`,
      textDecoration:[(o.u||o.link)&&'underline',o.x&&'line-through'].filter(Boolean).join(' ')||'none',textAlign:o.al||'start',
      background:o.t=='sticky'?'#ffe98a':o.code?'#f0f1f4':o.hl||o.bg||'transparent',border:o.border?'2px solid '+o.c:'0'});
    ta.style.height='auto';ta.style.height=Math.max(ta.scrollHeight,(o.mh||0)*sc)+'px';
    // Keep the object toolbar inside the page even when the box sits near an edge.
    const max=W-obar.offsetWidth,at=(o.w||400)*sc/2-obar.offsetWidth/2;
    obar.style.left=Math.max(-o.q[0][0]*sc,Math.min(at,max-o.q[0][0]*sc))+'px'};

  const closeMenu=()=>{menu?.remove();menu=null};
  const button=(parent,html,label,fn,cls='')=>{const b=btn(html,()=>{fn(b)},cls,label);b.type='button';b.onpointerdown=ev=>ev.preventDefault();parent.append(b);return b};
  const change=fn=>{if(o.lock)return;fn();o.v=ta.value;mark();refresh()};
  const openMenu=(name,build)=>{const same=menu?.dataset.name==name;closeMenu();if(same)return;
    menu=document.createElement('div');menu.className='tmenu';menu.dataset.name=name;menu.onpointerdown=ev=>ev.preventDefault();
    build(menu);menu.style.bottom=(parseFloat(fbar.style.bottom)||0)+fbar.offsetHeight+8+'px';document.body.append(menu)};
  const choices=(name,list)=>openMenu(name,el=>list.forEach(([label,fn,hint])=>button(el,label+(hint?`<small>${hint}</small>`:''),label,()=>{closeMenu();fn()})));
  const colors=(name,list,key)=>openMenu(name,el=>{const row=document.createElement('div');row.className='dots';el.append(row);
    for(const c of list){const b=button(row,c?'':'✕',c||'بدون',()=>{closeMenu();change(()=>o[key]=c)});b.style.background=c||'none'}
    const free=document.createElement('input');free.type='color';free.value=o[key]||'#111111';free.onchange=()=>change(()=>o[key]=free.value);free.onpointerdown=ev=>ev.stopPropagation();row.append(free)});

  // Applies fn to every line touched by the selection.
  const editLines=fn=>change(()=>{const v=ta.value,a=v.lastIndexOf('\n',ta.selectionStart-1)+1;let b=v.indexOf('\n',ta.selectionEnd);if(b<0)b=v.length;
    const out=v.slice(a,b).split('\n').map(fn).join('\n');ta.value=last=v.slice(0,a)+out+v.slice(b);ta.setSelectionRange(a+out.length,a+out.length)});
  const MARK=/^( *)(☐ |☑ |• |\d+\. )?/;
  const list=kind=>{let n=0;editLines(l=>l.replace(MARK,(_,sp,was='')=>sp+(kind=='check'?(was=='☐ '?'☑ ':was=='☑ '?'':'☐ '):kind=='bul'?(was=='• '?'':'• '):(/\d/.test(was)?'':++n+'. '))))};
  const insert=text=>change(()=>{ta.setRangeText(text,ta.selectionStart,ta.selectionEnd,'end');last=ta.value});

  const font=()=>{closeMenu();ta.blur();
    const sheet=document.createElement('div');sheet.id='fontsheet';
    sheet.innerHTML='<div><header><button aria-label="إغلاق">✕</button><b>Choose Font</b><span style="width:44px"></span></header><input placeholder="Search"><div class="list"></div></div>';
    const[close,,]=sheet.querySelector('header').children,input=sheet.querySelector('input'),box=sheet.querySelector('.list');
    const all=[...new Set([...SmartShapes.ARABIC_FONTS,...SmartShapes.ENGLISH_FONTS,...SYSTEM])].sort();
    const done=()=>{sheet.remove();if(!o.lock)ta.focus()};
    const add=f=>{const b=btn(f||'الخط الافتراضي',()=>{if(f)S.recentFonts=[f,...(S.recentFonts||[]).filter(x=>x!=f)].slice(0,6);change(()=>o.f=f);save();done()});b.style.fontFamily=f?'"'+f+'"':'';box.append(b)};
    const head=h=>box.insertAdjacentHTML('beforeend',`<h4>${h}</h4>`);
    // Web fonts download only when their row scrolls into view.
    const seen=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){SmartShapes.loadNoteFont(en.target.textContent);seen.unobserve(en.target)}}),{root:box});
    const list_=()=>{box.innerHTML='';const q=input.value.trim().toLowerCase();
      if(!q){if(S.recentFonts?.length){head('Recents');S.recentFonts.forEach(add)}add('')}
      let letter='';for(const f of all)if(f.toLowerCase().includes(q)){if(f[0]!=letter)head(letter=f[0]);add(f)}
      box.querySelectorAll('button').forEach(b=>seen.observe(b))};
    input.oninput=list_;close.onclick=done;document.body.append(sheet);list_()};

  const settings=()=>openMenu('gear',el=>{
    const on=S.quick!==false;
    button(el,`Quick text boxes <span style="float:inline-end">${on?'🔵':'⚪'}</span>`,'مربعات نص سريعة',()=>{S.quick=!on;save();closeMenu();settings()});
    button(el,`Draw Text Boxes ${on?'✓':''}<small>ارسم المربع بالسحب قطرياً</small>`,'رسم مربع النص',()=>{S.quick=true;save();closeMenu()});
    const s=button(el,'Scribble<small>استخدم قلم Apple مع «Scribble» من إعدادات iPad</small>','Scribble',()=>{});s.disabled=true});

  const copyBox=()=>{o.v=ta.value;try{localStorage.nbClip=ta.value}catch(err){}navigator.clipboard?.writeText(ta.value).catch(()=>{})};
  const paste=async()=>{let text='';try{text=await navigator.clipboard.readText()}catch(err){text=localStorage.nbClip||''}if(text&&ed)insert(text)};

  function objectBar(){obar.innerHTML='';
    const add=(k,label,fn,cls)=>button(obar,svg(k),label,fn,cls);
    if(o.lock){add('unlock','فتح القفل',()=>{o.lock=false;mark();refresh();ta.focus()});return}
    add('pen','تحرير',()=>ta.focus());
    add('style','مظهر المربع',()=>openMenu('box',el=>{const row=document.createElement('div');row.className='dots';el.append(row);
      for(const c of['','#ffffff','#fff3a6','#d7ebff','#dcf5dc','#ffdede']){const b=button(row,c?'':'✕','خلفية',()=>change(()=>o.bg=c));b.style.background=c||'none'}
      button(el,'إطار','إطار',()=>change(()=>o.border=!o.border))}));
    add('dup','تكرار',()=>{(pages[p]||=[]).push({...o,v:ta.value.trim(),h:o.h||ta.offsetHeight/sc,q:[[o.q[0][0]+30,Math.min(1360,o.q[0][1]+ta.offsetHeight/sc+20)]]});draw(p);save()});
    add('cut','قص',()=>{copyBox();close(false)});
    add('copy','نسخ',copyBox);
    add('lock','قفل',()=>{o.lock=true;mark();closeMenu();ta.blur();refresh()});
    add('front','إلى الأمام',()=>{z='front';note('سيظهر المربع في المقدمة')});
    add('back','إلى الخلف',()=>{z='back';note('سيظهر المربع في الخلف')});
    add('trash','حذف',()=>close(false),'danger');
    add('dots','المزيد',()=>choices('more',[['تحديد الكل',()=>{ta.focus();ta.select()}],['لصق',paste],['تم',()=>close(true)],
      ...(o.link?[['فتح الرابط',()=>window.open(o.link,'_blank','noopener')]]:[])]))}

  function formatBar(){const x=fbar.firstChild?.scrollLeft||0;fbar.innerHTML='';
    const line=()=>{const l=document.createElement('div');l.className='line';fbar.append(l);return l},a=line(),b=line();
    const sep=()=>a.insertAdjacentHTML('beforeend','<span class="sep"></span>');
    const add=(html,label,fn,on,cls='')=>button(a,html,label,fn,cls+(on?' act':''));
    add('Format','نمط الفقرة',()=>choices('format',[['عنوان',36,true],['عنوان فرعي',28,true],['نص',22,false],['تعليق',16,false]].map(([n,s,bold])=>[n,()=>change(()=>{o.s=s;o.b=bold})])),false,'chip');
    add(o.f||'الخط','نوع الخط',font,false,'chip');
    const st=document.createElement('span');st.className='stepper';a.append(st);
    button(st,'⊖','تصغير الخط',()=>change(()=>o.s=Math.max(10,o.s-2)));st.insertAdjacentHTML('beforeend',`<b>${Math.round(o.s)}</b>`);
    button(st,'⊕','تكبير الخط',()=>change(()=>o.s=Math.min(72,o.s+2)));
    add(`<span style="display:block;width:26px;height:26px;border-radius:50%;border:1px solid #fff6;background:${o.c}"></span>`,'لون النص',()=>colors('color',COL,'c'));
    sep();
    add('<b>B</b>','غامق',()=>change(()=>o.b=!o.b),o.b);
    add('<i style="font-family:serif;font-size:20px">I</i>','مائل',()=>change(()=>o.i=!o.i),o.i);
    add('<u>U</u>','تسطير',()=>change(()=>o.u=!o.u),o.u);
    add(svg('down'),'تنسيقات أخرى',()=>choices('xtra',[['يتوسطه خط',()=>change(()=>o.x=!o.x)],['مسح التنسيق',()=>change(()=>{for(const key of['b','i','u','x','hl','bg','border','quote','code','al','f','link'])delete o[key]})]]),o.x);
    sep();
    add(svg('hl'),'تظليل',()=>colors('hl',['','#fff3a6','#c8f7c5','#c7e6ff','#ffd0e0','#ffe0b3'],'hl'),o.hl);
    add(svg('link'),'رابط',()=>{const url=prompt('ألصق الرابط',o.link||'https://');if(url==null)return;change(()=>o.link=/^(https?:\/\/.|mailto:.)/i.test(url.trim())?url.trim():'')},o.link);
    sep();
    add(svg('check'),'قائمة مهام',()=>list('check'));
    add(svg('bul'),'قائمة نقطية',()=>list('bul'));
    add(svg('num'),'قائمة مرقمة',()=>list('num'));
    add(svg('quote'),'اقتباس',()=>change(()=>o.quote=!o.quote),o.quote);
    add(svg('code'),'كود',()=>change(()=>o.code=!o.code),o.code);
    sep();
    add(svg('indent'),'زيادة المسافة',()=>editLines(l=>'    '+l));
    add(svg('outdent'),'إنقاص المسافة',()=>editLines(l=>l.replace(/^ {1,4}/,'')));
    sep();
    add(svg('al')+'⌄','محاذاة',()=>choices('align',[['يمين','right'],['وسط','center'],['يسار','left']].map(([n,v])=>[(o.al==v?'✓ ':'')+n,()=>change(()=>o.al=v)])));
    sep();
    add(svg('heart'),'النمط المفضل',()=>choices('fav',[['حفظ النمط الحالي',()=>{S.textStyle=pick_(o);save()}],...(S.textStyle?[['تطبيق النمط المحفوظ',()=>change(()=>Object.assign(o,S.textStyle))],['إلغاء النمط المحفوظ',()=>{delete S.textStyle;save()}]]:[])]));
    const recase=fn=>()=>change(()=>{ta.value=last=fn(ta.value)});
    add('Aa','حالة الأحرف',()=>choices('case',[['UPPERCASE',recase(v=>v.toUpperCase())],['lowercase',recase(v=>v.toLowerCase())],['Capitalize',recase(v=>v.replace(/\b[a-z]/g,c=>c.toUpperCase()))]]));
    add(svg('gear'),'إعدادات النص',settings);
    button(b,svg('undo'),'تراجع',()=>travel(tu,tr));
    button(b,svg('redo'),'إعادة',()=>travel(tr,tu));
    button(b,svg('paste'),'لصق',paste);
    for(const word of SmartShapes.suggestWords(ta.value))button(b,'','اقتراح',()=>change(()=>{ta.value=last=SmartShapes.completeWord(ta.value,word)})).textContent=word;
    button(b,svg('hide'),'تم',()=>close(true)).style.marginInlineStart='auto';
    a.scrollLeft=x}

  function dock(){const v=viewport();let h=innerHeight;try{h=top.innerHeight}catch(err){}
    fbar.style.bottom=Math.max(0,h-v.height-v.offsetTop)+'px';
    const over=d.getBoundingClientRect().bottom-fbar.getBoundingClientRect().top+12;if(over>0)view.scrollTop+=over}
  // The box as it is now, saved while typing rather than only when it is closed.
  const draft=()=>{const a=[...(pages[p]||[])],i=a.indexOf(old),v=ta.value.replace(/\s+$/,'');if(v){const now={...o,v,h:ta.offsetHeight/sc};i<0?a.push(now):a.splice(i,1,now)}else if(i>=0)a.splice(i,1);return{...pages,[p]:a}};
  const autosave=()=>{if(ed?.draft!=draft)return;if(state()!=opened)stamp();put()};
  function refresh(){ta.readOnly=!!o.lock;grip.style.display=o.lock?'none':'';d.querySelectorAll('i').forEach(h=>h.style.display=o.lock?'none':'');fbar.style.display=o.lock?'none':'';
    objectBar();formatBar();place();autosave()}

  ta.oninput=()=>{const fixed=SmartShapes.autoCorrect(last,ta.value);if(fixed!=ta.value)ta.value=fixed;last=o.v=ta.value;mark();formatBar();place();autosave()};
  // Enter continues the current list; Enter on an empty list item ends it.
  ta.onkeydown=ev=>{if(ev.key!='Enter'||ev.isComposing)return;const a=ta.value.lastIndexOf('\n',ta.selectionStart-1)+1,line=ta.value.slice(a,ta.selectionStart),hit=line.match(MARK);
    if(!hit[2])return;ev.preventDefault();
    if(line==hit[0]){ta.setRangeText('',a,ta.selectionStart,'end');ta.oninput()}
    else insert('\n'+hit[1]+(/\d/.test(hit[2])?parseInt(hit[2])+1+'. ':hit[2]=='☑ '?'☐ ':hit[2]))};

  const drag=(el,fn)=>{let l;el.onpointerdown=ev=>{ev.preventDefault();ev.stopPropagation();el.setPointerCapture(ev.pointerId);l=[ev.clientX,ev.clientY]};el.onpointermove=ev=>{if(!l||o.lock)return;fn((ev.clientX-l[0])/sc,(ev.clientY-l[1])/sc);l=[ev.clientX,ev.clientY];place()};el.onpointerup=el.onpointercancel=()=>{l=null;mark()}};
  drag(grip,(dx,dy)=>{o.q[0][0]=Math.max(0,Math.min(900,o.q[0][0]+dx));o.q[0][1]=Math.max(0,Math.min(1360,o.q[0][1]+dy))});
  for(const[hx,hy]of[[0,0],[1,0],[0,1],[1,1]]){const h=document.createElement('i');h.style.cssText=`left:calc(${hx*100}% - 9px);top:calc(${hy*100}% - 9px)`;d.append(h);
    drag(h,(dx,dy)=>{const w0=o.w||400,n=Math.max(120,w0+(hx?dx:-dx)),h0=ta.offsetHeight/sc,nh=Math.max(40,h0+(hy?dy:-dy));if(!hx)o.q[0][0]+=w0-n;if(!hy)o.q[0][1]+=h0-nh;o.w=n;o.mh=nh})}

  function close(keep){
    o.v=ta.value.replace(/\s+$/,'');o.h=ta.offsetHeight/sc;
    for(const key of['resize','scroll'])viewport().removeEventListener(key,dock);
    closeMenu();document.getElementById('fontsheet')?.remove();fbar.remove();d.remove();ed=null;
    const a=pages[p]||=[],i=a.indexOf(old);
    if(keep&&o.v.trim()){if(i>=0)a.splice(i,1);z=='front'?a.push(o):z=='back'?a.unshift(o):a.splice(i<0?a.length:i,0,o)}else if(i>=0)a.splice(i,1);
    snap(p)!=before?commit(p,before):(put(),draw(p))}

  ed={old,done:()=>close(true),draft};space.append(d);document.body.append(fbar);draw(p);refresh();
  if(!o.lock)ta.focus();   // must stay inside the tap, or iPad will not open the keyboard
  for(const key of['resize','scroll'])viewport().addEventListener(key,dock);dock();
};
for(const k in live)draw(+k);
})();
