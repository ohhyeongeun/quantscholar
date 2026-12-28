import { mountChart, niceTicks } from './chart.js';
import { DSR_EXAMPLE, deflatedSharpeRatio, dsrSensitivity } from './quant/deflated-sharpe.js';

const fields = [
  ['annualSharpe', '선택 전략 연율 샤프 비율', 'step="0.01"'],
  ['annualTrialVariance', '시행 간 연율 샤프 분산', 'min="0" step="0.01"'],
  ['observationsPerYear', '연간 관측 수', 'min="1" step="1"'],
  ['observations', '선택 전략 관측 수', 'min="2" step="1"'],
  ['independentTrials', '유효 독립 시행 수', 'min="1" max="1000000" step="1"'],
  ['skewness', '수익률 왜도', 'step="0.1"'],
  ['kurtosis', '수익률 Pearson 첨도', 'min="1" step="0.1"']
];
const pct = x => (100*x).toFixed(2)+'%';

export function mountDsr(box) {
  box.innerHTML = `<article class="card">
    <h2>디플레이티드 샤프 비율 (DSR)</h2>
    <p class="hint">여러 백테스트 중 좋은 결과만 고를 때 생기는 과최적화와 수익률 비정규성을 함께 고려합니다. 기본값은 논문의 수치 예제입니다.</p>
    <p class="cite">Bailey &amp; López de Prado (2014) · <a href="https://doi.org/10.3905/jpm.2014.40.5.094" target="_blank" rel="noopener noreferrer">논문 DOI</a> · <a href="https://www.davidhbailey.com/dhbpapers/deflated-sharpe.pdf" target="_blank" rel="noopener noreferrer">저자 원문</a> · <a href="https://openalex.org/W3124863268" target="_blank" rel="noopener noreferrer">OpenAlex</a></p>
    <p class="hint">분산은 개별 수익률 분산이 아니라 시험한 전략들의 연율 샤프 비율 분산입니다. 첨도는 정규분포가 3인 Pearson 첨도입니다.</p>
    <div class="fields">${fields.map(([id,label,attrs])=>`<label class="fld"><span>${label}</span><input id="dsr-${id}" type="number" value="${DSR_EXAMPLE[id]}" ${attrs}></label>`).join('')}
    <button id="dsr-reset" type="button">논문 예제 값으로 복원</button></div>
    <p class="hint">독립 시행 수를 알 수 없으면 가정에 따른 민감도만 확인하세요. 서로 유사한 전략 수를 그대로 독립 시행 수로 볼 수 없습니다.</p>
    <p id="dsr-error" class="hint" role="alert"></p>
    <div id="dsr-results">
      <div class="table-wrap"><table class="data"><tbody>
      <tr><th>보정 샤프 유의도 (DSR)</th><td class="num" id="dsr-value"></td></tr>
      <tr><th>보정 전 유의도 (PSR, 기준 0)</th><td class="num" id="dsr-psr"></td></tr>
      <tr><th>연율 샤프 기준값</th><td class="num" id="dsr-hurdle"></td></tr>
      <tr><th>관측 주기 샤프 기준값</th><td class="num" id="dsr-period-hurdle"></td></tr>
      <tr><th>95% 유의도 기준</th><td id="dsr-verdict"></td></tr>
      </tbody></table></div>
      <h3>시행 수에 따른 보정 유의도 (%)</h3><div id="dsr-curve"></div>
      <h3>시행 수에 따른 연율 샤프 기준값</h3><div id="dsr-threshold"></div>
    </div>
    <p class="hint">통계적 유의도 모형이며 미래 수익 확률이나 수익 보장이 아닙니다. 시간 순서에 따른 표본 외 검증과 비용 검증을 대체하지 않습니다. 연율 변환은 관측 주기의 제곱근 규칙을 가정합니다.</p>
  </article>`;
  const $=id=>box.querySelector('#dsr-'+id);
  function render() {
    try {
      const input=Object.fromEntries(fields.map(([id])=>[id,$(id).valueAsNumber]));
      const r=deflatedSharpeRatio(input), curve=dsrSensitivity(input);
      $('error').textContent='';
      $('results').hidden=false;
      $('value').textContent=pct(r.dsr);
      $('psr').textContent=pct(r.psr);
      $('hurdle').textContent=r.annualHurdle.toFixed(4);
      $('period-hurdle').textContent=r.hurdle.toFixed(6);
      $('verdict').textContent=r.dsr>=.95?'기준 충족':'기준 미충족';
      const opts={height:240,xLabel:x=>String(Math.round(x)),xTicks:niceTicks(1,curve.at(-1).n,4)};
      mountChart($('curve'),[
        {name:'DSR',points:curve.map(v=>[v.n,100*v.dsr])},
        {name:'95%',dash:true,points:curve.map(v=>[v.n,95])}],{...opts,unit:'%'});
      mountChart($('threshold'),[{name:'SR₀',points:curve.map(v=>[v.n,v.annualHurdle])}],opts);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      $('error').textContent=e.message;
      $('results').hidden=true;
      for(const id of ['curve','threshold']) $(id).replaceChildren();
    }
  }
  box.addEventListener('change',render);
  $('reset').addEventListener('click',()=>{for(const [id] of fields) $(id).value=DSR_EXAMPLE[id];render();});
  return render;
}
