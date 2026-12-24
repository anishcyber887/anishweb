'use strict';
const ControlUI=(()=>{
  const find=s=>document.querySelector(s);
  const pane=find('#control'),owner=find('#ownerControl'),pinForm=find('#setPin'),notes=find('#portForm'),list=find('#myNotes');
  let epoch=0,timer=0,expires=0,generation=0;
  async function call(name,body){
    const res=await fetch('/api?control='+name,{cache:'no-store',credentials:'same-origin',
      ...(body?{method:'POST',headers:{'X-Lab':'1','Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
    if(!res.headers.get('Content-Type')?.includes('application/json'))throw Error('Control needs the Cloudflare connection.');
    const data=await res.json();
    if(!res.ok)throw Object.assign(Error(data.error||'Please try again.'),{status:res.status});
    return data;
  }
  function clearOwner(){
    generation++;owner.open=false;pinForm.reset();notes.reset();list.replaceChildren();
    for(const el of owner.querySelectorAll('[role=status]'))el.textContent='';
  }
  async function ownerAction(form,op,data){
    const status=form.querySelector('[role=status]'),btn=form.querySelector('button'),id=generation;
    btn.disabled=true;status.textContent='Working…';
    try{
      const result=await call(op,data);
      if(generation!==id||!owner.open)return;
      if(data&&!data.remove)form.reset();
      if(result.list)drawNotes(result.list);
      status.textContent=op==='set-pin'?'PIN saved. Allow a minute for the change to reach all devices.':data?'Updated. Allow a minute to sync.':'';
    }catch(e){if(generation===id)status.textContent=e.message}
    finally{btn.disabled=false}
  }
  function drawNotes(rows){
    list.replaceChildren();
    for(const item of rows){
      const row=document.createElement('div'),box=document.createElement('div'),title=document.createElement('strong');
      row.className='row';title.textContent=item.title;box.append(title);
      if(item.port){const port=document.createElement('small');port.textContent='Port '+item.port;box.append(port)}
      if(item.note){const txt=document.createElement('p');txt.textContent=item.note;box.append(txt)}
      const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';
      remove.onclick=()=>{if(confirm('Delete this private note?'))ownerAction(notes,'notes',{remove:item.id})};
      row.append(box,remove);list.append(row);
    }
  }
  owner.ontoggle=()=>owner.open?ownerAction(notes,'notes'):clearOwner();
  pinForm.onsubmit=e=>{e.preventDefault();const pin=pinForm.elements.pin.value;pinForm.reset();ownerAction(pinForm,'set-pin',{pin})};
  notes.onsubmit=e=>{e.preventDefault();ownerAction(notes,'notes',Object.fromEntries(new FormData(notes)))};
  function gate(message=''){
    const here=++epoch;
    clearTimeout(timer);expires=0;
    pane.innerHTML=`<form class="panel gate" method="post">
      <div class="gate-mark"><svg aria-hidden="true"><use href="#lock"/></svg></div>
      <h2>Unlock Control</h2><p>Enter the four-digit PIN to open the remotes and download the Android companion.</p>
      <label>Control PIN<input type="password" required name="pin" maxlength="4" minlength="4" pattern="[0-9]{4}" inputmode="numeric" autocomplete="off" placeholder="••••"></label>
      <button class="btn primary">Unlock <svg><use href="#arrow"/></svg></button>
      <div role="status"></div><small>Access lasts 15 minutes. <a href="#admin">Owner settings</a></small></form>`;
    const form=pane.querySelector('form'),status=form.querySelector('[role=status]'),button=form.querySelector('button');
    status.textContent=message;
    form.onsubmit=async e=>{
      e.preventDefault();const pin=form.elements.pin.value;form.reset();button.disabled=true;status.textContent='Checking…';
      try{
        await call('unlock',{pin});
        if(epoch===here)await load(here,true);
      }catch(e){if(epoch===here){button.disabled=false;status.textContent=e.message;form.elements.pin.focus()}}
    };
  }
  const paths={tv:'<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v3m-5 0h10"/>',
    phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'};
  async function load(here,justUnlocked=false){
    let info;
    try{info=await call('panel')}catch(e){
      if(epoch===here)gate(e.status===401?(justUnlocked?'Your session is syncing. Refresh in a few seconds.':''):e.message);
      return;
    }
    if(epoch!==here)return;
    expires=info.expires;
    const lock=async()=>{
      if(epoch!==here)return;
      gate('Locked.');const id=epoch;
      try{await call('lock',{})}catch{if(id===epoch)gate('Connection lost. The server session will expire automatically.')}
    };
    timer=setTimeout(()=>{if(here===epoch)gate('Session expired.')},Math.max(0,expires-Date.now()));
    pane.innerHTML=`<div class="control-title"><h2>Control</h2><button class="quiet" id="lockControl"><svg><use href="#lock"/></svg>Lock</button></div>
      <p class="lead">Use the same Wi-Fi network for both devices. Only connect to a device you own or have permission to control.</p>
      <div id="remotes" class="grid"></div>
      <section class="download"><img width="50" height="50" alt="" src="anish-mark.svg"><div><h3>Android companion</h3><p>Install the latest APK on both phones for Phone Control, or just on the controlling phone for TV Control. Open Saved devices in the app to rename, reconnect to or forget a phone or TV.</p><div id="release"></div></div></section>
      <p class="control-note">The app asks for the Control PIN when opened. Phone sessions end when either person leaves the app. No screen recording or access to other apps’ files.</p>
      <a href="#admin">Owner settings &amp; private notes →</a>`;
    find('#lockControl').onclick=lock;
    for(const tool of info.tools){
      if(!Object.hasOwn(paths,tool.id))continue;
      const card=document.createElement('article');card.className='remote';
      card.innerHTML='<div class="remote-icon"><svg viewBox="0 0 24 24">'+paths[tool.id]+'</svg></div><small></small><h3></h3><p></p><a class="btn"></a>';
      card.querySelector('small').textContent=tool.subtitle;card.querySelector('h3').textContent=tool.title;
      card.querySelector('p').textContent=tool.text;
      const open=card.querySelector('a');open.href='anishlab://control/'+tool.id;open.textContent='Open '+tool.title+' ↗';
      if(tool.id==='phone'){
        card.querySelector('p').textContent='On the other phone, tap Receive on this phone. Enter its IP, port and six-digit app code here in Anish Control. Approve only if both screens match.';
        const help=document.createElement('details');
        help.innerHTML='<summary>Which code and port?</summary><p>Use the six-digit code from Anish Control. Android Wireless debugging can stay off. The four-digit PIN unlocks Control.</p><p>To reconnect, open Saved devices on both phones. Choose Receive on the other phone and Reconnect on yours. Enter the current port and approve on the other phone. Choose Change IP address if needed.</p><p>Only media, volume and notes are shared while both apps stay open.</p>';
        card.insertBefore(help,open);
        open.textContent='Open Phone Control in app ↗';
      }
      open.onclick=()=>{find('.control-note').textContent='If the app didn’t open, install the Android companion below and try again.'};
      find('#remotes').append(card);
    }
    const release=find('#release');
    if(!info.build)release.textContent='The Android build is not available yet.';
    else{
      release.innerHTML='<a class="btn primary" download="Anish-Control.apk" href="/api?control=apk">Download APK</a><details><summary>Verify download</summary><p></p></details>';
      release.querySelector('p').textContent='SHA-256 · '+info.build.sha256+'\nSigning certificate · '+info.build.cert;
    }
  }
  function route(active){
    const here=++epoch;clearTimeout(timer);pane.replaceChildren();expires=0;
    if(active){pane.textContent='Checking access…';load(here)}
  }
  window.addEventListener('pagehide',()=>{route(false);clearOwner()});
  window.addEventListener('pageshow',e=>{if(e.persisted&&!pane.hidden)route(true)});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!pane.hidden&&expires)route(true)});
  return {route,clearOwner};
})();
