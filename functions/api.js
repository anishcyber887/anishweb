// Cloudflare Pages Function. Set LAB (KV binding) and ADMIN_KEY (encrypted secret).
// ADMIN_KEY stays private for session and Control authentication only.
// The owner password is a random 192-bit token. Rotate the public salt and
// verifier together. No plaintext or reusable login token goes in this file.
const loginSalt='660e93dd59666024eb302fd26eb59212';
const loginVerifier='8087f40451e8406792aad3012fc924db1932371235176a6e7ba0827c65bf6e7a';
const matchesOwner=async (id,password)=>equal(loginSalt+':'+hex(await digest(id+':'+password)),loginVerifier);
const cookieName = '__Host-lab';
const lifetime = 3600;
const encoder = new TextEncoder();
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join('');
async function digest(s) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
}
async function equal(a,b) {
  const x=await digest(a),y=Uint8Array.from(b.match(/../g),v=>parseInt(v,16));
  let d=0;
  for(let i=0;i<32;i++) d|=x[i]^y[i];
  return d===0;
}
const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'};
const reply=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
const error=(message,status=400)=>reply({error:message},status);
const cookie=(value,seconds)=>({'Set-Cookie':cookieName+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+seconds});
const validId=/^[a-f0-9-]{36}$/;
const limit=5*1024*1024;
const attempts=new Map(); // Per-instance backoff only. The secret must be randomly generated.
const types = {pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',html:'text/html; charset=utf-8'};
async function fileType(file,kind) {
  if(!file || typeof file.slice!=='function' || !file.size || file.size>limit) return '';
  const bytes=new Uint8Array(await file.slice(0,512).arrayBuffer());
  const starts=(...sig)=>sig.every((b,i)=>bytes[i]===b);
  if(kind==='certificate'){
    if(starts(37,80,68,70,45))return 'pdf';
    if(starts(137,80,78,71,13,10,26,10))return 'png';
    if(starts(255,216,255))return 'jpg';
  } else if(kind==='tool' && file.size<=1024*1024 && /\.html?$/i.test(file.name) &&
    /^\s*(?:<!doctype\s+html\b|<html\b)/i.test(new TextDecoder().decode(bytes)))return 'html';
  return '';
}
async function serveFile(db,id,req){
  if(!validId.test(id))return error('Invalid file.',404);
  const {value,metadata:m}=await db.getWithMetadata('item:'+id,'arrayBuffer');
  if(!value||!m||!Object.hasOwn(types,m.ext))return error('File unavailable.',404);
  const h={...headers,'Content-Type':types[m.ext],'Content-Security-Policy':"default-src 'none'; sandbox; frame-ancestors 'none'"};
  if(m.ext==='html'){
    if(req.headers.get('Sec-Fetch-Dest')!=='iframe')return error('Open this tool from Cyber Tools.',403);
    h['Content-Security-Policy']="sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
    h['Permissions-Policy']='camera=(), microphone=(), geolocation=(), payment=(), usb=()';
  }else{
    h['Content-Disposition']=(m.ext==='pdf'?'attachment':'inline')+'; filename="certificate-'+id+'.'+m.ext+'"';
  }
  return new Response(value,{headers:h});
}
async function handle({request:req,env}){
  const url=new URL(req.url), db=env.LAB, secret=env.ADMIN_KEY||'';
  // Do not enable this deployment if it would reuse the old login.
  const ready=!!db && /^[a-f0-9]{64}$/.test(secret) && !await equal(loginSalt+':'+secret,loginVerifier);
  const sid=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-lab=([a-f0-9]{64})(?:;|$)/)?.[1];
  const sessionKey=async value=>'session:v2:'+await mac(secret,[url.host,loginVerifier,value].join('|'));
  const authenticated=async()=>ready && !!sid && Number(await db.get(await sessionKey(sid)))>Date.now();
  if(url.searchParams.has('control')){
    if(!ready)return error('Control is not configured on this deployment.',503);
    return control(req,url,db,secret,authenticated);
  }
  if(req.method==='GET'){
    if(url.searchParams.has('file'))return db?serveFile(db,url.searchParams.get('file'),req):error('Storage unavailable.',503);
    const items=[];
    if(db){
      let cursor;
      do {
        const page=await db.list({prefix:'item:',cursor});
        for(const k of page.keys) if(k.metadata)items.push(k.metadata);
        cursor=page.list_complete?null:page.cursor;
      }while(cursor);
    }
    return reply({ready,admin:await authenticated(),items:items.sort((a,b)=>b.created-a.created)});
  }
  if(req.method!=='POST')return error('Method not supported.',405);
  if(req.headers.get('Origin')!==url.origin || req.headers.get('X-Lab')!=='1')return error('Invalid request origin.',403);
  if(!ready)return error('Admin access is not configured.',503);
  const action=url.searchParams.get('action');
  const length=Number(req.headers.get('Content-Length'));
  if(!Number.isSafeInteger(length)||length<=0||length>(action==='publish'?limit+16384:2048))return error('Invalid request size.',413);
  if(action==='login'){
    const ip=req.headers.get('CF-Connecting-IP')||'local';
    let entry=attempts.get(ip);
    if(!entry||entry.until<Date.now())entry={count:0,until:Date.now()+60000};
    if(entry.count>=6)return error('Try again in one minute.',429);
    const a=await req.json().catch(()=>null);
    if(!a || typeof a.id!=='string' || typeof a.password!=='string' || a.id.includes(':') ||
       !await matchesOwner(a.id,a.password)){
      if(attempts.size>4096)attempts.clear();
      entry.count++; attempts.set(ip,entry);
      return error('Incorrect ID or password.',401);
    }
    attempts.delete(ip);
    const fresh=token();
    const key=await sessionKey(fresh);
    await db.put(key,String(Date.now()+lifetime*1000),{expirationTtl:lifetime});
    return reply({admin:true},200,cookie(fresh,lifetime));
  }
  if(action==='logout'){
    if(sid)await db.delete(await sessionKey(sid));
    return reply({admin:false},200,cookie('',0));
  }
  if(!await authenticated())return error('Sign in again to make changes.',401);
  if(action==='remove'){
    const {id}=await req.json().catch(()=>({}));
    if(typeof id!=='string'||!validId.test(id))return error('Invalid item.');
    await db.delete('item:'+id);
    return reply({removed:id});
  }
  if(action!=='publish')return error('Unknown operation.',404);
  const data=await req.formData().catch(()=>null);
  if(!data)return error('Expected a form.');
  const field=k=>String(data.get(k)||'').trim();
  const kind=field('kind'),title=field('title'),description=field('description'),date=field('date'),link=field('link');
  if(!['certificate','project','tool'].includes(kind)||!title||title.length>90||description.length>180)return error('Check the title and description.');
  if(date && (!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))return error('Check the date.');
  if(link){
    let dest;try{dest=new URL(link)}catch{}
    if(!dest||!link.startsWith('https://')||dest.protocol!=='https:'||dest.username||dest.password||link.length>380)return error('Use a public HTTPS link without credentials.');
  }
  const file=data.get('file');
  const ext=file?.size?await fileType(file,kind):'';
  if(file?.size&&!ext)return error('Choose a PDF, PNG or JPEG up to 5 MB for a certificate, or a standalone HTML tool up to 1 MB.');
  if((!ext&&!link)||(ext&&link))return error('Choose one file or one link.');
  const id=crypto.randomUUID();
  const item={id,kind,title,description,date,link,ext,created:Date.now()};
  if(encoder.encode(JSON.stringify(item)).length>1000)return error('Shorten the title, description or URL.');
  await db.put('item:'+id,ext?await file.arrayBuffer():'link',{metadata:item});
  return reply({item},201);
}
export async function onRequest(context){
  try{return await handle(context)}catch{return error('Storage is temporarily unavailable. Please try again.',503)}
}

// Private Control area. Keep all records outside the public item: namespace.
const ctlPrefix='private:control:';
const ctlTTL=900;
const ctlCookie=(id='',age=0)=>({'Set-Cookie':'__Host-remote='+id+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age});
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
async function mac(secret,s){
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(s))));
}
function same(a,b){
  if(typeof a!=='string'||typeof b!=='string'||a.length!==64||b.length!==64)return false;
  let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);
  return d===0;
}
const ctlTries=new Map();
async function limitPIN(req,db,secret){
  // KV propagates asynchronously. This is friction, not a substitute for the owner login.
  const who=req.headers.get('CF-Connecting-IP')||'local';
  const ip=await mac(secret,'throttle:'+who);
  const now=Date.now(),key=ctlPrefix+'tries:'+ip;
  if((ctlTries.get(ip)||0)>now)return false;
  if(ctlTries.size>4096)ctlTries.clear();
  ctlTries.set(ip,now+1600);
  const count=Number(await db.get(key)||0);
  if(count>=5)return false;
  const total=ctlPrefix+'attempt:'+Math.floor(now/900000);
  const n=Number(await db.get(total)||0);
  if(n>=30)return false;
  // Fail closed if simultaneous writes exceed the KV write limit.
  try{
    await db.put(total,String(n+1),{expirationTtl:960});
    await db.put(key,String(count+1),{expirationTtl:900});
    return key;
  }catch{return false}
}

async function control(req,url,db,secret,authenticated){
  const op=url.searchParams.get('control'),get=req.method==='GET';
  if(op==='build')return acceptBuild(req,url,db);
  if(!get && req.method!=='POST')return error('Unsupported request.',405);
  if(!get&&(req.headers.get('Origin')!==url.origin||req.headers.get('X-Lab')!=='1'))return error('Invalid origin.',403);
  const len=Number(req.headers.get('Content-Length')||0);
  if(!get&&(!Number.isSafeInteger(len)||len<1||len>4096))return error('Invalid size.',413);
  const data=get?{}:await req.json().catch(()=>null);
  if(!data||typeof data!=='object')return error('Invalid data.');
  const pkey=ctlPrefix+'pin';
  const pinValid=typeof data.pin==='string'&&/^[0-9]{4}$/.test(data.pin);
  if(op==='set-pin'&&!get){
    if(!await authenticated())return error('Sign in as the owner.',403);
    if(!pinValid)return error('Use exactly four digits.');
    const rev=token();
    await db.put(pkey,JSON.stringify({rev,check:await mac(secret,'PIN|'+rev+'|'+data.pin)}));
    return reply({saved:true},200,ctlCookie());
  }
  if(op==='notes'){
    if(!await authenticated())return error('Sign in as the owner to use private notes.',403);
    const key=ctlPrefix+'notes';
    const list=await db.get(key,'json')||[];
    if(get)return reply({list});
    if(data.remove){
      if(typeof data.remove!=='string'||!validId.test(data.remove))return error('Invalid note.');
      const next=list.filter(n=>n.id!==data.remove);
      await db.put(key,JSON.stringify(next));
      return reply({list:next});
    }
    const title=typeof data.title==='string'?data.title.trim():'';
    const note=typeof data.note==='string'?data.note.trim():'';
    const port=typeof data.port==='string'?data.port.trim():'';
    if(!title||title.length>60||note.length>350||(!note&&!port)||list.length>=60)return error('Add a title and a port or note. You can keep up to 60 notes.');
    if(port&&(!/^[0-9]{1,5}$/.test(port)||Number(port)<1||Number(port)>65535))return error('Use a port from 1 to 65535.');
    if(/\d{6}|pairing\s*code|password|passcode|\bpin\b/i.test(title+' '+note))return error('Keep passwords and pairing codes out of notes.');
    list.unshift({id:crypto.randomUUID(),title,port,note});
    await db.put(key,JSON.stringify(list));
    return reply({list},201);
  }
  const sid=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-remote=([a-f0-9]{64})(?:;|$)/)?.[1];
  const skey=async id=>ctlPrefix+'session:'+await mac(secret,url.host+'|'+id);
  if(op==='lock'&&!get){
    if(sid)await db.delete(await skey(sid));
    return reply({locked:true},200,ctlCookie());
  }
  const pin=await db.get(pkey,'json');
  if(!pin)return error('The owner needs to set a Control PIN in Admin first.',409);
  if(op==='unlock'&&!get){
    if(!pinValid)return error('Enter four digits.');
    const attempt=await limitPIN(req,db,secret);
    if(!attempt)return error('Too many attempts. Wait before trying again.',429);
    if(!same(await mac(secret,'PIN|'+pin.rev+'|'+data.pin),pin.check))return error('Incorrect Control PIN.',401);
    const id=token(),expires=Date.now()+ctlTTL*1000;
    await db.put(await skey(id),JSON.stringify({expires,rev:pin.rev}),{expirationTtl:ctlTTL});
    // Only clear this address on successful entry. The aggregate budget still applies.
    try{await db.delete(attempt)}catch{}
    return reply({expires},200,ctlCookie(id,ctlTTL));
  }
  const grant=sid&&await db.get(await skey(sid),'json');
  if(!grant||grant.rev!==pin.rev||!(grant.expires>Date.now()))return error('Enter the Control PIN.',401);
  if(get&&op==='apk'){
    const apk=await db.get(ctlPrefix+'apk','arrayBuffer');
    if(!apk)return error('The Android build is not available yet.',404);
    return new Response(apk,{headers:{...headers,'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="Anish-Control.apk"','Content-Security-Policy':"default-src 'none'; sandbox"}});
  }
  if(get&&op==='panel'){
    const build=await db.get(ctlPrefix+'version','json');
    return reply({expires:grant.expires,build,tools:[
      {id:'tv',title:'TV Control',subtitle:'Android TV or Google TV',text:'Enter the TV’s Wi-Fi address and the code shown on its screen. Use the directional pad, Home, Back, volume and playback keys.'},
      {id:'phone',title:'Phone Control',subtitle:'Two Android phones',text:'Open the app on both phones. Compare the connection code and approve on both screens to share media controls, volume and short notes.'}
    ]});
  }
  return error('Unknown operation.',404);
}

// The release job proves its identity with a short-lived GitHub OIDC token.
// The signing store is never a public artifact or a website download.
const sourceRepo='anishcyber887/anishweb',buildOrigin='https://anishcyberlab.pages.dev';
const oidcIssuer='https://token.actions.githubusercontent.com';
function b64(s){
  const encoded=s.replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(encoded.padEnd(Math.ceil(encoded.length/4)*4,'=')),c=>c.charCodeAt(0));
}
async function verifiedJob(auth,check){
  check.stage='authorization';
  if(!auth||auth.length>14000||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return null;
  check.stage='encoding';
  const [h,p,s]=auth.slice(7).split('.');
  const unpack=v=>JSON.parse(new TextDecoder().decode(b64(v)));
  const head=unpack(h),claim=unpack(p),now=Date.now()/1000;
  const branch='refs/heads/main',workflow=sourceRepo+'/.github/workflows/companion.yml@'+branch;
  check.stage='policy';
  if(head.alg!=='RS256'||typeof head.kid!=='string'||claim.iss!==oidcIssuer||
    claim.aud!==buildOrigin+'/api?control=build'||claim.repository!==sourceRepo||
    claim.repository_owner!=='anishcyber887'||claim.ref!==branch||claim.workflow_ref!==workflow||
    (claim.job_workflow_ref&&claim.job_workflow_ref!==workflow)||
    !['push','workflow_dispatch'].includes(claim.event_name)||claim.runner_environment!=='github-hosted'||
    !/^[a-f0-9]{40}$/.test(claim.sha)||!(claim.exp>now)||!(claim.nbf<=now+15)||!(claim.iat>now-600))return null;
  check.stage='issuer';
  const verifiedKeys=await fetch(oidcIssuer+'/.well-known/jwks',{redirect:'manual',headers:{Accept:'application/json','User-Agent':'AnishCyberLab-Release/1.0'}});
  if(!verifiedKeys.ok){check.stage='issuer-'+verifiedKeys.status;return null}
  check.stage='key-id';
  const keys=await verifiedKeys.json();
  const jwk=keys.keys.find(k=>k.kid===head.kid&&k.kty==='RSA');
  if(!jwk||(jwk.alg&&jwk.alg!=='RS256')||(jwk.use&&jwk.use!=='sig'))return null;
  check.stage='key-import';
  const algo='RSASSA-PKCS1-v1_5';
  const key=await crypto.subtle.importKey('jwk',{kty:jwk.kty,n:jwk.n,e:jwk.e},{name:algo,hash:'SHA-256'},false,['verify']);
  check.stage='signature';
  return await crypto.subtle.verify(algo,key,b64(s),encoder.encode(h+'.'+p))?claim:null;
}
async function acceptBuild(req,url,db){
  if(req.method!=='POST'||url.origin!==buildOrigin)return error('Unavailable.',404);
  const check={stage:'request'};
  const job=await verifiedJob(req.headers.get('Authorization'),check).catch(()=>null);
  if(!job)return reply({error:'This endpoint is reserved for signed builds.'},403,{'X-Release-Stage':check.stage});
  const key=ctlPrefix+'android-signing-v1',old=await db.get(key,'json');
  if(req.headers.get('X-Build-Action')==='verify'){
    const version=await db.get(ctlPrefix+'version','json');
    const installed=await db.get(ctlPrefix+'apk','arrayBuffer');
    if(!installed||!version||version.commit!==job.sha)return error('Build still synchronizing.',409);
    return reply({sha256:hex(new Uint8Array(await crypto.subtle.digest('SHA-256',installed)))});
  }
  if(req.headers.get('X-Build-Action')==='signer')return reply({store:old});
  const len=Number(req.headers.get('Content-Length')||0);
  if(len<1||len>limit)return error('Invalid size.',413);
  const form=await req.formData(),apk=form.get('apk');
  if(!apk||!apk.size||apk.size>limit)return error('APK missing.');
  const bytes=new Uint8Array(await apk.arrayBuffer());
  if(bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)return error('Invalid package.');
  const cert=form.get('cert');
  if(!/^[a-f0-9]{64}$/.test(cert)||old&&old.cert!==cert)return error('Signing identity mismatch.',409);
  if(!old){
    const data=form.get('store'),pass=form.get('pass');
    if(!data||data.length>20000||b64(data).length<1024||!/^[a-f0-9]{64}$/.test(pass))return error('Missing release key.');
    await db.put(key,JSON.stringify({data,pass,cert}));
  }
  const sha256=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
  await db.put(ctlPrefix+'apk',bytes);
  await db.put(ctlPrefix+'version',JSON.stringify({sha256,cert,bytes:bytes.length,commit:job.sha}));
  return reply({sha256},201);
}
