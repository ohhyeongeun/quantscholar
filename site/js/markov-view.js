// Interactive redraws from the equations, not copied lecture graphics.
import { mountChart, niceTicks } from './chart.js';
import { discretizeGrowth, markovTree, markovConsol, simulateGrowth, markovExercise } from './quant/markov-asset.js';

const REF='https://python.quantecon.org/markov_asset.html';
const curve=(name,x,y)=>({name,points:x.map((v,i)=>[v,y[i]])});
const graph=(id,title)=>`<div class="card"><h3>${title}</h3><div id="ma-${id}"></div></div>`;
const input=(id,caption,value,attrs)=>`<label class="fld"><span>${caption}</span><input id="ma-${id}" type="number" value="${value}" ${attrs}></label>`;
const format=x=>Number(x).toFixed(6);
const cite='<p class="cite">Sargent &amp; Stachurski · QuantEcon §142 · <a href="'+REF+'" target="_blank" rel="noopener noreferrer">원문 및 그림</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0 (원문)</a></p>';

export function mountMarkovAsset(box) {
  box.innerHTML=`<article class="card">
    <h2>유한상태 마르코프 자산가격 모형</h2>
    <p class="hint">토머스 사전트와 존 스타추르스키의 공개 강의 모형을 수식에서 새로 구현했습니다. 실제 시장 전망이 아닌 가상 경제의 계산입니다.</p>
    ${cite}
    <div class="fields">
    ${input('seed','난수 시드',42,'min="0" max="4294967295" step="1"')}
    ${input('beta','위험 중립 할인 계수',.9,'min="0.01" max="0.99" step="0.01"')}
    ${input('strike','영구채 옵션 행사가',40,'min="0" max="10000" step="1"')}
    <button type="button" id="ma-reset">원문 설정으로 복원</button></div>
    <p id="ma-error" role="alert" class="hint"></p>
    <h3>142.3.3 배당 성장 경로</h3>
    <p class="hint">7개 상태, 지속성 0.96, 충격 표준편차 0.25, 80기간. 원문은 난수 시드를 고정하지 않아 경로는 달라질 수 있습니다.</p>
    <div class="grid two">${graph('x','Xₜ')}${graph('g','gₜ')}${graph('d','dₜ')}${graph('log','log dₜ')}</div>
    <h3>142.3.4 위험 중립 가격·배당 비율</h3><p class="hint">25개 상태, 지속성 0.96, 충격 표준편차 0.02. 할인 계수의 원문 기본값은 0.9입니다.</p>
    <div id="ma-neutral"></div>
    <h3>142.4.1 위험 회피에 따른 루카스 트리</h3><p class="hint">25개 상태, 지속성 0.9, 충격 표준편차 0.02, 할인 계수 0.96.</p>
    <div id="ma-tree"></div>
    <h3>142.4.3 영구채와 무기한 콜옵션</h3><p class="hint">25개 상태, 지속성 0.9, 충격 표준편차 0.02, 할인 계수 0.9, 위험 회피 2, 이표 1.</p>
    <div id="ma-option"></div>
    <h3>연습 142.2 영구채와 콜옵션</h3>
    <div id="ma-exercise"></div>
    <div class="table-wrap"><table class="data"><thead><tr><th>성장 인자</th><th class="num">가격·배당 비율</th><th class="num">영구채</th><th class="num">콜옵션</th></tr></thead><tbody id="ma-table"></tbody></table></div>
    <h3>연습 142.3 행사 기간 비교</h3><div id="ma-finite"></div>
    <p class="hint">모든 그림은 브라우저에서 다시 계산한 값입니다. 원문과 같은 가정·축을 사용하며, 사이트의 차트 디자인을 적용했습니다.</p>
    ${cite}
    </article>`;
  const $=id=>box.querySelector('#ma-'+id);
  const draw=(id,series,digits=3)=>{
    const xs=series.flatMap(s=>s.points.map(p=>p[0]));
    mountChart($(id),series,{height:220,xLabel:x=>x.toFixed(digits),xTicks:niceTicks(Math.min(...xs),Math.max(...xs),4)});
  };
  function render(){
    const seed=$('seed').valueAsNumber,beta=$('beta').valueAsNumber,strike=$('strike').valueAsNumber;
    $('error').textContent='';
    try{
      const time=simulateGrowth({seed}),t=time.x.map((_,i)=>i);
      for(const key of ['x','g','d','log'])draw(key,[curve(key,t,time[key])],0);
      const neutral=discretizeGrowth({rho:.96});
      draw('neutral',[curve('v',neutral.states,markovTree({...neutral,beta,gamma:0}))]);
      const model=discretizeGrowth();
      draw('tree',[1.2,1.4,1.6,1.8,2].map(gamma=>curve('γ = '+gamma.toFixed(1),model.states,markovTree({...model,beta:.96,gamma}))));
      const o=markovConsol({...model,beta:.9,strike});
      draw('option',[curve('consol price',model.states,o.bond),curve('call option',model.states,o.option)]);
      const ex=markovExercise();
      draw('exercise',[curve('consol',ex.states,ex.bond),curve('call option',ex.states,ex.option)]);
      draw('finite',[curve('k = 5',ex.states,ex.finite5),curve('k = 25',ex.states,ex.finite25)]);
      $('table').innerHTML=ex.states.map((v,i)=>`<tr><td>${v.toFixed(3)}</td><td class="num">${format(ex.tree[i])}</td><td class="num">${format(ex.bond[i])}</td><td class="num">${format(ex.option[i])}</td></tr>`).join('');
    }catch(e){
      if(!(e instanceof RangeError))throw e;
      $('error').textContent=e.message;
      for(const id of ['x','g','d','log','neutral','tree','option','exercise','finite','table'])$(id).replaceChildren();
    }
  }
  box.addEventListener('change',render);
  $('reset').addEventListener('click',()=>{$('seed').value=42;$('beta').value=.9;$('strike').value=40;render();});
  return render;
}
