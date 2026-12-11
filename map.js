'use strict';
function createCampusMap(campus,selectOrigin){
 const el=id=>document.getElementById(id);
 const canvas=el('map'),ctx=canvas.getContext('2d'),host=el('kakaoMap');
 const width=canvas.width,height=canvas.height;
 const lonMetres=88212,latMetres=111140;
 const base=campus.origins[0].point;
 const project=p=>[(p[0]-base[0])*lonMetres,(base[1]-p[1])*latMetres];
 const unproject=p=>[base[0]+p[0]/lonMetres,base[1]-p[1]/latMetres];
 const points=campus.points.map(project);
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 const extent=[Infinity,Infinity,-Infinity,-Infinity];
 function extend(box,p){box[0]=Math.min(box[0],p[0]);box[1]=Math.min(box[1],p[1]);box[2]=Math.max(box[2],p[0]);box[3]=Math.max(box[3],p[1]);}
 points.forEach(p=>extend(extent,p));
 // Cache road geometry in metres so dragging only redraws roads in view.
 const roads=[[],[]];
 for(const [major,ids] of campus.ways){
  if(!ids.length)continue;
  const path=new Path2D(),bounds=[Infinity,Infinity,-Infinity,-Infinity];
  ids.forEach((id,i)=>{const p=points[id];extend(bounds,p);if(i)path.lineTo(...p);else path.moveTo(...p);});
  roads[major].push({path,bounds});
 }
 const minScale=.045,maxScale=5;
 let scene,center=[0,0],scale=.30,frame=0,native=null,sdkReady=false,request=0,overlays=[];
 let isKakao=false,rememberedKey='';
 const web=/^https?:$/.test(location.protocol);
 const builtKey=document.querySelector('meta[name="kakao-map-key"]').content.trim();
 try{rememberedKey=sessionStorage.getItem('anam.kakao.jsKey')||'';}catch{}
 const asLatLng=p=>new kakao.maps.LatLng(p[1],p[0]);
 function notice(message){el('mapNotice').hidden=!message;el('mapNotice').textContent=message;}
 function autoFrame(){
  if(!scene.route.length){center=project(scene.origin.point);scale=.30;return;}
  const box=[Infinity,Infinity,-Infinity,-Infinity];scene.route.forEach(p=>extend(box,project(p)));
  center=[(box[0]+box[2])/2,(box[1]+box[3])/2];
  scale=clamp(Math.min(.72,(width-120)/(box[2]-box[0]+60),(height-100)/(box[3]-box[1]+60)),minScale,maxScale);
 }
 function controls(){
  const level=isKakao?native.getLevel():0;
  el('zoomIn').disabled=isKakao?level<=1:scale>=maxScale;
  el('zoomOut').disabled=isKakao?level>=12:scale<=minScale;
 }
 function draw(){
  if(!scene||isKakao)return;
  const left=center[0]-width/(2*scale),top=center[1]-height/(2*scale);
  const right=left+width/scale,bottom=top+height/scale;
  ctx.fillStyle='#e8eee4';ctx.fillRect(0,0,width,height);
  ctx.save();ctx.setTransform(scale,0,0,scale,-left*scale,-top*scale);ctx.lineCap='round';ctx.lineJoin='round';
  for(const [major,group] of roads.entries()){
   const visible=new Path2D();
   for(const {bounds:b,path} of group)if(b[2]>=left && b[0]<=right && b[3]>=top && b[1]<=bottom)visible.addPath(path);
   ctx.lineWidth=(major?6:2.3)/scale;ctx.strokeStyle=major?'#fffdf6':'#fafbf6';ctx.stroke(visible);
  }
  ctx.restore();
  function xy(p){const q=project(p);return [(q[0]-left)*scale,(q[1]-top)*scale];}
  function dot(p,r,col){const [x,y]=xy(p);if(x< -r||x>width+r||y< -r||y>height+r)return;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=col;ctx.fill();}
  const labelBoxes=[];
  function label(p,name,col,priority=false,above=false){
   const [x,y]=xy(p);
   if(x<0||x>width||y<0||y>height)return;
   ctx.font=(priority?'bold 16':'14')+'px sans-serif';const w=ctx.measureText(name).width;
   const a=clamp(x+9,4,width-w-9),b=clamp(y+(above?-10:18),19,height-5);
   const box=[a-2,b-15,a+w+4,b+4];
   if(!priority&&labelBoxes.some(z=>box[0]<z[2]&&box[2]>z[0]&&box[1]<z[3]&&box[3]>z[1]))return;
   labelBoxes.push(box);ctx.fillStyle='#fffdf3ec';ctx.fillRect(box[0],box[1],w+6,19);ctx.fillStyle=col;ctx.fillText(name,a,b);
  }
  if(!scene.pinMode){
   for(const d of scene.near)dot(d.point,2.5,'#709580');
   if(scene.route.length){
    ctx.beginPath();scene.route.forEach((p,i)=>{const q=xy(p);if(i)ctx.lineTo(...q);else ctx.moveTo(...q);});
    ctx.lineWidth=4.5;ctx.strokeStyle='#ab402e';ctx.stroke();
    dot(scene.hit.point,7,'#a23925');label(scene.hit.point,scene.hit.name,'#8c301f',true,true);
   }
  }
  dot(scene.origin.point,7,'#233f52');label(scene.origin.point,scene.origin.name,'#233f52',true);
  for(const o of campus.origins){
   if(o.id===scene.origin.id)continue;
   if(scale<.43&&!['서관','경영','하나','의대','체육','안암'].includes(o.id))continue;
   dot(o.point,3.3,'#547266');label(o.point,o.name,'#39594a');
  }
  const metres=[5,10,20,50,100,200,500,1000,2000].filter(n=>n*scale<100).pop()||5;
  const w=metres*scale;ctx.fillStyle='#fffdf4e8';ctx.fillRect(9,height-34,Math.max(w+16,54),27);
  ctx.font='13px sans-serif';ctx.fillStyle='#2c4039';ctx.fillText(metres+' m',16,height-18);
  ctx.fillRect(16,height-13,w,2);controls();
 }
 function repaint(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
 function canvasPos(e){const b=canvas.getBoundingClientRect();return [(e.clientX-b.left)*width/b.width,(e.clientY-b.top)*height/b.height];}
 function worldAt(p){return [center[0]+(p[0]-width/2)/scale,center[1]+(p[1]-height/2)/scale];}
 function anchor(world,p,nextScale){
  scale=clamp(nextScale,minScale,maxScale);
  center=[clamp(world[0]-(p[0]-width/2)/scale,extent[0],extent[2]),clamp(world[1]-(p[1]-height/2)/scale,extent[1],extent[3])];repaint();
 }
 function zoom(factor,p=[width/2,height/2]){
  if(isKakao){native.setLevel(clamp(native.getLevel()+(factor>1?-1:1),1,12));controls();return;}
  anchor(worldAt(p),p,scale*factor);controls();
 }
 const pointers=new Map();let drag=null,hasDragged=false;
 function geometry(){
  const [a,b]=[...pointers.values()];
  if(!b)return {mid:a,span:0};
  return {mid:[(a[0]+b[0])/2,(a[1]+b[1])/2],span:Math.hypot(b[0]-a[0],b[1]-a[1])};
 }
 function startDrag(){if(!pointers.size){drag=null;return;}const g=geometry();drag={...g,world:worldAt(g.mid),startScale:scale};}
 canvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'&&e.button!==0)return;
  if(!pointers.size)hasDragged=false;
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,canvasPos(e));
  if(pointers.size>1)hasDragged=true;
  startDrag();
 });
 canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)||!drag)return;
  pointers.set(e.pointerId,canvasPos(e));const g=geometry();
  if(!hasDragged){const cssRatio=canvas.getBoundingClientRect().width/width;hasDragged=Math.hypot(g.mid[0]-drag.mid[0],g.mid[1]-drag.mid[1])*cssRatio>4;}
  if(hasDragged)anchor(drag.world,g.mid,drag.startScale*(drag.span&&g.span?g.span/drag.span:1));
 });
 function finish(e){
  if(!pointers.has(e.pointerId))return;
  const select=e.type==='pointerup'&&!hasDragged&&pointers.size===1&&scene.pinMode;
  const p=canvasPos(e);pointers.delete(e.pointerId);startDrag();
  if(select)selectOrigin(unproject(worldAt(p)));
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,finish);
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1);
  zoom(Math.exp(-clamp(delta,-180,180)*.0035),canvasPos(e));
 },{passive:false});
 canvas.addEventListener('keydown',e=>{
  const dirs={ArrowLeft:[-55,0],ArrowRight:[55,0],ArrowUp:[0,-55],ArrowDown:[0,55]};
  if(dirs[e.key]){const [x,y]=dirs[e.key];anchor(center,[width/2-x,height/2-y],scale);}
  else if(['+','='].includes(e.key))zoom(1.6);
  else if(e.key==='-')zoom(1/1.6);
  else if(e.key==='Home')reset();
  else if(e.key==='Enter'&&scene.pinMode)selectOrigin(unproject(center));
  else return;e.preventDefault();
 });
 el('zoomIn').onclick=()=>zoom(1.6);el('zoomOut').onclick=()=>zoom(1/1.6);el('resetMap').onclick=reset;
 function fitNative(){
  if(!scene.route.length){native.setLevel(4);native.setCenter(asLatLng(scene.origin.point));}
  else{
   const bounds=new kakao.maps.LatLngBounds();scene.route.forEach(p=>bounds.extend(asLatLng(p)));native.setBounds(bounds,35,47,35,32);
  }
 }
 function clearOverlays(){for(const item of overlays)item.setMap(null);overlays=[];}
 function placeLabel(point,name,css){
  const label=document.createElement('span');label.className='mapPoint '+css;label.textContent=name;
  overlays.push(new kakao.maps.CustomOverlay({map:native,position:asLatLng(point),content:label,yAnchor:1,zIndex:4}));
 }
 function paintNative(fit){
  clearOverlays();
  if(!scene.pinMode){
   for(const d of scene.near.filter(d=>d.detail)){
    overlays.push(new kakao.maps.Circle({map:native,center:asLatLng(d.point),radius:8,strokeWeight:1,strokeColor:'#315d4c',fillColor:'#608a69',fillOpacity:.9}));
   }
   if(scene.route.length){
    overlays.push(new kakao.maps.Polyline({map:native,path:scene.route.map(asLatLng),strokeWeight:4,strokeColor:'#ab402e',strokeOpacity:.94}));
    placeLabel(scene.hit.point,scene.hit.name,'destination');
   }
  }
  placeLabel(scene.origin.point,scene.origin.name,'origin');if(fit)fitNative();controls();
 }
 function reset(){if(!scene)return;autoFrame();if(isKakao)fitNative();else draw();controls();}
 function show(next,force){
  const fit=force||!scene||next.origin!==scene.origin||next.hit?.name!==scene.hit?.name||next.hit?.point!==scene.hit?.point;
  scene=next;if(fit)autoFrame();if(isKakao)paintNative(fit);else draw();
 }
 function mode(use){
  isKakao=use;canvas.hidden=use;host.hidden=!use;el('osmCredit').hidden=use;
  el('mapProvider').textContent=use?'카카오맵':'기본 지도';
  el('pinLegend').textContent=use?'메뉴 확인 식당':'주변 식당';
  el('mapConnect').textContent=use?'기본 지도로 전환':'카카오맵 연결';
  if(!use){clearOverlays();draw();}
 }
 function loadSdk(key){
  if(sdkReady)return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const script=document.createElement('script');let settled=false;
   const timer=setTimeout(()=>done(false),12000);
   function done(ok){if(settled)return;settled=true;clearTimeout(timer);script.onload=script.onerror=null;if(ok){sdkReady=true;resolve();}else{script.remove();reject(new Error('SDK load failed'));}}
   script.src='https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey='+encodeURIComponent(key);
   script.onerror=()=>done(false);
   script.onload=()=>{try{window.kakao.maps.load(()=>done(typeof window.kakao.maps.Map==='function'));}catch{done(false);}};
   document.head.append(script);
  });
 }
 async function connect(key){
  const token=++request;
  el('mapConnect').disabled=true;notice('카카오맵을 불러오는 중…');
  try{
   await loadSdk(key);if(token!==request)return;
   mode(true);
   if(!native){
    native=new kakao.maps.Map(host,{center:asLatLng(scene.origin.point),level:4});
    native.setMinLevel(1);native.setMaxLevel(12);
    kakao.maps.event.addListener(native,'click',e=>{if(isKakao&&scene.pinMode)selectOrigin([e.latLng.getLng(),e.latLng.getLat()]);});
    kakao.maps.event.addListener(native,'zoom_changed',controls);
   }
   native.relayout();paintNative(true);rememberedKey=key;
   try{sessionStorage.setItem('anam.kakao.jsKey',key);}catch{}
   notice('');
  }catch{
   mode(false);rememberedKey='';
   try{sessionStorage.removeItem('anam.kakao.jsKey');}catch{}
   notice('카카오맵을 불러오지 못했어요. 인터넷 연결과 등록한 JavaScript 키·도메인을 확인해 주세요. 기본 지도는 계속 사용할 수 있어요.');
  }finally{if(token===request)el('mapConnect').disabled=false;}
 }
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(isKakao&&native)native.relayout();}).observe(host);
 window.addEventListener('offline',()=>{if(isKakao){mode(false);notice('오프라인 상태여서 기본 지도를 표시해요.');}});
 el('mapConnect').onclick=()=>{
  if(isKakao){mode(false);notice('');return;}
  if(web&&rememberedKey){connect(rememberedKey);return;}
  el('keyField').hidden=!web;el('applyMapKey').hidden=!web;
  el('mapSetupText').textContent=web?'카카오맵 사용을 켠 앱의 JavaScript 키를 입력하세요. 등록할 사이트 주소는 '+location.origin+' 입니다.':'HTML 파일에서는 기본 지도로 확대·이동할 수 있어요. 화면 안에 카카오맵을 연결하려면 코드 폴더의 카카오맵_실행.bat를 열고 안내를 따라 주세요.';
  el('publicMapKey').value=builtKey;el('mapConfig').showModal();
 };
 el('applyMapKey').onclick=()=>{
  const input=el('publicMapKey'),key=input.value.trim();input.setCustomValidity(/^[a-f0-9]{32}$/i.test(key)?'':'카카오디벨로퍼스에서 발급한 32자리 JavaScript 키를 입력하세요.');
  if(!input.reportValidity())return;el('mapConfig').close();connect(key);
 };
 el('publicMapKey').oninput=e=>e.target.setCustomValidity('');
 if(web&&(builtKey||rememberedKey))queueMicrotask(()=>connect(builtKey||rememberedKey));
 return {show,focus(){if(isKakao){el('pickOrigin').focus({preventScroll:true});}else canvas.focus({preventScroll:true});}};
}
