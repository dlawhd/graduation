// 입체 표면에 쓸 사진 선택 동작을 확인한다.
import test from "node:test";
import assert from "node:assert/strict";
import {draftTextureUrls, openTextureSource} from "./textureSource.mjs";
test("인증된 텍스처 경로만 읽고 Blob URL은 한 번 해제한다",async()=>{
  const calls=[],revoked=[];
  const source=await openTextureSource("https://storage.test/expired","/api/v1/jars/12/design/texture?part=IMAGE",{
    fetchBlob:async path=>{calls.push(path);return new Blob(["png"],{type:"image/png"});},
    createObjectURL:()=>"blob:local",revokeObjectURL:url=>revoked.push(url)});
  assert.equal(source.url,"blob:local");source.dispose();source.dispose();
  assert.equal(calls.length,1);assert.deepEqual(revoked,["blob:local"]);
});
test("이전 서버/로컬 예시는 원래 URL을 유지한다",async()=>{
  const source=await openTextureSource("data:image/png,test",null);
  assert.equal(source.url,"data:image/png,test");source.dispose();
});
test("외부 주소·부정 경로에 인증정보를 보내지 않는다",async()=>{
  for(const path of ["https://evil.test/api/v1/jars/1/design/texture?part=IMAGE","/api/v1/jars/0/design/texture?part=IMAGE","/api/v1/jars/1/design/texture?part=OTHER"])
    await assert.rejects(openTextureSource("",path,{fetchBlob:()=>{throw new Error("must not call");}}),/Invalid texture path/);
});
test("요청 취소·잘못된 이미지·API 실패에는 Blob URL을 만들지 않는다",async()=>{
  const path="/api/v1/jars/1/design/texture?part=BODY",abort=new AbortController();abort.abort();
  await assert.rejects(openTextureSource("",path,{signal:abort.signal,fetchBlob:async()=>new Blob(["png"],{type:"image/png"})}),/Cancelled/);
  await assert.rejects(openTextureSource("",path,{fetchBlob:async()=>new Blob(["bad"],{type:"text/html"})}),/Invalid texture image/);
  await assert.rejects(openTextureSource("",path,{fetchBlob:async()=>{throw new Error("403");}}),/403/);
});

test("3D draft textures use authenticated content for original, AI and border", async () => {
  const base = "/api/v1/design-drafts/42";
  const bodyArtworkTextureUrl = base + "/original/content?part=BODY";
  const paths = selectedDesignType => draftTextureUrls({draftId:42, selectedDesignType, selectedGenerationId:216});
  assert.deepEqual(paths("BODY_ONLY"), {bodyArtworkTextureUrl});
  assert.deepEqual(paths("AI"), {bodyArtworkTextureUrl, imageTextureUrl:base + "/generations/216/content"});
  assert.deepEqual(paths("ORIGINAL"), {bodyArtworkTextureUrl, imageTextureUrl:base + "/original/content?part=ORIGINAL"});
  for (const url of [bodyArtworkTextureUrl, paths("AI").imageTextureUrl, paths("ORIGINAL").imageTextureUrl]) {
    const source = await openTextureSource("https://storage.test/file", url, {
      fetchBlob: async path => {
        assert.equal(path, url);
        return new Blob(["png"], {type:"image/png"});
      }
    });
    assert.match(source.url, /^blob:/);
    source.dispose();
  }
  for (const url of [base + "/generations/0/content", bodyArtworkTextureUrl + "&key=invalid", "https://external.test" + bodyArtworkTextureUrl]) {
    await assert.rejects(openTextureSource("",url), /Invalid texture path/);
  }
});
