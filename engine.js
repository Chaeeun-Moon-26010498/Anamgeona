'use strict';
const Lunch = (() => {
  const walks = [5, 10, 15, 20, 25, 30];
  const budgets = [5000, 10000, 15000, 20000, 25000, 30000];
  const cuisineOrder = ['한식','중식','일식','양식','멕시칸','베트남 음식','인도 음식','분식','샐러드','샌드위치','패스트푸드'];

  function overBudget(price,budget) {
    return budget===null?0:Math.max(0,price-budget);
  }

  const fastFoodOrder = ['햄버거','치즈버거','치킨버거','버거 세트','피자','치킨','조각 치킨','핫도그','치킨랩','감자튀김','치킨너겟'];
  const fastFoodRank=new Map(fastFoodOrder.map((dish,i)=>[dish,i]));
  function menuTree(places) {
    const tree = new Map();
    for (const cuisine of cuisineOrder) {
      const dishes = places.flatMap(p => p.menus.filter(m => m.cuisine === cuisine).map(m => m.dish));
      const unique=[...new Set(dishes)].sort((a,b)=>a.localeCompare(b,'ko'));
      if(cuisine==='패스트푸드')unique.sort((a,b)=>(fastFoodRank.get(a)??fastFoodOrder.length)-(fastFoodRank.get(b)??fastFoodOrder.length));
      if(unique.length)tree.set(cuisine,unique);
    }
    return tree;
  }
  function cosine(a,b) {
    let dot=0, aa=0, bb=0;
    for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
    return Math.max(-1,Math.min(1,dot/Math.sqrt(aa*bb || 1)));
  }
  function orderable(menu,member) {
    // Sides and piece orders enter an individual's meal only when chosen explicitly.
    return !menu.requestOnly || (menu.dish===member.dish && (!member.cuisine || menu.cuisine===member.cuisine));
  }
  function eligible(place,member) {
    return place.menus.filter(m=>orderable(m,member) && (!member.cuisine || m.cuisine===member.cuisine) &&
      (!member.dish || m.dish===member.dish) && (!member.mild || m.mild));
  }
  function tasteMatch(menu,member,vectors,tastes) {
    const taste=tastes.find(t=>t.label===member.taste);
    if(!taste)return {menu,score:null};
    const semantic=cosine(vectors.tastes[taste.label],vectors.menus[menu.id]);
    const direct=menu.tags.includes(taste.tag) && !(taste.tag==='국물' && menu.tags.includes('차가움'));
    return {menu,semantic,direct,score:(direct?0.51:0)+0.49*(semantic+1)/2};
  }
  function choose(menus,member,vectors,tastes) {
    const options=menus.map(menu=>tasteMatch(menu,member,vectors,tastes));
    options.sort((a,b)=>(b.score??0)-(a.score??0)||a.menu.price-b.menu.price||a.menu.id.localeCompare(b.menu.id));
    return options[0];
  }
  // Compare a proposed substitute with real menu descriptions for the requested food.
  const catalogIndexes=new WeakMap();
  function foodSimilarities(places,vectors,member) {
    if(!member.cuisine && !member.dish)return null;
    let index=catalogIndexes.get(places);
    if(!index || index.vectors!==vectors.menus) {
      index={vectors:vectors.menus,menus:places.flatMap(p=>p.menus),foods:new Map()};
      catalogIndexes.set(places,index);
    }
    const key=JSON.stringify([member.cuisine,member.dish]);
    if(!index.foods.has(key)) {
      const references=index.menus.filter(m=>(!member.cuisine || m.cuisine===member.cuisine) && (!member.dish || m.dish===member.dish));
      const scores=new Map(index.menus.map(m=>[m.id,references.reduce((best,ref)=>
        Math.max(best,cosine(vectors.menus[m.id],vectors.menus[ref.id])),-1)]));
      index.foods.set(key,scores);
    }
    return index.foods.get(key);
  }
  function foodLevel(menu,member) {
    const cuisine=!member.cuisine || menu.cuisine===member.cuisine;
    const dish=!member.dish || menu.dish===member.dish;
    if(cuisine && dish)return 3;
    if(member.dish && dish)return 2;
    if(member.cuisine && cuisine)return 1;
    return 0;
  }
  function proposeOrder(menus,member,similarities,vectors,tastes,budgetFirst) {
    const candidates=menus.filter(menu=>orderable(menu,member)).map(menu=>{
      const c=tasteMatch(menu,member,vectors,tastes);
      return {...c,level:foodLevel(menu,member),over:overBudget(menu.price,member.budget),
        related:similarities?.get(menu.id)??0};
    });
    candidates.sort((a,b)=>(budgetFirst?a.over-b.over:0)||b.level-a.level||a.over-b.over||
      (b.score??0)-(a.score??0)||(a.level<3?b.related-a.related:0)||
      a.menu.price-b.menu.price||a.menu.id.localeCompare(b.menu.id));
    return candidates[0];
  }
  function nearbyPlans(places,state,vectors,tastes,budgetFirst) {
    const people=state.members.map(m=>[m,JSON.stringify([m.budget,m.cuisine,m.dish,m.taste,m.mild])]);
    const requested=state.members.filter(m=>m.cuisine || m.dish).length;
    const requireMild=state.members.some(m=>m.mild);
    const rows=[];
    for(const place of places) {
      const mildMenus=place.menus.filter(m=>m.mild);
      if(!place.menus.length || (requireMild && !mildMenus.length))continue;
      const saved=new Map(), choices=[];
      let met=0, sameDish=0, sameCuisine=0, overPeople=0, overTotal=0, total=0, tasteTotal=0, weakest=1;
      for(const [member,key] of people) {
        if(!saved.has(key))saved.set(key,proposeOrder(member.mild?mildMenus:place.menus,member,
          foodSimilarities(places,vectors,member),vectors,tastes,budgetFirst));
        const c=saved.get(key);
        if(!c)break;
        choices.push(c);
        if(member.cuisine || member.dish) {
          if(c.level===3)met++;
          else if(c.level===2)sameDish++;
          else if(c.level===1)sameCuisine++;
        }
        if(c.over){overPeople++;overTotal+=c.over;}
        if(c.score!==null){tasteTotal+=c.score;weakest=Math.min(weakest,c.score);}
        total+=c.menu.price;
      }
      if(choices.length!==people.length)continue;
      const cuisines=[...new Set(place.menus.map(m=>m.cuisine))];
      rows.push({place,choices,requested,met,sameDish,sameCuisine,overPeople,overTotal,total,tasteTotal,weakest,cuisines,
        dishCount:new Set(place.menus.map(m=>m.dish)).size,extraWalk:Math.max(0,place.minutes-state.walk),partial:true});
    }
    rows.sort((a,b)=>(budgetFirst?(a.overPeople-b.overPeople || a.overTotal-b.overTotal):0)||
      b.met-a.met || b.sameDish-a.sameDish || b.sameCuisine-a.sameCuisine ||
      a.overPeople-b.overPeople || a.overTotal-b.overTotal || a.extraWalk-b.extraWalk ||
      b.weakest-a.weakest || b.tasteTotal-a.tasteTotal ||
      b.cuisines.length-a.cuisines.length || b.dishCount-a.dishCount || a.total-b.total ||
      a.place.minutes-b.place.minutes || a.place.id.localeCompare(b.place.id));
    return rows;
  }
  function plan(places,state,vectors,tastes,budgetFirst=false) {
    const matches=[], excluded=[], changes=new Map();
    function offer(key,old,steps,need,place) {
      const value=steps.find(x=>x>=need);
      if(value===undefined || value<=old) return;
      const prev=changes.get(key);
      if(!prev || value<prev.value) changes.set(key,{key,old,value,places:[place.name]});
      else if(value===prev.value) prev.places.push(place.name);
    }
    for(const place of places) {
      const reasons=[],over=[],choices=[];
      const far=place.minutes>state.walk;
      if(far) reasons.push('도보 약 '+place.minutes+'분');
      let foodMissing=false;
      state.members.forEach((member,i)=>{
        const menus=eligible(place,member);
        if(!menus.length) {
          foodMissing=true;reasons.push((i+1)+'번 · 선택한 음식 조건에 맞는 메뉴 없음');return;
        }
        const allowed=menus.filter(m=>overBudget(m.price,member.budget)===0);
        if(!allowed.length) {
          const minimum=Math.min(...menus.map(m=>m.price));
          over.push({i,minimum});reasons.push((i+1)+'번 · 가장 저렴한 메뉴 '+minimum.toLocaleString('ko-KR')+'원');return;
        }
        choices.push(choose(allowed,member,vectors,tastes));
      });
      if(reasons.length) {
        excluded.push({place,reasons});
        if(!foodMissing && far && !over.length) offer('walk',state.walk,walks,place.minutes,place);
        if(!foodMissing && !far && over.length===1) {
          const {i,minimum}=over[0],member=state.members[i];
          const steps=budgets.includes(member.budget) && !member.customBudget?budgets:[minimum];
          offer(i,member.budget,steps,minimum,place);
        }
        continue;
      }
      const scores=choices.map(c=>c.score).filter(s=>s!==null);
      matches.push({place,choices,total:choices.reduce((n,c)=>n+c.menu.price,0),
        weakest:scores.length?Math.min(...scores):0,
        mean:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:0});
    }
    matches.sort((a,b)=>b.weakest-a.weakest||b.mean-a.mean||a.total-b.total||a.place.minutes-b.place.minutes||a.place.id.localeCompare(b.place.id));
    return {matches,excluded,alternatives:matches.length?[]:[...changes.values()],
      suggestions:matches.length?[]:nearbyPlans(places,state,vectors,tastes,budgetFirst)};
  }
  return {plan, menuTree, walks, budgets};
})();
if(typeof module!=='undefined' && module.exports) module.exports=Lunch;
