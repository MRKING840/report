// Cloudflare Worker. DB is the existing D1 binding; OFFICE_PASSWORD is a dashboard secret.
const ORIGIN='https://mrking840.github.io';
const encode=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',encode.encode(value)));
function equal(a,b){let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
const initial=[{id:'koloni',name:'پروژه کلونی استام صنعت',manager:'مهندس دهقانی'},{id:'hezaroyekshahr-divar',name:'پروژه هزارو یک شهر - دیوار',manager:'مهندس خدادادی'}];
const disciplines=['ابنیه','محوطه','تاسیسات مکانیکال','تاسیسات الکتریکال','فاوا'];
function disciplineList(value=disciplines){
 if(!Array.isArray(value)||value.some(name=>typeof name!=='string'||!name.trim()))throw Error('نام رسته معتبر نیست.');
 const names=value.map(name=>name.trim());if(new Set(names).size!==names.length)throw Error('نام رسته‌ها معتبر نیست؛ نام تکراری وارد نکنید.');return names;
}
function catalog(value={},allowed=disciplines){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!allowed.includes(key)))throw Error('فهرست مراحل اجرایی معتبر نیست.');
 return Object.fromEntries(allowed.flatMap(key=>{
  const rows=Object.hasOwn(value,key)?value[key]:[];
  if(!Array.isArray(rows)||rows.some(item=>typeof item!=='string'||!item.trim()))throw Error('فهرست مراحل اجرایی معتبر نیست.');
  const list=[...new Set(rows.map(item=>item.trim()))];return list.length?[[key,list]]:[];
 }));
}
function contractRoles(value=[]){
 if(!Array.isArray(value)||value.some(item=>typeof item!=='string'||!item.trim()))throw Error('فهرست نوع قرارداد معتبر نیست.');
 return [...new Set(value.map(item=>item.trim()))];
}
function measurementUnits(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('فهرست واحدها معتبر نیست.');
 return Object.fromEntries(['activities','materials'].map(key=>{
  const list=value[key];
  if(!Array.isArray(list)||list.some(x=>typeof x!=='string'||!x.trim()))throw Error('واحدهای اندازه‌گیری معتبر نیست.');
  return [key,[...new Set(list.map(x=>x.trim()))]];
 }));
}
function locations(value=[],allowed=disciplines){
 if(!Array.isArray(value))throw Error('فهرست محل‌های اجرا معتبر نیست.');
 const seen=new Set();
 return value.map(location=>{
  const name=typeof location?.name==='string'?location.name.trim():'';
  if(!name||seen.has(name)||!Array.isArray(location.disciplines))throw Error('نام محل اجرا معتبر نیست یا تکرار شده است.');
  seen.add(name);const used=new Set();
  const rows=location.disciplines.map(row=>{
   const discipline=typeof row?.name==='string'?row.name.trim():'';
   if(!allowed.includes(discipline)||used.has(discipline)||!Array.isArray(row.stages)||row.stages.some(s=>typeof s!=='string'||!s.trim()))throw Error('رسته یا مراحل اجرایی محل معتبر نیست.');
   used.add(discipline);return {name:discipline,stages:[...new Set(row.stages.map(s=>s.trim()))]};
  });
  if(!rows.length)throw Error('رستهٔ محل اجرا معتبر نیست.');
  return {name,disciplines:rows};
 });
}
function contractors(value=[],allowed=disciplines){
 if(!Array.isArray(value))throw Error('فهرست پیمانکاران معتبر نیست.');
 const names=new Set();return value.map(row=>{
  const name=typeof row?.name==='string'?row.name.trim():'';
  if(!name||names.has(name)||!allowed.includes(row.discipline))throw Error('نام و رستهٔ پیمانکار معتبر نیست یا نام تکراری است.');
  names.add(name);return {name,discipline:row.discipline};
 });
}
function config(p){return {...(Object.keys(p.activityCatalog).some(key=>key.startsWith('_'))?{_activityCatalog:p.activityCatalog}:p.activityCatalog),...(p.contractors.length?{_contractors:p.contractors}:{}),...(p.contractRoles===undefined?{}:{_contractRoles:p.contractRoles}),...(p.contractRoleOptions===undefined?{}:{_contractRoleOptions:p.contractRoleOptions}),...(p.archived===undefined?{}:{_archived:p.archived}),...(p.employer===undefined?{}:{_employer:p.employer}),...(p.code===undefined?{}:{_code:p.code}),...(p.disciplines===undefined?{}:{_disciplines:p.disciplines}),...(p.locationCatalog===undefined?{}:{_locationCatalog:p.locationCatalog}),...(p.measurementUnits===undefined?{}:{_measurementUnits:p.measurementUnits})};}
async function projects(db,includeArchived=false){
 const {results}=await db.prepare("SELECT p.id,p.name,p.manager,COALESCE(a.catalog,'{}') AS catalog FROM projects p LEFT JOIN project_activities a ON a.project_id=p.id WHERE p.deleted=0 ORDER BY p.rowid").all();
 return results.map(({catalog:value,...p})=>{const {_contractors=[],_contractRoles,_contractRoleOptions,_archived,_employer,_code,_disciplines,_activityCatalog,_locationCatalog,_measurementUnits,...legacyActivities}=JSON.parse(value);return {...p,activityCatalog:_activityCatalog??legacyActivities,contractors:_contractors,...(_contractRoles===undefined?{}:{contractRoles:_contractRoles}),...(_contractRoleOptions===undefined?{}:{contractRoleOptions:_contractRoleOptions}),...(_archived===undefined?{}:{archived:_archived}),...(_employer===undefined?{}:{employer:_employer}),...(_code===undefined?{}:{code:_code}),...(_disciplines===undefined?{}:{disciplines:_disciplines}),...(_locationCatalog===undefined?{}:{locationCatalog:_locationCatalog}),...(_measurementUnits===undefined?{}:{measurementUnits:_measurementUnits})};}).filter(p=>includeArchived||p.archived!==true);
}
async function initialize(db){
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, manager TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0)'),
  db.prepare("CREATE TABLE IF NOT EXISTS project_activities (project_id TEXT PRIMARY KEY, catalog TEXT NOT NULL DEFAULT '{}')"),
  db.prepare('CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY)')
 ]);
 // One transaction seeds once, including when the active catalog is later deliberately emptied.
 await db.batch([
  ...initial.map(p=>db.prepare("INSERT OR IGNORE INTO projects (id,name,manager) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM settings WHERE id='seeded')").bind(p.id,p.name,p.manager)),
  db.prepare("INSERT OR IGNORE INTO settings (id) VALUES ('seeded')")
 ]);
}
function valid(p){
 if(p?.code!==undefined&&(typeof p.code!=='string'||!p.code.trim()))throw Error('کد پروژه معتبر نیست.');
 if(p?.employer!==undefined&&(typeof p.employer!=='string'))throw Error('نام کارفرما معتبر نیست.');
 if(p?.archived!==undefined&&typeof p.archived!=='boolean')throw Error('وضعیت بایگانی پروژه معتبر نیست.');
 if(!p||typeof p.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,62}$/.test(p.id)||['index','sw'].includes(p.id)||
  typeof p.name!=='string'||!p.name.trim()||typeof p.manager!=='string'||!p.manager.trim())throw Error('مشخصات پروژه معتبر نیست.');
 const allowed=disciplineList(p.disciplines??disciplines);
 return {id:p.id,name:p.name.trim(),manager:p.manager.trim(),activityCatalog:catalog(p.activityCatalog,allowed),...(p.locationCatalog===undefined?{}:{locationCatalog:locations(p.locationCatalog,allowed)}),contractors:contractors(p.contractors,allowed),...(p.contractRoles===undefined?{}:{contractRoles:contractRoles(p.contractRoles)}),...(p.contractRoleOptions===undefined?{}:{contractRoleOptions:contractRoles(p.contractRoleOptions)}),...(p.archived===undefined?{}:{archived:p.archived}),...(p.employer===undefined?{}:{employer:p.employer.trim()}),...(p.code===undefined?{}:{code:p.code.trim()}),...(p.disciplines===undefined?{}:{disciplines:allowed}),...(p.measurementUnits===undefined?{}:{measurementUnits:measurementUnits(p.measurementUnits)})};
}
async function body(request){
 const reader=request.body?.getReader();if(!reader)throw Error('اطلاعات درخواست خالی است.');
 let parts=[],size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>524288)throw Error('درخواست بیش از حد بزرگ است.');parts.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 return JSON.parse(await new Blob(parts).text());
}
async function limited(db,id,max,seconds){
 const now=Math.floor(Date.now()/1000),bucket=Math.floor(now/seconds);
 const row=await db.prepare('INSERT INTO limits(id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count').bind(id+':'+bucket,now+seconds).first();
 return row.count>max;
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),origin=request.headers.get('Origin');
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',
   'Access-Control-Allow-Origin':origin===ORIGIN?ORIGIN:'*','Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS',
   'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'600'};
  const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(!['GET','HEAD'].includes(request.method)&&origin!==ORIGIN)return reply({error:'مبدأ درخواست مجاز نیست.'},403);
  try{
   if(!env.DB)return reply({error:'اتصال ذخیره‌سازی آماده نیست.'},503);
   if(url.pathname==='/health')return reply({ready:true,measurementUnitsVersion:1,login:typeof env.OFFICE_PASSWORD==='string'&&env.OFFICE_PASSWORD.length>=15});
   await initialize(env.DB);
   if(url.pathname==='/projects'&&request.method==='GET'){
    return reply(await projects(env.DB,url.searchParams.get('includeArchived')==='1'));
   }
   if(url.pathname==='/login'&&request.method==='POST'){
    if(typeof env.OFFICE_PASSWORD!=='string'||env.OFFICE_PASSWORD.length<15)return reply({error:'رمز اولیهٔ دفتر هنوز در سرویس تنظیم نشده است.'},503);
    const ip=await digest(request.headers.get('CF-Connecting-IP')||'unknown');
    if(await limited(env.DB,'global-login',60,60)||await limited(env.DB,'login:'+ip,5,900))return reply({error:'تعداد تلاش زیاد است. بعداً دوباره وارد شوید.'},429);
    const data=await body(request);
    if(typeof data.password!=='string'||data.password.length>256||!equal(await digest(data.password),await digest(env.OFFICE_PASSWORD)))return reply({error:'رمز دفتر درست نیست.'},401);
    const token=hex(crypto.getRandomValues(new Uint8Array(32))),expires=Date.now()+12*60*60*1000;
    await env.DB.batch([
     env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(Date.now()),
     env.DB.prepare('DELETE FROM limits WHERE expires<?').bind(Math.floor(Date.now()/1000)),
     env.DB.prepare('INSERT INTO sessions(hash,expires) VALUES (?,?)').bind(await digest(token),expires)
    ]);return reply({token,expires});
   }
   if(!['PUT','DELETE','POST'].includes(request.method))return reply({error:'مسیر پیدا نشد.'},404);
   const token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
   if(!/^[a-f0-9]{64}$/.test(token))return reply({error:'برای ذخیره، وارد دفتر شوید.'},401);
   const hash=await digest(token),session=await env.DB.prepare('SELECT expires FROM sessions WHERE hash=?').bind(hash).first();
   if(!session||session.expires<=Date.now())return reply({error:'ورود دفتر منقضی شده است. دوباره وارد شوید.'},401);
   if(url.pathname==='/logout'&&request.method==='POST'){
    await env.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(hash).run();return reply({ok:true});
   }
   if(url.pathname!=='/projects'||!['PUT','DELETE'].includes(request.method))return reply({error:'مسیر پیدا نشد.'},404);
   if(await limited(env.DB,'write:'+hash,120,60))return reply({error:'تعداد درخواست زیاد است. کمی صبر کنید.'},429);
   const data=await body(request),p=valid(data.project),expected=data.expected===null?null:valid(data.expected);
   if(expected&&expected.id!==p.id)return reply({error:'شناسهٔ پروژه قابل تغییر نیست. پروژهٔ جدید بسازید.'},400);
   let statement;
   const code=p.code??p.id;
   const availableCode="NOT EXISTS (SELECT 1 FROM projects other LEFT JOIN project_activities c ON c.project_id=other.id WHERE other.deleted=0 AND other.id<>? AND COALESCE(json_extract(c.catalog,'$._code'),other.id)=?)";
   const previous=expected?JSON.stringify(config(expected)):'{}';
   const sameCatalog=" AND COALESCE((SELECT catalog FROM project_activities WHERE project_id=projects.id),'{}')=?";
   if(request.method==='DELETE'){
    if(!expected)return reply({error:'پروژهٔ فعال را انتخاب کنید.'},400);
    statement=env.DB.prepare('UPDATE projects SET deleted=1 WHERE id=? AND name=? AND manager=? AND deleted=0'+sameCatalog).bind(p.id,expected.name,expected.manager,previous);
   }else if(expected){
    statement=env.DB.prepare('UPDATE projects SET name=?,manager=? WHERE id=? AND name=? AND manager=? AND deleted=0'+sameCatalog+' AND '+availableCode).bind(p.name,p.manager,p.id,expected.name,expected.manager,previous,p.id,code);
   }else{
    statement=env.DB.prepare('INSERT INTO projects(id,name,manager) SELECT ?,?,? WHERE '+availableCode+' ON CONFLICT(id) DO UPDATE SET name=excluded.name,manager=excluded.manager,deleted=0 WHERE projects.deleted=1').bind(p.id,p.name,p.manager,p.id,code);
   }
   const [result]=await env.DB.batch([statement,...(request.method==='DELETE'?[]:[env.DB.prepare('INSERT INTO project_activities(project_id,catalog) SELECT ?,? WHERE changes()=1 ON CONFLICT(project_id) DO UPDATE SET catalog=excluded.catalog').bind(p.id,JSON.stringify(config(p)))])]);
   if(!result.meta.changes)return reply({error:'فهرست هم‌زمان تغییر کرده یا کد تکراری است. به‌روزرسانی فهرست را بزنید و دوباره بررسی کنید.'},409);
   return reply(await projects(env.DB,true));
  }catch(e){if(e instanceof SyntaxError||/معتبر|درخواست|اطلاعات/.test(e.message))return reply({error:e.message},400);return reply({error:'ذخیره‌سازی فعلاً پاسخ نمی‌دهد. دوباره تلاش کنید.'},503);}
 }
};
