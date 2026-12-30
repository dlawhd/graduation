/** 3D와 자동 오려내기에서 같은 투명도 기준으로 픽셀 경계를 추적한다. */
export function tracePixels({width,height,data}) {
  const edges=new Map(),stride=width+1;let red=0,green=0,blue=0,count=0;
  const filled=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&data[(y*width+x)*4+3]>=24;
  // 이미지 경계의 한 선분을 윤곽에 연결한다.
  const edge=(x,y,nx,ny)=>{
    const key=y*stride+x,targets=edges.get(key)||[];targets.push(ny*stride+nx);edges.set(key,targets);
  };
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4;if(data[i+3]<24)continue;
    if(!filled(x,y-1))edge(x,y,x+1,y);
    if(!filled(x+1,y))edge(x+1,y,x+1,y+1);
    if(!filled(x,y+1))edge(x+1,y+1,x,y+1);
    if(!filled(x-1,y))edge(x,y+1,x,y);
    red+=data[i];green+=data[i+1];blue+=data[i+2];count++;
  }
  if(!count)throw new Error("Empty image silhouette");
  const paths=[];
  const point=key=>({x:key%stride,y:Math.floor(key/stride)});
  while(edges.size){
    const start=edges.keys().next().value,path=[];let at=start,previous=null;
    do {
      const p=point(at),targets=edges.get(at);if(!targets?.length)throw new Error("Open image contour");
      path.push(p);
      // 꼭짓점만 닿는 픽셀은 별도 경계로 따라가 서로 떨어진 획을 억지로 연결하지 않는다.
      const rank=key=>{if(!previous)return 0;const q=point(key),dx=p.x-previous.x,dy=p.y-previous.y,cross=dx*(q.y-p.y)-dy*(q.x-p.x);return cross>0?0:cross===0?1:2;};
      targets.sort((a,b)=>rank(a)-rank(b));const next=targets.shift();if(!targets.length)edges.delete(at);
      previous=p;at=next;
    }while(at!==start);
    if(paths.length>=2048)throw new Error('Too many contours');
    paths.push(path);
  }
  return {paths,count,red,green,blue};
}
