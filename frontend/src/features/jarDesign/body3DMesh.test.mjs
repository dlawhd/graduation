// 저금통 곡면의 삼각형 구성 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3, Group, OrthographicCamera } from "three";
import { roundedBodyGeometry, smoothedDomeField } from "./body3DMesh.mjs";
import { basicBodyOutline, outlineError } from "./customJarBody.mjs";
import { CHARACTER_SHAPES, drawCharacterShape } from "./characterShapes.mjs";
import { BODY_3D_DEPTH, BODY_3D_PHOTO_BULGE, BODY_3D_EDGE_DEPTH, BODY_3D_SURFACE, BODY_3D_PHOTO_SCALE, bodyDomeDepth, body3DProfile, body3DContainWindow, body3DOutline, bodyViewExtent, canExtrudeHollowBody } from "./body3DGeometry.mjs";
import { DEEP_BODY_FIXTURE, narrowBodyFixture } from "../../../tests/fixtures/body3DShapes.mjs";

/** 실제 캐릭터 경로를 좌표로 샘플링해 귀/골짜기가 있는 외곽도 브라우저 없이 검증한다. */
function characterOutline(id) {
  const points=[];
  const ctx={
    moveTo(x,y) { points.push({x,y}); },lineTo(x,y) { points.push({x,y}); },closePath() {},
    bezierCurveTo(ax,ay,bx,by,x,y) {
      const start=points.at(-1);
      for (let i=1;i<=5;i++) {
        const t=i/5,u=1-t;
        points.push({x:u*u*u*start.x+3*u*u*t*ax+3*u*t*t*bx+t*t*t*x,
          y:u*u*u*start.y+3*u*u*t*ay+3*u*t*t*by+t*t*t*y});
      }
    },
  };
  drawCharacterShape(ctx,id,.2,.15,.6,.7);
  if (Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y)<.0001) points.pop();
  const value={color:"#eab0c5",points};assert.equal(outlineError(value),"",id);return value;
}
const deep={color:"#123456",points:[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.65,y:.9},
  {x:.65,y:.3},{x:.35,y:.3},{x:.35,y:.9},{x:.1,y:.9}]};
const shapes=[...["ROUND","JAR","SQUARE"].map(kind=>[kind,basicBodyOutline(kind)]),
  ...CHARACTER_SHAPES.map(([id])=>[id,characterOutline(id)]),["deep",deep]];

test("격자보다 얇은 테두리에서도 바깥면과 안쪽 벽의 연결 높이를 정확히 유지한다",()=>{
  const square=size=>[{x:-size,y:-size},{x:size,y:-size},{x:size,y:size},{x:-size,y:size}];
  const outer=square(.8),distance=(p,poly)=>Math.min(...poly.map((a,i)=>{
    const b=poly[(i+1)%poly.length],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
  }));
  for(const width of [1/240,2/240,3/240]){
    const inner=square(.8-width),height=smoothedDomeField(outer,inner,distance);
    for(let i=0;i<=20;i++){
      const y=-.6+i*.06;
      assert.ok(Math.abs(height({x:.8,y})-BODY_3D_EDGE_DEPTH/2)<1e-10);
      assert.ok(Math.abs(height({x:.8-width,y})-BODY_3D_DEPTH/2)<1e-10);
      assert.ok(Math.abs(height({x:.8-width/2,y})-bodyDomeDepth(.5))<1e-10);
    }
  }
});

test("최대 96점의 굴곡과 역방향 외곽에서도 계산량을 제한하고 양쪽 면을 바깥으로 향하게 한다",()=>{
  const value={color:"#ffffff",points:Array.from({length:96},(_,i)=>{
    const angle=i*Math.PI/48,r=i%2?.3:.34;return {x:.5+r*Math.cos(angle),y:.5+r*Math.sin(angle)};
  })};
  for (const points of [value.points,value.points.toReversed()]) {
    const geometry=roundedBodyGeometry({...value,points}),material=new MeshBasicMaterial(),mesh=new Mesh(geometry,material);
    mesh.updateMatrixWorld();
    assert.ok(geometry.index.count/3<40000);
    for (const sign of [1,-1]) {
      const hits=new Raycaster(new Vector3(0,0,sign*3),new Vector3(0,0,-sign)).intersectObject(mesh);
      assert.ok(hits.length>0);assert.ok(Math.abs(hits[0].point.z-sign*geometry.userData.photoHeight({x:0,y:0}))<.002);
    }
    material.dispose();geometry.dispose();
  }
});

test("기본 틀과 캐릭터 12종은 유효한 곡면/법선을 만들고 좌표와 색상을 변경하지 않는다",()=>{
  for (const [name,value] of shapes) {
    const snapshot=structuredClone(value),geometry=roundedBodyGeometry(value);
    const position=geometry.attributes.position,normal=geometry.attributes.normal;
    assert.ok([...position.array,...normal.array].every(Number.isFinite),name);
    assert.ok(geometry.index.count>0 && geometry.index.count/3<40000,name);
    assert.ok(geometry.boundingBox.max.z<=BODY_3D_DEPTH/2+BODY_3D_PHOTO_BULGE+1e-6,name);
    assert.ok(geometry.boundingBox.min.z>=-BODY_3D_DEPTH/2-BODY_3D_PHOTO_BULGE-1e-6,name);
    assert.ok(BODY_3D_SURFACE>geometry.boundingBox.max.z,name);
    for (let i=0;i<normal.count;i++) assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.5,`${name}: normal ${i} at ${position.getX(i)},${position.getY(i)},${position.getZ(i)}`);
    assert.deepEqual(value,snapshot);geometry.dispose();
  }
});

test("둥근 몸통은 앞뒤가 대칭으로 봉긋하고 가장자리에는 얇은 연결 띠만 남긴다",()=>{
  const geometry=roundedBodyGeometry(basicBodyOutline("ROUND")),p=geometry.attributes.position;
  const levels=new Set(),coordinates=new Set();
  for (let i=0;i<p.count;i++) {
    levels.add(Math.round(Math.abs(p.getZ(i))*1e5));
    coordinates.add(`${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`);
  }
  assert.ok(levels.size>13); // 앞뒤 사진 면도 단일 평면이 아닌 실제 곡면이다.
  for (let i=0;i<p.count;i++) {
    // 절단면은 옆벽 대각선에 따라 추가 점이 달라진다. 바닥 경계 대칭은 body3DBase 테스트로 별도 확인한다.
    if(Math.abs(p.getY(i)-geometry.userData.flatBase.plane)<1e-6)continue;
    const z=Math.abs(p.getZ(i));
    assert.ok(coordinates.has(`${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${z.toFixed(5)}`));
    // 0과 -0의 문자열 차이는 정점이 아닌 표현 차이이므로 경계는 별도로 확인한다.
    if(z>1e-6) assert.ok(coordinates.has(`${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${(-z).toFixed(5)}`));
  }
  assert.ok(geometry.boundingBox.max.z-geometry.boundingBox.min.z>BODY_3D_DEPTH+.2);
  geometry.dispose();
});

test("실제 곡면도 테두리 근처는 얇고 앞뒤 사진 판은 이전보다 바깥으로 나온다",()=>{
  const geometry=roundedBodyGeometry(basicBodyOutline("ROUND")),material=new MeshBasicMaterial(),mesh=new Mesh(geometry,material);
  mesh.updateMatrixWorld();
  for(const sign of [1,-1]) {
    const edge=new Raycaster(new Vector3(.69,-.04,sign*3),new Vector3(0,0,-sign)).intersectObject(mesh);
    const center=new Raycaster(new Vector3(0,-.04,sign*3),new Vector3(0,0,-sign)).intersectObject(mesh);
    assert.ok(edge.length>0 && center.length>0);
    assert.ok(Math.abs(edge[0].point.z)<.04);
    assert.ok(Math.abs(center[0].point.z)>BODY_3D_DEPTH/2+.1);
  }
  const p=geometry.attributes.position;
  assert.ok([...p.array].filter((_,i)=>i%3===2).some(z=>Math.abs(Math.abs(z)-BODY_3D_EDGE_DEPTH/2)<1e-6));
  material.dispose();geometry.dispose();
});

test("사진 자리의 앞뒤 면은 통통하게 부풀고 빈 틀에는 실제 통과하는 구멍이 있다",()=>{
  const material=new MeshBasicMaterial(),ray=new Raycaster(new Vector3(0,0,3),new Vector3(0,0,-1));
  for (const kind of ["ROUND","JAR","SQUARE"]) {
    const value=basicBodyOutline(kind),full=roundedBodyGeometry(value),hollow=roundedBodyGeometry(value,true);
    const solidMesh=new Mesh(full,material),emptyMesh=new Mesh(hollow,material);
    solidMesh.updateMatrixWorld();emptyMesh.updateMatrixWorld();
    const hits=ray.intersectObject(solidMesh);
    assert.ok(hits.length>0,kind);assert.ok(hits[0].point.z>BODY_3D_DEPTH/2+.08,kind);
    assert.equal(full.groups.length,2);assert.equal(hollow.groups.length,1);
    assert.equal(ray.intersectObject(emptyMesh).length,0,kind);
    full.dispose();hollow.dispose();
  }
  material.dispose();
});

test("오목한 골짜기 바깥을 덮지 않고 깊은 틀의 사진 창도 안쪽으로 보정한다",()=>{
  const geometry=roundedBodyGeometry(deep),material=new MeshBasicMaterial(),mesh=new Mesh(geometry,material);
  mesh.updateMatrixWorld();
  assert.equal(new Raycaster(new Vector3(0,-.5,3),new Vector3(0,0,-1)).intersectObject(mesh).length,0);
  assert.ok(new Raycaster(new Vector3(-.65,-.5,3),new Vector3(0,0,-1)).intersectObject(mesh).length>0);
  const safe=body3DProfile(deep),hollow=roundedBodyGeometry(deep,true);
  assert.equal(safe.photoMode,"CONTOURS");assert.ok(safe.photoOutline.length>4);assert.equal(canExtrudeHollowBody(safe),true);
  hollow.dispose();
  assert.throws(()=>roundedBodyGeometry({points:[],color:"#ffffff"}),/Unsupported outline/);
  material.dispose();geometry.dispose();
});

test("가는 팔다리와 깊은 굴곡의 원본을 보존하고 사진 창을 실제 몸통 안에 둔다",()=>{
  for(const value of [narrowBodyFixture(),DEEP_BODY_FIXTURE]) {
    const snapshot=structuredClone(value),profile=body3DProfile(value),geometry=roundedBodyGeometry(value);
    assert.equal(profile.photoSafe,true);assert.equal(canExtrudeHollowBody(profile),true);
    assert.ok(profile.renderOutline.length<=384);assert.ok(geometry.index.count/3<40000);
    assert.ok([...geometry.attributes.position.array,...geometry.attributes.normal.array].every(Number.isFinite));
    assert.deepEqual(value,snapshot);geometry.dispose();
  }
});

test("3D 곡선은 원래 경계에서 3px 이내이며 원본 좌표를 움직이지 않는다",()=>{
  for(const value of [basicBodyOutline("SQUARE"),narrowBodyFixture(),DEEP_BODY_FIXTURE]) {
    const snapshot=structuredClone(value),render=body3DProfile(value).renderOutline;
    for(const p of render) {
      let nearest=Infinity;
      for(let i=0;i<value.points.length;i++) {
        const a=value.points[i],b=value.points[(i+1)%value.points.length],dx=b.x-a.x,dy=b.y-a.y;
        const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
        nearest=Math.min(nearest,Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy));
      }
      assert.ok(nearest<=3/480+1e-8);
    }
    assert.deepEqual(value,snapshot);
  }
});

test("전체 보기 사진은 가로/세로 비율을 유지하며 보정된 3D 창 안에 모두 들어간다",()=>{
  for(const value of [narrowBodyFixture(),DEEP_BODY_FIXTURE]) for(const ratio of [.5,1,2]) {
    const profile=body3DProfile(value),frame={width:ratio,height:1},snapshot=structuredClone([value,frame]);
    const fitted=body3DContainWindow(profile,frame),w=profile.window,cx=w.x+w.width/2,cy=w.y+w.height/2;
    assert.ok(fitted.width>0);assert.ok(Math.abs(fitted.width/fitted.height-ratio)<1e-8);
    const corners=[{x:fitted.x,y:fitted.y},{x:fitted.x+fitted.width,y:fitted.y},
      {x:fitted.x+fitted.width,y:fitted.y+fitted.height},{x:fitted.x,y:fitted.y+fitted.height}];
    const scaled=corners.map(p=>({x:cx+(p.x-cx)*profile.photoScale,y:cy+(p.y-cy)*profile.photoScale}));
    assert.equal(profile.photoContours.some(p=>canExtrudeHollowBody({...profile,renderOutline:p.map(p=>({x:p.x/480,y:p.y/480})),
      photoContours:[scaled],photoOutline:scaled})),true);
    assert.deepEqual([value,frame],snapshot);
  }
});

test("균일 높이 보정은 거리 변화의 주름을 줄이고 사진 판/테두리 높이를 보존한다",()=>{
  const square=size=>[{x:-size,y:-size},{x:size,y:-size},{x:size,y:size},{x:-size,y:size}];
  const outer=square(.8),inner=square(.4),snapshot=structuredClone([outer,inner]);
  const distance=(p,polygon)=>Math.min(...polygon.map((a,i)=>{
    const b=polygon[(i+1)%polygon.length],dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
  }));
  const height=smoothedDomeField(outer,inner,distance);
  for(const p of outer) assert.equal(height(p),BODY_3D_EDGE_DEPTH/2);
  for(const p of inner) assert.equal(height(p),BODY_3D_DEPTH/2);
  const before=[.58,.6,.62].map(y=>{
    const p={x:.6,y},edge=distance(p,outer);return bodyDomeDepth(edge/(edge+distance(p,inner)));
  }),after=[.58,.6,.62].map(y=>height({x:.6,y}));
  const bend=levels=>Math.abs(levels[0]-2*levels[1]+levels[2]);
  assert.ok(bend(after)<bend(before));
  assert.deepEqual([outer,inner],snapshot);
});

test("안전한 사진 창의 실물 판과 빈 구멍은 앞뒤에서 일치하고 복잡한 곡면도 대칭이다",()=>{
  for(const value of [narrowBodyFixture(),DEEP_BODY_FIXTURE]) {
    const profile=body3DProfile(value),full=roundedBodyGeometry(value),hollow=roundedBodyGeometry(value,true);
    const material=new MeshBasicMaterial(),solid=new Mesh(full,material),empty=new Mesh(hollow,material);
    solid.updateMatrixWorld();empty.updateMatrixWorld();
    const fitted=body3DContainWindow(profile,{width:1,height:1}),w=profile.window,cx=w.x+w.width/2,cy=w.y+w.height/2;
    const center={x:cx+(fitted.x+fitted.width/2-cx)*profile.photoScale,y:cy+(fitted.y+fitted.height/2-cy)*profile.photoScale};
    for(const sign of [1,-1]) {
      const ray=new Raycaster(new Vector3((center.x/480-.5)*2,(.5-center.y/480)*2,sign*3),new Vector3(0,0,-sign));
      const hits=ray.intersectObject(solid);
      assert.ok(hits.length>0);
      const expected=full.userData.photoHeight({x:(center.x/480-.5)*2,y:(.5-center.y/480)*2});
      assert.ok(Math.abs(hits[0].point.z-sign*expected)<.003);
      assert.equal(ray.intersectObject(empty).length,0);
    }
    const p=full.attributes.position,coordinates=new Set();
    for(let i=0;i<p.count;i++) coordinates.add(`${p.getX(i).toFixed(6)},${p.getY(i).toFixed(6)},${p.getZ(i).toFixed(6)}`);
    for(let i=0;i<p.count;i++) {
      if(Math.abs(p.getY(i)-full.userData.flatBase.plane)<1e-6)continue;
      assert.ok(coordinates.has(`${p.getX(i).toFixed(6)},${p.getY(i).toFixed(6)},${(-p.getZ(i)).toFixed(6)}`));
    }
    full.dispose();hollow.dispose();material.dispose();
  }
});

test("새 곡면의 실제 정점도 회전/기울기/세로 화면에서 카메라 범위 안에 들어간다",()=>{
  const group=new Group();
  for (const kind of ["ROUND","JAR","SQUARE","characterCat"]) {
    const value=shapes.find(([name])=>name===kind)[1],geometry=roundedBodyGeometry(value),p=geometry.attributes.position;
    for (const aspect of [.75,1,1.5]) for (const yaw of [0,.8,Math.PI/2,2.5,Math.PI])
      for (const pitch of [-2*Math.PI,-Math.PI,-2,-Math.PI/2,-.55,0,.55,Math.PI/2,2,Math.PI,2*Math.PI]) {
      const view=bodyViewExtent(body3DOutline(value),yaw,pitch,aspect);
      const camera=new OrthographicCamera(-view*aspect,view*aspect,view,-view,.1,20);
      camera.position.set(0,0,5);camera.updateMatrixWorld();group.rotation.set(pitch,yaw,0);group.updateMatrixWorld();
      for (let i=0;i<p.count;i++) {
        const projected=group.localToWorld(new Vector3().fromBufferAttribute(p,i)).project(camera);
        assert.ok(Math.abs(projected.x)<1 && Math.abs(projected.y)<1,kind);
      }
    }
    geometry.dispose();
  }
});
