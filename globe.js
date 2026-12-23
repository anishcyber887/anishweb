// Orthographic dot globe. Simplified coastlines in longitude / latitude.
(()=>{
const canvas=document.querySelector('#world'), ctx=canvas.getContext('2d'), toggle=document.querySelector('#motion');
if(!ctx)return;
const map=document.createElement('canvas');map.width=720;map.height=360;
const pen=map.getContext('2d');
const coasts=[
'-17 14 -16 24 -9 30 -6 36 10 37 10 33 20 32 24 31 33 31 36 22 43 12 51 12 48 4 42 -2 40 -12 35 -19 36 -24 28 -33 19 -35 12 -18 13 -10 9 -2 9 4 2 6 -6 4 -15 9',
'-10 36 -9 44 -1 44 -5 49 3 51 8 55 13 55 19 59 25 59 29 65 23 65 18 60 11 58 5 59 6 63 15 69 26 71 40 67 41 63 53 68 67 69 68 73 75 68 83 73 101 77 113 74 120 72 133 72 143 73 154 70 166 68 180 68 180 63 166 60 159 51 156 51 159 60 142 58 140 53 135 47 129 43 130 36 126 35 124 40 120 39 122 32 117 24 109 21 107 17 109 12 105 9 101 14 103 3 100 6 97 16 93 20 88 21 81 16 77 8 73 16 68 23 60 25 56 27 49 30 51 25 56 24 57 19 45 13 42 14 36 26 33 30 36 36 27 36 26 40 33 43 39 41 40 44 34 47 31 46 27 42 23 40 24 36 20 39 14 45 12 44 17 40 16 38 12 42 7 44 2 42 -2 37',
'-6 50 1 51 0 55 -2 58 -6 59 -5 55','-10 51 -6 52 -6 55 -10 54','43 -13 50 -12 49 -21 44 -26 43 -20',
'95 5 106 -6 103 -6 97 0','106 -6 115 -8 113 -9 106 -8','109 1 117 7 119 1 115 -4 110 -3','120 6 124 10 122 18 120 15','130 31 141 42 144 44 143 38 136 34',
'113 -22 115 -16 122 -14 130 -11 137 -16 143 -10 146 -19 153 -27 149 -37 142 -39 134 -33 129 -31 115 -35',
'134 -2 145 -4 151 -10 142 -8 136 -5','166 -46 178 -37 175 -42 169 -47',
'-169 66 -160 71 -142 70 -134 69 -120 72 -110 69 -95 71 -82 66 -94 58 -84 54 -77 61 -64 58 -55 51 -66 46 -73 41 -81 32 -81 25 -88 30 -97 27 -97 20 -90 18 -86 21 -87 15 -82 9 -77 8 -84 8 -94 16 -104 20 -111 30 -120 35 -125 47 -132 55 -148 61 -160 57',
'-82 9 -72 12 -61 10 -51 4 -49 0 -35 -5 -39 -17 -45 -23 -51 -27 -57 -38 -64 -44 -67 -55 -74 -51 -72 -39 -70 -21 -78 -10 -81 -4 -77 3',
'-73 78 -53 83 -23 81 -18 73 -42 60 -52 64 -57 73','-24 64 -20 67 -14 66 -13 64'];
for(const shape of coasts){
  const p=shape.split(' ').map(Number);pen.beginPath();
  for(let j=0;j<p.length;j+=2)pen.lineTo(360+2*p[j],180-2*p[j+1]);
  pen.closePath();pen.fill();
}
const pixels=pen.getImageData(0,0,720,360).data;
const pi=Math.PI,rad=pi/180,R=322,tilt=.33,s=Math.sin(tilt),c=Math.cos(tilt);
const dots=[];
for(let lat=-84;lat<=84;lat+=1.25){
  const n=Math.round(288*Math.cos(lat*rad));
  for(let j=0;j<n;j++){
    const lon=j*360/n-180;
    if(pixels[4*(Math.floor(180-2*lat)*720+Math.floor(360+lon*2))+3]>100)
      dots.push([Math.sin(lon*rad)*Math.cos(lat*rad),Math.sin(lat*rad),Math.cos(lon*rad)*Math.cos(lat*rad)]);
  }
}
const cities=[[-.12,51.5],[31,30],[77,28],[103,1],[139,36],[18,-34],[-74,41],[-46,-23],[151,-34],[55,25],[13,52],[37,56],[3,6]];
const routes=[[0,2],[1,3],[2,4],[0,6],[3,8],[2,5],[5,12],[9,10],[7,12],[11,4],[12,9],[0,12],[6,7],[3,2],[11,9]];
const disc=(x,y,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*pi);ctx.fill()};
function glow(x,y,r,color){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#00bcff00');disc(x,y,r,g);
}
function ring(rx,ry,a,color,width=1,dash=[]){
  ctx.beginPath();ctx.ellipse(0,0,rx,ry,a,0,2*pi);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
let angle=42*rad,t=0;
function draw(){
  ctx.setTransform(1,0,0,1,500,500);ctx.clearRect(-500,-500,1000,1000);
  const sn=Math.sin(angle),cs=Math.cos(angle);
  for(let k=0;k<190;k++){
    const d=340+146*Math.sin(k*231)**2;disc(Math.sin(k*7.3)*d,Math.cos(k*7.3)*d,k%9===0?2.4:1.1,'#75cbff80');
  }
  ring(405,405,0,'#2b79b33a',1.3,[3,10]);
  ring(366,366,0,'#4d9ddb33');
  ring(382,382,0,'#38c9ff6b',5,[1,22]);
  ring(458,148,-.36,'#448fff89',1.5);
  ring(429,189,.78,'#1dccff60',1.3);
  ctx.shadowBlur=52;ctx.shadowColor='#0088ffb0';disc(0,0,R,'#063163');ctx.shadowBlur=0;
  const ocean=ctx.createRadialGradient(-105,-114,20,0,0,R);
  ['#0a3355','#07234a','#041630','#031020','#0b3664','#1ca6df'].forEach((v,i)=>ocean.addColorStop([0,.4,.72,.9,.987,1][i],v));
  disc(0,0,R,ocean);
  function project(lon,lat){
    const x=Math.sin(lon-angle)*Math.cos(lat),y=Math.sin(lat),z=Math.cos(lon-angle)*Math.cos(lat);
    return [x*R,(s*z-c*y)*R,c*z+s*y];
  }
  ctx.strokeStyle='#4ab1f333';ctx.lineWidth=1.1;
  for(let k=0;k<36;k++){
    ctx.beginPath();let down=false;
    for(let j=0;j<=180;j+=2){
      const [x,y,z]=k<24?project(k*15*rad,(j-90)*rad):project(j*2*rad,(k-30)*15*rad);
      if(z>0){if(down)ctx.lineTo(x,y);else ctx.moveTo(x,y)}down=z>0;
    }
    ctx.stroke();
  }
  const ink=ctx.createLinearGradient(-250,-245,210,285);
  ink.addColorStop(0,'#a6faff');ink.addColorStop(.4,'#14dafa');ink.addColorStop(.78,'#218afc');ink.addColorStop(1,'#3b62ff');
  ctx.fillStyle=ink;
  for(const [X,Y,Z] of dots){
    const z=Z*cs+X*sn,depth=c*z+s*Y;
    if(depth<=0)continue;
    const x=(X*cs-Z*sn)*R,y=(s*z-c*Y)*R,r=1.2+depth*1.2;
    ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const pts=cities.map(([lon,lat])=>project(lon*rad,lat*rad));
  routes.forEach(([a,b],i)=>{
    const [x,y,z]=pts[a],[u,v,w]=pts[b];
    if(z<0||w<0)return;
    const h=Math.hypot(x-u,y-v)*.36,m=(x+u)*.56,n=(y+v)*.56-h;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(m,n,u,v);ctx.strokeStyle=i%2?'#41e2ffba':'#89c8ffdc';ctx.lineWidth=1.8;ctx.stroke();
    const p=(t*.22+i*.36)%1,q=1-p;
    disc(x*q*q+2*m*p*q+u*p*p,y*q*q+2*n*p*q+v*p*p,3.4,'#dcffff');
  });
  pts.forEach(([x,y,z],i)=>{
    if(z<=0)return;
    glow(x,y,26,'#00faff');disc(x,y,7,'#063956');disc(x,y,4.4,'white');
    ctx.beginPath();ctx.arc(x,y,12+3*Math.sin(2*t+i),0,2*pi);ctx.strokeStyle='#83f8ffbb';ctx.stroke();
  });
  ctx.beginPath();ctx.ellipse(0,0,458,148,-.36,0,pi);ctx.strokeStyle='#48d6ffaf';ctx.lineWidth=2;ctx.stroke();
  const p=t*.24+.6,x=458*Math.cos(p),y=148*Math.sin(p);
  if(y>0||Math.hypot(x,y)>R){ctx.rotate(-.36);glow(x,y,26,'#00e1ff');disc(x,y,5,'white')}
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let paused=reduced.matches,visible=false,frame=0,last=0,drag=null;
function loop(now){
  if(now-last>=33){
    const dt=Math.min((now-last)/1000,.06);last=now;t+=dt;if(drag===null)angle+=dt*.048;draw();
  }
  frame=requestAnimationFrame(loop);
}
function update(){
  cancelAnimationFrame(frame);draw();
  toggle.title=paused?'Play globe':'Pause globe';toggle.setAttribute('aria-label',toggle.title);
  toggle.querySelector('use').setAttribute('href',paused?'#play':'#pause');
  if(visible&&!paused&&!document.hidden)frame=requestAnimationFrame(loop);
}
toggle.onclick=()=>{paused=!paused;update()};
canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(drag!==null){angle-=(e.clientX-drag)*.008;drag=e.clientX;draw()}};
canvas.onlostpointercapture=()=>drag=null;
reduced.onchange=()=>{paused=reduced.matches;update()};
document.addEventListener('visibilitychange',update);
new IntersectionObserver(([e])=>{visible=e.isIntersecting;update()}).observe(canvas);
update();
})();
