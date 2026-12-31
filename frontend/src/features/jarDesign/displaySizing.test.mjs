// 미리보기 표시 크기 동작을 확인한다.
import { getDesignIntro } from './designPageView.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('사진 위에서 직접 배치하고 원래 위치로 복원할 수 있다',()=>{
  const editor=readFileSync(new URL('./components/PhotoFrameEditor.jsx',import.meta.url),'utf8');
  assert.match(editor,/data-corner=\{corner\}/);
  assert.match(editor,/처음 위치로/);
  assert.doesNotMatch(editor,/data-photo-adjustments|type="range"|저금통 없이 이미지만 사용하기|이미지 전체 보기|잘라서 꽉 채우기/);
  assert.ok(editor.includes('setFrame(coverPhotoFrame(body.window, source))'));
});

test('운영 저금통 선택기는 검색과 분류를 제공하고 이전 신규 배지를 숨긴다',()=>{
  const picker=readFileSync(new URL('./components/JarBodyPicker.jsx',import.meta.url),'utf8');
  assert.ok(!picker.includes('새 동물 친구'));assert.ok(!picker.includes('NEW'));
  assert.match(picker,/filterJarBodies/);
  assert.match(picker,/모양 검색/);
});

test('사진 배치의 양쪽 제목을 이미지 밖에 두고 비교 영역을 같은 정사각형으로 맞춘다',()=>{
  const editor=readFileSync(new URL('./components/PhotoFrameEditor.jsx',import.meta.url),'utf8');
  assert.ok(editor.includes('data-photo-comparison'));
  assert.ok(editor.includes('data-photo-applied-stage className="grid aspect-square place-items-center'));
  assert.ok(editor.indexOf('적용하면 이렇게 보여요')<editor.indexOf('data-photo-applied-stage'));
  assert.ok(editor.includes('relative mx-auto w-full max-w-[420px]'));
  assert.ok(editor.includes('id="photo-drag-help" className="mt-2'));
});

test('도형 분류 탭에는 이름만 표시하고 그림 담기 카드 밑선도 맞춘다',()=>{
  const source=path=>readFileSync(new URL(path,import.meta.url),'utf8');
  const dialog=source('./components/ShapeSelectionDialog.jsx'),css=source('./bodyWorkshop.css'),page=source('../../pages/JarDesignNewPage.jsx');
  assert.ok(dialog.includes('>{label}</button>'));
  assert.ok(!dialog.includes('{label} · {count}'));
  assert.ok(css.includes('.image-input-studio .studio-workspace { align-items: stretch; }'));
  assert.ok(css.includes('.studio-editor:not([hidden])'));
  assert.ok(page.includes('className="studio-editor min-w-0"'));
});

test('틀 그림판의 보조 안내는 제거하고 도구 설명과 사진 그림판 안내는 유지한다',()=>{
  const canvas=readFileSync(new URL('./components/JarDesignCanvas.jsx',import.meta.url),'utf8');
  assert.ok(!canvas.includes('닫힌 테두리로 연결된 틀 / 점선 안쪽에 그려주세요'));
  assert.ok(!canvas.includes('그린 테두리의 색과 굵기를 그대로 담아요.'));
  assert.match(canvas, /<details[^>]*>[\s\S]*선택한 도구 사용법[\s\S]*id=\{helpId\}[^>]*>\{help\}<\/p>/);
  assert.ok(canvas.includes('{!studioLayout && !isBody && <p'));
  assert.match(canvas, /<fieldset[^>]*className="studio-tools[^>]+>[\s\S]*?\{toolHelp\}[\s\S]*?<\/fieldset>/);
  assert.ok(canvas.includes('480 × 480px PNG로 저장할 수 있어요.'));
  assert.ok(canvas.includes('Ctrl+Z로 최대 25단계까지 되돌리고 Ctrl+Shift+Z로 다시 실행할 수 있어요.'));
});

test('완성 커스텀 저금통의 확대 상한과 쪽지 버튼 위치는 기존 기본 테마와 분리한다',()=>{
  const detail=readFileSync(new URL('../jarDetail/components/JarVisual.jsx',import.meta.url),'utf8');
  const list=readFileSync(new URL('../../pages/JarsPage.jsx',import.meta.url),'utf8');
  assert.match(detail,/aspect-square w-full max-w-\[420px\]/);
  assert.match(detail,/hasCustomDesign \? "-bottom-7" : "bottom-2"/);
  assert.match(detail,/h-\[320px\] w-\[260px\]/);
  // 카드형 보관함에서는 230px 이미지 영역을 쓰며 상세의 확대 상한은 그대로 유지한다.
  const shelf=readFileSync(new URL('./jarShelf.css',import.meta.url),'utf8');
  assert.ok(list.includes('jar-shelf-cover'));
  assert.match(shelf,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(shelf,/--jar-shelf-cover-height:230px/);
  assert.match(shelf,/\.jar-shelf-cover\s*\{[^}]*height:var\(--jar-shelf-cover-height\)/);
});

test('준비된 모양은 한 페이지에 6개씩 표시하고 작은 화면에서는 미리보기를 아래에 둔다',()=>{
  const css=readFileSync(new URL('./jarBodyPicker.css',import.meta.url),'utf8');
  const picker=readFileSync(new URL('./components/JarBodyPicker.jsx',import.meta.url),'utf8');
  assert.ok(picker.includes('const PAGE_SIZE = 6'));
  assert.ok(picker.includes('bodies.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)'));
  assert.ok(css.includes('repeat(3, minmax(0, 1fr))'));
  assert.ok(css.includes('.catalog-layout { grid-template-columns: 1fr; }'));
  assert.match(picker,/aria-label="선택한 저금통 미리보기"/);
  assert.match(picker,/이 모양으로 시작하기/);
});

test('제작 화면은 단계 설명과 저장 오류 복구를 표시한다',()=>{
  const page=readFileSync(new URL('../../pages/JarDesignNewPage.jsx',import.meta.url),'utf8');
  assert.doesNotMatch(page, /만들기 도움말|이 브라우저에 작업을 저장했어요/);
  assert.match(page, /onClick=\{early\.retry\}[^>]*>다시 저장/);
  assert.match(page, /const stepIntro = getDesignIntro/);
  assert.equal(getDesignIntro({ imageStep: true })[1], '직접 그리거나 사진을 골라 저금통을 채워요.');
  assert.equal(getDesignIntro({ imageStep: true, imageOnly: true })[1],
    '사진 한 장을 고르거나 직접 그린 그림을 저금통의 모습으로 사용해요.');
  assert.equal(getDesignIntro({ draftId: 1, bodyOnlyDraft: true })[0], '이 모양 그대로 마무리해요');
});

test('회전 안내는 작게 줄이되 두 방향 버튼과 설명을 유지한다',()=>{
  const viewer=readFileSync(new URL('./components/CustomJarBody3D.jsx',import.meta.url),'utf8');
  assert.ok(viewer.includes('data-rotation-controls'));
  assert.equal((viewer.match(/h-8 w-8 shrink-0/g)||[]).length,2);
  assert.ok(viewer.includes('3D 왼쪽으로 돌리기'));assert.ok(viewer.includes('3D 오른쪽으로 돌리기'));
  assert.ok(viewer.includes('드래그로 돌려보기'));
});
