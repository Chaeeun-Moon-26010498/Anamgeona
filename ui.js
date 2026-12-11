'use strict';
const $=id=>document.getElementById(id);
const vectors=DATA.vectors;
const catalog=DATA.kakao.places;
const tree=Lunch.menuTree(catalog);
const activeCatalog=new Map(catalog.map(p=>[p.id,p]));
const savedTastes={...vectors.tastes};
let usedStored=false;
const won=n=>n.toLocaleString('ko-KR')+'원';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options=(items,value,label=String)=>items.map(x=>'<option value="'+esc(x)+'"'+(x===value?' selected':'')+'>'+esc(label(x))+'</option>').join('');
const fresh=()=>({budget:10000,cuisine:'',dish:'',taste:'',mild:false});
const state={walk:10,members:[fresh(),fresh()]};
const ordinal=['첫 번째','두 번째','세 번째','네 번째','다섯 번째','여섯 번째'];
const memberName=i=>ordinal[i]?ordinal[i]+' 사람':(i+1)+'번 참여자';
const pageSize=6, maxMembers=999;
let memberPage=0,showAll=false;
const previousMembers=new Map();
let view='setup',focusPlace=null,sortMode='fit',output,live=false,revision=0;
const campus=DATA.campus,graph=Walking.network(campus);
let origin=campus.origins[0],walkTree,places,directory,nearby=[],browsePage=0,browseMode='related',browseName='',pinMode=false;
const campusMap=createCampusMap(campus,selectMapOrigin);

function useOrigin(o){
 origin=o;walkTree=Walking.routes(graph,o);
 directory=DATA.nearby.map((d,index)=>{
   const entry=activeCatalog.get(d.detail);
   return {...d,index,detail:entry?.id,name:entry?.name||d.name,...Walking.trip(walkTree,d,campus.metresPerMinute)};
 })
   .sort((a,b)=>a.minutes-b.minutes||a.metres-b.metres||a.index-b.index);
 const dests=new Map(directory.filter(d=>d.detail).map(d=>[d.detail,d]));
 places=catalog.map(p=>{
   const d=dests.get(p.id);
   return {...p,minutes:d.minutes,route:{...p.route,metres:d.metres,node:d.node,offset:d.offset,point:d.point,
     path:Walking.path(walkTree,campus.points,o,d)}};
 });
 browsePage=0;focusPlace=null;pinMode=false;revision++;
}
function originField(){
 const zones=[...new Set(campus.origins.map(x=>x.zone))];
 const choices=zones.map(z=>'<optgroup label="'+esc(z)+'">'+campus.origins.filter(x=>x.zone===z).map(o=>
   '<option value="'+o.id+'"'+(o.id===origin.id?' selected':'')+'>'+esc(o.name)+'</option>').join('')+'</optgroup>').join('');
 return '<div class="originline"><label class="field startField">출발지<select id="origin">'+choices+(origin.id==='pin'?'<option value="pin" selected>지도에서 지정한 위치</option>':'')+'</select></label><button type="button" id="chooseOriginOnMap" class="mapShortcut">지도에서 선택</button></div>';
}
function findDirectory(){
 const prefs=state.members.filter(m=>m.cuisine||m.dish);
 const groups=new Map();
 for(const m of prefs){const key=m.cuisine+'|'+m.dish;const prev=groups.get(key);if(prev)prev.n++;else groups.set(key,{...m,n:1});}
 const list=directory.filter(d=>d.minutes<=state.walk);
 for(const d of list){
   let matched=0,menuClues=0;
   const details=activeCatalog.get(d.detail);
   for(const m of groups.values()){
     const match=details?.menus.some(food=>(!m.cuisine||food.cuisine===m.cuisine)&&(!m.dish||m.dish===food.dish));
     const clue=m.dish && m.dish.split(/[·/]/).some(w=>w.length>1&&(d.name+' '+d.kind).includes(w));
     if(match || clue)menuClues+=m.n;
     if(match || clue || d.cuisines.includes(m.cuisine))matched+=m.n;
   }
   d.clues=matched;d.menuClues=menuClues;
 }
 return list;
}
function browse(){
 nearby=findDirectory();
 const related=nearby.filter(d=>d.clues),foodSet=state.members.some(m=>m.cuisine||m.dish);
 const filtered=browseMode==='related' && foodSet && related.length;
 let list=filtered?[...related].sort((a,b)=>b.clues-a.clues||b.menuClues-a.menuClues||a.metres-b.metres||a.index-b.index):[...nearby];
 if(browseMode==='priced')list=list.filter(d=>d.detail);
 const key=browseName.trim().toLocaleLowerCase('ko');
 if(key)list=list.filter(d=>(d.name+' '+d.kind+' '+d.address).toLocaleLowerCase('ko').includes(key));
 const limit=10,pages=Math.ceil(list.length/limit);browsePage=Math.min(browsePage,Math.max(0,pages-1));
 const controls='<div class="browseControls"><label class="field">표시 범위<select id="browseMode">'+options(['related','all','priced'],browseMode,x=>({related:'선택한 음식 관련',all:'거리 내 전체',priced:'메뉴·가격 확인된 곳'}[x]))+'</select></label><label class="field">상호·주소 검색<input type="search" id="browseName" value="'+esc(browseName)+'" placeholder="식당명 또는 도로명"></label></div>';
 const pageControl=pages>1?'<label class="pageField">목록 페이지 <select id="browsePage">'+options(Array.from({length:pages},(_,i)=>i),browsePage,i=>(i+1)+' / '+pages)+'</select></label>':'';
 const rows=list.slice(browsePage*limit,(browsePage+1)*limit).map(d=>'<div class="dirRow"><div><b>'+esc(d.name)+'</b><p>'+esc(d.kind)+(d.cuisines.length?' · '+esc(d.cuisines.join('·')):'')+' · '+(d.detail?'메뉴·가격 수록':'메뉴·가격 미확인')+'</p><p>'+esc(d.address||'지도에서 위치 확인')+'</p></div><div><strong>'+d.minutes+'분</strong><button class="textbutton" data-dir="'+d.index+'">경로 보기</button><a class="dirLink" href="https://map.kakao.com/link/map/'+encodeURIComponent(d.name)+','+d.point[1]+','+d.point[0]+'" target="_blank" rel="noopener">지도 확인 ↗</a>'+(d.detail?kakaoMenuLink(activeCatalog.get(d.detail)):'')+(d.kind.startsWith('교내식당')?'<a class="dirLink" href="'+esc(d.source)+'" target="_blank" rel="noopener">주간 식단 ↗</a>':'')+'</div></div>').join('');
 const note=foodSet && !related.length && browseMode==='related'?'선택한 음식의 업종 단서가 없어 거리 내 전체를 표시합니다. ':'';
 return '<section id="areaList" class="card directory"><h2>주변 식당 찾기</h2><p class="sub">'+esc(origin.name)+' · 도보 '+state.walk+'분 이내 '+nearby.length.toLocaleString('ko')+'곳</p>'+controls+
 '<p class="dirCount">'+note+'검색 결과 '+list.length.toLocaleString('ko')+'곳'+(filtered?' · 음식 종류·메뉴 단서순':' · 가까운 순')+'</p>'+
 '<p class="sub">상호와 업종은 검색 단서입니다. 가격 미확인 식당은 예산 충족 여부와 주문 합계에서 제외합니다.</p>'+
 (rows||'<p class="groupNote">이 범위에서 찾은 식당이 없어요.</p>')+pageControl+'</section>';
}
function refreshBrowse(){
 if(!$('areaList'))return;
 $('areaList').outerHTML=browse();
}
function walkingMap(reset=false){
 const hit=focusPlace?.startsWith('dir:')?DATA.nearby[Number(focusPlace.slice(4))]:directory.find(d=>d.detail && d.detail===focusPlace);
 const route=hit?Walking.path(walkTree,campus.points,origin,hit):[];
 const near=directory.filter(d=>d.minutes<=state.walk);
 const location=hit||origin;
 $('mapExternal').href='https://map.kakao.com/link/map/'+encodeURIComponent(location.name)+','+location.point[1]+','+location.point[0];
 $('pickOrigin').textContent=pinMode?'출발지 선택 취소':'지도에서 출발지 선택';
 $('pickOrigin').setAttribute('aria-pressed',String(pinMode));
 $('mapStage').classList.toggle('picking',pinMode);
 $('mapInfo').textContent=pinMode?'지도를 확대하거나 이동한 뒤 출발할 지점을 누르세요.':hit?origin.name+' → '+hit.name+' · '+Walking.trip(walkTree,hit,75).metres+'m · 약 '+Walking.trip(walkTree,hit,75).minutes+'분':origin.name+' 출발 · '+state.walk+'분 이내 등록 식당 '+near.length.toLocaleString('ko')+'곳';
 campusMap.show({origin,hit,route,near,pinMode},reset);
}

function field(label,key,values,value,name,empty,disabled=false) {
  const list=empty===null?values:['',...values];
  return '<label class="field">'+label+'<select data-k="'+key+'"'+(disabled?' disabled':'')+'>'+options(list,value,x=>x===''?empty:name(x))+'</select></label>';
}
function picker(label,key,values,value,blank,enabled=true) {
  if(!enabled) return '<div class="field pickfield"><span>'+label+'</span><button type="button" class="pickdisabled" disabled>음식 종류부터 선택</button></div>';
  return '<div class="field pickfield"><span>'+label+'</span><details class="pick"><summary data-picker="'+key+'" aria-label="'+label+' 선택, '+esc(value||blank)+'">'+esc(value||blank)+'</summary>'+
    '<div class="picklist" role="group" aria-label="'+label+'">'+['',...values].map(v=>'<button type="button" data-pick="'+key+'" data-value="'+esc(v)+'" aria-pressed="'+(v===value)+'">'+esc(v||blank)+'</button>').join('')+'</div></details></div>';
}
function budgetField(member,i){
  const mode=member.customBudget?'custom':member.budget===null?'any':member.budget;
  const label=value=>value==='any'?'상관없음':value==='custom'?'직접 입력':won(value)+' 이하';
  const dropdown=field('1인 예산','budget',['any',...Lunch.budgets,'custom'],mode,label,null);
  if(mode!=='custom')return dropdown;
  const entered=member.budgetText??String(member.budget);
  return '<div>'+dropdown+'<label class="amountEntry"><span class="sr">'+memberName(i)+' 예산 금액</span>'+
    '<input type="text" inputmode="numeric" data-budget-amount autocomplete="off" placeholder="금액 입력" aria-describedby="budgetError'+i+'" value="'+esc(entered)+'"><span>원</span></label>'+
    '<p id="budgetError'+i+'" class="countError" hidden>0 이상의 정수를 원 단위로 입력해 주세요.</p></div>';
}
function parseAmount(raw){
  const text=raw.trim();
  if(!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(text))return undefined;
  const amount=Number(text.replaceAll(',',''));
  return Number.isSafeInteger(amount)?amount:undefined;
}
function validateBudgets(){
  const i=state.members.findIndex(m=>m.customBudget && m.budget===undefined);
  if(i<0)return true;
  memberPage=Math.floor(i/pageSize);
  if(view==='setup')renderMembers();else navigate('setup');
  const input=document.querySelector('[data-person="'+i+'"] [data-budget-amount]');
  $('budgetError'+i).hidden=false;input.setAttribute('aria-invalid','true');input.focus();
  return false;
}
function person(member,i) {
  return '<div class="person" data-person="'+i+'"><div class="personhead"><strong><span class="avatar">'+(i+1)+'</span>'+memberName(i)+'</strong></div><div class="controls">'+
    picker('음식 종류','cuisine',[...tree.keys()],member.cuisine,'상관없음')+
    picker('메뉴','dish',tree.get(member.cuisine)||[],member.dish,'전체 메뉴',Boolean(member.cuisine))+
    budgetField(member,i)+
    field('맛·재료 선호','taste',DATA.tastes.map(t=>t.label),member.taste,String,'상관없음')+
    '</div>'+(member.cuisine==='패스트푸드'?'<p class="formnote">조각 치킨·감자튀김·치킨너겟은 해당 메뉴를 직접 고르면 추천해요.</p>':'')+
    '<label class="check line"><input data-k="mild" type="checkbox"'+(member.mild?' checked':'')+'>양념을 따로 넣을 수 있는 메뉴만</label></div>';
}
function renderMembers() {
  const count=state.members.length, start=memberPage*pageSize, end=Math.min(count,start+pageSize);
  const pager=$('memberPages');
  pager.hidden=count<=pageSize;
  if(!pager.hidden) {
    const pages=Math.ceil(count/pageSize);
    pager.innerHTML='<label>참여자 <select id="memberPage">'+options(Array.from({length:pages},(_,i)=>i),memberPage,
      i=>(i*pageSize+1)+'~'+Math.min((i+1)*pageSize,count)+'번')+'</select></label>'+
      '<span>총 '+count+'명</span><button class="smallbtn" data-search>식당 찾기</button>';
  }
  const container=$('members');
  for(const card of [...container.children]) {
    const i=Number(card.dataset.person);
    if(i<start || i>=end)card.remove();
  }
  for(let i=start;i<end;i++) {
    if(!container.querySelector('[data-person="'+i+'"]'))container.insertAdjacentHTML('beforeend',person(state.members[i],i));
  }
}
function setCount() {
  const input=$('count');
  if(!input)return true;
  const valid=/^[0-9]+$/.test(input.value) && input.validity.valid;
  input.setAttribute('aria-invalid',String(!valid));
  $('countError').hidden=valid;
  if(!valid)return false;
  const n=input.valueAsNumber, members=state.members;
  if(n===members.length)return true;
  if(n<members.length) {
    members.slice(n).forEach((m,i)=>previousMembers.set(n+i,m));
    members.length=n;
  } else {
    while(members.length<n) {
      const i=members.length;
      members.push(previousMembers.get(i)||fresh());
      previousMembers.delete(i);
    }
  }
  memberPage=Math.min(memberPage,Math.floor((n-1)/pageSize));
  renderMembers();
  return true;
}
function showSetup(){
  $('panel').innerHTML='<section class="card"><h2>식사 조건 선택</h2>'+originField()+'<div class="controls"><div><label class="field">인원<span class="countwrap"><input type="number" id="count" inputmode="numeric" min="1" max="'+maxMembers+'" step="1" required value="'+state.members.length+'" aria-describedby="countError"><span aria-hidden="true">명</span></span></label><p id="countError" class="countError" role="alert" hidden>1~'+maxMembers+' 사이의 정수를 입력해 주세요.</p></div><label class="field">도보 시간<select id="walk">'+options(Lunch.walks,state.walk,x=>x+'분 이내')+'</select></label></div></section>'+
  '<section class="card"><h2>메뉴 선택</h2><div id="memberPages" class="memberPages" hidden></div><div id="members"></div></section>'+
  '<button class="primary wide" id="solve">식당 찾기</button><p id="status" role="status" class="status"></p>';
  renderMembers();
}
function downloadSettings(){
 const members=state.members.map(({budgetText,...member})=>member);
 const saved={app:'안암거나',version:6,snapshot:'2026-12-12-menu4',origin:origin.id,point:origin.point,walk:state.walk,members};
 const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='안암거나_검색조건.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),3000);
}
async function restoreSettings(file){
 if(!file)return;
 try{
   if(file.size>500000)throw Error();
   const x=JSON.parse(await file.text());
   const legacy=x.version===1 && x.snapshot==='2026-12-11';
   const previous=[2,3].includes(x.version) && x.snapshot==='2026-12-11-kakao1' && ['kakao','other'].includes(x.menuSource);
   const oldMenu=x.version===4 && x.snapshot==='2026-12-11-kakao2';
   const priorMenu=x.version===5 && x.snapshot==='2026-12-11-menu3';
   const current=x.version===6 && x.snapshot==='2026-12-12-menu4';
   if(!['안암거나','고대밥길'].includes(x.app)||(!legacy && !previous && !oldMenu && !priorMenu && !current)||!Lunch.walks.includes(x.walk)||!Array.isArray(x.members)||!x.members.length||x.members.length>maxMembers)throw Error();
   let adjusted=false,splitPreference=false;
   const members=x.members.map(m=>{
     const custom=x.version>=3 && m.customBudget===true;
     const validBudget=x.version>=3?(m.budget===null?!custom:Number.isSafeInteger(m.budget) && m.budget>=0):Lunch.budgets.includes(m.budget);
     if(!validBudget||typeof m.mild!=='boolean'||(m.taste!==''&&!DATA.tastes.some(t=>t.label===m.taste))||
       typeof m.cuisine!=='string'||typeof m.dish!=='string')throw Error();
     const combined=!current && m.cuisine==='샐러드·샌드위치';
     const categories=combined?['샐러드','샌드위치'].filter(c=>tree.get(c)?.includes(m.dish)):[];
     const cuisine=combined?(categories.length===1?categories[0]:''):(tree.has(m.cuisine)?m.cuisine:'');
     const dish=tree.get(cuisine)?.includes(m.dish)?m.dish:'';
     if(combined && !cuisine)splitPreference=true;
     if((!combined && cuisine!==m.cuisine) || dish!==m.dish){if(current)throw Error();adjusted=true;}
     return {budget:m.budget,customBudget:custom||(m.budget!==null && !Lunch.budgets.includes(m.budget)),cuisine,dish,taste:m.taste,mild:m.mild};
   });
   let o=campus.origins.find(o=>o.id===x.origin);
   if(x.origin==='pin'){
     const q=x.point,[l,b,r,t]=campus.bounds;
     if(!Array.isArray(q)||q.length!==2||!q.every(Number.isFinite)||q[0]<l||q[0]>r||q[1]<b||q[1]>t)throw Error();
     const at=Walking.nearest(campus.points,q);if(at.offset>130)throw Error();
     o={id:'pin',zone:'지도',name:'지도 핀 '+q[1].toFixed(5)+', '+q[0].toFixed(5),point:q,...at};
   }
   if(!o)throw Error();
   previousMembers.clear();memberPage=0;state.walk=x.walk;state.members=members;useOrigin(o);navigate('setup');
   const note=splitPreference?'검색 조건을 불러왔어요. 이전에 함께 표시되던 샐러드와 샌드위치 중 원하는 종류를 다시 골라 주세요.':adjusted?'검색 조건을 불러왔어요. 현재 등록 메뉴에 없는 선택은 해제했어요.':'검색 조건을 불러왔어요.';
   $('status').textContent=note;$('fileStatus').textContent=note;
 }catch{$('fileStatus').textContent='이 버전에서 저장한 안암거나 검색조건 파일을 선택해 주세요.';}
}
function kakaoMenuLink(p){
 return '<a class="kakaoMenuLink" href="'+esc(p.source)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(p.name+' 카카오맵 메뉴 보기 (새 탭)')+'">카카오맵 메뉴 보기<span aria-hidden="true"> ↗</span></a>';
}
function orderChanges(c,m) {
 const items=[];
 if(c.level!==3){
   const asked=[m.cuisine,m.dish].filter(Boolean).join(' · ');
   items.push('요청 '+asked+' → 대안 '+c.menu.cuisine+' · '+c.menu.dish);
 } else if(m.cuisine || m.dish)items.push('원하는 음식 일치');
 if(c.over)items.push('예산 '+won(c.over)+' 초과');
 return items.length?'<p class="orderChange'+(c.level!==3 || c.over?' different':'')+'">'+esc(items.join(' / '))+'</p>':'';
}
function personalRows(r) {
 return r.choices.map((c,j)=>{
  const m=state.members[j];
  return '<div class="plate"><div><span class="avatar">'+(j+1)+'</span><b>'+esc(c.menu.name)+'</b></div><span>'+won(c.menu.price)+'</span></div>'+
  '<p class="matchnote">'+esc(c.menu.cuisine+' · '+c.menu.dish+(m.taste?' · 선택한 선호 '+m.taste:''))+'</p>'+(r.partial?orderChanges(c,m):'');
 }).join('');
}
function groupedRows(r) {
 const byMenu=new Map();
 for(const {menu} of r.choices){
   const item=byMenu.get(menu.id);
   if(item)item.quantity++;
   else byMenu.set(menu.id,{menu,quantity:1});
 }
 return [...byMenu.values()].map(({menu,quantity})=>'<div class="plate"><b>'+esc(menu.name)+' × '+quantity+'</b><span>'+won(menu.price*quantity)+'</span></div>').join('')+
   '<details data-orders="'+r.place.id+'"><summary>사람별 주문 보기</summary><div></div></details>';
}
function receipt(r,i) {
 const p=r.place;
 const rows=state.members.length>pageSize?groupedRows(r):personalRows(r);
 const units=new Map();
 for(const {menu} of r.choices){
   if(menu.serving)units.set(menu,(units.get(menu)||0)+1);
 }
 const servingNote=[...units].map(([menu,qty])=>'<p class="groupNote">'+esc(menu.name)+' · '+esc(menu.serving)+' '+won(menu.price)+' × '+qty+' = '+won(qty*menu.price)+'</p>').join('');
 const title=i===null?'여러 음식 종류를 파는 대안':r.partial?'대안 '+(i+1):(i+1)+'순위';
 const limited=state.members.filter(m=>m.budget!==null).length;
 const fit=r.partial?'<div class="fitTags">'+(r.requested?'<span>음식 일치 '+r.met+'/'+r.requested+'명</span>':'')+
   (limited?'<span>예산 이내 '+(limited-r.overPeople)+'/'+limited+'명</span>':'')+
   (limited<state.members.length?'<span>예산 상관없음 '+(state.members.length-limited)+'명</span>':'')+
   (r.overTotal?'<span class="difference">예산 초과 합계 +'+won(r.overTotal)+'</span>':'')+
   (r.extraWalk?'<span class="difference">도보 +'+r.extraWalk+'분</span>':'')+'</div>'+
   '<p class="cuisineList">'+esc(r.cuisines.join(' · '))+' · 등록 메뉴 '+p.menus.length+'개</p>':'';
 return '<article class="receipt '+(i===0?'best':'')+'"><div class="eyebrow">'+title+'</div><div class="between"><h2>'+esc(p.name)+'</h2><b class="tot">'+won(r.total)+'</b></div>'+
 '<div class="tags"><span class="tag">도보 약 '+p.minutes+'분</span><span class="tag">'+state.members.length+'명 식사 합계</span>'+kakaoMenuLink(p)+'</div>'+fit+rows+servingNote+
 '<details data-reasons="'+p.id+'"><summary>추천 이유</summary><div class="explanations"></div>'+(p.heatSource?'<a target="_blank" rel="noopener" href="'+esc(p.heatSource)+'">양념 제공 방식 ↗</a>':'')+'</details><button class="textbutton" data-map="'+p.id+'">지도에서 보기 ↗</button></article>';
}
document.addEventListener('toggle',e=>{
 const el=e.target;
 if(!el.open || (!el.dataset.orders && !el.dataset.reasons))return;
 const body=el.querySelector('div');if(body.childElementCount)return;
 const id=el.dataset.orders||el.dataset.reasons;
 const r=(output.matches.length?output.matches:output.suggestions).find(m=>m.place.id===id);
 if(r)body.innerHTML=el.dataset.orders?personalRows(r):r.choices.map((c,j)=>{
   const m=state.members[j];
   const budget=m.budget===null?'예산 상관없음':'예산 '+won(m.budget)+(c.over?' · '+won(c.over)+' 초과':' 이내');
   const note=m.taste?'선택한 선호 · '+esc(m.taste):r.partial?'입력한 조건에서 함께 주문할 수 있는 메뉴예요.':'조건에 맞는 가장 저렴한 메뉴예요.';
   return '<p><b>'+memberName(j)+'</b> · '+budget+'<br>'+esc(c.menu.desc)+'<br>'+note+'</p>';
 }).join('');
},true);
function alternative(a,i){
 const walk=a.key==='walk',fmt=walk?(x=>x+'분'):won;
 return '<div class="alt"><strong>'+(walk?'도보 시간':memberName(a.key)+' 예산')+' '+fmt(a.old)+' → '+fmt(a.value)+'</strong><p>'+esc(a.places.join(' · '))+'</p><button class="smallbtn" data-alt="'+i+'">이 조건으로 다시 찾기</button></div>';
}
function showResults(){
 output=Lunch.plan(places,state,vectors,DATA.tastes,sortMode==='price');
 const partial=!output.matches.length;
 const rows=partial?output.suggestions.filter(r=>r.place.minutes<=state.walk):[...output.matches];
 if(sortMode==='price' && !partial)rows.sort((a,b)=>a.total-b.total||a.place.minutes-b.place.minutes);
 if(sortMode==='walk')rows.sort((a,b)=>a.place.minutes-b.place.minutes||(partial?b.met-a.met:0)||a.total-b.total);
 const visible=partial && !showAll?rows.slice(0,3):rows;
 const variedGroup=new Set(state.members.filter(m=>m.cuisine||m.dish).map(m=>m.cuisine+'|'+m.dish)).size>1;
 const mixed=partial && sortMode==='fit' && variedGroup && !visible.some(r=>r.cuisines.length>1)
   ?rows.find(r=>r.cuisines.length>1):null;
 const labels={fit:partial?'음식 선호순':'추천순',price:partial?'예산 우선':'합계 낮은 순',walk:'가까운 순'};
 focusPlace=rows[0]?.place.id||null;
 const area=directory.filter(d=>d.minutes<=state.walk);
 const closest=directory[0];
 const step=Lunch.walks.find(m=>m>state.walk && closest && closest.minutes<=m);
 const heading=partial?'함께 갈 만한 식당':'조건에 맞는 식당';
 const changes=partial && output.alternatives.length
   ?'<details id="changes" class="card"><summary>원하는 음식을 유지하고 예산·도보 조정하기</summary>'+output.alternatives.map(alternative).join('')+'</details>':'';
 const intro='<section class="walkSummary"><div><b>'+esc(origin.name)+' 출발 · 도보 '+state.walk+'분</b><p>이 거리 안에 등록된 식당 '+area.length.toLocaleString('ko')+'곳</p></div><button class="smallbtn" data-browse>주변 식당 보기</button></section>';
 const none=!rows.length?'<p class="resultIntro">'+(area.length?'이 거리에서 메뉴·예산을 비교할 수 있는 주문 조합이 없어요. 아래 주변 식당에서 업종과 위치를 확인해 보세요.':closest?'가장 가까운 등록 식당은 '+esc(closest.name)+'(약 '+closest.minutes+'분)입니다. <button class="textbutton" data-dir="'+closest.index+'">가장 가까운 식당 경로 보기</button>':'등록된 식당이 없습니다.')+(step && !area.length?' <button class="smallbtn" data-widen="'+step+'">도보 '+step+'분으로 찾기</button>':'')+'</p>':'';
 $('panel').innerHTML=intro+'<div class="between resulttop"><b>'+heading+' · '+rows.length+'곳</b><label><span class="sr">결과 정렬</span><select id="sort">'+options(['fit','price','walk'],sortMode,v=>labels[v])+'</select></label></div>'+
 (usedStored?'<p class="groupNote">로컬 모델 연결이 끊겨 저장된 AI 분석값으로 추천했어요.</p>':'')+
 none+(partial && rows.length?'<p class="resultIntro">모든 조건이 일치하는 곳이 없어 한 식당에서 함께 주문할 조합을 찾았어요. 각자의 메뉴와 달라지는 조건을 확인하세요.</p>':'')+
 (state.members.length>pageSize?'<p class="groupNote">단체 좌석과 예약 가능 여부는 매장에 확인해 주세요.</p>':'')+
 visible.map((r,i)=>receipt(r,i)).join('')+(mixed?receipt(mixed,null):'')+
 (partial && rows.length>3?'<button class="plain more" id="moreChoices">'+(showAll?'추천 식당만 보기':'후보 '+rows.length+'곳 모두 보기')+'</button>':'')+changes+
 (!partial && output.excluded.length?'<div class="card"><details id="excluded"><summary>다른 식당이 제외된 이유</summary><ul>'+output.excluded.map(x=>'<li>'+esc(x.place.name)+' · '+esc(x.reasons.join(' / '))+'</li>').join('')+'</ul></details></div>':'')+
 browse()+'<button class="plain" data-view="setup">← 선택 수정</button>';
}
function showData(){
 $('panel').innerHTML='<section class="card"><h2>검색 자료</h2><p>카카오맵 등록 메뉴 · '+places.length+'곳 · 메뉴 '+places.reduce((n,p)=>n+p.menus.length,0)+'개 · 2026.12.11~12 확인</p><p class="sub">식사 추천에는 확인일에 카카오맵 일반 메뉴 목록에 등록된 메뉴명과 가격을 사용합니다. 영업일의 판매 여부와 가격은 매장에서 바뀔 수 있습니다.</p><p class="sub">주변 목록은 상가(상권)정보 2025.06, OpenStreetMap 2026.12.10 및 교내 식당 자료를 합쳤습니다. 새로 개업하거나 문을 닫은 가게, 자료에 없는 메뉴는 반영되지 않을 수 있습니다.</p><p class="sub">보행 가능 도로와 길을 연결해 분당 75m로 계산합니다. 출발·도착 지점에서 가까운 길까지의 거리도 포함합니다. 신호 대기와 건물 내부 이동에 따라 실제 시간이 달라질 수 있어요.</p><a href="https://www.data.go.kr/data/15083033/fileData.do" target="_blank" rel="noopener">상가정보 출처 ↗</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">지도 출처 ↗</a> · <a href="https://www.koreapas.com/m/sik.php" target="_blank" rel="noopener">교내 식단 ↗</a></section>'+browse()+
 places.map(p=>'<article class="sourcecard"><div class="between"><h3>'+esc(p.name)+'</h3><span class="tag">약 '+p.minutes+'분</span></div><p class="sub">'+esc(p.address)+' · 메뉴 확인 '+esc(p.checked)+'</p>'+kakaoMenuLink(p)+'<details><summary>수록 메뉴 '+p.menus.length+'개</summary><div class="dishes">'+p.menus.map(m=>'<span>'+esc(m.name)+(m.serving?' ('+esc(m.serving)+')':'')+'</span><span>'+won(m.price)+'</span>').join('')+'</div></details><button class="textbutton" data-map="'+p.id+'">지도에 표시 ↗</button></article>').join('');
}
function render() {
 const head={setup:['안암거나','‘아무거나 먹자’의 ‘아무거나’에 고려대가 있는 동네 ‘안암’을 더한 이름이에요.'],results:['추천 식당','각자 주문할 메뉴와 함께 먹을 때의 금액을 확인하세요.'],data:['식당과 메뉴','메뉴 가격, 위치, 보행 경로의 출처를 확인하세요.']};
 document.querySelector('.loc').innerHTML='<i></i> 고려대학교 서울캠퍼스 · '+esc(origin.name)+' 출발';
 $('title').textContent=head[view][0];$('subtitle').textContent=head[view][1];
 document.querySelectorAll('nav [data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view===view?'page':'false'));
 if(view==='setup')showSetup();else if(view==='results')showResults();else showData();
 walkingMap();
}
function navigate(v){revision++;view=v;render();window.scrollTo(0,0);}
document.addEventListener('change',e=>{
 const t=e.target;revision++;if($('status'))$('status').textContent='';
 if(t.id==='count'){setCount();return;}
 if(t.id==='memberPage'){memberPage=Number(t.value);renderMembers();$('memberPage').focus();return;}
 if(t.id==='loadFile'){const file=t.files[0];t.value='';restoreSettings(file);return;}
 if(t.id==='origin'){const o=campus.origins.find(x=>x.id===t.value);if(o){useOrigin(o);render();$('origin')?.focus();}return;}
 if(t.id==='walk'){state.walk=Number(t.value);browsePage=0;walkingMap();return;}
 if(t.id==='browseMode'){browseMode=t.value;browsePage=0;refreshBrowse();$('browseMode').focus();return;}
 if(t.id==='browsePage'){browsePage=Number(t.value);refreshBrowse();$('areaList').scrollIntoView({block:'start'});return;}
 if(t.id==='sort'){sortMode=t.value;showAll=false;render();$('sort').focus();return;}
 if(t.dataset.k==='budget'){
   const card=t.closest('[data-person]'),i=Number(card.dataset.person),m=state.members[i];
   m.customBudget=t.value==='custom';
   delete m.budgetText;
   if(m.customBudget){m.budget=undefined;m.budgetText='';}
   else m.budget=t.value==='any'?null:Number(t.value);
   card.outerHTML=person(m,i);
   document.querySelector('[data-person="'+i+'"] '+(m.customBudget?'[data-budget-amount]':'[data-k=budget]')).focus();
   return;
 }
 if(t.dataset.k){
  const i=Number(t.closest('[data-person]').dataset.person),m=state.members[i],k=t.dataset.k;
  m[k]=t.type==='checkbox'?t.checked:t.value;
 }
});
document.addEventListener('input',e=>{
 if(e.target.hasAttribute('data-budget-amount')){
   const t=e.target,i=Number(t.closest('[data-person]').dataset.person),m=state.members[i];
   m.budgetText=t.value;m.budget=parseAmount(t.value);revision++;
   if(m.budget!==undefined){t.removeAttribute('aria-invalid');$('budgetError'+i).hidden=true;}
   return;
 }
 if(e.target.id==='browseName'){browseName=e.target.value;browsePage=0;const box=document.createElement('div');box.innerHTML=browse();const section=$('areaList');[...section.children].slice(3).forEach(el=>el.remove());[...box.firstElementChild.children].slice(3).forEach(el=>section.append(el));return;}
 if(e.target.id==='count'){
   revision++;
   if(e.target.validity.valid && /^[0-9]+$/.test(e.target.value))setCount();
   else {e.target.removeAttribute('aria-invalid');$('countError').hidden=true;}
 }
});
async function findPlaces() {
 if(!setCount()){$('count').focus();return;}
 if(!validateBudgets())return;
 const token=++revision;usedStored=false;
 if(live){
  const labels=[...new Set(state.members.map(m=>m.taste).filter(Boolean))];
  if(labels.length) {
   $('status').textContent='맛과 메뉴를 비교하는 중…';
   try {
    for(const label of labels) {
     const text=DATA.tastes.find(t=>t.label===label).text;
     const resp=await fetch('/encode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});
     if(!resp.ok)throw Error();
     const v=(await resp.json()).vector;
     if(!Array.isArray(v)||v.length!==384||!v.every(Number.isFinite))throw Error();
     if(token!==revision)return;
     vectors.tastes[label]=v;
    }
   }catch{
    if(token!==revision)return;
    for(const label of labels)vectors.tastes[label]=savedTastes[label];
    usedStored=true;
   }
  }
 }
 if(token===revision){browsePage=0;browseName='';browseMode='related';sortMode='fit';showAll=false;navigate('results');}
}
document.addEventListener('click',e=>{
 const active=e.target.closest('.pick');
 document.querySelectorAll('.pick[open]').forEach(d=>{if(d!==active)d.open=false;});
 const b=e.target.closest('button,a');if(!b)return;
 if(b.dataset.pick) {
  const card=b.closest('.person'),i=Number(card.dataset.person),m=state.members[i],key=b.dataset.pick;
  if(key==='cuisine' && b.dataset.value!==m.cuisine)m.dish='';
  m[key]=b.dataset.value;revision++;card.outerHTML=person(m,i);
  document.querySelector('[data-person="'+i+'"] [data-picker="'+key+'"]').focus();return;
 }
 if(b.id==='saveSettings'){if(setCount() && validateBudgets())downloadSettings();return;}
 if(b.id==='loadSettings'){$('loadFile').click();return;}
 if(b.id==='pickOrigin'||b.id==='chooseOriginOnMap'){
   pinMode=b.id==='chooseOriginOnMap'||!pinMode;walkingMap();
   if(pinMode){$('campusMap').scrollIntoView({block:'center'});campusMap.focus();}
   return;
 }
 if(b.hasAttribute('data-browse')){$('areaList').scrollIntoView({block:'start'});$('browseMode').focus({preventScroll:true});return;}
 if(b.dataset.dir!==undefined){focusPlace='dir:'+b.dataset.dir;pinMode=false;walkingMap(true);$('campusMap').scrollIntoView({block:'center'});return;}
 if(b.dataset.widen){state.walk=Number(b.dataset.widen);navigate('results');return;}
 if(b.id==='moreChoices'){showAll=!showAll;render();return;}
 if(b.id==='home'){e.preventDefault();navigate('setup');return;}
 if(b.dataset.view){if(b.dataset.view==='results' && view==='setup')findPlaces();else if(b.dataset.view!=='results'||validateBudgets())navigate(b.dataset.view);return;}
 if(b.id==='solve' || b.hasAttribute('data-search')){findPlaces();return;}
 if(b.dataset.alt!==undefined){
   const a=output.alternatives[Number(b.dataset.alt)];
   if(a.key==='walk')state.walk=a.value;
   else {const member=state.members[a.key];member.budget=a.value;delete member.budgetText;}
   sortMode='fit';navigate('results');return;
 }
 if(b.dataset.map){focusPlace=b.dataset.map;pinMode=false;walkingMap(true);if(matchMedia('(max-width:780px)').matches)$('campusMap').scrollIntoView({block:'center'});return;}
 if(b.id==='how')$('help').showModal();
 if(b.id==='closeHelp')$('help').close();
});
document.addEventListener('keydown',e=>{
 if(e.key==='Enter' && e.target.id==='count'){e.preventDefault();setCount();return;}
 if(e.key==='Escape'){const d=e.target.closest('.pick[open]');if(d){d.open=false;d.querySelector('summary').focus();}}
});
function selectMapOrigin(coordinates){
 if(!pinMode)return;
 const point=coordinates.map(n=>Math.round(n*1000000)/1000000);
 const [left,bottom,right,top]=campus.bounds;
 if(point[0]<left||point[0]>right||point[1]<bottom||point[1]>top){$('mapInfo').textContent='캠퍼스 지도 안쪽을 선택해 주세요.';return;}
 const at=Walking.nearest(campus.points,point);if(at.offset>130){$('mapInfo').textContent='보행로와 가까운 위치를 선택해 주세요.';return;}
 useOrigin({id:'pin',zone:'지도',name:'지도 핀 '+point[1].toFixed(5)+', '+point[0].toFixed(5),point,...at});render();
}
useOrigin(campus.origins[0]);
render();
if(/^https?:$/.test(location.protocol))fetch('/status').then(r=>r.json()).then(d=>{live=Boolean(d.live);$('modelMode').textContent=live?'이 컴퓨터에서 실행 중':'저장된 AI 분석값 사용';}).catch(()=>{});
