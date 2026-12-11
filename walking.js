'use strict';
const Walking=(()=>{
  const metres=(a,b)=>Math.hypot((a[0]-b[0])*88212,(a[1]-b[1])*111140);
  function network(campus){
    const {points,ways}=campus,edges=points.map(()=>[]);
    for(const [,line] of ways)for(let k=1;k<line.length;k++){
      const a=line[k-1],b=line[k],w=metres(points[a],points[b]);
      edges[a].push([b,w]);edges[b].push([a,w]);
    }
    return edges;
  }
  function nearest(points,point){
    let node=0,offset=Infinity;
    points.forEach((p,i)=>{const d=metres(p,point);if(d<offset){offset=d;node=i;}});
    return {node,offset:Math.round(offset)};
  }
  // Dijkstra with a binary min-heap. off-network connectors are counted at both ends.
  function routes(edges,origin){
    const distance=new Float64Array(edges.length).fill(Infinity),parent=new Int32Array(edges.length).fill(-1),heap=[];
    function push(node,cost){
      let i=heap.length;heap.push(null);
      while(i){const p=(i-1)>>1;if(heap[p][1]<=cost)break;heap[i]=heap[p];i=p;}
      heap[i]=[node,cost];
    }
    function pop(){
      const top=heap[0],last=heap.pop();
      if(heap.length){
        let i=0;
        while(2*i+1<heap.length){
          let child=2*i+1;
          if(child+1<heap.length && heap[child+1][1]<heap[child][1])child++;
          if(heap[child][1]>=last[1])break;
          heap[i]=heap[child];i=child;
        }
        heap[i]=last;
      }
      return top;
    }
    distance[origin.node]=origin.offset;push(origin.node,origin.offset);
    while(heap.length){
      const [a,cost]=pop();
      if(cost!==distance[a])continue;
      for(const [b,w] of edges[a]){
        const next=cost+w;
        if(next>=distance[b])continue;
        distance[b]=next;parent[b]=a;push(b,next);
      }
    }
    return {distance,parent};
  }
  function trip(tree,destination,speed){
    const raw=tree.distance[destination.node]+destination.offset;
    return {metres:Math.round(raw),minutes:Math.ceil(raw/speed)};
  }
  function path(tree,points,origin,destination){
    let i=destination.node;const nodes=[];
    if(!Number.isFinite(tree.distance[i]))return [];
    while(i!==-1){nodes.push(points[i]);i=tree.parent[i];}
    return [origin.point,...nodes.reverse(),destination.point];
  }
  return {metres,network,nearest,routes,trip,path};
})();
if(typeof module!=='undefined' && module.exports)module.exports=Walking;
