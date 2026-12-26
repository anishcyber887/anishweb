'use strict';
const el=id=>document.getElementById(id);
for(let i=0;i<11;i++){
 const r=9+i*9, p=document.createElementNS('http://www.w3.org/2000/svg','path');
 p.setAttribute('d','M '+(200-r)+' '+(245-i*6)+' Q '+(205-r)+' 180 '+(200-r)+' 146 A '+r+' '+(r*1.13)+' 0 1 1 '+(200+r)+' 146 Q '+(204+r)+' 204 '+(185+r)+' '+(278-i*i*.84));
 p.setAttribute('stroke-dasharray',(60+i*13)+' 9 '+(130+i*4)+' 11');el('print').append(p);
}
const n=navigator,s=screen,media=q=>matchMedia('('+q+')').matches;
const options=(key,values)=>values.find(v=>media(key+': '+v));
const size=(x,y)=>x+' × '+y+' px';
const groups=[
['Browser','M3 5h18v14H3zM3 9h18M7 7h.1M10 7h.1',{
'Platform':()=>n.userAgentData?.platform||n.platform,
'Browser family':()=>{const a=n.userAgent;for(const [key,name] of [['Edg','Edge'],['OPR','Opera'],['Firefox','Firefox'],['FxiOS','Firefox'],['CriOS','Chrome'],['Chrome','Chromium-based'],['Version','Safari']]){let m=a.match(new RegExp(key+'/(\\d+)'));if(m)return name+' '+m[1]}},
'Primary language':()=>n.language,'Languages':()=>n.languages.join(', '),'PDF viewer':()=>n.pdfViewerEnabled}],
['Display','M2 4h20v13H2zM12 17v4m-5 0h10',{
'Screen size':()=>size(s.width,s.height),'Available area':()=>size(s.availWidth,s.availHeight),'Window viewport':()=>size(innerWidth,innerHeight),'Pixel ratio':()=>devicePixelRatio+'×','Color depth':()=>s.colorDepth+' bits'}],
['Device','M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',{
'Logical processors':()=>n.hardwareConcurrency,'Approx. memory':()=>n.deviceMemory&&n.deviceMemory+' GB','Touch points':()=>n.maxTouchPoints,'Primary pointer':()=>options('pointer',['fine','coarse','none']),'Hover support':()=>media('hover: hover')}],
['Privacy & security','M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6',{
'Secure context':()=>isSecureContext,'Cookies enabled':()=>n.cookieEnabled,'Global Privacy Control':()=>n.globalPrivacyControl,'Do Not Track':()=>({'1':'Requested','0':'Off'})[n.doNotTrack]||'No signal','Cross-origin isolated':()=>crossOriginIsolated}],
['Locale & time','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',{
'Time zone':()=>Intl.DateTimeFormat().resolvedOptions().timeZone,'UTC offset':()=>{let t=-new Date().getTimezoneOffset();return (t<0?'-':'+')+String(Math.floor(Math.abs(t)/60)).padStart(2,'0')+':'+String(Math.abs(t)%60).padStart(2,'0')},'Calendar':()=>Intl.DateTimeFormat().resolvedOptions().calendar,'Number format':()=>new Intl.NumberFormat().format(12345.67),'Date format':()=>new Intl.DateTimeFormat().format(new Date(2026,11,31))}],
['Preferences','M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8zM13 14h4v6h-4z',{
'Color scheme':()=>options('prefers-color-scheme',['dark','light']),'Motion':()=>options('prefers-reduced-motion',['reduce','no-preference']),'Contrast':()=>options('prefers-contrast',['more','less','custom','no-preference']),'Forced colors':()=>options('forced-colors',['active','none']),'Color gamut':()=>options('color-gamut',['rec2020','p3','srgb'])}]
];
let report;
function scan(){
 report={capturedAt:new Date().toISOString(),signals:{}};
 for(const [title,,tests] of groups){
 const rows=report.signals[title]={};
 for(const [key,test] of Object.entries(tests)){try{rows[key]=test()??null}catch{rows[key]=null}}
 }render()
}
function add(parent,tag,value){const a=document.createElement(tag);a.textContent=value??'';parent.append(a);return a}
function render(){
 const grid=el('grid'),q=el('filter').value.trim().toLowerCase();grid.replaceChildren();let total=0;
 for(const [title,path] of groups){
 const card=document.createElement('article'),heading=add(card,'h2');
 heading.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';heading.append(title);
 const list=add(card,'dl');
 for(const [key,raw] of Object.entries(report.signals[title])){
 const val=raw===null?'Unavailable':typeof raw==='boolean'?(raw?'Yes':'No'):String(raw).replace('no-preference','No preference');
 if(!(title+' '+key+' '+val).toLowerCase().includes(q))continue;
 const row=add(list,'div');add(row,'dt',key);add(row,'dd',val);total++;
 }if(list.childElementCount)grid.append(card)
 }
 el('count').textContent=total+' shown';if(!total)add(grid,'p','No matching signals. Try a different filter.')
}
el('filter').oninput=render;
el('refresh').onclick=()=>{scan();el('notice').textContent='Updated at '+new Date().toLocaleTimeString()};
el('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));a.download='browserprint.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);el('notice').textContent='Export requested for all signals. Review the file before sharing.'};
scan();
