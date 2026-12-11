// Tetrazz : le site autour du jeu. Navigation, accueil, classement, comptes et profils.
// Les comptes et le classement passent par Supabase (réglages dans /config.js, servi par le Worker).
{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtN=n=>Math.round(+n||0).toLocaleString('fr-FR');
const fmtT=ms=>{const s=(+ms||0)/1000,m=Math.floor(s/60);return m+':'+(s-m*60).toFixed(2).padStart(5,'0').replace('.',',')};
const fmtPps=(p,ms)=>ms>0?(p/(ms/1000)).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const fmtDay=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'numeric',year:'2-digit'});
const fmtHour=d=>new Date(d).toLocaleTimeString('fr-FR',{hour:'numeric',minute:'2-digit'}).replace(':','h');
const fmtLong=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});
const fmtDur=ms=>{const m=Math.round((+ms||0)/60000);if(m<1)return Math.round((+ms||0)/1000)+' s';if(m<60)return m+' min';return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')};
const ord=n=>n===1?'1er':n+'ᵉ';
const USER_RE=/^[A-Za-z0-9_-]{3,16}$/;

/* ---------- titres : le record 40 lignes donne un titre et la couleur du pseudo ---------- */
const TITLES=[[Infinity,'Initié'],[180000,'Apprenti'],[120000,'Adepte'],[80000,'Expert'],[60000,'Vétéran'],[40000,'Maître'],[30000,'Grand Maître']];
const lvl=best=>{let n=0;if(best>0)for(let i=1;i<TITLES.length;i++)if(best<TITLES[i][0])n=i;return n};
const titleOf=best=>TITLES[lvl(best)][1];
// la pièce de chaque titre, d'Initié (O) à Grand Maître (T), dessinée devant le pseudo dans la couleur du titre
const PIECES=[['O',[[1,0],[2,0],[1,1],[2,1]]],['L',[[2,0],[0,1],[1,1],[2,1]]],['S',[[1,0],[2,0],[0,1],[1,1]]],['I',[[0,.5],[1,.5],[2,.5],[3,.5]]],
 ['J',[[0,0],[0,1],[1,1],[2,1]]],['Z',[[0,0],[1,0],[1,1],[2,1]]],['T',[[1,0],[0,1],[1,1],[2,1]]]];
const pieceSVG=n=>{const [,cs]=PIECES[n],w=Math.max(...cs.map(c=>c[0]))+1,dx=(4-w)*5;
 return `<svg class="pc" viewBox="0 0 40 20" aria-hidden="true">${cs.map(([x,y])=>`<rect x="${dx+x*10+.75}" y="${y*10+.75}" width="8.5" height="8.5"/>`).join('')}</svg>`};
const nameHTML=(name,best,link=true)=>{const n=lvl(best);return link
 ?`<a class="nm lv${n}" href="/joueur/${encodeURIComponent(name)}" data-link title="${esc(titleOf(best))}">${pieceSVG(n)}${esc(name)}</a>`
 :`<span class="nm lv${n}" title="${esc(titleOf(best))}">${pieceSVG(n)}${esc(name)}</span>`};

const G=window.TZGame,main=$('#main');
const CFG=window.TETRAZZ||{};
let sb=null;
try{if(CFG.supabaseUrl&&CFG.supabaseKey&&/^https:\/\//.test(CFG.supabaseUrl)&&window.supabase)
 sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}})}catch(e){sb=null}
const ONLINE=!!sb;
// langue des e-mails de connexion : celle du navigateur pour l'instant (français ou anglais),
// celle choisie sur le site quand il sera traduit. Elle est gardée dans les métadonnées du compte.
const LANG=/^fr\b/i.test(navigator.language||'')?'fr':'en';
const PROVIDERS={discord:'Discord',google:'Google',github:'GitHub'};
const providers=(Array.isArray(CFG.providers)?CFG.providers:[]).filter(p=>PROVIDERS[p]);
// requête Supabase avec un délai maximal de 10 s
const tq=q=>Promise.race([Promise.resolve(q).catch(e=>({data:null,error:{message:String(e&&e.message||e)}})),new Promise(r=>setTimeout(()=>r({data:null,count:null,error:{message:'délai dépassé'}}),10000))]);

/* ---------- thème clair ou sombre, choisi en pied de page ---------- */
const isDark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches};
const themeLabel=()=>{$('#themeLink').textContent=isDark()?'Thème clair':'Thème sombre'};
$('#themeLink').addEventListener('click',e=>{e.preventDefault();const t=isDark()?'light':'dark';document.documentElement.dataset.theme=t;try{localStorage.setItem('tetrazz-theme',t)}catch(_){}themeLabel()});
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',themeLabel)}catch(e){}
themeLabel();

/* ---------- état du joueur connecté ---------- */
const ME={ready:!ONLINE,user:null,profile:null,stats:null};
let hashError='';
if(/error_description=/.test(location.hash)){
 hashError='Le lien de connexion est invalide ou a expiré. Demande un nouveau code.';
 history.replaceState(null,'',location.pathname+location.search)}

/* ---------- navigation ---------- */
const VIEWS=['home','play','lb','profile','player','404'];
// titres des pages : les mêmes que ceux posés par le Worker (src/worker.js), pour la navigation sans rechargement
const PAGE_TITLES={home:'Tetrazz : le jeu de blocs où chaque ligne joue du jazz',lb:'Classement 40 lignes · Tetrazz',lbBlitz:'Classement Blitz · Tetrazz',profile:'Profil · Tetrazz','404':'Page introuvable · Tetrazz',
 sprint:'40 lignes : efface 40 lignes le plus vite possible · Tetrazz',blitz:'Blitz : deux minutes pour marquer le plus de points · Tetrazz',zen:'Zen : jouer sans chrono ni fin · Tetrazz'};
let cur=null;
function route(){
 const p=location.pathname.replace(/\/+$/,'')||'/',m=/^\/joueur\/([A-Za-z0-9_-]{1,32})$/.exec(p);
 if(p==='/')show('home');
 else if(p==='/classement')show('lb',new URLSearchParams(location.search).get('mode'));
 else if(p==='/40-lignes')show('play','sprint');
 else if(p==='/blitz')show('play','blitz');
 else if(p==='/zen')show('play','zen');
 else if(p==='/profil')show('profile');
 else if(m)show('player',m[1]);
 else show('404')}
function go(path,replace){
 if(path!==location.pathname+location.search)history[replace?'replaceState':'pushState'](null,'',path);
 route()}
function show(v,arg){
 const was=cur;cur=v;
 if(was==='play'&&v!=='play')G.leave();
 for(const id of VIEWS)$('#v-'+id).hidden=id!==v;
 main.classList.toggle('playing',v==='play');
 const key=v==='play'?arg:v==='lb'?'classement':v==='profile'?'profil':'';
 for(const a of $$('[data-nav]'))a.dataset.nav===key?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
 document.title=v==='play'?PAGE_TITLES[arg]:v==='lb'&&arg==='blitz'?PAGE_TITLES.lbBlitz:v==='player'?arg+' · Tetrazz':PAGE_TITLES[v]||'Tetrazz';
 main.scrollTop=0;
 if(v==='home')renderHome();
 else if(v==='play')G.enter(arg);
 else if(v==='lb')openLb(arg==='blitz'?'blitz':'sprint');
 else if(v==='profile')renderProfile();
 else if(v==='player')renderPlayer(arg)}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[data-link]');
 if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();a.blur();go(a.getAttribute('href'))});
addEventListener('popstate',route);
G.onNav=p=>go(p);

function renderNav(){
 const nm=$('#navName');
 if(!ONLINE){nm.textContent='Réglages';return}
 if(ME.profile){nm.innerHTML=nameHTML(ME.profile.username,ME.stats&&ME.stats.best_sprint,false);return}
 nm.textContent=ME.user?'Choisir un pseudo':'Connexion'}

/* ---------- logo de l'accueil : une pile prête pour un quadruple ---------- */
(function(){
 const rows=['.........I','.........I','..SS..OO.I','.SS...OO.I','OOZZTTTOO.','OOJZZTTOO.','OOJJJTTTL.','OOIIIILLL.'],c=10,g=1;let r='';
 rows.forEach((row,y)=>[...row].forEach((ch,x)=>{if(ch!=='.')r+=`<rect x="${x*c}" y="${y*c}" width="${c-g}" height="${c-g}" fill="var(--${ch})"/>`}));
 $('#heroArt').innerHTML=`<svg viewBox="0 0 ${10*c-g} ${rows.length*c-g}">${r}</svg>`})();

/* ---------- accueil ---------- */
function bests(){
 const b=G.best(),s=ME.stats,p=ME.profile;
 const sprint=[b.sprint,s&&s.best_sprint].filter(v=>v>0),blitz=[b.blitz,s&&s.best_blitz].filter(v=>v>0);
 const zl=b.zen?{level:b.zen.level,lines:b.zen.lines}:p&&p.zen_lines>0?{level:p.zen_level,lines:p.zen_lines}:null;
 return{sprint:sprint.length?Math.min(...sprint):null,blitz:blitz.length?Math.max(...blitz):null,zen:zl}}
let homeTok=0;
async function renderHome(){
 const b=bests(),tok=++homeTok;
 $('#hbSprint').textContent=b.sprint?fmtT(b.sprint):'—';
 $('#hbBlitz').textContent=b.blitz?fmtN(b.blitz):'—';
 $('#hbZen').textContent=b.zen?`Niveau ${b.zen.level} · ${fmtN(b.zen.lines)} lignes`:'Pas commencée';
 $('#homeLb').hidden=!ONLINE;
 if(!ONLINE){$('#recentStrip').hidden=true;return}
 const [rc,ts,tb]=await Promise.all([tq(sb.from('recent_games').select('username,mode,score,time_ms,best_sprint').limit(6)),loadTop('sprint',10),loadTop('blitz',10)]);
 if(tok!==homeTok||cur!=='home')return;
 const rows=rc.data||[];
 $('#recentStrip').hidden=!rows.length;
 $('#recentStrip').innerHTML='Dernières parties : '+rows.map(g=>`${nameHTML(g.username,g.best_sprint)} <span class="muted">(${g.mode==='sprint'?fmtT(g.time_ms):fmtN(g.score)+' pts'})</span>`).join(' - ');
 $('#hlSprint').innerHTML=lbTable('sprint',ts,{small:true});
 $('#hlBlitz').innerHTML=lbTable('blitz',tb,{small:true})}

/* ---------- classement ---------- */
async function loadTop(mode,limit){
 if(!sb)return{error:true};
 const q=mode==='sprint'
  ?sb.from('leaderboard_sprint').select('username,time_ms,pieces,attack,created_at',{count:'exact'}).order('time_ms',{ascending:true}).order('created_at',{ascending:true})
  :sb.from('leaderboard_blitz').select('username,score,lines,pieces,time_ms,created_at,best_sprint',{count:'exact'}).order('score',{ascending:false}).order('created_at',{ascending:true});
 const {data,error,count}=await tq(q.limit(limit));return error?{error:true}:{rows:data||[],count:count??null}}
function lbTable(mode,r,o){
 o=o||{};
 if(!r||r.error)return '<p class="lbmsg card-b">Classement indisponible pour l’instant.</p>';
 const spr=mode==='sprint',me=ME.profile?ME.profile.username.toLowerCase():'';
 let rows=r.rows.map((x,i)=>({...x,rank:i+1,best:spr?x.time_ms:x.best_sprint}));
 if(o.title!=null&&o.title!=='')rows=rows.filter(x=>lvl(x.best)===+o.title);
 if(!rows.length)return `<p class="lbmsg${o.small?' card-b':''}">${r.rows.length?'Aucun joueur avec ce titre.':spr?'Personne n’a encore fini les 40 lignes. À toi de jouer.':'Aucun Blitz terminé pour l’instant. À toi de jouer.'}</p>`;
 const head=o.small?`<tr><th class="n"></th><th class="l">Nom</th><th>${spr?'Temps':'Score'}</th><th>PPS</th></tr>`
  :`<tr><th class="n"></th><th class="l">Nom</th><th class="l">Titre</th><th>${spr?'Temps':'Score'}</th>${spr?'':'<th>Lignes</th>'}<th>PPS</th><th class="d">Date</th></tr>`;
 const body=rows.map(x=>`<tr class="${x.username.toLowerCase()===me?'me':''}"><td class="n">${x.rank}.</td><td class="l">${nameHTML(x.username,x.best)}</td>`+
  (o.small?'':`<td class="l">${esc(titleOf(x.best))}</td>`)+
  `<td>${spr?fmtT(x.time_ms):fmtN(x.score)}</td>${!o.small&&!spr?`<td>${fmtN(x.lines)}</td>`:''}<td>${fmtPps(x.pieces,x.time_ms)}</td>${o.small?'':`<td class="d">${fmtDay(x.created_at)}</td>`}</tr>`).join('');
 return `<div class="scroll"><table class="tb">${head}${body}</table></div>`+
  (o.small?'':`<p class="lbmsg">${r.count?`${fmtN(r.count)} joueur${r.count>1?'s':''} classé${r.count>1?'s':''}. `:''}Le meilleur résultat de chaque joueur${spr?' sur 40 lignes terminées':' sur des Blitz de deux minutes'}. Le titre et la couleur du pseudo viennent du record 40 lignes.</p>`)}
$('#lbTitle').innerHTML='<option value="">Tous les titres</option>'+TITLES.map((t,i)=>`<option value="${i}">${t[1]}</option>`).reverse().join('');
let lbMode='sprint',lbData=null;
async function openLb(mode){
 lbMode=mode;$('#lbMode').value=mode;
 const body=$('#lbBody');
 if(!ONLINE){body.innerHTML='<p class="lbmsg">Le classement en ligne n’est pas activé sur ce site.</p>';return}
 body.innerHTML='<p class="lbmsg">Chargement…</p>';
 const r=await loadTop(mode,200);if(lbMode!==mode||cur!=='lb')return;
 lbData=r;drawLb()}
function drawLb(){$('#lbBody').innerHTML=`<div class="lb-wrap">${lbTable(lbMode,lbData,{title:$('#lbTitle').value})}</div>`}
$('#lbMode').addEventListener('change',e=>go('/classement'+(e.target.value==='blitz'?'?mode=blitz':''),true));
$('#lbTitle').addEventListener('change',()=>{if(lbData)drawLb()});

/* ---------- comptes ---------- */
let loadedUid=null;
async function setUser(user){
 const uid=user?user.id:null;
 if(uid&&uid===loadedUid&&ME.ready)return;
 loadedUid=uid;ME.user=user||null;ME.profile=null;ME.stats=null;ME.loadError=false;ME.ready=!uid;
 renderNav();refresh();
 if(!uid)return;
 try{const {data,error}=await tq(sb.from('profiles').select('id,username,created_at,zen_level,zen_lines,zen_score').eq('id',uid).maybeSingle());
  if(loadedUid!==uid)return;
  if(error)throw error;
  ME.profile=data||null;
  if(data){G.zenSeed({level:data.zen_level,lines:data.zen_lines,score:data.zen_score});
   const st=await tq(sb.from('player_stats').select('*').eq('user_id',uid).maybeSingle());if(loadedUid===uid&&!st.error)ME.stats=st.data||null}}
 catch(e){ME.loadError=true}
 ME.ready=true;renderNav();refresh();
 // les prochains e-mails partent dans la dernière langue utilisée
 if(loadedUid===uid&&(user.user_metadata||{}).lang!==LANG)sb.auth.updateUser({data:{lang:LANG}}).catch(()=>{})}
function refresh(){if(cur==='profile')renderProfile();else if(cur==='home')renderHome()}
if(sb)sb.auth.onAuthStateChange((ev,session)=>{setTimeout(()=>setUser(session?session.user:null))});
renderNav();

/* ---------- connexion par code e-mail ---------- */
const AUTH={step:'email',email:'',msg:hashError,err:!!hashError,busy:false,sentAt:0};
function authHTML(){
 const a=AUTH,code=a.step==='code',wait=Math.max(0,60-Math.floor((Date.now()-a.sentAt)/1000));
 return `<h1>Connexion</h1><div class="auth"><div class="card-p"><div class="card-h"><h3>${code?'Entre ton code':'Recevoir un code'}</h3></div><div class="card-b">
  <p>Pas de mot de passe : on t’envoie un code à usage unique par e-mail. Ton compte est créé à la première connexion.</p>
  ${code?`<form id="fCode" novalidate>
   <p class="msg ok">Code envoyé à <b>${esc(a.email)}</b>. Il arrive en général en moins d’une minute ; regarde aussi dans les indésirables.</p>
   <div class="field"><label for="aCode">Code reçu</label><input class="inp code" id="aCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" spellcheck="false"></div>
   <div class="row"><button class="btn btn-primary" type="submit"${a.busy?' disabled':''}>${a.busy?'Vérification…':'Se connecter'}</button>
   <button class="btn btn-light" type="button" id="aResend"${wait||a.busy?' disabled':''}>${wait?`Renvoyer dans ${wait} s`:'Renvoyer le code'}</button>
   <button class="linkbtn" type="button" id="aBack">Changer d’adresse</button></div>
   <p class="msg">Tu peux aussi cliquer sur le lien de l’e-mail.</p></form>`
  :`<form id="fEmail" novalidate>
   <div class="field"><label for="aEmail">Adresse e-mail</label><input class="inp" id="aEmail" type="email" autocomplete="email" spellcheck="false" value="${esc(a.email)}"></div>
   <div class="row"><button class="btn btn-primary" type="submit"${a.busy?' disabled':''}>${a.busy?'Envoi…':'Recevoir le code'}</button></div></form>`}
  <p class="msg${a.err?' err':''}" id="aMsg">${esc(a.msg)}</p>
  ${providers.length&&!code?`<div class="row">${providers.map(p=>`<button class="btn btn-light" type="button" data-oauth="${p}">Continuer avec ${PROVIDERS[p]}</button>`).join('')}</div>`:''}
 </div></div>
 <div class="card-p"><div class="card-h"><h3>Pourquoi un compte</h3></div><div class="card-b"><ul class="why">
  <li><b>Ton nom au classement.</b> Tes temps aux 40 lignes et tes scores en Blitz y apparaissent sous ton pseudo, réservé pour toi.</li>
  <li><b>Un titre.</b> Ton record aux 40 lignes te fait passer d’Initié à Grand Maître, et colore ton pseudo partout sur le site.</li>
  <li><b>Tes statistiques partout.</b> Parties, lignes, records, évolution et progression Zen, sur tous tes appareils.</li>
  <li><b>Rien de plus.</b> Ton adresse ne sert qu’à te connecter et n’est jamais affichée. Tu peux supprimer ton compte et toutes tes parties à tout moment.</li>
 </ul></div></div></div>`}
let resendTimer=null;
function renderAuth(){
 $('#profileBody').innerHTML=authHTML();
 clearInterval(resendTimer);
 if(AUTH.step==='code'){resendTimer=setInterval(()=>{const b=$('#aResend');if(!b||cur!=='profile'||AUTH.step!=='code'){clearInterval(resendTimer);return}
  const w=Math.max(0,60-Math.floor((Date.now()-AUTH.sentAt)/1000));b.disabled=!!w||AUTH.busy;b.textContent=w?`Renvoyer dans ${w} s`:'Renvoyer le code';if(!w)clearInterval(resendTimer)},1000)}
 const fe=$('#fEmail'),fc=$('#fCode');
 if(fe)fe.addEventListener('submit',e=>{e.preventDefault();sendCode($('#aEmail').value)});
 if(fc){fc.addEventListener('submit',e=>{e.preventDefault();verifyCode($('#aCode').value)});
  $('#aResend').addEventListener('click',()=>sendCode(AUTH.email));
  $('#aBack').addEventListener('click',()=>{Object.assign(AUTH,{step:'email',msg:'',err:false});renderAuth()});
  setTimeout(()=>{const i=$('#aCode');if(i)i.focus()})}
 for(const b of $$('[data-oauth]'))b.addEventListener('click',async()=>{
  const {error}=await sb.auth.signInWithOAuth({provider:b.dataset.oauth,options:{redirectTo:location.origin+'/profil'}});
  if(error){AUTH.msg='Connexion impossible : '+error.message;AUTH.err=true;renderAuth()}})}
async function sendCode(raw){
 const email=String(raw||'').trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){Object.assign(AUTH,{email,msg:'Entre une adresse e-mail valide.',err:true});return renderAuth()}
 Object.assign(AUTH,{email,busy:true,msg:'',err:false});renderAuth();
 const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:location.origin+'/profil',data:{lang:LANG}}});
 AUTH.busy=false;
 if(error){AUTH.err=true;AUTH.msg=error.status===429||/rate|seconds/i.test(error.message)?'Trop de demandes d’affilée. Attends une minute avant de redemander un code.':'Envoi impossible : '+error.message}
 else Object.assign(AUTH,{step:'code',sentAt:Date.now(),msg:'',err:false});
 renderAuth()}
async function verifyCode(raw){
 const token=String(raw||'').replace(/\D/g,'');
 if(token.length<6){Object.assign(AUTH,{msg:'Le code fait au moins 6 chiffres.',err:true});return renderAuth()}
 AUTH.busy=true;AUTH.msg='';renderAuth();
 const {error}=await sb.auth.verifyOtp({email:AUTH.email,token,type:'email'});
 AUTH.busy=false;
 if(error){Object.assign(AUTH,{msg:'Code incorrect ou expiré. Vérifie-le, ou demande-en un nouveau.',err:true});renderAuth()}
 else Object.assign(AUTH,{step:'email',msg:'',err:false})}

/* ---------- pseudo ---------- */
function userFormHTML(rename){
 return `<form id="fUser" novalidate>
  <p class="${rename?'muted':''}">Il apparaîtra au classement. De 3 à 16 caractères : lettres sans accent, chiffres, tiret et tiret bas.</p>
  <div class="field"><label for="uName">Pseudo</label><input class="inp" id="uName" maxlength="16" autocomplete="nickname" spellcheck="false" style="max-width:20em" value="${esc(rename&&ME.profile?ME.profile.username:'')}"></div>
  <div class="row"><button class="btn btn-primary" type="submit">${rename?'Enregistrer':'Valider'}</button>${rename?'<button class="btn btn-light" type="button" id="uCancel">Annuler</button>':'<button class="linkbtn" type="button" id="uOut">Se déconnecter</button>'}</div>
  <p class="msg" id="uMsg"></p></form>`}
function bindUserForm(rename){
 const f=$('#fUser');if(!f)return;
 setTimeout(()=>$('#uName').focus());
 f.addEventListener('submit',async e=>{e.preventDefault();
  const name=$('#uName').value.trim(),m=$('#uMsg'),btn=f.querySelector('[type=submit]');
  const fail=t=>{m.textContent=t;m.className='msg err';btn.disabled=false};
  if(!USER_RE.test(name))return fail('De 3 à 16 caractères : lettres sans accent, chiffres, - et _.');
  btn.disabled=true;m.textContent='';m.className='msg';
  const q=rename?sb.from('profiles').update({username:name}).eq('id',ME.user.id):sb.from('profiles').insert({id:ME.user.id,username:name});
  const {data,error}=await tq(q.select('id,username,created_at,zen_level,zen_lines,zen_score').single());
  if(error)return fail(error.code==='23505'?'Ce pseudo est déjà pris.':'Enregistrement impossible : '+error.message);
  ME.profile=data;renderNav();renderProfile()});
 const c=$('#uCancel');if(c)c.addEventListener('click',()=>{$('#pRenameZone').innerHTML=''});
 const o=$('#uOut');if(o)o.addEventListener('click',signOut)}
async function signOut(){await sb.auth.signOut();go('/profil',true)}

/* ---------- profils ---------- */
async function playerData(p){
 const [st,gm]=await Promise.all([
  tq(sb.from('player_stats').select('*').eq('user_id',p.id).maybeSingle()),
  tq(sb.from('games').select('mode,completed,score,time_ms,lines,pieces,attack,created_at').eq('user_id',p.id).order('created_at',{ascending:false}).limit(60))]);
 const stats=st.data||null,rank={};
 const cnt=async q=>{const r=await tq(q);return r.error?null:r.count};
 const head=v=>sb.from(v).select('username',{count:'exact',head:true});
 if(stats&&stats.best_sprint){const [b,t]=await Promise.all([cnt(head('leaderboard_sprint').lt('time_ms',stats.best_sprint)),cnt(head('leaderboard_sprint'))]);if(b!==null)rank.sprint=[b+1,t]}
 if(stats&&stats.best_blitz){const [b,t]=await Promise.all([cnt(head('leaderboard_blitz').gt('score',stats.best_blitz)),cnt(head('leaderboard_blitz'))]);if(b!==null)rank.blitz=[b+1,t]}
 return{stats,games:gm.data||[],rank,error:!!(st.error||gm.error)}}
// courbe des temps aux 40 lignes, de la plus ancienne à la plus récente partie terminée
function evolutionSVG(games){
 const pts=games.filter(g=>g.mode==='sprint'&&g.completed).slice(0,40).reverse();
 if(pts.length<2)return '<p class="muted">La courbe apparaît après deux 40 lignes terminés.</p>';
 const W=640,H=220,L=56,R=12,T=12,B=26,ts=pts.map(g=>g.time_ms),lo=Math.min(...ts),hi=Math.max(...ts),pad=Math.max(1000,(hi-lo)*.12),a=lo-pad,b=hi+pad;
 const x=i=>L+(W-L-R)*i/(pts.length-1),y=t=>T+(H-T-B)*(t-a)/(b-a);
 let best=Infinity,line='',bestLine='';
 pts.forEach((g,i)=>{line+=(i?'L':'M')+x(i).toFixed(1)+' '+y(g.time_ms).toFixed(1);best=Math.min(best,g.time_ms);bestLine+=(i?'L':'M')+x(i).toFixed(1)+' '+y(best).toFixed(1)});
 const ticks=[a+(b-a)*.1,(a+b)/2,b-(b-a)*.1].map(t=>`<line x1="${L}" x2="${W-R}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${L-8}" y="${y(t)+4}" text-anchor="end">${fmtT(t).replace(/,\d+$/,'')}</text>`).join('');
 return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Évolution du temps aux 40 lignes">${ticks}
  <path d="${line}" fill="none" stroke="var(--main)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
  <path d="${bestLine}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/>
  <text x="${L}" y="${H-6}">${esc(fmtDay(pts[0].created_at))}</text><text x="${W-R}" y="${H-6}" text-anchor="end">${esc(fmtDay(pts[pts.length-1].created_at))}</text></svg>
  <p class="muted small">En violet, chaque 40 lignes terminé ; en ambre, le record du moment. Plus bas, c’est plus rapide.</p>`}
function profileHTML(p,d,own){
 const s=d.stats||{},best=s.best_sprint,n=lvl(best),next=TITLES[n+1];
 const kv=rows=>`<table class="kv">${rows.map(([k,v,sm])=>`<tr><td>${k}</td><td>${v}${sm?` <small>${sm}</small>`:''}</td></tr>`).join('')}</table>`;
 const rk=r=>r?ord(r[0]):'—',cent=r=>r&&r[1]?(100*(1-(r[0]-1)/r[1])).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %':'—';
 let zl=p.zen_level,zn=p.zen_lines,zs=p.zen_score;if(own){const z=G.best().zen;if(z&&z.lines>zn){zl=z.level;zn=z.lines;zs=z.score}}
 const prog=next?(()=>{const lo=n===0?240000:TITLES[n][0],hi=next[0],v=best||lo,f=Math.max(0,Math.min(1,(lo-v)/(lo-hi)));
  return `<p>Prochain titre : <span class="nm lv${n+1}">${next[1]}</span>, sous ${fmtT(hi).replace(/,00$/,'')}</p><div class="bar"><i style="width:${(f*100).toFixed(1)}%"></i></div><p class="muted small">${best?`Encore ${((best-hi)/1000+.01).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})} s à gagner sur ton record.`:'Termine un 40 lignes pour obtenir ton premier titre.'}</p>`})()
  :'<p>Tu as atteint le plus haut titre.</p>';
 const recent=d.games.slice(0,12);
 const res=recent.length?`<table class="res-list">${recent.map(g=>`<tr><td class="v">${g.mode==='sprint'?(g.completed?fmtT(g.time_ms):g.lines+' / 40'):fmtN(g.score)}</td><td>${fmtDay(g.created_at)}</td><td>${fmtHour(g.created_at)}</td><td class="w">${g.mode==='sprint'?'40 lignes':'Blitz'}${g.completed?'':' <span class="muted">(pile débordée)</span>'} · ${fmtN(g.lines)} lignes · ${fmtPps(g.pieces,g.time_ms)} PPS</td></tr>`).join('')}</table>`
  :`<p class="muted">${own?'Termine un 40 lignes ou un Blitz pour voir tes parties ici.':'Aucune partie pour l’instant.'}</p>`;
 return `<div class="prof">
  <div class="panel id-panel">${nameHTML(p.username,best,false)}<div class="ttl">${esc(titleOf(best))}</div><div class="muted small">Inscrit le ${esc(fmtLong(p.created_at))}</div></div>
  <div class="panel panel-c"><h3>40 lignes</h3>${kv([['Record',best?fmtT(best):'—'],['Rang',rk(d.rank.sprint),d.rank.sprint&&d.rank.sprint[1]?'/ '+fmtN(d.rank.sprint[1]):''],['Centile',cent(d.rank.sprint)]])}</div>
  <div class="panel panel-c"><h3>Blitz</h3>${kv([['Record',s.best_blitz?fmtN(s.best_blitz):'—'],['Rang',rk(d.rank.blitz),d.rank.blitz&&d.rank.blitz[1]?'/ '+fmtN(d.rank.blitz[1]):''],['Centile',cent(d.rank.blitz)]])}</div>
  <div class="panel panel-c"><h3>Parties</h3>${kv([['Terminées',fmtN(s.games||0)],['Lignes',fmtN(s.lines||0)],['Pièces',fmtN(s.pieces||0)],['Temps de jeu',fmtDur(s.time_ms||0)]])}</div>
  <div class="panel panel-c"><h3>Zen</h3>${kv([['Niveau',zn>0?fmtN(zl):'—'],['Lignes',zn>0?fmtN(zn):'—'],['Score',zn>0?fmtN(zs):'—']])}</div>
  <div class="panel panel-c"><h3>Titre</h3>${prog}</div>
  <div class="panel half"><h3>Dernières parties</h3>${res}</div>
  <div class="panel half"><h3>Évolution aux 40 lignes</h3>${evolutionSVG(d.games)}</div>
  ${d.error?'<p class="msg err full">Une partie des données n’a pas pu être chargée.</p>':''}
  ${own?`<div class="panel full"><h3>Compte</h3><div class="row" style="margin-top:0"><button class="btn btn-light" type="button" id="pRename">Changer de pseudo</button><button class="btn btn-light" type="button" id="pOut">Se déconnecter</button><button class="btn btn-danger" type="button" id="pDel">Supprimer mon compte</button></div><div id="pRenameZone"></div><p class="msg" id="pDelMsg"></p></div>`:''}
 </div>`}
let profTok=0;
async function renderProfile(){
 const body=$('#profileBody'),tok=++profTok;
 if(!ONLINE){const b=bests();body.innerHTML=`<h1>Réglages</h1><p class="muted">Les comptes ne sont pas activés sur ce site : tes records restent sur cet appareil.</p>
  <div class="prof"><div class="panel panel-c"><h3>40 lignes</h3><table class="kv"><tr><td>Record</td><td>${b.sprint?fmtT(b.sprint):'—'}</td></tr></table></div><div class="panel panel-c"><h3>Blitz</h3><table class="kv"><tr><td>Record</td><td>${b.blitz?fmtN(b.blitz):'—'}</td></tr></table></div><div class="panel panel-c"><h3>Zen</h3><table class="kv"><tr><td>Niveau</td><td>${b.zen?b.zen.level:'—'}</td></tr></table></div></div>`;return}
 if(!ME.ready){body.innerHTML='<p class="lbmsg">Chargement du profil…</p>';return}
 if(!ME.user)return renderAuth();
 if(!ME.profile){body.innerHTML=ME.loadError?'<p class="msg err">Profil indisponible pour l’instant. Recharge la page dans un moment.</p>':`<h1>Choisis ton pseudo</h1><div class="card-p" style="max-width:640px"><div class="card-h"><h3>Bienvenue sur Tetrazz</h3></div><div class="card-b">${userFormHTML(false)}</div></div>`;bindUserForm(false);return}
 body.innerHTML='<p class="lbmsg">Chargement du profil…</p>';
 const p=ME.profile,d=await playerData(p);
 if(tok!==profTok||cur!=='profile')return;
 if(d.stats){ME.stats=d.stats;renderNav()}
 body.innerHTML=profileHTML(p,d,true);
 $('#pRename').addEventListener('click',()=>{$('#pRenameZone').innerHTML=userFormHTML(true);bindUserForm(true)});
 $('#pOut').addEventListener('click',signOut);
 const del=$('#pDel');let armed=0;
 del.addEventListener('click',async()=>{
  const m=$('#pDelMsg');
  if(!armed||Date.now()-armed>6000){armed=Date.now();del.classList.add('armed');del.textContent='Confirmer la suppression';m.textContent='Clique à nouveau dans les 6 secondes pour effacer ton compte, ton pseudo et toutes tes parties.';m.className='msg err';return}
  del.disabled=true;m.textContent='Suppression…';m.className='msg';
  const {error}=await tq(sb.rpc('delete_my_account'));
  if(error){del.disabled=false;m.textContent='Suppression impossible : '+error.message;m.className='msg err';return}
  await sb.auth.signOut();AUTH.msg='Ton compte et tes parties ont été supprimés.';AUTH.err=false;go('/profil',true)})}
async function renderPlayer(name){
 const body=$('#playerBody');
 if(!ONLINE){body.innerHTML='<h1>Joueur</h1><p class="muted">Les comptes ne sont pas activés sur ce site.</p>';return}
 if(ME.profile&&ME.profile.username===name)return go('/profil',true);
 body.innerHTML='<p class="lbmsg">Chargement…</p>';
 const {data:p,error}=await tq(sb.from('profiles').select('id,username,created_at,zen_level,zen_lines,zen_score').eq('username',name).maybeSingle());
 if(cur!=='player')return;
 if(error){body.innerHTML='<p class="msg err">Profil indisponible pour l’instant.</p>';return}
 if(!p){document.title='Joueur introuvable · Tetrazz';body.innerHTML=`<h1>Joueur introuvable</h1><p class="muted">Personne ne joue sous le pseudo ${esc(name)}.</p><p><a href="/classement" data-link>Voir le classement</a></p>`;return}
 const d=await playerData(p);if(cur!=='player')return;
 document.title=`${p.username} · ${titleOf(d.stats&&d.stats.best_sprint)} · Tetrazz`;
 body.innerHTML=profileHTML(p,d,false)}

/* ---------- parties terminées : enregistrement et rang ---------- */
G.onResult=async r=>{
 const slot=$('#resOnline');
 if(!ONLINE||r.mode==='zen')return;
 if(!ME.user||!ME.profile){if(slot&&r.completed)slot.innerHTML=ME.user?'<a href="/profil" data-link>Choisis un pseudo</a> pour apparaître au classement.':'<a href="/profil" data-link>Connecte-toi</a> pour garder tes parties et apparaître au classement.';return}
 if(r.pieces<1||r.time_ms<1000)return;
 if(slot&&r.completed)slot.textContent='Enregistrement…';
 const before=ME.stats&&ME.stats.best_sprint;
 const {error}=await tq(sb.from('games').insert({mode:r.mode,completed:r.completed,score:r.score,time_ms:r.time_ms,lines:r.lines,pieces:r.pieces,attack:r.attack}));
 const st=await tq(sb.from('player_stats').select('*').eq('user_id',ME.profile.id).maybeSingle());if(!st.error&&st.data){ME.stats=st.data;renderNav()}
 const s=$('#resOnline');if(!s||!r.completed)return;
 if(error){s.textContent='Partie non enregistrée : '+(/Trop de parties/.test(error.message)?'trop de parties envoyées d’affilée.':error.message);return}
 const view=r.mode==='sprint'?'leaderboard_sprint':'leaderboard_blitz';
 const mine=await tq(sb.from(view).select(r.mode==='sprint'?'time_ms':'score').eq('username',ME.profile.username).maybeSingle());
 let txt='Partie enregistrée.';
 if(mine.data){const v=r.mode==='sprint'?mine.data.time_ms:mine.data.score;
  const q=sb.from(view).select('username',{count:'exact',head:true});
  const [b,t]=await Promise.all([tq(r.mode==='sprint'?q.lt('time_ms',v):q.gt('score',v)),tq(sb.from(view).select('username',{count:'exact',head:true}))]);
  if(!b.error)txt=`Enregistré. Ton meilleur ${r.mode==='sprint'?'temps':'score'} est ${ord(b.count+1)}${t.count?' sur '+fmtN(t.count):''}.`}
 const now=ME.stats&&ME.stats.best_sprint,up=r.mode==='sprint'&&now&&lvl(now)>lvl(before);
 const s2=$('#resOnline');if(s2)s2.innerHTML=`${esc(txt)}${up?` Nouveau titre : <span class="nm lv${lvl(now)}">${pieceSVG(lvl(now))}${esc(titleOf(now))}</span>.`:''} <a href="/classement${r.mode==='blitz'?'?mode=blitz':''}" data-link>Voir le classement</a>`};

/* ---------- progression Zen du compte ---------- */
let zenLast=0,zenSent='';
G.onZen=z=>{
 if(!ME.profile||!sb)return;
 const key=z.level+'/'+z.lines+'/'+z.score,now=Date.now();
 if(key===zenSent||now-zenLast<20000&&cur==='play')return;
 zenLast=now;zenSent=key;
 tq(sb.from('profiles').update({zen_level:z.level,zen_lines:z.lines,zen_score:z.score}).eq('id',ME.profile.id)).then(({error})=>{if(!error&&ME.profile)Object.assign(ME.profile,{zen_level:z.level,zen_lines:z.lines,zen_score:z.score})})};

route();
}
