// Faux Supabase (connexion par code et API REST) pour les tests du site : Playwright intercepte
// les requêtes vers https://fake.supabase.co et les envoie à handle(). Trois joueurs de départ.
export function createFake(){
 const now=()=>new Date().toISOString();
 const users={},profiles=[],games=[],pend={},bodies=[];let n=0;
 const uid=()=>'00000000-0000-4000-8000-'+String(++n).padStart(12,'0');
 const seed=(name,sprint,blitz)=>{const id=uid();users[name+'@x.fr']={id,email:name+'@x.fr'};profiles.push({id,username:name,created_at:'2026-11-02T10:00:00Z',zen_level:2,zen_lines:14,zen_score:3000});
  if(sprint)games.push({user_id:id,mode:'sprint',completed:true,score:5000,time_ms:sprint,lines:40,pieces:102,attack:13,created_at:'2026-12-01T10:00:00Z'});
  if(blitz)games.push({user_id:id,mode:'blitz',completed:true,score:blitz,lines:55,pieces:170,attack:30,time_ms:120000,created_at:'2026-12-02T10:00:00Z'})};
 seed('Lina',39120,41000);seed('Kenji',52400,28000);seed('Bob',61000,null);
 const userOf=h=>{const t=(h.authorization||'').replace('Bearer ','');const e=Object.values(users).find(u=>'tok-'+u.id===t);return e||null};
 const sess=u=>({access_token:'tok-'+u.id,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'r-'+u.id,user:{id:u.id,aud:'authenticated',role:'authenticated',email:u.email,app_metadata:{provider:'email'},user_metadata:u.meta||{},created_at:now()}});
 const best=(mode)=>{const m={};for(const g of games)if(g.mode===mode&&g.completed){const b=m[g.user_id];if(!b||(mode==='sprint'?g.time_ms<b.time_ms:g.score>b.score))m[g.user_id]=g}
  return Object.values(m).map(g=>({...g,username:(profiles.find(p=>p.id===g.user_id)||{}).username})).filter(x=>x.username)};
 const stats=()=>{const m={};for(const g of games){const s=m[g.user_id]||(m[g.user_id]={user_id:g.user_id,games:0,lines:0,pieces:0,time_ms:0,best_sprint:null,best_blitz:null,sprints_done:0,blitz_done:0});
  s.games++;s.lines+=g.lines;s.pieces+=g.pieces;s.time_ms+=g.time_ms;if(g.mode==='sprint'&&g.completed){s.sprints_done++;s.best_sprint=s.best_sprint==null?g.time_ms:Math.min(s.best_sprint,g.time_ms)}if(g.mode==='blitz'&&g.completed){s.blitz_done++;s.best_blitz=Math.max(s.best_blitz||0,g.score)}}return Object.values(m)};
 const filt=(rows,q)=>{for(const [k,v] of q){if(['select','order','limit','offset','on_conflict','columns'].includes(k))continue;const [op,...r]=v.split('.');const val=r.join('.');
   rows=rows.filter(x=>op==='eq'?String(x[k])===val:op==='lt'?+x[k]<+val:op==='gt'?+x[k]>+val:true)}
  const o=q.get('order');if(o){const keys=o.split(',').map(s=>s.split('.'));rows=rows.slice().sort((a,b)=>{for(const [k,d] of keys){const c=a[k]<b[k]?-1:a[k]>b[k]?1:0;if(c)return d==='desc'?-c:c}return 0})}
  const total=rows.length,l=q.get('limit');if(l)rows=rows.slice(0,+l);return{rows,total}};
 const log=[];
 return{log,games,profiles,users,bodies,async handle(route){
  const req=route.request(),u=new URL(req.url()),h=req.headers(),m=req.method(),p=u.pathname;
  const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'Content-Range','content-type':'application/json'};
  const send=(status,body,extra)=>route.fulfill({status,headers:{...CORS,...(extra||{})},body:body===undefined?'':JSON.stringify(body)});
  if(m==='OPTIONS')return send(204);
  if(h.apikey!=='sb_publishable_test')return send(401,{message:'no apikey'});
  log.push(m+' '+p+u.search);
  const body=()=>{try{return JSON.parse(req.postData()||'{}')}catch(e){return{}}};
  if(p==='/auth/v1/otp'){const b=body();bodies.push(b);pend[b.email]=(b.data||{});return send(200,{})}
  if(p==='/auth/v1/verify'){const b=body();if(b.token!=='123456')return send(403,{code:403,error_code:'otp_expired',msg:'Token has expired or is invalid'});
   const u2=users[b.email]||(users[b.email]={id:uid(),email:b.email,meta:pend[b.email]||{}});return send(200,sess(u2))}
  if(p==='/auth/v1/user'){const u2=userOf(h);if(!u2)return send(401,{msg:'invalid'});if(m==='PUT'){const d=body().data;if(d)u2.meta={...(u2.meta||{}),...d}}return send(200,sess(u2).user)}
  if(p==='/auth/v1/logout')return send(204);
  if(p==='/auth/v1/token'){const r=body().refresh_token||'';const u2=Object.values(users).find(x=>'r-'+x.id===r);return u2?send(200,sess(u2)):send(400,{error:'invalid_grant'})}
  const me=userOf(h),obj=(h.accept||'').includes('vnd.pgrst.object');
  const out=(rows,total)=>{const cr=`${rows.length?'0-'+(rows.length-1):'*'}/${total??rows.length}`;
   if(m==='HEAD')return route.fulfill({status:200,headers:{...CORS,'content-range':cr},body:''});
   if(obj){if(rows.length!==1)return send(406,{code:'PGRST116',message:'not one row'});return send(200,rows[0],{'content-range':cr})}
   return send(200,rows,{'content-range':cr})};
  const t=p.replace('/rest/v1/','');
  if(t==='rpc/delete_my_account'){if(!me)return send(401,{});const id=me.id;for(const a of [profiles,games])for(let i=a.length-1;i>=0;i--)if((a[i].id||a[i].user_id)===id&&(a===profiles?a[i].id===id:a[i].user_id===id))a.splice(i,1);delete users[me.email];return send(200,null)}
  if(t==='profiles'){
   if(m==='GET'||m==='HEAD'){const r=filt(profiles,u.searchParams);return out(r.rows,r.total)}
   if(!me)return send(401,{});
   const b=body();
   if(!/^[A-Za-z0-9_-]{3,16}$/.test(b.username||''))return send(400,{code:'23514',message:'check'});
   if(profiles.some(x=>x.username.toLowerCase()===b.username.toLowerCase()&&x.id!==me.id))return send(409,{code:'23505',message:'duplicate key value violates unique constraint'});
   if(m==='POST'){if(b.id!==me.id)return send(403,{code:'42501',message:'rls'});const row={id:me.id,username:b.username,created_at:now(),zen_level:1,zen_lines:0,zen_score:0};profiles.push(row);return obj?send(201,row):send(201,[row])}
   if(m==='PATCH'){const row=profiles.find(x=>x.id===me.id);Object.assign(row,b);return obj?send(200,row):send(200,[row])}}
  if(t==='games'){
   if(m==='GET'){const r=filt(games,u.searchParams);return out(r.rows,r.total)}
   if(m==='POST'){if(!me)return send(401,{message:'permission denied'});const b=body();games.push({...b,user_id:me.id,created_at:now()});return send(201)}}
  if(t==='player_stats'){const r=filt(stats(),u.searchParams);return out(r.rows,r.total)}
  const bestOf=id=>{let m=null;for(const g of games)if(g.user_id===id&&g.mode==='sprint'&&g.completed)m=m==null?g.time_ms:Math.min(m,g.time_ms);return m};
  if(t==='site_stats')return out([{players:profiles.length,games:games.length,lines:games.reduce((a,g)=>a+g.lines,0),pieces:games.reduce((a,g)=>a+g.pieces,0)}]);
  if(t==='recent_games'){const rows=games.filter(g=>g.completed).slice().sort((a,b)=>a.created_at<b.created_at?1:-1).map(g=>({...g,username:(profiles.find(p=>p.id===g.user_id)||{}).username,best_sprint:bestOf(g.user_id)})).filter(x=>x.username);const r=filt(rows,u.searchParams);return out(r.rows,r.total)}
  if(t==='leaderboard_blitz'){const r=filt(best('blitz').map(x=>({...x,best_sprint:bestOf(x.user_id)})),u.searchParams);return out(r.rows,r.total)}
  if(t==='leaderboard_sprint'||t==='leaderboard_blitz'){const r=filt(best(t==='leaderboard_sprint'?'sprint':'blitz'),u.searchParams);return out(r.rows,r.total)}
  return send(404,{message:'unknown '+t})}}};
