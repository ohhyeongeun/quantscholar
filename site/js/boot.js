// 첫 그림이 나오기 전에 저장해 둔 화면 설정을 적용합니다(밝기가 깜빡이지 않게). 모듈이 아닌 일반 스크립트입니다.
(function () {
  try {
    var theme = localStorage.getItem('qs-theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    if (localStorage.getItem('qs-updown') === 'us') document.documentElement.dataset.updown = 'us';
  } catch (e) {
    /* 저장소를 못 쓰는 브라우저: 기본 화면 */
  }
})();
