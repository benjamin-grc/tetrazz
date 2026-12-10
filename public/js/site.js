// Tetrazz : le site autour du jeu. Navigation, accueil, classement, comptes et profils.
// Les comptes et le classement passent par Supabase (réglages dans config.js).
{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtN=n=>Math.round(+n||0).toLocaleString('fr-FR');
const fmtT=ms=>{const s=(+ms||0)/1000,m=Math.floor(s/60);return m+':'+(s-m*60).toFixed(2).padStart(5,'0').replace('.',',')};
const fmtPps=(p,ms)=>ms>0?(p/(ms/1000)).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const fmtDay=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});
const fmtMonth=d=>new Date(d).toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
const fmtDur=ms=>{const m=Math.round((+ms||0)/60000);if(m<1)return Math.round((+ms||0)/1000)+' s';if(m<60)return m+' min';return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')};
const ord=n=>n===1?'1er':n+'ᵉ';
const PIECE='ITOSZJL';
const avColor=name=>{let h=0;for(const c of String(name))h=(h*31+c.charCodeAt(0))>>>0;return `var(--${PIECE[h%7]})`};
const avHTML=(name,cls)=>`<span class="av${cls?' '+cls:''}" style="--c:${avColor(name)}">${esc(String(name).charAt(0).toUpperCase())}</span>`;
const USER_RE=/^[A-Za-z0-9_-]{3,16}$/;

const G=window.TZGame,main=$('#main');
const CFG=window.TETRAZZ||{};
let sb=null;
try{if(CFG.supabaseUrl&&CFG.supabaseKey&&/^https:\/\//.test(CFG.supabaseUrl)&&window.supabase)
 sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}})}catch(e){sb=null}
const ONLINE=!!sb;
const PROVIDERS={discord:'Discord',google:'Google',github:'GitHub'};
const providers=(Array.isArray(CFG.providers)?CFG.providers:[]).filter(p=>PROVIDERS[p]);
// requête Supabase avec un délai maximal de 10 s
const tq=q=>Promise.race([Promise.resolve(q).catch(e=>({data:null,error:{message:String(e&&e.message||e)}})),new Promise(r=>setTimeout(()=>r({data:null,count:null,error:{message:'délai dépassé'}}),10000))]);

/* ---------- état du joueur connecté ---------- */
const ME={ready:!ONLINE,user:null,profile:null,stats:null};
let hashError='';
if(/error_description=/.test(location.hash)){
 hashError='Le lien de connexion est invalide ou a expiré. Demande un nouveau code.';
 history.replaceState(null,'',location.pathname+location.search)}

/* ---------- navigation ---------- */
const VIEWS=['home','play','lb','profile','player','404'];
const TITLES={home:'Tetrazz',lb:'Classement · Tetrazz',profile:'Profil · Tetrazz',player:'Joueur · Tetrazz','404':'Page introuvable · Tetrazz'};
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
 document.title=v==='play'?G.modes[arg].name+' · Tetrazz':TITLES[v]||'Tetrazz';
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
 const me=$('#navMe'),av=$('#navAv'),nm=$('#navName');
 if(!ONLINE){me.classList.remove('out');av.hidden=true;nm.textContent='Réglages';return}
 if(ME.profile){me.classList.remove('out');av.hidden=false;av.style.setProperty('--c',avColor(ME.profile.username));av.textContent=ME.profile.username.charAt(0).toUpperCase();nm.textContent=ME.profile.username;return}
 av.hidden=true;
 if(ME.user){me.classList.remove('out');nm.textContent='Choisir un pseudo'}
 else{me.classList.add('out');nm.textContent='Connexion'}}

/* ---------- dessins : plateau de l'accueil, pièces des modes ---------- */
const SHAPES={I:['IIII'],T:['.T.','TTT'],O:['OO','OO']};
function pieceSVG(t,c){const rows=SHAPES[t],w=rows[0].length,h=rows.length,g=Math.max(1,Math.round(c*.12));
 let r='';rows.forEach((row,y)=>[...row].forEach((ch,x)=>{if(ch!=='.')r+=`<rect x="${x*c}" y="${y*c}" width="${c-g}" height="${c-g}" fill="var(--${t})"/>`}));
 return `<svg width="${w*c}" height="${h*c}" viewBox="0 0 ${w*c} ${h*c}" aria-hidden="true">${r}</svg>`}
function heroSVG(){
 // une pile prête pour un quadruple, et la barre qui arrive dans le puits
 const rows=['..........','.........I','.........I','.........I','.........I','..SS..OO..','.SS...OO..','OOZZTTTOO.','OOJZZTTOO.','OOJJJTTTL.','OOIIIILLL.'];
 const c=10,g=1;let r='';
 rows.forEach((row,y)=>[...row].forEach((ch,x)=>{
  r+=`<rect x="${x*c}" y="${y*c}" width="${c-g}" height="${c-g}" fill="${ch==='.'?'var(--field)':`var(--${ch})`}"/>`}));
 for(let y=7;y<11;y++)r+=`<rect x="${9*c+.75}" y="${y*c+.75}" width="${c-g-1.5}" height="${c-g-1.5}" fill="none" stroke="var(--I)" stroke-width="1.2" opacity=".55"/>`;
 return `<svg viewBox="0 0 ${10*c-g} ${rows.length*c-g}" preserveAspectRatio="xMaxYMax meet" role="img">${r}</svg>`}
$('#heroArt').innerHTML=heroSVG();
for(const el of $$('.glyph[data-piece]'))el.innerHTML=pieceSVG(el.dataset.piece,16);

/* ---------- accueil ---------- */
function bests(){
 const b=G.best(),s=ME.stats,p=ME.profile;
 const sprint=[b.sprint,s&&s.best_sprint].filter(v=>v>0),blitz=[b.blitz,s&&s.best_blitz].filter(v=>v>0);
 const zl=b.zen?{level:b.zen.level,lines:b.zen.lines}:p&&p.zen_lines>0?{level:p.zen_level,lines:p.zen_lines}:null;
 return{sprint:sprint.length?Math.min(...sprint):null,blitz:blitz.length?Math.max(...blitz):null,zen:zl}}
function renderHome(){
 const b=bests();
 $('#hbSprint').textContent=b.sprint?fmtT(b.sprint):'—';
 $('#hbBlitz').textContent=b.blitz?fmtN(b.blitz)+' pts':'—';
 $('#hbZen').textContent=b.zen?`Niveau ${b.zen.level} · ${fmtN(b.zen.lines)} lignes`:'Pas encore commencée';
 $('#homeKeys').innerHTML=G.keys().filter(([l])=>l!=='Pause'&&l!=='Recommencer').map(([l,k])=>`<tr><td>${esc(l)}</td><td>${esc(k)}</td></tr>`).join('');
 $('#homeLb').hidden=!ONLINE;
 if(ONLINE)for(const m of ['sprint','blitz'])loadTop(m,5).then(r=>{$(m==='sprint'?'#hlSprint':'#hlBlitz').innerHTML=lbTable(m,r,{small:true})})}

/* ---------- classement ---------- */
async function loadTop(mode,limit){
 if(!sb)return{error:true};
 const q=mode==='sprint'
  ?sb.from('leaderboard_sprint').select('username,time_ms,pieces,attack,created_at',{count:'exact'}).order('time_ms',{ascending:true}).order('created_at',{ascending:true})
  :sb.from('leaderboard_blitz').select('username,score,lines,pieces,time_ms,created_at',{count:'exact'}).order('score',{ascending:false}).order('created_at',{ascending:true});
 try{const {data,error,count}=await tq(q.limit(limit));return error?{error:true}:{rows:data||[],count:count??null}}catch(e){return{error:true}}}
function lbTable(mode,r,o){
 o=o||{};
 if(!r||r.error)return '<p class="lbmsg">Classement indisponible pour l’instant.</p>';
 if(!r.rows.length)return `<p class="lbmsg">${mode==='sprint'?'Personne n’a encore fini les 40 lignes.':'Aucun Blitz terminé pour l’instant.'} À toi de jouer.</p>`;
 const spr=mode==='sprint',me=ME.profile?ME.profile.username.toLowerCase():'';
 const rows=r.rows.map((x,i)=>`<tr class="${x.username.toLowerCase()===me?'me':''}${i===0?' top1':''}"><td class="n">${i+1}</td><td class="p"><a href="/joueur/${encodeURIComponent(x.username)}" data-link>${esc(x.username)}</a></td>`+
  `<td class="v">${spr?fmtT(x.time_ms):fmtN(x.score)}</td>${o.small?'':`<td class="x">${spr?fmtPps(x.pieces,x.time_ms):fmtN(x.lines)}</td><td class="d">${fmtDay(x.created_at)}</td>`}</tr>`).join('');
 return `<div class="scroll"><table class="lb"><thead><tr><th class="n">#</th><th class="p">Joueur</th><th class="v">${spr?'Temps':'Score'}</th>${o.small?'':`<th class="x">${spr?'PPS':'Lignes'}</th><th class="d">Date</th>`}</tr></thead><tbody>${rows}</tbody></table></div>`+
  (o.small?'':`<p class="lbmsg">${r.count?`${fmtN(r.count)} joueur${r.count>1?'s':''} classé${r.count>1?'s':''}. `:''}Le meilleur résultat de chaque joueur${spr?' sur 40 lignes terminées':' sur des Blitz de deux minutes'}.</p>`)}
let lbMode='sprint';
async function openLb(mode){
 lbMode=mode;
 for(const b of $$('[data-lb]'))b.setAttribute('aria-selected',b.dataset.lb===mode?'true':'false');
 const body=$('#lbBody');
 if(!ONLINE){body.innerHTML='<p class="lbmsg">Le classement en ligne n’est pas activé sur ce site.</p>';return}
 body.innerHTML='<p class="lbmsg">Chargement…</p>';
 const r=await loadTop(mode,100);if(lbMode===mode&&cur==='lb')body.innerHTML=lbTable(mode,r)}
for(const b of $$('[data-lb]'))b.addEventListener('click',()=>go('/classement'+(b.dataset.lb==='blitz'?'?mode=blitz':''),true));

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
 ME.ready=true;renderNav();refresh()}
function refresh(){if(cur==='profile')renderProfile();else if(cur==='home')renderHome()}
if(sb){
 sb.auth.onAuthStateChange((ev,session)=>{setTimeout(()=>setUser(session?session.user:null))});
}
renderNav();

/* ---------- connexion par code e-mail ---------- */
const AUTH={step:'email',email:'',msg:hashError,err:!!hashError,busy:false,sentAt:0};
function authHTML(){
 const a=AUTH,code=a.step==='code',wait=Math.max(0,60-Math.floor((Date.now()-a.sentAt)/1000));
 return `<div class="auth"><div class="box">
  <h1>Connexion</h1>
  <p>Pas de mot de passe : on t’envoie un code à usage unique par e-mail. Ton compte est créé à la première connexion.</p>
  ${code?`<form id="fCode" novalidate>
   <p class="msg ok">Code envoyé à ${esc(a.email)}. Il arrive en général en moins d’une minute ; regarde aussi dans les indésirables.</p>
   <div class="field"><label for="aCode">Code reçu</label><input class="inp code" id="aCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" spellcheck="false"></div>
   <div class="row"><button class="btn" type="submit"${a.busy?' disabled':''}>${a.busy?'Vérification…':'Se connecter'}</button>
   <button class="btn sec" type="button" id="aResend"${wait||a.busy?' disabled':''}>${wait?`Renvoyer dans ${wait} s`:'Renvoyer le code'}</button>
   <button class="linkbtn" type="button" id="aBack">Changer d’adresse</button></div>
   <p class="note">Tu peux aussi cliquer sur le lien de l’e-mail.</p></form>`
  :`<form id="fEmail" novalidate>
   <div class="field"><label for="aEmail">Adresse e-mail</label><input class="inp" id="aEmail" type="email" autocomplete="email" spellcheck="false" value="${esc(a.email)}"></div>
   <div class="row"><button class="btn" type="submit"${a.busy?' disabled':''}>${a.busy?'Envoi…':'Recevoir le code'}</button></div></form>`}
  <p class="msg${a.err?' err':''}" id="aMsg">${esc(a.msg)}</p>
  ${providers.length&&!code?`<div class="row">${providers.map(p=>`<button class="btn sec" type="button" data-oauth="${p}">Continuer avec ${PROVIDERS[p]}</button>`).join('')}</div>`:''}
 </div>
 <ul class="why">
  <li><b>Ton nom au classement</b><span>Tes temps aux 40 lignes et tes scores en Blitz y apparaissent sous ton pseudo, réservé pour toi.</span></li>
  <li><b>Tes statistiques partout</b><span>Parties, lignes, records et progression Zen, sur tous tes appareils.</span></li>
  <li><b>Rien de plus</b><span>Ton adresse ne sert qu’à te connecter et n’est jamais affichée. Tu peux supprimer ton compte et toutes tes parties à tout moment.</span></li>
 </ul></div>`}
let resendTimer=null;
function renderAuth(){
 const body=$('#profileBody');body.innerHTML=authHTML();
 clearInterval(resendTimer);
 if(AUTH.step==='code'){resendTimer=setInterval(()=>{const b=$('#aResend');if(!b||cur!=='profile'||AUTH.step!=='code'){clearInterval(resendTimer);return}
  const w=Math.max(0,60-Math.floor((Date.now()-AUTH.sentAt)/1000));b.disabled=!!w||AUTH.busy;b.textContent=w?`Renvoyer dans ${w} s`:'Renvoyer le code';if(!w)clearInterval(resendTimer)},1000)}
 const fe=$('#fEmail'),fc=$('#fCode');
 if(fe){fe.addEventListener('submit',e=>{e.preventDefault();sendCode($('#aEmail').value)});}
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
 const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:location.origin+'/profil'}});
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
 return `<form id="fUser" class="${rename?'':'box'}" novalidate>
  ${rename?'':'<h1>Choisis ton pseudo</h1>'}
  <p class="${rename?'note':''}">Il apparaîtra au classement. De 3 à 16 caractères : lettres sans accent, chiffres, tiret et tiret bas.</p>
  <div class="field"><label for="uName">Pseudo</label><input class="inp" id="uName" maxlength="16" autocomplete="nickname" spellcheck="false" value="${esc(rename&&ME.profile?ME.profile.username:'')}"></div>
  <div class="row"><button class="btn" type="submit">${rename?'Enregistrer':'Valider'}</button>${rename?'<button class="btn sec" type="button" id="uCancel">Annuler</button>':'<button class="linkbtn" type="button" id="uOut">Se déconnecter</button>'}</div>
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
  tq(sb.from('games').select('mode,completed,score,time_ms,lines,pieces,attack,created_at').eq('user_id',p.id).order('created_at',{ascending:false}).limit(10))]);
 const stats=st.data||null,rank={};
 const cnt=async(q)=>{const r=await tq(q);return r.error?null:r.count};
 if(stats&&stats.best_sprint){const [b,t]=await Promise.all([cnt(sb.from('leaderboard_sprint').select('username',{count:'exact',head:true}).lt('time_ms',stats.best_sprint)),cnt(sb.from('leaderboard_sprint').select('username',{count:'exact',head:true}))]);if(b!==null)rank.sprint=[b+1,t]}
 if(stats&&stats.best_blitz){const [b,t]=await Promise.all([cnt(sb.from('leaderboard_blitz').select('username',{count:'exact',head:true}).gt('score',stats.best_blitz)),cnt(sb.from('leaderboard_blitz').select('username',{count:'exact',head:true}))]);if(b!==null)rank.blitz=[b+1,t]}
 return{stats,games:gm.data||[],rank,error:!!(st.error||gm.error)}}
function profileHTML(p,d,own){
 const s=d.stats||{},fig=(l,v,sub)=>`<div class="fig"><dt>${l}</dt><dd>${v}${sub?`<small>${sub}</small>`:''}</dd></div>`,rk=r=>r?`${ord(r[0])}${r[1]?' sur '+fmtN(r[1]):''}`:'';
 let zl=p.zen_level,zn=p.zen_lines;if(own){const z=G.best().zen;if(z&&z.lines>zn){zl=z.level;zn=z.lines}}
 const gm=d.games.length?`<div class="scroll"><table class="lb"><thead><tr><th>Date</th><th>Mode</th><th class="v">Résultat</th><th class="x">Lignes</th><th class="x">PPS</th></tr></thead><tbody>${d.games.map(g=>`<tr><td>${fmtDay(g.created_at)}</td><td>${g.mode==='sprint'?'40 lignes':'Blitz'}${g.completed?'':' <span class="muted">(pile débordée)</span>'}</td><td class="v">${g.mode==='sprint'?(g.completed?fmtT(g.time_ms):g.lines+' / 40'):fmtN(g.score)}</td><td class="x">${fmtN(g.lines)}</td><td class="x">${fmtPps(g.pieces,g.time_ms)}</td></tr>`).join('')}</tbody></table></div>`
  :`<p class="muted">${own?'Termine un 40 lignes ou un Blitz pour voir tes parties ici.':'Aucune partie pour l’instant.'}</p>`;
 return `<div class="prof-head">${avHTML(p.username,'lg')}<div><h1>${esc(p.username)}</h1><p class="since">Membre depuis ${esc(fmtMonth(p.created_at))}</p></div>
  ${own?'<div class="prof-actions"><button class="btn sec" type="button" id="pRename">Changer de pseudo</button><button class="btn sec" type="button" id="pOut">Se déconnecter</button></div>':''}</div>
  <div id="pRenameZone"></div>
  <dl class="figs">${fig('Record 40 lignes',s.best_sprint?fmtT(s.best_sprint):'—',rk(d.rank.sprint))}${fig('Record Blitz',s.best_blitz?fmtN(s.best_blitz):'—',rk(d.rank.blitz))}${fig('Zen',zn>0?'Niveau '+fmtN(zl):'—',zn>0?fmtN(zn)+' lignes':'')}</dl>
  <section class="prof-sec"><h2>Statistiques</h2><dl class="figs">${fig('Parties',fmtN(s.games||0))}${fig('Lignes',fmtN(s.lines||0))}${fig('Pièces',fmtN(s.pieces||0))}${fig('Temps de jeu',fmtDur(s.time_ms||0))}${fig('40 lignes terminés',fmtN(s.sprints_done||0))}</dl></section>
  <section class="prof-sec"><h2>Dernières parties</h2>${gm}</section>
  ${d.error?'<p class="msg err">Une partie des données n’a pas pu être chargée.</p>':''}
  ${own?`<section class="danger-zone"><h2>Supprimer le compte</h2><p class="note">Efface ton compte, ton pseudo et toutes tes parties, définitivement.</p><div class="row"><button class="btn danger" type="button" id="pDel">Supprimer mon compte</button></div><p class="msg" id="pDelMsg"></p></section>`:''}`}
let profTok=0;
async function renderProfile(){
 const body=$('#profileBody'),tok=++profTok;
 if(!ONLINE){const b=bests();body.innerHTML=`<h1>Réglages</h1><p class="muted">Les comptes ne sont pas activés sur ce site : tes records restent sur cet appareil.</p>
  <dl class="figs" style="margin-top:24px"><div class="fig"><dt>Record 40 lignes</dt><dd>${b.sprint?fmtT(b.sprint):'—'}</dd></div><div class="fig"><dt>Record Blitz</dt><dd>${b.blitz?fmtN(b.blitz):'—'}</dd></div><div class="fig"><dt>Zen</dt><dd>${b.zen?'Niveau '+b.zen.level:'—'}</dd></div></dl>`;return}
 if(!ME.ready){body.innerHTML='<p class="lbmsg">Chargement du profil…</p>';return}
 if(!ME.user)return renderAuth();
 if(!ME.profile){body.innerHTML=ME.loadError?'<p class="msg err">Profil indisponible pour l’instant. Recharge la page dans un moment.</p>':userFormHTML(false);bindUserForm(false);return}
 body.innerHTML='<p class="lbmsg">Chargement du profil…</p>';
 const p=ME.profile,d=await playerData(p);
 if(tok!==profTok||cur!=='profile')return;
 if(d.stats)ME.stats=d.stats;
 body.innerHTML=profileHTML(p,d,true);
 $('#pRename').addEventListener('click',()=>{$('#pRenameZone').innerHTML=userFormHTML(true);bindUserForm(true)});
 $('#pOut').addEventListener('click',signOut);
 const del=$('#pDel');let armed=0;
 del.addEventListener('click',async()=>{
  const m=$('#pDelMsg');
  if(!armed||Date.now()-armed>6000){armed=Date.now();del.classList.add('armed');del.textContent='Confirmer la suppression';m.textContent='Clique à nouveau dans les 6 secondes pour tout effacer.';m.className='msg err';return}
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
 if(!p){body.innerHTML=`<h1>Joueur introuvable</h1><p class="muted">Personne ne joue sous le pseudo ${esc(name)}.</p><p><a href="/classement" data-link>Voir le classement</a></p>`;return}
 document.title=p.username+' · Tetrazz';
 const d=await playerData(p);if(cur!=='player')return;
 body.innerHTML=profileHTML(p,d,false)}

/* ---------- parties terminées : enregistrement et rang ---------- */
G.onResult=async r=>{
 const slot=$('#resOnline');
 if(!ONLINE||r.mode==='zen')return;
 if(!ME.user||!ME.profile){if(slot&&r.completed)slot.innerHTML=ME.user?'<a href="/profil" data-link>Choisis un pseudo</a> pour apparaître au classement.':'<a href="/profil" data-link>Connecte-toi</a> pour garder tes parties et apparaître au classement.';return}
 if(r.pieces<1||r.time_ms<1000)return;
 if(slot&&r.completed)slot.textContent='Enregistrement…';
 const {error}=await tq(sb.from('games').insert({mode:r.mode,completed:r.completed,score:r.score,time_ms:r.time_ms,lines:r.lines,pieces:r.pieces,attack:r.attack}));
 ME.stats=null;
 const s=$('#resOnline');if(!s||!r.completed)return;
 if(error){s.textContent='Partie non enregistrée : '+(/Trop de parties/.test(error.message)?'trop de parties envoyées d’affilée.':error.message);return}
 const view=r.mode==='sprint'?'leaderboard_sprint':'leaderboard_blitz';
 const mine=await tq(sb.from(view).select(r.mode==='sprint'?'time_ms':'score').eq('username',ME.profile.username).maybeSingle());
 let txt='Partie enregistrée.';
 if(mine.data){const v=r.mode==='sprint'?mine.data.time_ms:mine.data.score;
  const q=sb.from(view).select('username',{count:'exact',head:true});
  const [b,t]=await Promise.all([tq(r.mode==='sprint'?q.lt('time_ms',v):q.gt('score',v)),tq(sb.from(view).select('username',{count:'exact',head:true}))]);
  if(!b.error)txt=`Enregistré. Ton meilleur ${r.mode==='sprint'?'temps':'score'} est ${ord(b.count+1)}${t.count?' sur '+fmtN(t.count):''}.`}
 const s2=$('#resOnline');if(s2)s2.innerHTML=`${esc(txt)} <a href="/classement${r.mode==='blitz'?'?mode=blitz':''}" data-link>Voir le classement</a>`};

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
