// Whiteboard backgrounds (paper=board-*). Loaded after text-tools.js.
(()=>{
if(PDF||!P.startsWith('board-'))return;
const kind=P.slice(6),dark=kind=='black'||kind=='green';
const L=(x,a,b,c,d,col='#c9d1df',w=1.5)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(a,b);x.lineTo(c,d);x.stroke()};
const oval=(x,cx,cy,rx,ry,col='#8795ad')=>{x.strokeStyle=col;x.lineWidth=2.5;x.beginPath();x.ellipse(cx,cy,rx,ry,0,0,7);x.stroke()};
const label=(x,t,cx,y)=>{x.fillStyle='#5b6880';x.font='bold 24px system-ui';x.textAlign='center';x.textBaseline='middle';x.direction='rtl';x.fillText(t,cx,y)};
const grid=(x,g)=>{for(let v=0;v<=1000;v+=g)L(x,v,0,v,1414,'#dde2ec',1);for(let v=0;v<=1414;v+=g)L(x,0,v,1000,v,'#dde2ec',1)};
// Diagrams sit in the top 700 units, which is what a landscape iPad shows.
const draws={
white(){},
black(x){x.fillStyle='#17181a';x.fillRect(0,0,1000,1414)},
green(x){x.fillStyle='#234b3a';x.fillRect(0,0,1000,1414)},
grid(x){grid(x,33)},
dots(x){x.fillStyle='#aab4c6';for(let r=30;r<1414;r+=30)for(let c=20;c<1000;c+=30)x.fillRect(c,r,3,3)},
axes(x){grid(x,40);const c='#333c4d';L(x,40,360,960,360,c,2.5);L(x,480,80,480,680,c,2.5);L(x,960,360,946,352,c,2.5);L(x,960,360,946,368,c,2.5);L(x,480,80,472,94,c,2.5);L(x,480,80,488,94,c,2.5);label(x,'س',965,385);label(x,'ص',505,85)},
mind(x){for(const[cx,cy]of[[180,170],[500,140],[820,170],[180,570],[500,600],[820,570]]){L(x,500,370,cx,cy,'#b4bdcd',2);x.fillStyle='#fff';x.beginPath();x.ellipse(cx,cy,115,55,0,0,7);x.fill();oval(x,cx,cy,115,55)}x.fillStyle='#fff';x.beginPath();x.ellipse(500,370,135,70,0,0,7);x.fill();oval(x,500,370,135,70,'#1c6fd0')},
venn(x){oval(x,370,370,235,235,'#1c6fd0');oval(x,630,370,235,235,'#da4733');label(x,'الأول',730,100);label(x,'الثاني',270,100);label(x,'المشترك',500,370)},
kwl(x){x.strokeStyle='#8795ad';x.lineWidth=2.5;x.strokeRect(50,90,900,580);L(x,50,160,950,160,'#8795ad',2.5);for(const v of[350,650])L(x,v,90,v,670,'#8795ad',2.5);label(x,'ماذا أعرف؟',800,125);label(x,'ماذا أريد أن أعرف؟',500,125);label(x,'ماذا تعلّمت؟',200,125)},
timeline(x){const c='#333c4d';L(x,50,370,950,370,c,4);L(x,50,370,68,360,c,4);L(x,50,370,68,380,c,4);[860,680,500,320,140].forEach((cx,i)=>{x.fillStyle='#1c6fd0';x.beginPath();x.arc(cx,370,12,0,7);x.fill();L(x,cx,370,cx,i%2?440:300,'#8795ad',2);label(x,String(i+1),cx,i%2?465:275)})}
};
paper=function(x){x.save();x.globalAlpha=1;x.setLineDash([]);(draws[kind]||draws.white)(x);x.restore()};
if(dark){
  // Black ink would vanish on a dark board, so it is shown as white chalk. The saved colour is unchanged.
  const inner=item,black=/^#(000|000000|111111)$/i;
  item=function(x,o,p){
    if(o.t=='image'||o.t=='sticky'||o.bg||o.code||o.hl===true)return inner(x,o,p);
    const{c,t,blend}=o;
    if(black.test(c)&&!(o.t=='text'&&o.hl))o.c='#ffffff';
    if(t=='hl')o.t='marker';if(blend)o.blend=false;
    try{inner(x,o,p)}finally{o.c=c;o.t=t;if(blend!==undefined)o.blend=blend}};
  const css=document.createElement('style');
  css.textContent='#box .ta[style*="color: rgb(0, 0, 0)"][style*="background: transparent"],#box .ta[style*="color: rgb(17, 17, 17)"][style*="background: transparent"]{color:#fff!important;caret-color:#fff}';
  document.head.append(css);
}
})();
