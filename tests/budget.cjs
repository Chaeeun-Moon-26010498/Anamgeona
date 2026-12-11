const assert = require('node:assert/strict');
const {plan} = require('../engine.js');

const menus = [
  {id: 'rice', cuisine: '분식', dish: '떡볶이', price: 8500},
  {id: 'pasta', cuisine: '양식', dish: '파스타', price: 16000},
  {id: 'udon', cuisine: '일식', dish: '우동', price: 10900},
];
const places = [{id: 'sample', name: '테스트 식당', minutes: 5, menus}];
const vectors = {menus: {rice: [1, 0, 0], pasta: [0, 1, 0], udon: [0, 0, 1]}};
const member = (i, budget, customBudget = false) => ({
  cuisine: menus[i].cuisine, dish: menus[i].dish, budget, customBudget, taste: '', mild: false,
});
const search = (...members) => plan(places, {walk: 5, members}, vectors, []);

const exact = search(member(0, 8500, true), member(1, null));
assert.deepEqual(exact.matches.map(r => r.total), [24500]);
assert.equal(exact.matches[0].choices[1].menu.id, 'pasta');
const short = search(member(0, 8499, true), member(1, null));
assert.equal(short.matches.length, 0);
assert.equal(short.suggestions[0].overPeople, 1);
assert.deepEqual(short.suggestions[0].choices.map(c => c.over), [1, 0]);
assert.deepEqual(short.alternatives.map(a => [a.key, a.value]), [[0, 8500]]);
assert.equal(search(member(0, 0, true)).suggestions[0].overTotal, 8500);
assert.equal(search(member(2, 10000, true)).alternatives[0].value, 10900);
assert.equal(search(member(2, 10000)).alternatives[0].value, 15000);
assert.equal(search(member(0, null), member(1, null)).matches[0].total, 24500);
assert.equal(search(member(1, 50000, true)).matches[0].total, 16000);
console.log('PASS individual budgets, exact limits, mixed and unlimited group orders');
