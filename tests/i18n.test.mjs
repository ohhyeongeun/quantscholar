// 언어 고르기와 문구 옮기기
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANG, LOCALE, pickLang } from '../site/js/lang.js';
import { build, tr } from '../site/js/i18n-dom.js';
import en from '../site/js/i18n/en.js';
import zh from '../site/js/i18n/zh.js';
import { ago, bigKr } from '../site/js/format.js';

const HANGUL = /[\uac00-\ud7a3]/;
const slots = (s) => (s.match(/\{\d\}/g) ?? []).sort().join();

test('Node에서는 늘 한국어', () => {
  assert.equal(LANG, 'ko');
  assert.equal(LOCALE, 'ko-KR');
  assert.equal(bigKr(3.4e11), '3,400억');
  assert.equal(ago('2026-12-25T00:00:00Z', Date.parse('2026-12-25T00:05:00Z')), '5분 전');
});

test('고른 언어를 먼저, 없으면 브라우저 언어, 모르는 언어는 영어', () => {
  assert.equal(pickLang('zh', ['ko-KR']), 'zh');
  assert.equal(pickLang(null, ['zh-TW', 'en']), 'zh');
  assert.equal(pickLang(null, ['ko-KR']), 'ko');
  assert.equal(pickLang('xx', ['fr-FR']), 'en');
  assert.equal(pickLang(null, []), 'ko');
});

test('영어·중국어 사전은 같은 키를 갖고, 자리 표시와 한글이 맞다', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const [k, v] of Object.entries(en)) {
    assert.equal(slots(v), slots(k), `en: ${k}`);
    assert.equal(slots(zh[k]), slots(k), `zh: ${k}`);
    assert.ok(!HANGUL.test(v) && !HANGUL.test(zh[k]), `한글이 남음: ${k}`);
  }
});

test('값이 들어간 문구도 통째로 옮긴다', () => {
  build(en);
  assert.equal(tr('시장 한눈에'), 'Market overview');
  assert.equal(
    tr('코스피는 0.97% 올랐습니다. 큰 종목 200개 중에도 오른 종목이 더 많았습니다'),
    'KOSPI rose 0.97%. Among the 200 largest stocks, too, more were rising'
  );
  assert.equal(tr('더 보기 (49개 남음)'), 'Show more (49 left)');
  // 이름 끝의 '원'·'년'은 숫자가 아니면 옮기지 않습니다.
  assert.equal(tr('에스원'), null);
  assert.equal(tr('삼성전자'), null);
  build(zh);
  assert.equal(tr('시장 한눈에'), '市场概览');
});
