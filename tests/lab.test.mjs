// 연구실 화면을 아주 작은 가짜 DOM으로 그려 보고, 기본값으로 계산이 오류 없이 나오는지 확인합니다.
import assert from 'node:assert/strict';
import { test } from 'node:test';

function fakeDocument(rootId = 'view-lab') {
  const els = new Map();
  const make = (id, value = '') => {
    const el = { id, value, innerHTML: '', listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } };
    els.set(id, el);
    return el;
  };
  const root = make(rootId);
  let html = '';
  Object.defineProperty(root, 'innerHTML', {
    get: () => html,
    set(v) {
      html = v;
      for (const m of v.matchAll(/<input id="([^"]+)"[^>]*?value="([^"]*)"/g)) make(m[1], m[2]);
      for (const m of v.matchAll(/<textarea id="([^"]+)"[^>]*>([^<]*)<\/textarea>/g)) make(m[1], m[2]);
      for (const m of v.matchAll(/<select id="([^"]+)"[^>]*>\s*<option value="([^"]*)"/g)) make(m[1], m[2]);
      for (const m of v.matchAll(/<(?:article|div)[^>]*id="([^"]+)"/g)) if (!els.has(m[1])) make(m[1]);
    }
  });
  return { getElementById: (id) => els.get(id) ?? null, els, root };
}

test('연구실: 다섯 계산기가 기본값으로 숫자를 내고, 잘못된 입력은 오류 문장으로 보여 줌', async () => {
  const doc = fakeDocument();
  globalThis.document = doc;
  const { renderLab } = await import('../site/js/lab.js');
  renderLab(doc.root);
  for (const id of ['o-out', 'b-out', 'v-out', 'p-out', 'd-out']) {
    const html = doc.getElementById(id).innerHTML;
    assert.ok(html.length > 50, id);
    assert.doesNotMatch(html, /class="error"|NaN|undefined/, id);
  }
  assert.match(doc.getElementById('o-out').innerHTML, /9\.4134/); // S=K=100, σ=20%, T=1, r=3% 콜
  assert.match(doc.getElementById('p-out').innerHTML, /<svg/);
  assert.match(doc.getElementById('p-out').innerHTML, /위험균형/);
  const d = doc.getElementById('d-out').innerHTML;
  assert.match(d, /GARCH/);
  assert.doesNotMatch(d, /—/); // 빈 값 없이 모든 칸이 숫자
  assert.match(d, /코니시–피셔/);
  assert.match(d, /<svg/);
  doc.getElementById('d-prices').value = '1, 2, 3';
  doc.getElementById('lab-data').listeners.input();
  assert.match(doc.getElementById('d-out').innerHTML, /80개 이상/);

  doc.getElementById('v-k').value = '1'; // 할인율 < 영구 성장률
  doc.getElementById('lab-value').listeners.input();
  assert.match(doc.getElementById('v-out').innerHTML, /class="error"/);
  delete globalThis.document;
});

test('검증실: 예시로 주장 확률·경쟁가설 순위가 나오고, 같은 원천 반복을 알림', async () => {
  const doc = fakeDocument('view-verify');
  globalThis.document = doc;
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const { renderVerify } = await import('../site/js/verify.js');
  renderVerify(doc.root);
  const claim = doc.getElementById('v-claim-out').innerHTML;
  assert.doesNotMatch(claim, /class="error"|NaN|undefined/);
  assert.match(claim, /\d+%/);
  assert.match(claim, /한 번만 셌습니다/); // 예시의 두 기사가 같은 익명 관계자를 원천으로 함
  const ach = doc.getElementById('v-ach-out').innerHTML;
  assert.match(ach, /1\. 실적 악화 우려/);
  assert.ok(store.has('quantscholar-verify'));
  delete globalThis.document;
  delete globalThis.localStorage;
});

test('질문 다듬기: 예시 질문으로 개념·깊이·확인 목록이 나오고, 입력이 그대로 화면에 섞이지 않음', async () => {
  const doc = fakeDocument('view-inquiry');
  globalThis.document = doc;
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const { renderInquiry } = await import('../site/js/inquiry-view.js');
  renderInquiry(doc.root);
  const out = doc.getElementById('q-out').innerHTML;
  assert.doesNotMatch(out, /class="error"|NaN|undefined/);
  assert.match(out, /Conditional Correlation/);
  assert.match(out, /깊이 더하기/);
  assert.match(out, /아직 확인할 것/);
  const t = doc.getElementById('q-text');
  t.value = '<img src=x onerror=alert(1)> 금리 인하가 좋을까';
  doc.root.listeners.input({ target: t });
  const out2 = doc.getElementById('q-out').innerHTML;
  assert.doesNotMatch(out2, /<img/);
  assert.match(out2, /&lt;img/);
  assert.ok(store.has('quantscholar-inquiry'));
  delete globalThis.document;
  delete globalThis.localStorage;
});
