'use strict';
const assert=require('node:assert/strict');
const {plan,menuTree,budgets,walks}=require('../engine.js');
const {places:stored}=require('../data/kakao.json');
const campus=require('../data/campus.json'), W=require('../walking.js');
const nearby=require('../data/nearby.json');
const area=(id)=>{
 const tree=W.routes(graph,campus.origins.find(o=>o.id===id));
 return stored.map(p=>({...p,...W.trip(tree,nearby.find(d=>d.detail===p.id),campus.metresPerMinute)}));
};
const graph=W.network(campus);
const places=area('안암');
const vectors=require('../data/vectors.json');
const tastes=require('../data/tastes.json');
const example=require('../examples/서관_3명.json');
const menus=places.flatMap(p=>p.menus);
const run=s=>plan(places,s,vectors,tastes);
const tree=menuTree(places);
assert.deepEqual(walks,[5,10,15,20,25,30]);
assert.deepEqual(budgets,[5000,10000,15000,20000,25000,30000]);
assert.deepEqual([...tree.keys()],['한식','중식','일식','양식','멕시칸','베트남 음식','인도 음식','분식','샐러드','샌드위치','패스트푸드']);
assert.equal(menus.length,new Set(menus.map(m=>m.id)).size);
for(const p of stored) {
 assert.ok(nearby.some(d=>d.detail===p.id));
 for(const m of p.menus){assert.ok(tree.get(m.cuisine).includes(m.dish));assert.ok(m.price>0);}
}
for(const v of [...menus.map(m=>vectors.menus[m.id]),...tastes.map(t=>vectors.tastes[t.label])]) {
 assert.equal(v.length,384);assert.ok(Math.abs(Math.hypot(...v)-1)<0.0001);
}
// Verify availability independently from the production matcher.
const blank={cuisine:'',dish:'',budget:10000,taste:'',mild:false};
function feasible(state) {
 return places.filter(p=>p.minutes<=state.walk && state.members.every(m=>
  p.menus.some(d=>(!d.requestOnly || d.dish===m.dish) && d.price<=m.budget && (!m.cuisine||d.cuisine===m.cuisine) &&
   (!m.dish||d.dish===m.dish) && (!m.mild||d.mild))));
}
let combinations=0;
for(const [cuisine,dishes] of [['',[]],...tree]) {
 if(cuisine)assert.ok(dishes.length>=1);
 for(const dish of ['',...dishes]) for(const budget of budgets) for(const walk of walks) {
  const s={walk,members:[{...blank,cuisine,dish,budget}]},r=run(s);
  const expected=feasible(s).map(p=>p.id).sort();
  assert.deepEqual(r.matches.map(z=>z.place.id).sort(),expected);
  for(const x of r.matches) {
   const picked=x.choices[0].menu; assert.ok(!cuisine||picked.cuisine===cuisine);
   assert.ok(!dish||picked.dish===dish);assert.ok(picked.price<=budget);
  }
  combinations++;
 }
}
let seed=453;
function pick(xs){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return xs[Math.floor(seed/4294967296*xs.length)];}
for(let k=0;k<360;k++) {
 const s={walk:pick(walks),members:Array.from({length:pick([1,2,3,4,5,6])},()=>{
  const c=pick(['','',...tree.keys()]);return {...blank,cuisine:c,dish:pick(['',...(tree.get(c)||[])]),budget:pick(budgets),taste:pick(['',...tastes.map(t=>t.label)]),mild:pick([true,false,false,false,false])};
 })};
 const r=run(s);assert.deepEqual(r.matches.map(x=>x.place.id).sort(),feasible(s).map(p=>p.id).sort());
 for(const x of r.matches)assert.equal(x.total,x.choices.reduce((n,c)=>n+c.menu.price,0));
 if(r.matches.length){assert.equal(r.alternatives.length,0);continue;}
 const expected=[];
 for(const key of ['walk',...s.members.keys()]) {
  const old=key==='walk'?s.walk:s.members[key].budget;
  for(const value of (key==='walk'?walks:budgets).filter(v=>v>old)) {
   const alt=structuredClone(s);if(key==='walk')alt.walk=value;else alt.members[key].budget=value;
   const matches=feasible(alt);
   if(matches.length){expected.push([String(key),value,matches.map(p=>p.name).sort()]);break;}
  }
 }
 assert.deepEqual(r.alternatives.map(a=>[String(a.key),a.value,[...a.places].sort()]).sort(),expected.sort());
}
// Only the last participant has a different order. Verify that every participant is included.
for(const n of [12,30,120,999]) {
 const members=Array.from({length:n},()=>({...blank,cuisine:'멕시칸',dish:'타코'}));
 members[n-1].dish='부리토';
 const state={walk:10,members},rows=plan(area('공학'),state,vectors,tastes).suggestions;
 const target=rows.find(r=>r.place.id==='booth');
 assert.equal(target.choices.length,n);
 assert.equal(target.total,(n-1)*9000+11000);
 assert.equal(target.overPeople,1);
 members[n-1].budget=11000;
 const exact=plan(area('공학'),state,vectors,tastes).matches.find(r=>r.place.id==='booth');
 assert.equal(exact.total,target.total);
}
function checkDisplayed(s,result) {
 const rows=result.matches.length?result.matches:result.suggestions;
 assert.ok(rows.length);
 assert.equal(new Set(rows.map(r=>r.place.id)).size,rows.length);
 for(const r of rows) {
   assert.equal(r.choices.length,s.members.length);
   assert.equal(r.total,r.choices.reduce((sum,c)=>sum+c.menu.price,0));
   let over=0,met=0,overPeople=0;
   r.choices.forEach((c,i)=>{
     const m=s.members[i];assert.ok(r.place.menus.includes(c.menu));assert.ok(!m.mild||c.menu.mild);
     const diff=Math.max(0,c.menu.price-m.budget);
     over+=diff;if(diff)overPeople++;
     if((m.cuisine||m.dish) && (!m.cuisine || c.menu.cuisine===m.cuisine) && (!m.dish || c.menu.dish===m.dish))met++;
   });
   if(r.partial) {
     assert.equal(r.overTotal,over);assert.equal(r.overPeople,overPeople);assert.equal(r.met,met);
     assert.equal(r.extraWalk,Math.max(0,r.place.minutes-s.walk));
   }
 }
 if(result.matches.length)assert.equal(result.suggestions.length,0);
}
const foods=[...tree].flatMap(([cuisine,ds])=>ds.map(dish=>({cuisine,dish})));
let pairCount=0;
for(let i=0;i<foods.length;i++)for(let j=i;j<foods.length;j++)for(const budget of [5000,10000]){
 const s={walk:5,members:[{...blank,...foods[i],budget},{...blank,...foods[j],budget}]};
 checkDisplayed(s,run(s));pairCount++;
}
const hard={walk:5,members:Array.from({length:999},()=>({...blank,cuisine:'멕시칸',dish:'타코',budget:5000,mild:true}))};
const h=run(hard);checkDisplayed(hard,h);assert.equal(h.suggestions[0].met,0);assert.equal(h.suggestions[0].overTotal,h.suggestions[0].choices[0].over*999);
assert.deepEqual(run(example),run(structuredClone(example)));
const perPerson={walk:5,members:[{...blank,cuisine:'멕시칸',dish:'퀘사디아',budget:10000}]};
for(const row of plan(places,perPerson,vectors,tastes,true).suggestions) {
 const min=Math.min(...row.place.menus.filter(m=>!m.requestOnly).map(m=>Math.max(0,m.price-10000)));
 assert.equal(row.overTotal,min);
}
console.log('PASS',pairCount,'two-person scenarios with recommendations;',tree.size,'cuisines,',places.length,'restaurants,',menus.length,'menus,',combinations,'single-person combinations, 360 group checks, 4 large-group sizes,');
