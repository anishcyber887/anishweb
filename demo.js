'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const icon = id => '<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const button = (label,op='next',red=false) =>
    '<button type="button" class="phone-action'+(red?' decline':'')+'" data-op="'+op+'">'+label+'</button>';
  const card = content => '<div class="phone-card">'+content+'</div>';
  const pill = label => '<div class="pill">'+label+'</div>';
  const line = (type,label) => '<div class="mini-row">'+icon(type)+label+'</div>';
  const seal = type => '<div class="seal">'+icon(type)+'</div>';
  const details = '<span class="cap">Wi-Fi address</span><div class="sample">192.168.1.24</div><span class="cap">Session code</span><div class="sample">7AC2 9D14 6E50</div>';
  const volume = (size,editable=true) => '<div class="'+size+'">'+
    (editable?'<button data-op="minus" aria-label="Lower demo volume">−</button>':'')+
    '<span class="level">'+icon('sound')+'<span data-volume></span></span>'+
    (editable?'<button data-op="plus" aria-label="Raise demo volume">+</button>':'')+'</div>';
  const picture = '<div class="landscape"><svg viewBox="0 0 240 210" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Sample mountain landscape">'+
    '<rect width="240" height="210" fill="#a5d9f4"/><path fill="#ffdcb1" d="M0 72Q106 38 240 73V164H0Z"/>'+
    '<circle cx="157" cy="76" r="34" fill="#fff5d1"/><path fill="#919dd0" d="M0 114 61 59 115 114 180 91 210 66 240 98V156H0Z"/>'+
    '<path fill="#4b619f" d="M0 70 64 116 90 99 170 144 240 98V168H0Z"/><path fill="#243e70" d="M0 157 112 115 149 134 240 88V158Z"/>'+
    '<path fill="#80c9da" d="M0 148H240V210H0Z"/><path fill="#ffe7b1" d="M143 152h34l-20 3 40 4-62 2 43 4-26 2 32 9h-49l20-6-43-5 35-5-21-2Z"/>'+
    '<path fill="#142f4d" d="M0 153 21 158 16 152 22 152 15 138 21 139 16 131 21 131 25 120 35 137 30 137 39 152 33 152 45 166 110 180 66 184 41 210H0ZM240 137 215 149 223 149 209 160 212 160 191 172 240 167Z"/></svg></div>';
  const steps = [
    ['Pair the phones','Both phones use the same Wi-Fi. Controller already has the sample address and one-time code from Companion.','Connect'],
    ['Check the numbers','Compare the six digits on both phones. Accept on Companion only if they match. You can also decline to end the demo.','Accept on Companion'],
    ['Choose what to share','Companion decides whether to share its screen. In this example, notifications are enabled so the Stop button stays available.','Share screen'],
    ['Approve the preview','Android asks for permission each time. Try sharing a sample gallery. This page never captures your real screen.','Share sample gallery'],
    ['Try the volume buttons','Use + or − to change the volume. Watch both phones update.','Stop sharing'],
    ['Session ended','Both phones are disconnected. In the apps, locking either phone or reaching the 15-minute limit also ends the session.','Try again']
  ];
  let current=0, sound=50, playing=false, timer, pulse, ending='stop';
  const extra=$('extra');
  $('dots').innerHTML=steps.map(([s],i)=>'<button aria-label="Step '+(i+1)+', '+s+'" data-index="'+i+'"></button>').join('');
  function levels(){
    document.querySelectorAll('[data-volume]').forEach(el=>el.textContent=sound+'%');
    document.querySelectorAll('[data-op="minus"]').forEach(el=>el.disabled=sound===0);
    document.querySelectorAll('[data-op="plus"]').forEach(el=>el.disabled=sound===100);
  }
  function play(on){
    playing=on;
    clearTimeout(timer);clearTimeout(pulse);
    $('auto').innerHTML=on?icon('pause')+'Pause demo':icon('play')+'Play demo';
    if(on){
      if(current===4)pulse=setTimeout(()=>{sound=80;levels()},1800);
      timer=setTimeout(()=>show(current+1),current===4?6500:5200);
    }
  }
  function show(index){
    current=index;
    if(!index){sound=50;ending='stop'}
    if(index!==5)ending='stop';
    const [heading,text,next]=steps[index];
    $('step').textContent='STEP 0'+(index+1)+' / 06';
    [...$('dots').children].forEach((el,i)=>{
      el.classList.toggle('done',i<index);
      if(i===index)el.setAttribute('aria-current','step');
      else el.removeAttribute('aria-current');
    });
    $('scene').dataset.phase=index===5?'ended':index>=2?'linked':'pairing';
    document.querySelector('.bridge div').innerHTML=icon(index===5?'lock':index===4?'screen':index>=2?'tick':'wifi');
    $('heading').textContent=heading;
    $('explain').textContent=text;
    $('advance').innerHTML=next+icon(index===5?'reset':'arr');
    $('prev').disabled=index===0;
    extra.replaceChildren();
    let a,b;
    const waiting='<h3>Remote session</h3>'+card('<div class="middle">'+seal('screen')+'<strong>Waiting for sharing</strong><p>Companion chooses what to show.</p></div>')+line('tick','Connected');
    switch(index){
      case 0:
        a='<h3>Connect to a phone</h3>'+card(details+button('Connect'))+line('wifi','Same Wi-Fi');
        b='<h3>Share this phone</h3>'+card(details+'<p>Enter these details on Controller.</p>')+line('lock','One-time code');
        break;
      case 1:
        a=b='<h3>Compare screens</h3>'+card('<span class="cap">Matching number</span><div class="digits">381 624</div><p>Check both phones before continuing.</p>');
        a+=pill('Waiting for approval');
        b+=button('Numbers match · Accept')+button('Decline','decline',true);
        extra.innerHTML='<button data-op="decline">Decline pairing</button>';
        break;
      case 2:
        a=waiting;
        b='<h3>Your session</h3>'+card('<strong>Permissions</strong>'+line('tick','Notifications on')+line('tick','Volume allowed')+'<p>Choose what Controller can see.</p>'+button('Share screen'))+button('Disconnect','stop',true);
        break;
      case 3:
        a=waiting;
        b='<h3>Screen sharing</h3>'+card('<strong>Share one app?</strong><p>Only the sample gallery will be visible.</p>'+pill('Gallery')+button('Start sharing')+button('Cancel','cancel',true));
        extra.innerHTML='<button data-op="cancel">Cancel sharing</button>';
        break;
      case 4:
        a='<h3>Live preview</h3>'+picture+volume('volume')+button('Disconnect','stop',true);
        b='<h3>Gallery</h3>'+picture+line('screen','Sharing screen')+volume('volume',false)+button('Stop sharing','stop',true);
        extra.innerHTML=volume('quick')+'<button data-op="lock">Lock a demo phone</button>';
        break;
      case 5:
        if(ending==='decline'){
          $('heading').textContent='Pairing declined';
          $('explain').textContent='No connection was made. Restart to compare the numbers and try the approval step again.';
        }else if(ending==='lock'){
          $('heading').textContent='Phone locked';
          $('explain').textContent='Locking a phone ended the session and cleared the preview. Pair again to start a new session.';
        }
        a=b='<div class="middle">'+seal('lock')+'<h3>Disconnected</h3><p>'+ (ending==='decline'?'Request declined.':'Screen sharing is off.')+'</p></div>'+button('Start again','reset');
    }
    $('left').innerHTML=a;$('right').innerHTML=b;
    levels();play(index<5&&playing);
  }
  $('tour').addEventListener('click',e=>{
    const target=e.target.closest('button');if(!target)return;
    if(target.id==='auto'){
      if(current===5)show(0);play(!playing);return;
    }
    play(false);
    if(target.hasAttribute('data-index')){show(Number(target.dataset.index));return}
    const op=target.dataset.op||target.id;
    if(op==='plus'||op==='minus'){sound=Math.min(100,Math.max(0,sound+(op==='plus'?10:-10)));levels();return}
    if(['stop','decline','lock'].includes(op)){ending=op;show(5)}
    else if(op==='prev')show(current===5&&ending==='decline'?1:Math.max(0,current-1));
    else if(op==='restart'||op==='reset')show(0);
    else if(op==='cancel')show(2);
    else show((current+1)%steps.length);
    if(!target.isConnected&&e.detail===0)$('advance').focus({preventScroll:true});
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false)});
  show(0);
})();
