'use strict';
const assert=require('node:assert/strict');
const W=require('../walking.js'),L=require('../engine.js');
const campus=require('../data/campus.json'),directory=require('../data/nearby.json');
const {places}=require('../data/kakao.json'),vectors=require('../data/vectors.json'),tastes=require('../data/tastes.json');
const graph=W.network(campus),mapped=new Map(directory.map(d=>[d.detail,d]));
function from(id){
 const tr=W.routes(graph,campus.origins.find(o=>o.id===id));
 return places.map(p=>({...p,...W.trip(tr,mapped.get(p.id),75)}));
}
const dishes=places.flatMap(p=>p.menus);
assert.equal(new Set(dishes.map(m=>m.id)).size,dishes.length);
assert.ok(dishes.every(m=>vectors.menus[m.id]?.length===384 && Number.isInteger(m.price) && m.price>0));
for(const p of places){
 assert.match(p.source,/^https:\/\/place\.map\.kakao\.com\/\d+#menuInfo$/);
 assert.ok(p.menus.length && mapped.has(p.id));
 for(const m of p.menus){assert.ok(!m.source || m.source===p.source);assert.ok(!m.sourceType);}
}
const member=(cuisine,dish,budget=10000,taste='')=>({cuisine,dish,budget,taste,mild:false});
const tree=L.menuTree(places),p=from('공학');
let checked=0;
for(const [cuisine,dishes] of tree)for(const dish of ['',...dishes])for(const budget of L.budgets)for(const walk of L.walks){
 const state={members:[member(cuisine,dish,budget)],walk};
 const matches=p.filter(row=>row.minutes<=walk && row.menus.some(m=>(!m.requestOnly || m.dish===dish) && m.cuisine===cuisine && (!dish||m.dish===dish) && m.price<=budget));
 assert.deepEqual(L.plan(p,state,vectors,tastes).matches.map(r=>r.place.id).sort(),matches.map(r=>r.id).sort());
 checked++;
}
const state={walk:10,members:[member('분식','떡볶이')]};
const rank=L.plan(p,state,vectors,tastes).matches;
assert.deepEqual(rank.map(r=>[r.place.id,r.total]).sort(),[['bong',5500],['booth',9000],['ig',5500]]);
assert.equal(Object.keys(vectors.menus).length,dishes.length);
assert.equal(places.find(p=>p.id==='gr').menus.find(m=>m.name==='라볶이').price,5500);
state.members.push(member('일식','우동'),member('멕시칸','타코'));
for(const [id,first,sum,met] of [['공학','ig',18000,2],['서관','booth',27000,2]]){
 const r=L.plan(from(id),state,vectors,tastes).suggestions.find(row=>row.place.minutes<=state.walk);
 assert.deepEqual([r.place.id,r.total,r.met],[first,sum,met]);
}
const diners={walk:10,members:[member('멕시칸','타코'),member('멕시칸','퀘사디아',9500)]};
for(const [preferBudget,sum] of [[false,18800],[true,18000]]){
 const r=L.plan(p,diners,vectors,tastes,preferBudget).suggestions.find(row=>row.place.minutes<=10);
 assert.deepEqual([r.place.id,r.total],['booth',sum]);
}
console.log('PASS Kakao menu sources,',places.length,'places,',dishes.length,'menu records,',checked,'single-person scenarios, group and tteokbokki examples.');

const west=from('서관');
const top=(members)=>L.plan(west,{walk:10,members},vectors,tastes).matches[0];
const shared=top([member('샐러드','닭고기 샐러드',6800),member('샌드위치','햄치즈 샌드위치',4300)]);
assert.deepEqual([shared.place.name,shared.total,...shared.choices.map(c=>c.menu.name)],
 ['위치 앤 샐러',11100,'닭가슴살 샐러드','햄치즈샌드위치']);
for(const [category,dish,price,name] of [
 ['패스트푸드','치즈버거',6800,'어니언치즈버거'],
 ['한식','곱창',24000,'한우곱창 (1인)'],
 ['한식','회',29000,'츠모토식 광어 소'],
]){
 const r=top([member(category,dish,price)]);
 assert.equal(r.choices[0].menu.name,name);
 assert.equal(r.total,price);
 assert.equal(top([member(category,dish,price-1)]),undefined);
}
const platter=top([member('한식','회',null),member('한식','회',null)]);
assert.equal(platter.total,58000);
assert.ok(platter.choices.every(c=>c.menu.serving==='소 한 접시'));
console.log('PASS salad and sandwich at the same venue, burger, gopchang and fish portion pricing');

const station=from('안암');
const fast=(dish, budget=null)=>member('패스트푸드',dish,budget);
const stationSearch=(...members)=>L.plan(station,{walk:10,members},vectors,tastes);
assert.equal(tree.get('패스트푸드').length,11);
for(const [dish,id,name,price] of [
 ['피자','8136229','치즈피자',8900],['치킨','12274642','전기구이통닭',16000],
 ['조각 치킨','1907025237','핫크리스피치킨 1조각',3600],['핫도그','688315439','수제소시지핫도그',4000],
 ['치킨버거','1907025237','징거',6200],['버거 세트','1907025237','징거세트',8600],
 ['치킨랩','1907025237','트위스터',4500],['감자튀김','1907025237','프렌치프라이M',2500],
 ['치킨너겟','1907025237','너겟 4조각',3000],
]){
 const first=stationSearch(fast(dish,price)).matches[0];
 assert.deepEqual([first.place.id,first.choices[0].menu.name,first.total],[id,name,price]);
 assert.equal(stationSearch(fast(dish,price-1)).matches.length,0);
}
const sameRestaurant=stationSearch(fast('핫도그'),member('멕시칸','부리토')).matches[0];
assert.deepEqual([sameRestaurant.place.id,sameRestaurant.total],['688315439',10000]);
const groupSides=stationSearch(fast('치킨버거'),fast('감자튀김')).matches[0];
assert.equal(groupSides.total,8700);
for(const budget of [1000,50000])for(const sortBudget of [true,false]){
 const r=L.plan(station,{walk:10,members:[fast('',budget)]},vectors,tastes,sortBudget);
 for(const row of [...r.matches,...r.suggestions])assert.ok(!row.choices[0].menu.requestOnly);
}
console.log('PASS 11 fast-food choices, registered prices, group orders and explicit-only sides.');
