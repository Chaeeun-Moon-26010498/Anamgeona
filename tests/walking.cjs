'use strict';
const assert=require('node:assert/strict');
const W=require('../walking.js'),campus=require('../data/campus.json');
const directory=require('../data/nearby.json'),{places}=require('../data/kakao.json');
const graph=W.network(campus),speed=campus.metresPerMinute;
const named=id=>campus.origins.find(o=>o.id===id);
const byId=new Map(directory.filter(d=>d.detail).map(d=>[d.detail,d]));
assert.equal(byId.size,places.length);
assert.equal(new Set(campus.origins.map(o=>o.id)).size,17);
assert.ok(directory.every(d=>d.name && Number.isInteger(d.node) && d.node>=0 && d.node<graph.length && d.offset>=0));
const local=new Map();
for(const o of campus.origins){
 const tree=W.routes(graph,o);
 assert.equal(tree.distance[o.node],o.offset);
 const count=new Array(6).fill(0);
 for(const d of directory){
  const trip=W.trip(tree,d,speed);
  assert.ok(Number.isFinite(trip.minutes));
  for(let j=0;j<count.length;j++)if(trip.minutes<=(j+1)*5)count[j]++;
 }
 const d=byId.get('gr');
 const expected=W.trip(tree,d,speed),path=W.path(tree,campus.points,o,d);
 assert.deepEqual(path[0],o.point);assert.deepEqual(path.at(-1),d.point);
 const measured=path.slice(1).reduce((sum,q,i)=>sum+W.metres(path[i],q),0);
 assert.ok(Math.abs(measured-expected.metres)<2);
 for(let j=1;j<count.length;j++)assert.ok(count[j]>=count[j-1]);
 local.set(o.id,{count,nearby:expected.minutes});
}
assert.deepEqual(local.get('서관').count.slice(0,2),[26,394]);
assert.deepEqual(local.get('공학').count.slice(0,2),[2,231]);
assert.equal(local.get('체육').count[0],0);
assert.equal(local.get('서관').nearby,6);assert.equal(local.get('공학').nearby,10);
const o=named('공학'),tree=W.routes(graph,o);
assert.deepEqual(directory.filter(d=>W.trip(tree,d,speed).minutes<=5).map(d=>d.name).sort(),['산학관 식당','자연계 학생식당']);
const g=[[[1,7],[2,3]],[[0,7],[2,1],[3,6]],[[0,3],[1,1],[3,12]],[[1,6],[2,12]],[]];
const t=W.routes(g,{node:0,offset:2});
assert.deepEqual([...t.distance],[2,6,5,12,Infinity]);
assert.equal(W.trip(t,{node:3,offset:3},5).minutes,3);
assert.deepEqual(W.path(t,[],{point:[0,0]},{node:4,point:[1,0]}),[]);
console.log('PASS',directory.length,'listings,',campus.origins.length,'origins, reachability, distance limits, route lengths, same-restaurant comparison and shortest-path test.');
