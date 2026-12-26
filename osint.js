/*
MIT License
Copyright (c) 2026 Anish CyberLab

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

This license applies to this file only. Linked projects have their own licenses.
*/
const CyberResearch=(()=>{
  const source='https://github.com/anishcyber887/anishweb/blob/main/osint.js';
  const labs=[
    ['browserprint','shield','Browserprint','See what your browser reveals to websites and export a local JSON report.','/browserprint'],
    ['photo','photo','Photo metadata','Check camera details, dates and editing software in a JPEG.'],
    ['frames','video','Video frames','Review a video and save still images with timestamps.'],
    ['compare','compare','Text comparison','See what changed between two versions of a story or statement.']
  ];
  const resources=[
    ['MediaInfo','Media','video','Web app','Inspect video and audio tracks, codecs, duration, frame rate and container tags.','https://mediaarea.net/MediaInfoOnline','MediaArea/MediaInfo'],
    ['ExifTool','Media','photo','Command line','Read detailed metadata from photos, PDFs and other files, including EXIF, IPTC and XMP.','https://exiftool.org/','exiftool/exiftool'],
    ['ArchiveWeb.page','Archives','archive','Extension or desktop','Save a public page while you browse it, including interactive content that a screenshot can miss.','https://archiveweb.page/','webrecorder/archiveweb.page'],
    ['ReplayWeb.page','Archives','archive','Web app','Open saved web archives and review the captured version of a page.','https://replayweb.page/','webrecorder/replayweb.page'],
    ['OpenRefine','Data','compare','Desktop','Clean public datasets, group spelling variants and compare inconsistent entries.','https://openrefine.org/','OpenRefine/OpenRefine'],
    ['QGIS','Maps','map-icon','Desktop','Compare public maps, aerial imagery and geographic datasets in layers.','https://qgis.org/','qgis/QGIS']
  ];
  const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const external=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+icon('out')+'</a>';
  let cleanUp=()=>{};
  function directory(el){
    if(el.childElementCount)return;
    el.innerHTML=`<div class="research-title"><div><h2>Open-source intelligence</h2>
      <p>Check browser privacy, inspect media and compare text. All four tools run on your device.</p></div>
      ${external(source,'View source')}</div>
      <div class="research-cards">${labs.map(([id,symbol,name,desc,url])=>'<a class="card" href="'+(url||'#tools/osint/'+id)+'"><div class="top">'+icon(symbol)+icon('out')+'</div><h3>'+name+'</h3><p>'+desc+'</p></a>').join('')}</div>
      <div class="catalog-heading"><div><h2>Open-source projects</h2><p>Explore six more tools on their official sites.</p></div>
      <label>${icon('lens')}<input type="search" aria-label="Search open-source projects" placeholder="Search projects" autocomplete="off"></label></div>
      <div class="filters" role="group" aria-label="Filter projects">${['All','Media','Archives','Data','Maps'].map(t=>'<button type="button" aria-pressed="'+(t==='All')+'">'+t+'</button>').join('')}</div>
      <p class="sr-only" role="status"></p><p id="noResults" hidden>No matches. Try another search or choose All.</p>
      <div class="catalog">${resources.map(([name,category,symbol,platform,desc,url,repo])=>`<article>
      <div class="resource-label">${icon(symbol)}${category} · ${platform}</div><h3>${name}</h3><p>${desc}</p>
      <div class="resource-actions">${external(url,platform==='Web app'?'Open tool':'Official site')}${external('https://github.com/'+repo,'Source code')}</div></article>`).join('')}</div>`;
    const search=el.querySelector('input'),projects=el.querySelectorAll('article'),filters=el.querySelectorAll('.filters button');
    let category='All';
    function filter(){
      const query=search.value.toLowerCase().trim();
      let count=0;
      projects.forEach((node,i)=>{
        const row=resources[i];
        node.hidden=(category!=='All'&&row[1]!==category)||!row.slice(0,5).join(' ').toLowerCase().includes(query);
        if(!node.hidden)count++;
      });
      el.querySelector('#noResults').hidden=!!count;
      el.querySelector('[role=status]').textContent=count+' matching projects';
    }
    search.oninput=filter;
    filters.forEach(button=>button.onclick=()=>{
      category=button.textContent;
      filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));filter();
    });
  }

  // Read selected fields only. Bounds and traversal depth stay within APP1.
  function jpegInfo(buffer){
    const raw=new DataView(buffer);
    const info={};
    if(raw.byteLength<4||raw.getUint16(0)!==0xffd8)throw Error('Select a JPEG image.');
    let p=2;
    while(p+4<=raw.byteLength){
      if(raw.getUint8(p++)!==255)break;
      while(p<raw.byteLength&&raw.getUint8(p)===255)p++;
      if(p+3>raw.byteLength)break;
      const marker=raw.getUint8(p++);
      if(marker===0xda||marker===0xd9)break;
      const len=raw.getUint16(p);
      if(len<2||p+len>raw.byteLength)break;
      if(marker===0xe1&&len>=16&&raw.getUint32(p+2)===0x45786966&&raw.getUint16(p+6)===0){
        const v=new DataView(buffer,p+8,len-8);
        const little=v.getUint16(0)===0x4949;
        if(!little&&v.getUint16(0)!==0x4d4d){p+=len;continue}
        const u16=n=>v.getUint16(n,little),u32=n=>v.getUint32(n,little);
        function directoryAt(start,depth){
          if(start<8||start+2>v.byteLength)return;
          const n=Math.min(u16(start),512);
          for(let i=0;i<n;i++){
            const entry=start+2+12*i;
            if(entry+12>v.byteLength)break;
            const key=u16(entry),type=u16(entry+2),count=u32(entry+4),offset=u32(entry+8);
            if(key===0x8769&&depth===0&&type===4&&count===1)directoryAt(offset,1);
            if(key===0x8825)info['GPS metadata']='GPS tag present. Coordinates hidden.';
            const field=({271:'Camera maker',272:'Camera model',305:'Software',306:'Modified',36867:'Captured',36881:'Time zone offset',42036:'Lens'})[key];
            if(field&&type===2&&count>0&&count<=512){
              const pos=count<=4?entry+8:offset;
              if(pos+count>v.byteLength)continue;
              const text=new TextDecoder().decode(new Uint8Array(buffer,v.byteOffset+pos,count)).replace(/[\x00-\x1f\x7f]/g,'').trim();
              if(text)info[field]=text;
            }
          }
        }
        if(u16(2)===42)directoryAt(u32(4),0);
      }
      p+=len;
    }
    return info;
  }

  function diffText(before,after){
    const tokens=s=>s.match(/[\p{L}\p{M}\p{N}]+|\s+|[^\s]/gu)||[];
    const a=tokens(before),b=tokens(after);
    if(a.length>4000||b.length>4000||a.length*b.length>6000000)throw Error('Compare shorter passages, up to about 1,000 words each.');
    const rows=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
    for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--){
      rows[i][j]=a[i]===b[j]?1+rows[i+1][j+1]:Math.max(rows[i+1][j],rows[i][j+1]);
    }
    const changes=[];
    let i=0,j=0;
    function add(type,text){
      const last=changes.at(-1);
      if(last?.type===type)last.text+=text;else changes.push({type,text});
    }
    while(i<a.length||j<b.length){
      if(i<a.length&&j<b.length&&a[i]===b[j]){add('span',a[i++]);j++}
      else if(j>=b.length||(i<a.length&&rows[i+1][j]>=rows[i][j+1]))add('del',a[i++]);
      else add('ins',b[j++]);
    }
    return changes;
  }

  function open(id,box){
    const lab=labs.find(t=>t[0]===id);
    if(!lab){box.textContent='Tool unavailable.';return}
    if(lab[4]){location.replace(lab[4]);return}
    const forms={
      photo:`<label>JPEG image (up to 20 MB)<input type="file" accept="image/jpeg,.jpg,.jpeg" required></label>
        <button class="btn primary">Inspect photo</button>`,
      frames:`<label>Video from this device<input type="file" accept="video/*" required></label>
        <video controls muted playsinline preload="metadata" hidden></video>
        <div class="actions"><button class="btn primary" disabled>Save current frame</button><button type="button" class="btn" id="clearFrames">Clear frames</button></div>`,
      compare:`<div class="split-text"><label>Earlier text<textarea required maxlength="15000" placeholder="Paste the original passage"></textarea></label>
        <label>Later text<textarea required maxlength="15000" placeholder="Paste the updated passage"></textarea></label></div>
        <div class="actions"><button class="btn primary">Compare text</button><button class="btn" type="button" id="example">Try an example</button></div>`
    };
    document.title=lab[2]+' | Anish CyberLab';
    box.innerHTML=`<h1>${lab[2]}</h1><p class="lead">${lab[3]} Your input stays in this browser.</p>
      <form class="panel research-panel">${forms[id]}<p role="status"></p><div class="results"></div></form>
      <div class="lab-source">${external(source,'View source on GitHub')}</div>`;
    const form=box.querySelector('form'),result=form.querySelector('.results'),status=form.querySelector('[role=status]');
    const input=form.querySelector('input'),button=form.querySelector('.primary'),video=form.querySelector('video');
    const linkPool=new Set();
    function blobURL(file){
      const url=URL.createObjectURL(file);linkPool.add(url);return url;
    }
    function release(url){URL.revokeObjectURL(url);linkPool.delete(url)}
    const message=text=>status.textContent=text;
    let version=0;
    function clear(){
      version++;result.replaceChildren();message('');
      for(const url of linkPool)release(url);
    }
    cleanUp=()=>{
      clear();
      if(video){video.onerror=null;video.pause();video.removeAttribute('src');video.load()}
    };
    if(id==='compare'){
      const [a,b]=form.querySelectorAll('textarea');
      a.oninput=b.oninput=clear;
      function compare(){
        clear();
        try{
          const changes=diffText(a.value,b.value);
          if(!changes.some(part=>part.type!=='span')){message('The two passages are identical.');return}
          const changed=document.createElement('div');changed.className='difference';
          for(const {type,text} of changes){
            const node=document.createElement(type);node.textContent=text;changed.append(node);
          }
          message('Red strikethrough shows removals. Green shows additions.');
          result.append(changed);
        }catch(err){message(err.message)}
      }
      form.querySelector('#example').onclick=()=>{
        if(a.value||b.value){if(!confirm('Replace both passages with the example?'))return}
        a.value='The library reopened on Monday with 18 new computers.';
        b.value='The library reopened on Friday with 25 new computers.';
        compare();
      };
      form.onsubmit=e=>{e.preventDefault();compare()};
    }else if(id==='photo'){
      input.onchange=()=>{clear();button.disabled=false};
      form.onsubmit=async e=>{
        e.preventDefault();clear();
        const n=version,file=input.files[0];
        if(!file)return;
        if(file.size>20*1024*1024){message('Please select a JPEG up to 20 MB.');return}
        message('Reading image…');button.disabled=true;
        try{
          const buffer=await file.arrayBuffer();
          if(n!==version)return;
          const metadata=jpegInfo(buffer);
          const image=new Image();image.alt='Selected JPEG preview';image.src=blobURL(file);
          await image.decode();
          if(n!==version)return;
          const sum=await crypto.subtle.digest('SHA-256',buffer);
          if(n!==version)return;
          const hex=Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
          const report={'Image size':image.naturalWidth+' × '+image.naturalHeight+' px','File size':file.size.toLocaleString()+' bytes',...metadata,'SHA-256':hex};
          const details=document.createElement('dl');
          for(const [key,value] of Object.entries(report)){
            const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
            dt.textContent=key;dd.textContent=value;if(key==='SHA-256')dd.className='digest';
            row.append(dt,dd);details.append(row);
          }
          message(Object.keys(metadata).length?'Selected EXIF fields found.':'No supported EXIF fields found. Sharing apps often remove metadata.');
          result.innerHTML='<h2>Image report</h2><div class="meta-results"></div><p class="fine">Metadata can be missing or edited. Treat dates as clues and check them against independent sources.</p>';
          result.querySelector('.meta-results').append(image,details);
        }catch(err){if(n===version)message('Unable to read this image. Choose a valid JPEG file.')}
        finally{if(n===version)button.disabled=false}
      };
    }else{
      let fileURL='',captureVersion=0;
      function resetFrames(){
        captureVersion++;
        for(const url of linkPool)if(url!==fileURL)release(url);
        result.replaceChildren();message('');
        button.disabled=video.readyState<2||!video.videoWidth;
      }
      form.querySelector('#clearFrames').onclick=resetFrames;
      input.onchange=()=>{
        video.pause();clear();button.disabled=true;video.hidden=true;
        const file=input.files[0];
        if(!file){video.removeAttribute('src');video.load();return}
        video.src=fileURL=blobURL(file);video.hidden=false;message('Reading video…');
      };
      video.onloadeddata=()=>{
        if(!video.videoWidth){message('No video track found.');return}
        button.disabled=false;message('Pause or scrub to a moment, then save the frame. Select a thumbnail to download a PNG.');
      };
      video.onerror=()=>{button.disabled=true;message('Cannot play this file. Try an MP4 or WebM video supported by this browser.')};
      form.onsubmit=e=>{
        e.preventDefault();
        if(video.readyState<2||video.seeking||!video.videoWidth){message('Wait for the video frame to load.');return}
        if(result.querySelectorAll('a').length>=12){message('Download your frames, then clear them to start a new set.');return}
        video.pause();
        const n=version,k=captureVersion,t=video.currentTime.toFixed(3);
        const canvas=document.createElement('canvas');
        const ratio=Math.min(1,2560/Math.max(video.videoWidth,video.videoHeight));
        canvas.width=Math.max(1,Math.round(video.videoWidth*ratio));canvas.height=Math.max(1,Math.round(video.videoHeight*ratio));
        try{
          canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
          button.disabled=true;
          canvas.toBlob(blob=>{
            if(n!==version||k!==captureVersion)return;
            button.disabled=false;
            if(!blob){message('Could not save this frame.');return}
            if(!result.firstChild)result.innerHTML='<h2>Saved frames</h2><div class="frames"></div>';
            const link=document.createElement('a'),image=new Image();
            link.href=blobURL(blob);link.download='frame-'+t+'s.png';
            image.src=link.href;image.alt='Video frame at '+t+' seconds';
            link.append(image,'↓ '+t+'s');result.querySelector('.frames').prepend(link);
            message('Select a frame to download it. Frames are cleared when you leave this tool.'+(ratio<1?' Images are scaled to 2,560 px on the longest side.':''));
          },'image/png');
        }catch{button.disabled=false;message('This frame could not be saved.')}
      };
    }
  }
  function close(){cleanUp();cleanUp=()=>{}}
  return {directory,open,close};
})();

