// 첫 화면 칸의 순서와 표시 여부를 내 브라우저에 저장합니다. OpenBB Workspace의 위젯 배치 개념을 참고했습니다.
const KEY = 'qs-home-layout';
export const WIDGETS = { brief: '오늘의 요약', sentiment: '시장 심리', breadth: '큰 종목의 오늘', themes: '테마', heatmap: '시가총액 상위', latest: '최신 뉴스', stories: '여러 매체가 함께 전한 소식', upcoming: '다가오는 일정', macro: '미국 경제 지표' };

/** 저장된 값을 다듬습니다: 모르는 칸은 빼고, 새로 생긴 칸은 뒤에 붙입니다. */
export function cleanLayout(saved, ids = Object.keys(WIDGETS)) {
  const order = Array.isArray(saved?.order) ? [...new Set(saved.order)].filter((x) => ids.includes(x)) : [];
  const hidden = Array.isArray(saved?.hidden) ? ids.filter((x) => saved.hidden.includes(x)) : [];
  return { order: [...order, ...ids.filter((x) => !order.includes(x))], hidden };
}

export function moveItem(order, id, step) {
  const i = order.indexOf(id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const out = [...order];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function mountHomeLayout({ grid, button, panel }) {
  let layout;
  try {
    layout = cleanLayout(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    layout = cleanLayout(null);
  }
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(layout));
    } catch {
      /* 기억하지 못해도 이번에는 바꿉니다 */
    }
  };
  function apply() {
    for (const id of layout.order) {
      const card = grid.querySelector(`#${id}`);
      if (!card) continue;
      grid.append(card); // 화면 읽기 순서도 함께 바뀌게 실제 순서를 옮깁니다
      card.classList.toggle('off', layout.hidden.includes(id));
    }
  }
  function draw() {
    panel.innerHTML = `<h2>첫 화면 편집</h2><p class="hint">보일 칸을 고르고 순서를 바꾸세요. 이 브라우저에만 저장됩니다.</p>
      <ul class="layout-list">${layout.order
        .map((id, i) => `<li data-id="${id}"><label class="chk"><input type="checkbox" ${layout.hidden.includes(id) ? '' : 'checked'} /> <span>${WIDGETS[id]}</span></label>
          <span><button type="button" class="mini" data-step="-1" aria-label="위로" ${i ? '' : 'disabled'}>▲</button> <button type="button" class="mini" data-step="1" aria-label="아래로" ${i < layout.order.length - 1 ? '' : 'disabled'}>▼</button></span></li>`)
        .join('')}</ul><button type="button" class="mini" id="layout-reset">처음 배치로</button>`;
  }
  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) draw();
  });
  panel.addEventListener('change', (e) => {
    const id = e.target.closest('[data-id]')?.dataset.id;
    if (!id) return;
    layout.hidden = e.target.checked ? layout.hidden.filter((x) => x !== id) : [...layout.hidden, id];
    save();
    apply();
  });
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'layout-reset') layout = cleanLayout(null);
    else {
      const id = b.closest('[data-id]').dataset.id;
      layout.order = moveItem(layout.order, id, Number(b.dataset.step));
      requestAnimationFrame(() => panel.querySelector(`[data-id="${id}"] [data-step="${b.dataset.step}"]`)?.focus());
    }
    save();
    apply();
    draw();
  });
  apply();
}
