// 로딩 카드도 같은 스타일을 쓴다. 응답이 반영된 목록의 상세 링크만 실제 카드다.
function shelfCards(page, size) {
  const filter = size === undefined ? "" : `[data-page-size="${size}"]`;
  return page.locator(`.jar-shelf-grid:not([aria-busy="true"])${filter} a.jar-shelf-card[href]`);
}

module.exports = { shelfCards };
