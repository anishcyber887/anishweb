// Cloudflare Pages Function. Set LAB (KV binding) and ADMIN_KEY (encrypted secret).
// ADMIN_KEY is the SHA-256 hex digest of ID:password. Only use a randomly generated 192-bit password.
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
  const ready=!!db && /^[a-f0-9]{64}$/.test(secret);
  const sid=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-lab=([a-f0-9]{64})(?:;|$)/)?.[1];
  const sessionKey=async(value)=> 'session:'+Array.from(await digest([url.host,secret,value].join('|')),n=>n.toString(16).padStart(2,'0')).join('');
  const authenticated=async()=>ready && !!sid && Number(await db.get(await sessionKey(sid)))>Date.now();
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
       !await equal(a.id+':'+a.password,secret)){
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
