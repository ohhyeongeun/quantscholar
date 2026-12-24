// 연구실 화면을 아주 작은 가짜 DOM으로 그려 보고, 기본값으로 계산이 오류 없이 나오는지 확인합니다.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function fakeDocument() {
  const els = new Map();
  const make = (id, value = '') => {
    const el = { id, value, innerHTML: '', listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } };
    els.set(id, el);
    return el;
  };
  const root = make('view-lab');
  let html = '';
  Object.defineProperty(root, 'innerHTML', {
    get: () => html,
    set(v) {
      html = v;
      for (const m of v.matchAll(/<input id="([^"]+)"[^>]*?value="([^"]*)"/g)) make(m[1], m[2]);
      for (const m of v.matchAll(/<(?:article|div)[^>]*id="([^"]+)"/g)) if (!els.has(m[1])) make(m[1]);
    }
  });
  return { getElementById: (id) => els.get(id) ?? null, els, root };
}

test('연구실: 네 계산기가 기본값으로 숫자를 내고, 잘못된 입력은 오류 문장으로 보여 줌', async () => {
  const doc = fakeDocument();
  globalThis.document = doc;
  const { renderLab } = await import('../site/js/lab.js');
  renderLab(doc.root);
  for (const id of ['o-out', 'b-out', 'v-out', 'p-out']) {
    const html = doc.getElementById(id).innerHTML;
    assert.ok(html.length > 50, id);
    assert.doesNotMatch(html, /class="error"|NaN|undefined/, id);
  }
  assert.match(doc.getElementById('o-out').innerHTML, /9\.4134/); // S=K=100, σ=20%, T=1, r=3% 콜
  assert.match(doc.getElementById('p-out').innerHTML, /<svg/);

  doc.getElementById('v-k').value = '1'; // 할인율 < 영구 성장률
  doc.getElementById('lab-value').listeners.input();
  assert.match(doc.getElementById('v-out').innerHTML, /class="error"/);
  delete globalThis.document;
});
