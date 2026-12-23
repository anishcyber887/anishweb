'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const api='/api';
let items=[], admin=false, ready=false, loaded=false, unavailable=false;
const labels={home:'Cybersecurity Portfolio',about:'About',certificates:'Certificates',projects:'Projects',tools:'Cyber Tools',learning:'Learning',contact:'Contact',admin:'Admin'};
const builtins=[
 ['password','lock','Password strength','Explore how length and repetition affect a sample password.'],
 ['hash','hash','SHA-256 generator','Generate a digest from text, including spaces and line breaks.'],
 ['file','shield','File integrity checker','Compute a file’s SHA-256 and compare it with a known value.'],
 ['url','link','URL inspector','Break a web address into parts without visiting it.']
];
function card(href,symbol,title,desc,tag=''){
  const external=href.startsWith('https://')||href.startsWith('/api');
  return '<a class="card" href="'+esc(href)+'" '+(external?'target="_blank" rel="noopener noreferrer"':'')+'><div class="top">'+icon(symbol)+icon('out')+'</div><h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p>'+(tag?'<small>'+esc(tag)+'</small>':'')+'</a>';
}
$('#features').innerHTML=[
 ['#about','user','About Me','Get to know me.'],
 ['#projects','folder','Projects','See what I’ve built.'],
 ['#tools','tools-icon','Cyber Tools','Utilities and OSINT tools.'],
 ['#learning','book','Learning','Explore my lab notes.']
].map(x=>card(...x)).join('');
const itemURL=i=>i.link|| (i.kind==='tool'?'#tools/'+i.id:api+'?file='+i.id);
function cards(kind){
  return items.filter(i=>i.kind===kind).map(i=>card(itemURL(i),{certificate:'award',tool:'tools-icon',project:'folder'}[kind],i.title,i.description,
    [i.date,i.link?'External link':i.ext==='pdf'?'Download PDF':i.ext==='html'?'Open isolated tool':'View image'].filter(Boolean).join(' · '))).join('');
}
function render(){
  $('#certList').innerHTML=cards('certificate')||'<p>'+(unavailable?'Certificates are temporarily unavailable.':loaded?'No certificates have been published yet.':'Loading certificates…')+'</p>';
  $('#projectList').innerHTML=cards('project')+card('https://github.com/anishcyber887/anishweb','folder','Anish CyberLab','The source for this portfolio, built with HTML, CSS and JavaScript.','View on GitHub')+card('#tools','tools-icon','Browser security toolkit','Four interactive utilities for exploring passwords, text, files and URLs.','Try the toolkit');
  $('#toolList').innerHTML=builtins.map(([id,...rest])=>card('#tools/'+id,...rest)).join('')+cards('tool');
  $('#myItems').innerHTML=items.map(i=>'<div class="row"><div><a href="'+esc(itemURL(i))+'" target="_blank" rel="noopener noreferrer">'+esc(i.title)+'</a><small>'+esc(i.kind)+'</small></div><button data-remove="'+esc(i.id)+'">Remove</button></div>').join('')||'<p>No uploaded items yet.</p>';
  $('#account').title=admin?'Manage content':'Admin login';
  $('#account').setAttribute('aria-label',$('#account').title);
  $('#account').innerHTML=icon(admin?'user':'lock')+'<span>'+(admin?'Manage':'Login')+'</span>';
  $('#adminTitle').textContent=admin?'Manage content':'Admin login';
  $('#login').hidden=admin||!ready;
  $('#desk').hidden=!admin;
  if(!admin)ControlUI.clearOwner();
}
function closeMenu(){
  $('#nav').classList.remove('open');$('#menu').setAttribute('aria-expanded','false');
}
$('#menu').onclick=()=>$('#menu').setAttribute('aria-expanded',String($('#nav').classList.toggle('open')));
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#nav').classList.contains('open')){closeMenu();$('#menu').focus()}});
function locationParts(){
  const old=location.pathname.split('/').filter(Boolean).pop()?.replace(/\.html$/,'');
  return (location.hash.slice(1)||old||'home').split('/');
}
function route(){
  let [section,tool,subtool]=locationParts();
  if(section==='main'){$('#main').focus();return}
  if(!Object.hasOwn(labels,section))section='home';
  const research=section==='tools'&&tool==='osint';
  const remote=section==='tools'&&tool==='control';
  const detail=section==='tools'&&tool&&!remote&&(!research||subtool);
  CyberResearch.close();
  $('#research').hidden=!research;
  $('#utilities').hidden=research||remote;
  $('#control').hidden=!remote;
  ControlUI.route(remote);
  if(section!=='admin')ControlUI.clearOwner();
  for(const tab of [$('#basicTab'),$('#osintTab'),$('#controlTab')]){
    if(tab.id===(remote?'controlTab':research?'osintTab':'basicTab'))tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  }
  const back=$('#detail .back');
  back.href=research?'#tools/osint':'#tools';
  back.textContent=research?'← OSINT tools':'← All Cyber Tools';
  closeMenu();
  for(const el of document.querySelectorAll('main>section'))el.hidden=el.id!==(detail?'detail':section);
  for(const a of document.querySelectorAll('header a[href^="#"]')){
    if(a.hash==='#'+section&&!a.classList.contains('brand'))a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  document.title=labels[section]+' | Anish CyberLab';
  $('#toolBody').replaceChildren();
  if(remote)document.title='Control | Anish CyberLab';
  else if(research){
    document.title='OSINT | Anish CyberLab';
    if(detail)CyberResearch.open(subtool,$('#toolBody'));
    else CyberResearch.directory($('#research'));
  }else if(detail)openTool(tool);
  if(section!=='admin'){$('#login').reset();$('#publish').reset();configure()}
  if(section==='admin')$('#status').textContent=!loaded?'Connecting…':!ready?'Admin access is not configured on this deployment.':'';
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',()=>{route();$('#main').focus({preventScroll:true})});
$('.skip').onclick=e=>{e.preventDefault();$('#main').focus()};
async function hash(data){
  if(!globalThis.crypto?.subtle)throw Error('Open this page over HTTPS or localhost.');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
}
function openTool(id){
  const box=$('#toolBody'), tool=builtins.find(t=>t[0]===id);
  if(!tool){
    const custom=items.find(i=>i.id===id&&i.ext==='html'&&i.kind==='tool');
    if(!custom){box.textContent=loaded?'Tool unavailable.':'Loading tool…';return}
    box.innerHTML='<h1>'+esc(custom.title)+'</h1><p class="lead">'+esc(custom.description)+'</p><iframe sandbox="allow-scripts" referrerpolicy="no-referrer" title="'+esc(custom.title)+'" src="/api?file='+esc(id)+'"></iframe>';
    return;
  }
  const fields={
    password:'<label>Sample password<input name="sample" type="password" autocomplete="off" maxlength="512" required></label><p>Use a made-up example. This rough estimate cannot detect leaked passwords.</p>',
    hash:'<label>Text<textarea rows="4" name="sample" spellcheck="false"></textarea></label>',
    file:'<label>File (up to 50 MB)<input type="file" name="sample" required></label><label>Expected SHA-256 (optional)<input name="expected" maxlength="80" spellcheck="false"></label>',
    url:'<label>Web address<input type="url" name="sample" placeholder="https://example.org/notes?id=1" required maxlength="4096" spellcheck="false"></label>'
  };
  box.innerHTML='<h1>'+tool[2]+'</h1><p class="lead">'+tool[3]+'</p><form id="utility" class="panel">'+fields[id]+'<button class="btn primary">'+({password:'Check sample',hash:'Generate hash',file:'Check file',url:'Inspect URL'})[id]+'</button><output aria-live="polite" hidden></output></form>';
  const form=$('#utility'),out=$('output');
  let revision=0;
  form.oninput=()=>{revision++;out.hidden=true;out.textContent=''};
  form.onsubmit=async e=>{
    e.preventDefault();
    const current=++revision, input=form.elements.sample, v=input.value;
    out.hidden=false;out.textContent='Working…';
    let result;
    try{
      if(id==='password'){
        const n=[...v].length, repeated=/(.)\1{3,}|^(.{1,8})\2+$/i.test(v), common=/password|qwerty|letmein|123456|abcdef|admin/i.test(v);
        result=(n<10||common||repeated?'Weak':n<16?'Moderate':'Long sample')+' · '+n+' characters\n'+(common||repeated?'Avoid common words and repeating patterns.':'Use a unique, randomly generated password or a long passphrase.');
      }else if(id==='hash')result=await hash(new TextEncoder().encode(v));
      else if(id==='file'){
        const file=input.files[0], expected=form.elements.expected.value.trim().toLowerCase();
        if(file.size>50*1024*1024)throw Error('Choose a file under 50 MB.');
        if(expected&&!/^[0-9a-f]{64}$/.test(expected))throw Error('Enter 64 hexadecimal characters.');
        const sum=await hash(await file.arrayBuffer());
        result=(expected?(sum===expected?'Match':'Mismatch')+'\n':'SHA-256\n')+sum;
      }else{
        const u=new URL(v);
        if(!['http:','https:'].includes(u.protocol))throw Error('Enter an HTTP or HTTPS address.');
        result=['Protocol   '+u.protocol,'Hostname   '+u.hostname,'Port       '+(u.port||'default'),'Path       '+u.pathname,'Query      '+(u.search||'—'),'Fragment   '+(u.hash||'—'),(u.username||u.password)?'Warning — embedded credentials.':'','Structure only. No safety verdict.'].join('\n');
      }
    }catch(err){result=err.message}
    if(current===revision)out.textContent=result;
  };
}
async function request(action,body){
  const res=await fetch(api+(action?'?action='+action:''),action?{method:'POST',headers:{'X-Lab':'1'},body:body instanceof FormData?body:JSON.stringify(body)}:{cache:'no-store'});
  if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Cloudflare Functions are unavailable.');
  const data=await res.json();
  if(!res.ok){
    if(res.status===401){admin=false;render()}
    throw Error(data.error||'Request failed.');
  }
  return data;
}
const form=$('#publish'),f=form.elements;
function configure(){
  const kind=f.kind.value,cert=kind==='certificate',project=kind==='project';
  if(project)f.mode.value='link';
  const upload=f.mode.value==='file';
  $('#descLabel').textContent=cert?'Issuer':'Description';
  $('#dateLabel').hidden=f.date.disabled=!cert;
  $('#modeLabel').hidden=project;
  $('#fileLabel').hidden=f.file.disabled=!upload;
  $('#urlLabel').hidden=f.link.disabled=upload;
  f.link.required=!upload;f.file.required=upload;
  f.file.accept=cert?'.pdf,.png,.jpg,.jpeg':'.html,.htm';
  f.file.value='';
  $('#hint').textContent=cert?'PDF, PNG or JPEG up to 5 MB.':'Standalone HTML up to 1 MB. Start with <!doctype html> or <html>. Use inline CSS and JavaScript. Only publish code you trust.';
}
f.kind.onchange=f.mode.onchange=configure;
async function run(button,fn){
  button.disabled=true;
  const status=$('#status');status.textContent='Working…';
  try{status.textContent=await fn()}catch(err){status.textContent=err.message}
  finally{button.disabled=false;status.scrollIntoView({block:'center'})}
}
$('#login').onsubmit=e=>{
  e.preventDefault();
  const login=e.currentTarget;
  run(login.querySelector('button'),async()=>{
    const data=Object.fromEntries(new FormData(login));login.reset();
    await request('login',data);admin=true;render();return 'Signed in.';
  });
};
$('#logout').onclick=e=>run(e.currentTarget,async()=>{
  await request('logout',{});admin=false;form.reset();configure();render();return 'Signed out.';
});
form.onsubmit=e=>{
  e.preventDefault();
  run(form.querySelector('button'),async()=>{
    const max=f.kind.value==='tool'?1048576:5242880;
    if(!f.file.disabled&&f.file.files[0]?.size>max)throw Error('This file exceeds the upload limit.');
    const {item}=await request('publish',new FormData(form));
    items.unshift(item);form.reset();configure();render();return 'Published. It may take a minute to appear everywhere.';
  });
};
$('#myItems').onclick=e=>{
  const id=e.target.dataset.remove,item=items.find(i=>i.id===id);
  if(!item||!confirm('Remove “'+item.title+'” and permanently delete its uploaded file?'))return;
  run(e.target,async()=>{await request('remove',{id});items=items.filter(i=>i.id!==id);render();return 'Removed.'});
};
configure();render();route();
(async()=>{
  try{
    if(location.protocol==='file:'){loaded=true;render();route();return}
    const data=await request();
    items=data.items;ready=data.ready;admin=data.admin;
  }catch{unavailable=true}
  loaded=true;render();
  const [page,tool]=locationParts();
  if(page==='admin'||(page==='tools'&&tool&&tool!=='osint'&&tool!=='control'&&!builtins.some(t=>t[0]===tool)))route();
})();