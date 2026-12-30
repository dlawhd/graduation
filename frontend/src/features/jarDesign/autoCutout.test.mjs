// 자동 배경 제거 범위 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import {autoCutout} from "./autoCutout.mjs";

function fixture(pixel) {
  const data = new Uint8ClampedArray(40*40*4);
  for(let y=0;y<40;y++) for(let x=0;x<40;x++) {
    const n = pixel(x,y);
    data.set([n,n,n,n==null?0:255],4*(40*y+x));
  }
  return {width:40,height:40,data};
}

test("단색 배경과 연결되지 않은 흰 무늬를 보존하고 원본을 수정하지 않는다",()=>{
  const image=fixture((x,y)=> x>=10 && x<30 && y>=10 && y<30 && !(x>16 && x<24 && y>16 && y<24) ? 0 : 255);
  const copy=image.data.slice();
  const regions=autoCutout(image);
  assert.equal(regions.length,1);
  assert.deepEqual(regions[0].map(p=>p.x).sort(),[.25,.25,.75,.75]);
  assert.deepEqual(image.data,copy);
});

test("떨어진 투명 이미지의 두 조각을 각각 남긴다",()=>{
  const regions=autoCutout(fixture((x,y)=>y>6 && y<25 && ((x>4&&x<10)||(x>20&&x<32)) ? 255 : null));
  assert.equal(regions.length,2);
});

test("빈 그림, 단색뿐인 그림, 구분이 어려운 배경은 적용하지 않는다",()=>{
  for (const pixel of [()=>null,()=>255,(x,y)=>(x+y)%2 ? 255 : 0]) {
    assert.deepEqual(autoCutout(fixture(pixel)),[]);
  }
});

test("가로 사진의 위아래 투명 여백과 흰 배경을 함께 제외한다",()=>{
  const image=fixture((x,y)=> y<8 || y>=32 ? null : x>=12 && x<28 && y>12 && y<28 ? 0 : 255);
  const regions=autoCutout(image);
  assert.equal(regions.length,1);
  assert.equal(Math.min(...regions[0].map(p=>p.x)),.3);
});
