// Tetrazz : le jeu (moteur, maniabilité, harmonie, son, rendu).
// Le bloc { } garde tout hors de la portée globale ; le site parle au jeu par window.TZGame.
{
const $=s=>document.querySelector(s);
const W=10,H=40,VIS=20,TOP=H-VIS,TYPES='IJLOSTZ';
const SH={I:[[0,1],[1,1],[2,1],[3,1]],J:[[0,0],[0,1],[1,1],[2,1]],L:[[2,0],[0,1],[1,1],[2,1]],O:[[1,0],[2,0],[1,1],[2,1]],S:[[1,0],[2,0],[0,1],[1,1]],T:[[1,0],[0,1],[1,1],[2,1]],Z:[[0,0],[1,0],[1,1],[2,1]]};
const ROT={};
for(const t of TYPES){const n=t==='I'?4:3;let c=SH[t];ROT[t]=[c];for(let r=1;r<4;r++){if(t!=='O')c=c.map(([x,y])=>[n-1-y,x]);ROT[t].push(c)}}
// SRS kick tables (x, y vers le haut)
const K3={'01':[[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],'10':[[0,0],[1,0],[1,-1],[0,2],[1,2]],'12':[[0,0],[1,0],[1,-1],[0,2],[1,2]],'21':[[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],'23':[[0,0],[1,0],[1,1],[0,-2],[1,-2]],'32':[[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],'30':[[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],'03':[[0,0],[1,0],[1,1],[0,-2],[1,-2]]};
const KI={'01':[[0,0],[-2,0],[1,0],[-2,-1],[1,2]],'10':[[0,0],[2,0],[-1,0],[2,1],[-1,-2]],'12':[[0,0],[-1,0],[2,0],[-1,2],[2,-1]],'21':[[0,0],[1,0],[-2,0],[1,-2],[-2,1]],'23':[[0,0],[2,0],[-1,0],[2,1],[-1,-2]],'32':[[0,0],[-2,0],[1,0],[-2,-1],[1,2]],'30':[[0,0],[1,0],[-2,0],[1,-2],[-2,1]],'03':[[0,0],[-1,0],[2,0],[-1,2],[2,-1]]};
const K180={'02':[[0,0],[0,1],[1,1],[-1,1],[1,0],[-1,0]],'20':[[0,0],[0,-1],[-1,-1],[1,-1],[-1,0],[1,0]],'13':[[0,0],[1,0],[1,2],[1,1],[0,2],[0,1]],'31':[[0,0],[-1,0],[-1,2],[-1,1],[0,2],[0,1]]};
const DEF={left:['ArrowLeft'],right:['ArrowRight'],soft:['ArrowDown'],hard:['Space'],cw:['ArrowUp','KeyX'],ccw:['KeyZ','ControlLeft'],r180:['KeyA'],hold:['KeyC','ShiftLeft'],restart:['KeyR'],pause:['Escape','KeyP']};
const ACTS=[['left','Gauche'],['right','Droite'],['soft','Chute douce'],['hard','Chute instantanée'],['cw','Rotation horaire'],['ccw','Rotation anti-horaire'],['r180','Rotation 180°'],['hold','Réserve'],['restart','Recommencer'],['pause','Pause']];
// Harmonie : degrés de do majeur parcourus en cycle des quintes, voicings enrichis selon l'attaque
const NOTE=['Do','Ré','Mi','Fa','Sol','La','Si'],PCS=[0,2,4,5,7,9,11],QUAL=['maj','m','m','maj','dom','m','hd'],DEGN=['I','ii','iii','IV','V','vi','viiø'];
const ORDER=[0,3,6,2,5,1,4];
const VO={maj:[[0,4],[0,4,11],[0,4,7,11],[4,7,11,14],[4,11,14,21],[4,11,14,18,21]],
 m:[[0,3],[0,3,10],[0,3,7,10],[3,7,10,14],[3,10,14,17],[3,10,14,17,21]],
 dom:[[0,4],[0,4,10],[0,4,7,10],[4,7,10,14],[4,10,14,21],[4,10,13,15,20]],
 hd:[[0,3],[0,3,10],[0,3,6,10],[3,6,10,14],[3,6,10,14,17],[3,6,10,14,17,20]]};
const SUF={maj:['','maj7','maj7','maj9','maj13','maj13♯11'],m:['m','m7','m7','m9','m11','m13'],dom:['','7','7','9','13','7alt'],hd:['°','ø7','ø7','ø9','ø11','ø11♭13']};
const GUIDE=new Set([0,3,4,10,11]);
const lvlOf=a=>a<=0?0:a===1?1:a===2?2:a===3?3:a<6?4:5;
function voicing(d,lv){const r=PCS[d],q=QUAL[d],iv=VO[q][lv];
 const L=iv.filter(i=>GUIDE.has(i)).map(i=>55+(((r+i)%12)-7+12)%12).sort((a,b)=>a-b);
 const st=Math.max(L[L.length-1]+1,62);
 const R=iv.filter(i=>!GUIDE.has(i)).map(i=>st+((((r+i)%12)-st)%12+12)%12).sort((a,b)=>a-b);
 const s=SUF[q][lv];return{B:36+r,N:[...L,...R],name:NOTE[d]+(s?(s==='°'?'':' ')+s:'')}}
const NN=['Do','Ré♭','Ré','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
function chordOf(r,q,lv){const s=SUF[q][lv];return{r,q,lv,pcs:[...new Set(VO[q][lv].map(i=>(r+i)%12))],name:NN[r]+(s?(s==='°'?'':' ')+s:'')}}
// conduite des voix : parmi tous les placements possibles entre La3 et Ré6, le voicing le plus proche du précédent,
// sans demi-ton grave ni neuvième mineure entre deux voix, avec une note du dessus qui avance par petits intervalles
function voiceLead(ch,prev){
 const pcs=ch.pcs,n=pcs.length,ref=prev&&prev.length?prev:[60,64,67,71],pt=ref[ref.length-1];
 const opts=pcs.map(pc=>{const a=[];for(let m=57;m<=86;m++)if(m%12===pc)a.push(m);return a});
 const score=v=>{const top=v[n-1],bot=v[0],span=top-bot;let s=0;
  for(const m of v)s+=Math.min(...ref.map(r=>Math.abs(r-m)));
  for(const r of ref)s+=.5*Math.min(...v.map(m=>Math.abs(r-m)));
  s+=Math.abs(top-pt)*.8;
  const w=n<=2?[3,9]:n===3?[7,14]:[10,19];if(span<w[0])s+=(w[0]-span)*2;if(span>w[1])s+=(span-w[1])*2;
  for(let i=1;i<n;i++){const g=v[i]-v[i-1];if(g===1)s+=i===n-1?8:i===1?6:2;if(g===2&&i===1)s+=2;if(g>7)s+=(g-7)*1.5}
  if(!(ch.q==='dom'&&ch.lv>=5))for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(v[j]-v[i]===13)s+=6;
  return s+Math.abs((bot+top)/2-68)*.3};
 let best=null,bs=Infinity;const cur=[];
 (function rec(i){if(i===n){const v=cur.slice().sort((a,b)=>a-b),sc=score(v);if(sc<bs){bs=sc;best=v}return}
  for(const m of opts[i]){if(cur.length&&Math.max(m,...cur)-Math.min(m,...cur)>24)continue;cur.push(m);rec(i+1);cur.pop()}})(0);
 return best||[60,64,67]}

let P={das:133,arr:17,sdf:20,vol:70,drum:45,bg:0,mute:false,piano:true,keys:JSON.parse(JSON.stringify(DEF)),labels:{}};
try{const s=JSON.parse(localStorage.getItem('tetrazz-p')||'null');if(s)P={...P,...s,keys:{...JSON.parse(JSON.stringify(DEF)),...(s.keys||{})},labels:s.labels||{}}}catch(e){}
const saveP=()=>{try{localStorage.setItem('tetrazz-p',JSON.stringify(P))}catch(e){}};
if(!P.bass0){P.bg=0;P.bass0=true;saveP()} // walking bass retirée : coupée une fois pour toutes, le curseur peut la remettre
let BEST={};
try{BEST=JSON.parse(localStorage.getItem('tetrazz-best')||'{}')||{}}catch(e){}
const saveBest=()=>{try{localStorage.setItem('tetrazz-best',JSON.stringify(BEST))}catch(e){}};

const game=$('#game'),stage=$('#stage'),well=$('#well'),bc=$('#cBoard'),hc=$('#cHold'),nc=$('#cNext');
const bx=bc.getContext('2d'),hx=hc.getContext('2d'),nx=nc.getContext('2d');
const ov=$('#ov'),actEl=$('#act'),countEl=$('#count'),statsEl=$('#stats'),keysEl=$('#keys');
const BLITZ=120000; // durée du Blitz, en ms
const WK=[...document.querySelectorAll('.wk')],BK=[...document.querySelectorAll('.bk')];
const chordEl=document.querySelector('.chord');
const KEYPC={0:WK[0],2:WK[1],4:WK[2],5:WK[3],7:WK[4],9:WK[5],11:WK[6],1:BK[0],3:BK[1],6:BK[2],8:BK[3],10:BK[4]};
let S,fx=[],col={},cell=30,pc=18,dpr=1,horiz=false,binding=null,seen={};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtN=n=>Math.round(n).toLocaleString('fr-FR');
const fmtT=ms=>{const s=ms/1000,m=Math.floor(s/60);return m+':'+(s-m*60).toFixed(2).padStart(5,'0').replace('.',',')};
const ppsOf=()=>(S.time>0?S.pieces/(S.time/1000):0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
const apmOf=()=>(S.time>0?(S.atk||0)/(S.time/60000):0).toLocaleString('fr-FR',{minimumFractionDigits:1,maximumFractionDigits:1});

/* ---------- couleurs pour le canvas ---------- */
const probe=document.createElement('i');probe.style.display='none';document.body.appendChild(probe);
function readColors(){for(const k of ['field','grid','dead','ink',...TYPES]){probe.style.color=`var(--${k})`;col[k]=getComputedStyle(probe).color}}
new MutationObserver(readColors).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',readColors)}catch(e){}

/* ---------- état ---------- */
const emptyBoard=()=>Array.from({length:H},()=>Array(W).fill(0));
function fresh(mode){return{mode,phase:'play',board:emptyBoard(),queue:[],cur:null,hold:null,canHold:true,score:0,lines:0,level:1,combo:-1,b2b:false,b2bN:0,atk:0,he:0,pieces:0,time:0,grav:0,lock:0,resets:0,lowest:0,last:'',kick:-1,ready:0,cnt:0,rec:false,prev:''}}
function demo(mode){const s=fresh(mode);s.phase='start';
 ['..SS..OO..','.SS...OO..','OOZZTTTOO.','OOJZZTTOO.','OOJJJTTTL.','OOIIIILLL.'].forEach((r,i)=>[...r].forEach((ch,x)=>{s.board[34+i][x]=ch==='.'?0:ch}));
 s.cur={t:'I',r:1,x:7,y:32};s.queue=['T','S','L','J','O','Z','I'];s.hold='T';return s}

/* ---------- moteur ---------- */
const cellsOf=(t,r,x,y)=>ROT[t][r].map(([a,b])=>[x+a,y+b]);
function fits(t,r,x,y){const b=S.board;for(const [a,c] of ROT[t][r]){const X=x+a,Y=y+c;if(X<0||X>=W||Y<0||Y>=H||b[Y][X])return false}return true}
const grounded=()=>{const p=S.cur;return !!p&&!fits(p.t,p.r,p.x,p.y+1)};
function bumpLock(was){if(was||grounded()){if(S.resets<15){S.lock=0;S.resets++}}}
function move(dx){const p=S.cur;if(!p||S.phase!=='play'||!fits(p.t,p.r,p.x+dx,p.y))return false;const g=grounded();p.x+=dx;S.last='move';bumpLock(g);return true}
function rotate(d){const p=S.cur;if(!p||S.phase!=='play'||p.t==='O')return false;
 const to=(p.r+d+4)%4,ks=(d===2?K180:p.t==='I'?KI:K3)[''+p.r+to],g=grounded();
 for(let i=0;i<ks.length;i++){const [kx,ky]=ks[i];if(fits(p.t,to,p.x+kx,p.y-ky)){p.x+=kx;p.y-=ky;p.r=to;S.last='rot';S.kick=d===2?-1:i;bumpLock(g);if(p.y>S.lowest){S.lowest=p.y;S.resets=0}return true}}
 return false}
function down(soft){const p=S.cur;if(!p||!fits(p.t,p.r,p.x,p.y+1))return false;p.y++;S.last='drop';if(soft)S.score++;if(p.y>S.lowest){S.lowest=p.y;S.resets=0;S.lock=0}return true}
function hard(){const p=S.cur;if(!p||S.phase!=='play')return;const y0=p.y;let n=0;while(fits(p.t,p.r,p.x,p.y+1)){p.y++;n++}if(n)S.last='drop';S.score+=2*n;slam(p,y0,n);lockPiece(true)}
// chute instantanée : un coup sec joué tout de suite (hors grille swing), une traînée et une petite secousse du plateau
let trails=[],shakeAt=-1e9,shaking=false;
const calm=matchMedia('(prefers-reduced-motion: reduce)');
function slam(p,y0,n){
 const now=performance.now(),cols={};
 if(n>0){for(const [a,b] of ROT[p.t][p.r]){const x=p.x+a;cols[x]=Math.min(cols[x]??99,b)}
  trails.push({t:now,c:col[p.t],cols:Object.entries(cols).map(([x,b])=>[+x,y0+b,p.y+b])})}
 if(!calm.matches)shakeAt=now;
 thud(n)}
function refill(){while(S.queue.length<7){const b=[...TYPES];for(let i=b.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[b[i],b[j]]=[b[j],b[i]]}S.queue.push(...b)}}
function spawn(t){const x=3,y=TOP-2;if(!fits(t,0,x,y)){S.cur=null;gameOver();return}
 S.cur={t,r:0,x,y:fits(t,0,x,y+1)?y+1:y};S.lock=0;S.resets=0;S.lowest=S.cur.y;S.grav=0;S.last='';S.kick=-1}
function next(){refill();spawn(S.queue.shift());refill()}
function doHold(){if(!S.canHold||!S.cur||S.phase!=='play')return;const t=S.cur.t;S.canHold=false;qdrum('hat');if(S.hold){const h=S.hold;S.hold=t;spawn(h)}else{S.hold=t;next()}}
function tspin(p){if(p.t!=='T'||S.last!=='rot')return 0;const b=S.board,f=(x,y)=>x<0||x>=W||y>=H||!!b[y][x];
 const C=[[0,0],[2,0],[2,2],[0,2]].map(([a,c])=>f(p.x+a,p.y+c));if(C.filter(Boolean).length<3)return 0;
 const fr=[[0,1],[1,2],[2,3],[3,0]][p.r];return (C[fr[0]]&&C[fr[1]])||S.kick===4?2:1}
// gravité : fixe en 40 lignes et en Zen, croissante en Blitz
const gRate=()=>{const lv=S.mode==='blitz'?Math.min(S.level,20):1;return 1/(Math.pow(.8-(lv-1)*.007,lv-1)*1000)};

function lockPiece(hardDropped){
 const p=S.cur;if(!p)return;
 const ts=tspin(p),cs=cellsOf(p.t,p.r,p.x,p.y);
 for(const [x,y] of cs)S.board[y][x]=p.t;
 S.pieces++;S.cur=null;
 if(cs.every(c=>c[1]<TOP))return gameOver();
 const full=[];for(let y=0;y<H;y++)if(S.board[y].every(Boolean))full.push(y);
 for(const y of full){S.board.splice(y,1);S.board.unshift(Array(W).fill(0))}
 const prevCombo=S.combo,n=full.length,lv=S.level,pc0=n>0&&S.board.every(r=>r.every(v=>!v));
 let pts=ts===2?[400,800,1200,1600][n]:ts===1?[100,200,400,400][n]:[0,100,300,500,800][n],b2b=false;
 if(n){const diff=n===4||ts>0;if(diff){if(S.b2b){b2b=true;S.b2bN++;pts*=1.5}else S.b2bN=0;S.b2b=true}else{S.b2b=false;S.b2bN=0}S.combo++}
 else S.combo=-1;
 pts*=lv;if(S.combo>0)pts+=50*S.combo*lv;if(pc0)pts+=[0,800,1200,1800,2000][n]*lv;
 S.score+=Math.round(pts);S.lines+=n;
 if(S.mode==='blitz')S.level=Math.min(20,1+Math.floor(S.lines/8));else if(S.mode==='zen')S.level=1+Math.floor(S.lines/10);
 // attaque façon moderne : lignes envoyées à l'adversaire
 let atk=0;
 if(n){atk=ts===2?[0,2,4,6][n]:ts===1?[0,0,1,1][n]:[0,0,1,2,4][n];if(b2b)atk++;
  atk=atk>0?Math.floor(atk*(1+.25*S.combo)):Math.floor(Math.log1p(1.25*S.combo));if(pc0)atk+=10;S.atk=(S.atk||0)+atk}
 const c=col[p.t];
 drumLock(hardDropped,atk);
 if(n){fx.push({rows:full.map(y=>y-TOP),t:performance.now(),c});playClear(S.combo,ts,pc0,c,atk)}
 else{if(ts)S.he=Math.max(S.he||0,ts===2?3:1.5);if(prevCombo>=1)cadence(prevCombo+1,c);else if(ts)playSpin(c)}
 const nm=['','Simple','Double','Triple','Quadruple'],L=[];
 if(ts)L.push((ts===2?'T-spin':'T-spin mini')+(n?' '+nm[n].toLowerCase():''));else if(n)L.push(nm[n]);
 if(b2b)L.push('B2B ×'+S.b2bN);
 if(S.combo>0)L.push('Combo '+S.combo);
 if(pc0)L.push('Perfect clear');
 if(L.length&&!(L.length===1&&L[0]==='Simple'&&!atk))showAct(L,c,atk);
 if(S.mode==='sprint'&&S.lines>=40)return finish();
 S.canHold=true;next();
}

/* ---------- maniabilité : DAS / ARR / chute douce ---------- */
const held={l:0,r:0,soft:false};let seq=0,dir=0,das=0,arrAcc=0;
function shift(dt){if(!dir)return;const b=das;das+=dt;if(das<P.das||!S.cur||S.phase!=='play')return;
 if(P.arr===0){while(move(dir));return}
 if(b<P.das){move(dir);arrAcc=das-P.das}else arrAcc+=dt;
 while(arrAcc>=P.arr){arrAcc-=P.arr;if(!move(dir)){arrAcc=0;break}}}
function update(dt){
 if(S.phase==='ready'){S.ready-=dt;shift(dt);const k=Math.ceil(S.ready/400);
  if(k>0&&k!==S.cnt){S.cnt=k;countEl.textContent=k;countEl.hidden=false;sfx('count')}
  if(S.ready<=0){S.phase='play';countEl.hidden=true;next()}return}
 S.time+=dt;
 if(S.mode==='blitz'&&S.time>=BLITZ){S.time=BLITZ;S.cur=null;return finish()}
 S.he=Math.max(S.b2b?Math.min(2,S.he||0):0,(S.he||0)-dt/3000); // la couleur s'estompe d'un cran toutes les 3 s
 shift(dt);if(S.phase!=='play'||!S.cur)return;
 const g=gRate();
 if(held.soft){if(P.sdf>=41){while(down(true));}else S.grav+=g*P.sdf*dt}else S.grav+=g*dt;
 while(S.grav>=1){S.grav-=1;if(!down(held.soft)){S.grav=0;break}}
 if(grounded()){if(S.resets>=15)return lockPiece();S.lock+=dt;if(S.lock>=500)lockPiece()}else S.lock=0;
}

/* ---------- son : piano électrique, contrebasse, batterie aux balais ---------- */
let AC=null,bus=null,dBus=null,fBus=null,master=null,NOISE=null;
function ensureAudio(){
 if(AC){if(AC.state==='suspended')AC.resume().catch(()=>{});return AC}
 try{AC=new(window.AudioContext||window.webkitAudioContext)();
  const comp=AC.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;
  master=AC.createGain();master.gain.value=P.mute?0:1;master.connect(comp);comp.connect(AC.destination);
  bus=AC.createGain();bus.gain.value=P.vol/100;bus.connect(master);
  dBus=AC.createGain();dBus.gain.value=P.drum/100;dBus.connect(master);
  const len=AC.sampleRate*1.8|0,ir=AC.createBuffer(2,len,AC.sampleRate);
  for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2)}
  const cv=AC.createConvolver();cv.buffer=ir;const wet=AC.createGain();wet.gain.value=.26;bus.connect(cv);
  const dw=AC.createGain();dw.gain.value=.12;dBus.connect(dw);dw.connect(cv);cv.connect(wet);wet.connect(master);
  fBus=AC.createGain();fBus.gain.value=P.bg/100;fBus.connect(master);const fw=AC.createGain();fw.gain.value=.3;fBus.connect(fw);fw.connect(cv);
  NOISE=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const nd=NOISE.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
 }catch(e){AC=null}
 return AC}
const mtof=m=>440*Math.pow(2,(m-69)/12);
function out(node,pan,dest){if(pan&&AC.createStereoPanner){const p=AC.createStereoPanner();p.pan.value=pan;node.connect(p);p.connect(dest)}else node.connect(dest)}
// piano électrique : synthèse FM, attaque qui « aboie » puis s'arrondit
function ep(m,t,amp,dur,pan,dest){const f=mtof(m),c=AC.createOscillator(),mo=AC.createOscillator(),mg=AC.createGain(),g=AC.createGain();
 c.frequency.value=f;mo.frequency.value=f;mg.gain.setValueAtTime(f*1.4,t);mg.gain.exponentialRampToValueAtTime(f*.08,t+.45);
 mo.connect(mg);mg.connect(c.frequency);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.004);g.gain.exponentialRampToValueAtTime(amp*.4,t+.35);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 c.connect(g);out(g,pan,dest||bus);c.start(t);mo.start(t);c.stop(t+dur+.05);mo.stop(t+dur+.05)}
// contrebasse : vraie corde pincée (synthèse Karplus-Strong, une mémoire tampon par note, mise en cache)
const KS={};
function ksBuf(m){if(KS[m])return KS[m];
 const sr=AC.sampleRate,f=mtof(m),N=Math.max(2,Math.round(sr/f)),len=Math.floor(sr*1.6),b=AC.createBuffer(1,len,sr),d=b.getChannelData(0);
 let p=0,mean=0;for(let i=0;i<N;i++){p=p*.86+(Math.random()*2-1)*.14;d[i]=p;mean+=p}mean/=N;for(let i=0;i<N;i++)d[i]-=mean;
 const k=Math.pow(.08,1/(1.4*f));d[N]=d[0]*k;
 for(let i=N+1;i<len;i++)d[i]=k*.5*(d[i-N]+d[i-N-1]);
 let pk=0;for(let i=0;i<len;i++)pk=Math.max(pk,Math.abs(d[i]));if(pk>0)for(let i=0;i<len;i++)d[i]/=pk;
 return KS[m]=b}
function pluck(m,t,dur,amp,dest,cut){const s=AC.createBufferSource(),lp=AC.createBiquadFilter(),sh=AC.createBiquadFilter(),g=AC.createGain();
 s.buffer=ksBuf(m);lp.type='lowpass';lp.frequency.value=cut||900;lp.Q.value=.4;sh.type='lowshelf';sh.frequency.value=160;sh.gain.value=5;
 g.gain.setValueAtTime(amp,t);g.gain.setValueAtTime(amp,t+Math.max(.02,dur-.04));g.gain.linearRampToValueAtTime(0,t+dur+.03);
 s.connect(lp);lp.connect(sh);sh.connect(g);g.connect(dest);s.start(t);s.stop(t+dur+.05)}
const bassNote=(m,t,amp)=>pluck(m,t,1.5,amp,bus);
// légère humanisation : quelques millisecondes et un peu de force en plus ou en moins par note
function playN(N,t,gap,dur,k,dest){const a=(k||1)*.26/Math.sqrt(N.length);N.forEach((m,i)=>ep(m,t+gap*(i+1)+(Math.random()-.5)*.008,a*(.88+Math.random()*.24),dur,i%2?.2:-.2,dest))}
function playV(v,t,gap,dur){playN(v.N,t,gap,dur)}
// batterie jazz : ride, charleston, balais, grosse caisse « feutrée », crash
function noiseSrc(t,dur){const s=AC.createBufferSource();s.buffer=NOISE;s.loop=true;s.start(t,Math.random()*.5);s.stop(t+dur);return s}
const METAL=[205.3,304.4,369.6,522.7,540,800];
function metal(t,dur,hp,amp,pan){const g=AC.createGain(),bp=AC.createBiquadFilter(),hpf=AC.createBiquadFilter();
 bp.type='bandpass';bp.frequency.value=hp+2500;bp.Q.value=.5;hpf.type='highpass';hpf.frequency.value=hp;
 for(const fr of METAL){const o=AC.createOscillator();o.type='square';o.frequency.value=fr*1.7;o.connect(bp);o.start(t);o.stop(t+dur+.02)}
 bp.connect(hpf);hpf.connect(g);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.002);g.gain.exponentialRampToValueAtTime(.0001,t+dur);out(g,pan,dBus)}
function drum(k,acc,tt){if(!AC||P.mute||!NOISE)return;const t=tt||AC.currentTime+.003;
 if(k==='ride')metal(t,acc?1.2:.7,6500,acc?.16:.1,.35);
 else if(k==='skip')metal(t,.45,6800,.065,.35);
 else if(k==='chick')metal(t,.05,5500,.07,-.3);
 else if(k==='hat')metal(t,.06,8000,.12,-.3);
 else if(k==='crash'){metal(t,2.2,5000,.18,.45);const n=noiseSrc(t,2.2),hp=AC.createBiquadFilter(),g=AC.createGain();hp.type='highpass';hp.frequency.value=5200;
  g.gain.setValueAtTime(.06,t);g.gain.exponentialRampToValueAtTime(.0001,t+1.9);n.connect(hp);hp.connect(g);out(g,.45,dBus)}
 else if(k==='brush'){const n=noiseSrc(t,.35),bp=AC.createBiquadFilter(),g=AC.createGain();bp.type='bandpass';bp.Q.value=.8;
  bp.frequency.setValueAtTime(2200,t);bp.frequency.linearRampToValueAtTime(4200,t+.18);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(acc?.24:.15,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.3);n.connect(bp);bp.connect(g);out(g,-.15,dBus)}
 else if(k==='kick'){const o=AC.createOscillator(),g=AC.createGain();o.frequency.setValueAtTime(105,t);o.frequency.exponentialRampToValueAtTime(46,t+.09);
  g.gain.setValueAtTime(.3,t);g.gain.exponentialRampToValueAtTime(.0001,t+.25);o.connect(g);g.connect(dBus);o.start(t);o.stop(t+.27)}}
// chaque pièce posée, calée sur le triolet suivant : ride sur les temps (charleston au pied sur 2 et 4),
// « ding-a » sur le dernier triolet, balais sinon ; crash quand l'attaque est lourde
function drumLock(hd,atk){if(!AC||P.mute||!NOISE)return;
 let q=qt('tri');if(q.t<BG.ld+.02)q=qt('tri',BG.ld+.03);BG.ld=q.t;
 const b=((q.beat%4)+4)%4,t=q.t,two=b===1||b===3;
 if(hd){if(q.pos===0){drum('ride',two,t);if(two)drum('chick',0,t)}else if(q.pos===2)drum('skip',0,t);else drum('brush',false,t)}
 else drum('brush',q.pos===0&&two,t);
 if(atk>=4)drum('crash',0,t)}
function qdrum(k,acc){if(!AC||P.mute)return;drum(k,acc,qt('tri').t)}
// le coup de la chute instantanée : un grave qui plonge, un claquement sec, et un « tok » de bois
// accordé sur la fondamentale de l'accord en cours ; plus la pièce tombe de haut, plus il est appuyé
function thud(n){
 if(!ensureAudio()||P.mute||!NOISE)return;
 const t=AC.currentTime+.002,k=Math.min(1,.55+n/24);
 const o=AC.createOscillator(),g=AC.createGain();o.type='sine';
 o.frequency.setValueAtTime(150+n*3,t);o.frequency.exponentialRampToValueAtTime(45,t+.08);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.75*k,t+.002);g.gain.exponentialRampToValueAtTime(.0001,t+.17);
 o.connect(g);g.connect(dBus);o.start(t);o.stop(t+.19);
 const ns=noiseSrc(t,.05),bp=AC.createBiquadFilter(),gn=AC.createGain();bp.type='bandpass';bp.frequency.value=3200;bp.Q.value=.9;
 gn.gain.setValueAtTime(.5*k,t);gn.gain.exponentialRampToValueAtTime(.0001,t+.028);ns.connect(bp);bp.connect(gn);gn.connect(dBus);
 const fq=mtof(72+PCS[ORDER[BG.pos]]),w=AC.createOscillator(),w2=AC.createOscillator(),gw=AC.createGain();
 w.frequency.value=fq;w2.frequency.value=fq*2.76;
 gw.gain.setValueAtTime(.2*k,t);gw.gain.exponentialRampToValueAtTime(.0001,t+.09);
 w.connect(gw);w2.connect(gw);gw.connect(dBus);w.start(t);w2.start(t);w.stop(t+.1);w2.stop(t+.1)}
/* ---------- horloge swing, arpèges de piano sur les très grosses attaques ---------- */
const BG={on:false,next:0,n:0,beat:0,pos:0,arp:0,ai:0,ad:1,big:false,ld:0,tok:0,pv:null,cv:null,cad:null};
const bpm=()=>S.mode==='blitz'?Math.min(230,150+5*(S.level-1)):150;
const nextPos=p=>p===0?4:(p+1)%7; // I → vi → ii → V → I, ou le cycle des quintes après un combo
const at=(t,fn)=>setTimeout(fn,Math.max(0,(t-AC.currentTime)*1000));
const pcOf=m=>((m%12)+12)%12;
function near(pc,ref,lo,hi){let b=null;for(let m=lo;m<=hi;m++)if(pcOf(m)===pc&&(b===null||Math.abs(m-ref)<Math.abs(b-ref)))b=m;return b===null?lo+pcOf(pc-lo):b}
// arpège : croches swing (triolets sur les grosses attaques), monte puis redescend dans le voicing de l'accord en cours
function arpStep(d,t,spb){
 const base=BG.cv&&BG.cv.length?BG.cv.slice():voicing(d,Math.max(2,Math.min(5,Math.round(S.he||0)))).N.slice().sort((a,b)=>a-b);
 const ext=[...new Set(base.concat(base.map(x=>x+12)))].filter(x=>x>=57&&x<=88).sort((a,b)=>a-b);
 const offs=BG.big?[0,1/3,2/3]:[0,2/3],amp=BG.big?.085:.065;
 for(const o of offs){
  if(BG.ai>=ext.length){BG.ai=Math.max(0,ext.length-2);BG.ad=-1}
  if(BG.ai<0){BG.ai=Math.min(1,ext.length-1);BG.ad=1}
  ep(ext[BG.ai],t+o*spb,o?amp*.8:amp,.8,BG.ai%2?.25:-.25);BG.ai+=BG.ad}
 if(--BG.arp<=0)BG.big=false}
const PATS=[[2,4],[1,2],[4,2],[-1,-3],[2,1],[-3,-1],[4,5]];
// horloge de tempo : ne sert plus qu'à caler les arpèges sur le swing (walking bass retirée)
function bgBeat(t,spb){if(BG.arp>0)arpStep(ORDER[BG.pos],t,spb);BG.beat=(BG.beat+1)%4;BG.n++}
function bgTick(){
 if(!AC||!fBus||P.mute||(S.phase!=='play'&&S.phase!=='ready')){BG.on=false;return}
 const now=AC.currentTime,spb=60/bpm();
 if(!BG.on||BG.next<now-.05){BG.on=true;BG.next=now+.05}
 while(BG.next<now+.12){bgBeat(BG.next,spb);BG.next+=spb}}
function bgReset(){Object.assign(BG,{on:false,n:0,beat:0,pos:0,arp:0,ai:0,ad:1,big:false,ld:0,pv:null,cv:null,cad:null});BG.tok++}
// quantification façon Rez : chaque son attend la prochaine case de la grille swing
// 'sw' = croches swing (temps et dernier triolet) pour les accords, 'tri' = triolets pour la batterie
function qt(kind,tmin){const now=AC.currentTime;tmin=Math.max(tmin||0,now+.012);
 if(!BG.on)return{t:tmin,pos:0,beat:BG.n};
 const spb=60/bpm(),base=BG.next-spb,grid=kind==='sw'?[0,2]:[0,1,2];
 let k=Math.floor((tmin-base)/spb)-1;
 for(let i=0;i<5;i++,k++)for(const g of grid){const t=base+k*spb+g*spb/3;if(t>=tmin-1e-4)return{t,pos:g,beat:BG.n-1+k}}
 return{t:tmin,pos:0,beat:BG.n}}
function pulse(pc){const k=KEYPC[pc];if(!k)return;k.classList.add('pulse');clearTimeout(k._p);k._p=setTimeout(()=>k.classList.remove('pulse'),120)}

function cancelCad(tt){if(BG.cad&&AC)BG.cad.g.gain.setTargetAtTime(0,Math.max(AC.currentTime,tt||0),.04);BG.cad=null;BG.tok++}
function showChord(name,deg,pcs,c){chordEl.classList.remove('bg');$('#chN').textContent=name;$('#chD').textContent=deg;lightKeys(pcs,c)}
function playClear(combo,ts,pcl,c,atk){
 // grille : tant que la couleur tient ou en combo, chaque ligne avance d'une quinte ; sinon retour sur I
 BG.pos=combo>0||(S.he||0)>.05?(BG.pos+1)%7:0;
 const d=ORDER[BG.pos];
 // couleur : l'élan harmonique persiste d'une ligne à l'autre
 let he=Math.max((S.he||0)+(combo>0?.6:0),lvlOf(atk));if(S.b2b)he=Math.max(he,2);if(pcl)he=5;S.he=Math.min(5,he);
 const lv=Math.min(5,Math.round(S.he)),ch=chordOf(PCS[d],QUAL[d],lv);
 // conduite des voix depuis l'accord précédent
 const N=voiceLead(ch,BG.pv);BG.pv=N;BG.cv=N;
 const notes=pcl?N.concat(N.slice(-3).map(m=>m+12)):N;
 // arpèges réservés aux très grosses attaques (6 lignes ou plus) et aux perfect clears
 if(atk>=6||pcl){if(BG.arp<=0){BG.ai=0;BG.ad=1}BG.big=true;BG.arp=Math.max(BG.arp,8)}
 const ok=ensureAudio()&&!P.mute,t=ok?qt('sw').t:0;
 cancelCad(t);const tok=BG.tok,show=()=>{if(tok===BG.tok)showChord(ch.name,DEGN[d],ch.pcs,c)};
 if(!ok)return show();
 at(t,show);playN(notes,t,ts?.06:.012,1.5+lv*.3);
}
// cadence : quand un combo s'arrête, la phrase se résout sur Do. V–I, ou ii–V–I après 4 lignes en combo et plus ;
// substitution tritonique (Ré♭ 9) une fois sur deux quand la couleur est haute ; petite montée finale sur les très longs combos
function cadence(len,c){
 if(!ensureAudio()||P.mute)return;
 const spb=60/bpm(),lv=Math.max(2,Math.min(5,Math.round(S.he||0))),d=ORDER[BG.pos];
 let t=qt('sw').t;cancelCad(t);BG.arp=0;const tok=BG.tok;
 const V=lv>=4&&Math.random()<.5?[chordOf(1,'dom',3),'sub V']:[chordOf(7,'dom',lv>=5?5:Math.max(3,lv)),'V'];
 const seq=[];
 if(d!==4){if(len>=4&&d!==1)seq.push([chordOf(2,'m',3),'ii']);seq.push(V)}
 seq.push([chordOf(0,'maj',Math.max(3,lv)),'I']);
 const g=AC.createGain();g.connect(bus);
 seq.forEach(([ch,deg],i)=>{const N=voiceLead(ch,BG.pv),last=i===seq.length-1,tt=t;BG.pv=N;
  at(tt,()=>{if(tok===BG.tok)showChord(ch.name,deg,ch.pcs,c)});
  playN(N,tt,last?.035:.012,last?3.2:spb*1.2,.8,g);
  if(last&&len>=5)N.map(m=>m+12).filter(m=>m<=93).forEach((m,j)=>ep(m,tt+spb*(1+j/3),.05,.9,j%2?.25:-.25,g));
  if(!last)t+=spb});
 BG.cv=BG.pv;BG.pos=0;BG.cad={g}}
// T-spin sans ligne : l'accord en cours, une octave plus haut, en arpège léger
function playSpin(c){const d=ORDER[BG.pos],v=voicing(d,Math.max(1,Math.min(5,Math.round(S.he)))),pcs=[...new Set(v.N.map(m=>m%12))];
 if(!ensureAudio()||P.mute)return lightKeys(pcs,c);
 const t=qt('tri').t,N=(BG.cv||v.N).map(m=>m+12).filter(m=>m<=96),a=.13/Math.sqrt(N.length);at(t,()=>lightKeys(pcs,c));
 N.forEach((m,i)=>ep(m,t+i*.045,a,1.2,i%2?.2:-.2))}
const SEG=[...document.querySelectorAll('#segs i')];let meterV=-1;
function renderMeter(){const h=S.he||0;if(Math.abs(h-meterV)<.01)return;meterV=h;SEG.forEach((s,i)=>s.style.setProperty('--f',Math.max(0,Math.min(1,h-i)).toFixed(3)))}
function sfx(k){if(!AC||P.mute)return;const t=AC.currentTime+.01;
 if(k==='count')qdrum('hat');
 else if(k==='fin'){drum('crash');playV(voicing(0,5),t+.35,.07,3.4)}
 else if(k==='over'){playV(voicing(1,3),t,.02,1.4);playV(voicing(4,5),t+.6,.02,2.4);drum('brush',true)}
 else if(k==='zen'){drum('brush',true);playV(voicing(0,3),t+.05,.06,2.6)}}
function lightKeys(pcs,c){for(const p of pcs){const k=KEYPC[p];if(!k)continue;k.style.setProperty('--c',c);k.classList.add('on');clearTimeout(k._t);k._t=setTimeout(()=>k.classList.remove('on'),110)}}
function showAct(L,c,atk){actEl.innerHTML=`<div>${esc(L[0])}</div>`+(atk>0?`<div class="atk">Attaque +${atk}</div>`:'')+L.slice(1).map(l=>`<div>${esc(l)}</div>`).join('');
 actEl.style.setProperty('--c',c);actEl.classList.remove('on');void actEl.offsetWidth;actEl.classList.add('on')}
function resetChord(){chordEl.classList.remove('bg');$('#chN').textContent='Do majeur';$('#chD').textContent='';actEl.classList.remove('on')}

/* ---------- rendu ---------- */
function size(cv,w,h){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);cv.style.width=w+'px';cv.style.height=h+'px';cv.getContext('2d').setTransform(dpr,0,0,dpr,0,0)}
function sizePrev(){size(hc,4*pc,2*pc);if(horiz)size(nc,14*pc,2*pc);else size(nc,4*pc,14*pc)}
function layout(){
 dpr=Math.min(2,devicePixelRatio||1);const phone=matchMedia('(max-width: 699px)').matches,gw=game.clientWidth,gh=game.clientHeight;horiz=phone;
 if(phone){pc=10;sizePrev();stage.style.height='';
  const strip=Math.max($('#holdBox').offsetHeight,statsEl.offsetHeight,$('#nextBox').offsetHeight),mus=$('#music').offsetHeight;
  cell=Math.floor(Math.min((gh-strip-mus-24)/20.5,gw/10))}
 else{const side=gw<940?160:184;stage.style.setProperty('--side',side+'px');cell=Math.floor(Math.min(gh/20.5,(gw-2*side-56)/10));pc=Math.max(10,Math.round(cell*.6));sizePrev()}
 cell=Math.max(10,Math.min(cell,46));
 size(bc,10*cell,20.5*cell);
 stage.style.setProperty('--bw',10*cell+'px');stage.style.setProperty('--cell',cell+'px');
 if(!phone)stage.style.height=20.5*cell+'px';
}
function sq(ctx,x,y,s,c,g){ctx.fillStyle=c;ctx.fillRect(x+g/2,y+g/2,s-g,s-g)}
function drawBoard(now){
 const c=cell,y0=Math.round(c/2),g=c>=22?2:1;
 bx.clearRect(0,0,W*c,21*c);
 bx.fillStyle=col.field;bx.fillRect(0,y0,W*c,VIS*c);
 bx.fillStyle=col.grid;for(let i=1;i<W;i++)bx.fillRect(i*c,y0,1,VIS*c);for(let j=1;j<VIS;j++)bx.fillRect(0,y0+j*c,W*c,1);
 const dead=S.phase==='over';
 for(let y=TOP-1;y<H;y++)for(let x=0;x<W;x++){const v=S.board[y][x];if(v)sq(bx,x*c,y0+(y-TOP)*c,c,dead?col.dead:col[v],g)}
 const p=S.cur;
 if(p&&S.phase!=='over'&&S.phase!=='done'){
  let gy=p.y;while(fits(p.t,p.r,p.x,gy+1))gy++;
  const cs=ROT[p.t][p.r],pc2=col[p.t];
  if(gy!==p.y){bx.globalAlpha=.16;for(const [a,b] of cs)sq(bx,(p.x+a)*c,y0+(gy+b-TOP)*c,c,pc2,g);
   bx.globalAlpha=.55;bx.strokeStyle=pc2;bx.lineWidth=1.5;for(const [a,b] of cs)bx.strokeRect((p.x+a)*c+g/2+.75,y0+(gy+b-TOP)*c+g/2+.75,c-g-1.5,c-g-1.5);bx.globalAlpha=1}
  bx.globalAlpha=S.phase==='play'&&S.lock>0?1-.35*Math.min(1,S.lock/500):1;
  for(const [a,b] of cs)sq(bx,(p.x+a)*c,y0+(p.y+b-TOP)*c,c,pc2,g);bx.globalAlpha=1}
 // traînées des chutes instantanées
 trails=trails.filter(f=>now-f.t<180);
 for(const f of trails){const k=1-(now-f.t)/180,clear=f.c.replace('rgb(','rgba(').replace(')',', 0)');
  for(const [x,ya,yb] of f.cols){const top=Math.max(ya,TOP-1),h=yb-top;if(h<=0)continue;
   const Y=y0+(top-TOP)*c,gr=bx.createLinearGradient(0,Y,0,Y+h*c);gr.addColorStop(0,clear);gr.addColorStop(1,f.c);
   bx.globalAlpha=.35*k;bx.fillStyle=gr;bx.fillRect(x*c+c*.12,Y,c*.76,h*c)}}
 bx.globalAlpha=1;
 fx=fx.filter(f=>now-f.t<260);
 for(const f of fx){bx.globalAlpha=(1-(now-f.t)/260)*.6;bx.fillStyle=f.c;for(const r of f.rows)bx.fillRect(0,y0+r*c,W*c,c)}
 bx.globalAlpha=1}
function prev(ctx,t,x,y,dim){const cs=ROT[t][0],xs=cs.map(q=>q[0]),ys=cs.map(q=>q[1]),mx=Math.min(...xs),my=Math.min(...ys),w=Math.max(...xs)-mx+1,h=Math.max(...ys)-my+1,ox=x+(4-w)*pc/2,oy=y+(2-h)*pc/2,g=pc>=16?2:1;
 for(const [a,b] of cs)sq(ctx,ox+(a-mx)*pc,oy+(b-my)*pc,pc,dim?col.dead:col[t],g)}
function drawSide(){hx.clearRect(0,0,4*pc,2*pc);if(S.hold)prev(hx,S.hold,0,0,!S.canHold&&S.phase==='play');
 nx.clearRect(0,0,14*pc,14*pc);const n=horiz?3:5;for(let i=0;i<n;i++){const t=S.queue[i];if(t)prev(nx,t,horiz?i*5*pc:0,horiz?0:i*3*pc,false)}}
let stCache='';
function renderStats(){
 const m=S.mode,atk=S.atk||0;let it;
 if(m==='sprint')it=[['Temps',fmtT(S.time),1,1],['Lignes',Math.min(S.lines,40)+' / 40',0,1],['PPS',ppsOf(),0,0],['Attaque',atk,0,0],['APM',apmOf(),0,0],['Record',BEST.sprint?fmtT(BEST.sprint):'—',0,0]];
 else if(m==='blitz')it=[['Temps restant',fmtT(Math.max(0,BLITZ-S.time)),1,1],['Score',fmtN(S.score),0,1],['Lignes',S.lines,0,0],['Niveau',S.level,0,0],['PPS',ppsOf(),0,0],['Record',BEST.blitz?fmtN(BEST.blitz):'—',0,0]];
 else it=[['Score',fmtN(S.score),1,1],['Lignes',fmtN(S.lines),0,1],['Niveau',S.level,0,0],['PPS',ppsOf(),0,0],['Attaque',fmtN(atk),0,0],['Temps',fmtT(S.time),0,0]];
 const h=it.map(([l,v,b,p])=>`<div class="st${b?' big':''}${p?' p':''}"><span>${l}</span><b>${v}</b></div>`).join('');
 if(h!==stCache){stCache=h;statsEl.innerHTML=h}}

/* ---------- Zen : progression gardée sur l'appareil ---------- */
const ZK='tetrazz-zen';
function zenLoad(){try{const z=JSON.parse(localStorage.getItem(ZK)||'null');return z&&Array.isArray(z.board)&&z.board.length===H?z:null}catch(e){return null}}
function zenSave(){
 if(!S||S.mode!=='zen'||S.phase==='start'||!S.pieces)return;
 const z={board:S.board,queue:S.queue,hold:S.hold,score:S.score,lines:S.lines,level:S.level,pieces:S.pieces,time:Math.round(S.time),atk:S.atk||0};
 try{localStorage.setItem(ZK,JSON.stringify(z))}catch(e){}
 try{API.onZen&&API.onZen({level:S.level,lines:S.lines,score:Math.round(S.score)})}catch(e){}}
// la pile déborde : en Zen, elle s'efface et la partie continue
function zenClear(){
 S.board=emptyBoard();S.cur=null;S.combo=-1;S.b2b=false;S.b2bN=0;S.canHold=true;
 fx.push({rows:[...Array(VIS).keys()],t:performance.now(),c:col.dead});
 showAct(['Pile effacée'],col.ink,0);sfx('zen');zenSave();next()}

/* ---------- fin de partie ---------- */
function gameOver(){if(S.mode==='zen')return zenClear();S.phase='over';S.cur=null;cancelCad();sfx('over');result(false)}
function finish(){S.phase='done';S.cur=null;sfx('fin');result(true)}
function result(done){
 const m=S.mode;let rec=false;
 if(done&&m==='sprint'&&(!BEST.sprint||S.time<BEST.sprint)){BEST.sprint=Math.round(S.time);rec=true}
 if(done&&m==='blitz'&&S.score>(BEST.blitz||0)){BEST.blitz=Math.round(S.score);rec=true}
 if(rec)saveBest();S.rec=rec;
 overlay(done?'done':'over');
 const r={mode:m,completed:done,score:Math.round(S.score),time_ms:Math.round(m==='blitz'?Math.min(S.time,BLITZ):S.time),lines:S.lines,pieces:S.pieces,attack:S.atk||0,record:rec};
 try{API.onResult&&API.onResult(r)}catch(e){}}

/* ---------- interface du jeu ---------- */
const MODES={
 sprint:{name:'40 lignes',rule:'Efface 40 lignes le plus vite possible. Le chrono part avec la première pièce.'},
 blitz:{name:'Blitz',rule:'Deux minutes pour marquer le plus de points. La vitesse monte toutes les 8 lignes.'},
 zen:{name:'Zen',rule:'Pas de chrono et pas de fin. Si la pile déborde, elle s’efface, et ta partie reprend là où tu l’as laissée.'}};
let active=false;
function hdr(){
 const z=S.mode==='zen';$('#playTitle').textContent=MODES[S.mode].name;
 const b=$('#bPause');b.disabled=!['play','ready','pause'].includes(S.phase);b.textContent=S.phase==='pause'?'Reprendre':'Pause';
 const r=$('#bRestart');r.textContent=z?'Vider la pile':'Recommencer';r.disabled=z&&!['play','pause'].includes(S.phase)}
function overlay(k){
 hdr();if(!k||k==='play'||k==='ready'){ov.hidden=true;return}
 const m=S.mode,M=MODES[m],touch=matchMedia('(pointer:coarse)').matches;
 const keys=touch?'Glisse pour déplacer, touche à gauche ou à droite du plateau pour tourner, lance vers le bas pour poser, vers le haut pour réserver.'
  :`Entrée pour commencer, ${esc(kl(P.keys.restart[0]||'KeyR'))} pour recommencer, ${esc(kl(P.keys.pause[0]||'Escape'))} pour la pause. Touches et maniabilité dans ton profil.`;
 const again=`<div class="modes"><button type="button" class="pri" data-go="restart">Rejouer</button><button type="button" data-go="lb">Classement</button></div>`;
 const res=(l,v)=>`<div><dt>${l}</dt><dd>${v}</dd></div>`;
 let h='';
 if(k==='start'){
  const z=m==='zen'?zenLoad():null;
  const best=m==='sprint'?(BEST.sprint?'Ton record : '+fmtT(BEST.sprint):''):m==='blitz'?(BEST.blitz?'Ton record : '+fmtN(BEST.blitz)+' points':''):z?`Partie en cours : niveau ${z.level}, ${fmtN(z.lines)} lignes, ${fmtN(z.score)} points`:'';
  h=`<h1>${M.name}</h1><p>${M.rule}</p>${best?`<p class="best">${esc(best)}</p>`:''}
  <div class="modes"><button type="button" class="pri" data-go="start">${z?'Reprendre':'Commencer'}</button>${z?'<button type="button" data-go="fresh">Repartir de zéro</button>':''}</div>
  <p class="small">${keys}</p>`}
 else if(k==='pause')h=`<h2>Pause</h2><div class="modes"><button type="button" class="pri" data-go="resume">Reprendre</button>${m==='zen'?'':'<button type="button" data-go="restart">Recommencer</button>'}<button type="button" data-go="home">Quitter</button></div>`;
 else if(k==='over'&&m==='sprint')h=`<h2>Partie terminée</h2><div class="big">${S.lines} / 40</div><p class="small">lignes avant que la pile déborde</p><div id="resOnline"></div>${again}`;
 else if(k==='over')h=`<h2>Partie terminée</h2><div class="big">${fmtN(S.score)}</div><p class="small">La pile a débordé avant la fin des deux minutes.</p>
  <dl class="res">${res('Lignes',S.lines)}${res('Niveau',S.level)}${res('Temps',fmtT(S.time))}</dl><div id="resOnline"></div>${again}`;
 else if(k==='done'&&m==='sprint')h=`<h2>40 lignes</h2><div class="big">${fmtT(S.time)}</div><p class="small">${S.rec?'Nouveau record':'Record '+fmtT(BEST.sprint)}</p>
  <dl class="res">${res('Pièces',S.pieces)}${res('PPS',ppsOf())}${res('Attaque',S.atk||0)}${res('APM',apmOf())}</dl><div id="resOnline"></div>${again}`;
 else if(k==='done')h=`<h2>Blitz</h2><div class="big">${fmtN(S.score)}</div><p class="small">${S.rec?'Nouveau record':'Record '+fmtN(BEST.blitz||0)}</p>
  <dl class="res">${res('Lignes',S.lines)}${res('Niveau',S.level)}${res('PPS',ppsOf())}${res('Attaque',S.atk||0)}</dl><div id="resOnline"></div>${again}`;
 ov.innerHTML=`<div class="card">${h}</div>`;ov.hidden=false}
function start(mode,fresh0){
 ensureAudio();if(S&&S.mode==='zen')zenSave();
 S=fresh(mode);
 if(mode==='zen'){
  if(fresh0){try{localStorage.removeItem(ZK)}catch(e){}}
  else{const z=zenLoad()||ZSEED;if(z){
   S.board=Array.isArray(z.board)&&z.board.length===H?z.board.map(r=>Array.isArray(r)&&r.length===W?r.map(v=>TYPES.includes(v)?v:0):Array(W).fill(0)):emptyBoard();
   S.queue=Array.isArray(z.queue)?z.queue.filter(t=>TYPES.includes(t)):[];S.hold=TYPES.includes(z.hold)?z.hold:null;
   for(const f of ['score','lines','pieces','time','atk'])S[f]=Math.max(0,+z[f]||0);S.level=Math.max(1,+z.level||1)}}}
 S.phase='ready';S.ready=1200;refill();fx=[];resetChord();bgReset();if(AC&&!P.mute){BG.on=true;BG.next=AC.currentTime+.03}overlay(null);stCache=''}
function restart(){if(S.mode==='zen'){if(S.phase==='pause'){S.phase='play';overlay(null)}if(S.phase==='play')zenClear();return}start(S.mode)}
function togglePause(){
 if(S.phase==='play'||S.phase==='ready'){S.prev=S.phase;S.phase='pause';held.soft=false;zenSave();overlay('pause')}
 else if(S.phase==='pause'){S.phase=S.prev||'play';overlay(null)}}
ov.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;
 if(g==='start')start(S.mode);else if(g==='fresh')start('zen',true);else if(g==='resume')togglePause();else if(g==='restart')restart();
 else if(g==='home')nav('/');else if(g==='lb')nav('/classement?mode='+(S.mode==='blitz'?'blitz':'sprint'))});
const nav=p=>{try{API.onNav?API.onNav(p):location.assign(p)}catch(e){}};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b)setTimeout(()=>b.blur())});
$('#bPause').addEventListener('click',togglePause);
$('#bRestart').addEventListener('click',restart);
function muteUI(){const b=$('#bMute');b.setAttribute('aria-pressed',P.mute?'true':'false');b.textContent=P.mute?'Muet':'Son'}
function toggleMute(){P.mute=!P.mute;if(master)master.gain.value=P.mute?0:1;saveP();muteUI()}
$('#bMute').addEventListener('click',()=>{ensureAudio();toggleMute()});

/* ---------- réglages & touches (page profil) ---------- */
const AZ=/^fr(-(fr|be|lu|mc))?$/i.test(navigator.language||''),AZM={KeyQ:'A',KeyA:'Q',KeyW:'Z',KeyZ:'W'};
const NAMED={ArrowLeft:'←',ArrowRight:'→',ArrowDown:'↓',ArrowUp:'↑',Space:'Espace',ShiftLeft:'Maj',ShiftRight:'Maj droite',ControlLeft:'Ctrl',ControlRight:'Ctrl droite',AltLeft:'Alt',AltRight:'Alt Gr',Escape:'Échap',Enter:'Entrée',Tab:'Tab',Backspace:'Retour'};
let LM=null;
try{navigator.keyboard&&navigator.keyboard.getLayoutMap&&navigator.keyboard.getLayoutMap().then(m=>{LM=m;renderKeys()}).catch(()=>{})}catch(e){}
function kl(c){const lm=LM&&LM.get(c);return NAMED[c]||P.labels[c]||seen[c]||(lm?lm.toUpperCase():null)||(AZ&&AZM[c])||c.replace(/^(Key|Digit|Numpad)/,'')}
const actOf=c=>{for(const a in P.keys)if(P.keys[a].includes(c))return a;return null};
function renderKeys(){keysEl.innerHTML=ACTS.map(([a,l])=>`<div class="kr"><span>${l}</span><button type="button" data-bind="${a}" class="${binding===a?'wait':''}">${binding===a?'Appuie sur une touche…':esc((P.keys[a]||[]).map(kl).join(' / ')||'—')}</button></div>`).join('')}
keysEl.addEventListener('click',e=>{const b=e.target.closest('[data-bind]');if(!b)return;binding=b.dataset.bind;renderKeys()});
$('#bDef').addEventListener('click',()=>{P.keys=JSON.parse(JSON.stringify(DEF));P.labels={};saveP();renderKeys()});
const SL={das:['sDas','oDas',v=>v+' ms'],arr:['sArr','oArr',v=>v+' ms'],sdf:['sSdf','oSdf',v=>v>=41?'instantanée':v+'×'],vol:['sVol','oVol',v=>v+' %'],drum:['sDrum','oDrum',v=>v+' %']};
for(const k in SL){const [i,o,f]=SL[k];$('#'+i).addEventListener('input',e=>{P[k]=+e.target.value;$('#'+o).textContent=f(P[k]);
 if(k==='vol'&&bus)bus.gain.value=P.vol/100;if(k==='drum'&&dBus){dBus.gain.value=P.drum/100;const n=performance.now();if(n-(SL.t||0)>220){SL.t=n;drum('ride',true)}}saveP()})}
function settingsUI(){for(const k in SL){const [i,o,f]=SL[k];$('#'+i).value=P[k];$('#'+o).textContent=f(P[k])}$('#cPiano').checked=P.piano!==false;applyPiano();renderKeys();muteUI()}
// le piano peut être masqué pendant la partie : le plateau récupère la place
function applyPiano(){$('#piano').hidden=P.piano===false;if(active)layout()}
$('#cPiano').addEventListener('change',e=>{P.piano=e.target.checked;saveP();applyPiano()});

/* ---------- clavier ---------- */
addEventListener('keydown',e=>{
 if(binding){e.preventDefault();const c=e.code;
  if(c!=='Escape'){for(const a in P.keys)P.keys[a]=P.keys[a].filter(x=>x!==c);P.keys[binding]=[c];if(e.key&&e.key.length===1&&e.key!==' ')P.labels[c]=e.key.toUpperCase();saveP()}
  binding=null;renderKeys();return}
 if(e.key&&e.key.length===1&&e.key!==' ')seen[e.code]=e.key.toUpperCase();
 if(!active||e.ctrlKey&&e.code!=='ControlLeft'&&e.code!=='ControlRight'||e.metaKey||e.altKey)return;
 const tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
 ensureAudio();
 const a=actOf(e.code);
 if(!a){
  if(e.code==='KeyM'&&!e.repeat){toggleMute();return}
  if(e.code==='Enter'&&!e.repeat&&!(e.target&&e.target.closest&&e.target.closest('button,a'))&&['start','over','done'].includes(S.phase)){e.preventDefault();start(S.mode)}
  return}
 e.preventDefault();if(e.repeat)return;
 const on=S.phase==='play';
 switch(a){
  case'left':held.l=++seq;dir=-1;das=0;arrAcc=0;if(on)move(-1);break;
  case'right':held.r=++seq;dir=1;das=0;arrAcc=0;if(on)move(1);break;
  case'soft':held.soft=true;break;
  case'hard':if(on)hard();break;
  case'cw':if(on)rotate(1);break;
  case'ccw':if(on)rotate(-1);break;
  case'r180':if(on)rotate(2);break;
  case'hold':if(on)doHold();break;
  case'restart':if(S.phase!=='start')restart();break;
  case'pause':togglePause();break;
 }
});
addEventListener('keyup',e=>{const a=actOf(e.code);
 if(a==='left'){held.l=0;if(dir<0){dir=held.r?1:0;das=0;arrAcc=0}}
 else if(a==='right'){held.r=0;if(dir>0){dir=held.l?-1:0;das=0;arrAcc=0}}
 else if(a==='soft')held.soft=false});
addEventListener('blur',()=>{held.l=held.r=0;held.soft=false;dir=0});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(S.phase==='play'||S.phase==='ready')togglePause();else zenSave()}});
addEventListener('pagehide',()=>zenSave());
addEventListener('pointerdown',()=>{if(active)ensureAudio()},{passive:true});

/* ---------- tactile ---------- */
let tp=null;
well.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||S.phase!=='play'||e.target.closest('.ov'))return;e.preventDefault();
 try{well.setPointerCapture(e.pointerId)}catch(_){}tp={id:e.pointerId,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,t0:performance.now(),ax:0,ay:0,mv:false}});
well.addEventListener('pointermove',e=>{if(!tp||e.pointerId!==tp.id||S.phase!=='play')return;
 tp.ax+=e.clientX-tp.x;tp.ay+=e.clientY-tp.y;tp.x=e.clientX;tp.y=e.clientY;const st=cell*.85;
 while(tp.ax>=st){tp.ax-=st;move(1);tp.mv=true}while(tp.ax<=-st){tp.ax+=st;move(-1);tp.mv=true}
 if(Math.abs(tp.y-tp.y0)>Math.abs(tp.x-tp.x0)*1.2){while(tp.ay>=st){tp.ay-=st;down(true);tp.mv=true}}else tp.ay=0});
well.addEventListener('pointerup',e=>{if(!tp||e.pointerId!==tp.id)return;const t=tp;tp=null;if(S.phase!=='play')return;
 const dx=e.clientX-t.x0,dy=e.clientY-t.y0,dt=Math.max(1,performance.now()-t.t0);
 if(dy>cell*1.5&&dy/dt>.7&&Math.abs(dy)>Math.abs(dx))return hard();
 if(dy<-cell*1.5&&-dy/dt>.4&&Math.abs(dy)>Math.abs(dx))return doHold();
 if(!t.mv&&Math.hypot(dx,dy)<12&&dt<320){const r=well.getBoundingClientRect();rotate(e.clientX<r.left+r.width/2?-1:1)}});
well.addEventListener('pointercancel',()=>{tp=null});

/* ---------- boucle ---------- */
let last=0,lastSt=0,lastZen=0;
function frame(now){const dt=Math.min(50,Math.max(0,now-last));last=now;
 if(active){
  if(S.phase==='play'||S.phase==='ready')update(dt);
  bgTick();renderMeter();
  const sk=now-shakeAt;if(sk<110){bc.style.transform=`translateY(${(3.5*(1-sk/110)).toFixed(2)}px)`;shaking=true}else if(shaking){bc.style.transform='';shaking=false}
  drawBoard(now);drawSide();if(now-lastSt>90){lastSt=now;renderStats()}
  if(S.mode==='zen'&&S.phase==='play'&&now-lastZen>15000){lastZen=now;zenSave()}}
 requestAnimationFrame(frame)}

/* ---------- interface publique pour le site ---------- */
let ZSEED=null;
const API={
 onResult:null,onZen:null,onNav:null,
 // entre dans un mode : plateau d'accueil et carte de départ
 enter(mode){if(!MODES[mode])mode='sprint';if(S&&S.mode==='zen')zenSave();active=true;S=demo(mode);countEl.hidden=true;resetChord();overlay('start');stCache='';renderStats();layout()},
 // quitte la page de jeu : la partie en cours est abandonnée (le Zen est sauvegardé)
 leave(){if(!active)return;zenSave();active=false;held.l=held.r=0;held.soft=false;dir=0;if(S&&S.phase!=='start'){S.phase='start';cancelCad()}BG.on=false},
 best(){return{sprint:BEST.sprint||null,blitz:BEST.blitz||null,zen:zenLoad()}},
 // progression Zen d'un compte, utilisée si cet appareil n'en a pas
 zenSeed(z){if(z&&!zenLoad()&&(z.lines>0||z.score>0))ZSEED={board:null,level:z.level,lines:z.lines,score:z.score}},
 // touches actuelles, pour la page d'accueil
 keys(){return ACTS.map(([a,l])=>[l,(P.keys[a]||[]).map(kl).join(' / ')||'—'])},
 modes:MODES};
window.TZGame=API;

readColors();settingsUI();S=demo('sprint');
const ro=new ResizeObserver(()=>{if(active)layout()});ro.observe(game);
requestAnimationFrame(t=>{last=t;requestAnimationFrame(frame)});
}
