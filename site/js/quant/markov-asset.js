// Finite-state discounted asset valuation. Independent implementation of the
// mathematical equations in Sargent & Stachurski, QuantEcon lecture 142.
// https://python.quantecon.org/markov_asset.html
import { normCdf } from './math.js';
import { inverse, matVec } from './linalg.js';

const ones = n => Array(n).fill(1);
const err = (a,b) => Math.max(...a.map((v,i)=>Math.abs(v-b[i])));

export function discretizeGrowth({n=25,rho=.9,sigma=.02}={}) {
  if (!Number.isInteger(n)||n<2||n>101||!Number.isFinite(rho)||Math.abs(rho)>=1||!(sigma>0&&Number.isFinite(sigma))) throw new RangeError('상태 수, 지속성, 충격 표준편차를 확인하세요.');
  const bound=3*sigma/Math.sqrt(1-rho*rho), step=2*bound/(n-1);
  const states=Array.from({length:n},(_,i)=>-bound+i*step);
  const P=states.map(x=>states.map((y,j)=>{
    const hi=j===n-1?1:normCdf((y+step/2-rho*x)/sigma);
    const lo=j===0?0:normCdf((y-step/2-rho*x)/sigma);
    return Math.max(0, hi-lo);
  }));
  return {states, P:P.map(row=>{const s=row.reduce((a,b)=>a+b,0);return row.map(v=>v/s);}),growth:states.map(Math.exp)};
}

// A finite nonnegative matrix A has spectral radius <1 iff it admits
// a strictly positive vector z with A z < z. Use the resolvent against ones
// as the witness, avoiding an inaccurate power-iteration eigenvalue estimate.
function discountMatrix(P,growth,beta,exponent) {
  const n=growth.length;
  if (!(beta>0&&beta<1)||!Number.isFinite(exponent)||!n||n>101||
      P.length!==n||P.some(r=>r.length!==n||r.some(v=>!Number.isFinite(v)||v<0)||Math.abs(r.reduce((a,b)=>a+b,0)-1)>1e-9)||
      growth.some(g=>!(g>0&&Number.isFinite(g)))) throw new RangeError('확률 행렬, 성장률, 할인 계수를 확인하세요.');
  const A=P.map(r=>r.map((v,j)=>v*beta*growth[j]**exponent));
  if(A.some(r=>r.some(v=>!Number.isFinite(v)))) throw new RangeError('모형이 수렴하지 않습니다.');
  let resolvent;
  try { resolvent=inverse(A.map((r,i)=>r.map((v,j)=>(i===j?1:0)-v))); }
  catch { throw new RangeError('모형이 수렴하지 않습니다.'); }
  const z=matVec(resolvent,ones(n)), Az=matVec(A,z);
  if(z.some((v,i)=>!Number.isFinite(v)||v<=0||!Number.isFinite(Az[i])||Az[i]/v>=1||Math.abs(v-Az[i]-1)>1e-5)) throw new RangeError('모형이 수렴하지 않습니다.');
  return {A,resolvent,z};
}
function price(A,resolvent,coupon) {
  return matVec(resolvent,matVec(A,ones(A.length).map(()=>coupon)));
}
export function markovTree({P,growth,beta=.96,gamma=2}) {
  const {A,resolvent}=discountMatrix(P,growth,beta,1-gamma);
  return price(A,resolvent,1);
}
export function markovConsol({P,growth,beta=.96,gamma=2,coupon=1,strike=40,periods=null}) {
  if(!(coupon>0&&Number.isFinite(coupon))||!(strike>=0&&Number.isFinite(strike))||(periods!==null&&(!Number.isInteger(periods)||periods<0||periods>10000))) throw new RangeError('이표, 행사가, 행사 기간을 확인하세요.');
  const {A,resolvent,z}=discountMatrix(P,growth,beta,-gamma);
  const bond=price(A,resolvent,coupon), payoff=bond.map(p=>p-strike);
  let option=Array(bond.length).fill(0), converged=periods===0;
  const contraction=Math.max(...matVec(A,z).map((v,i)=>v/z[i]));
  for(let k=0;k<(periods??100000);k++){
    const next=matVec(A,option).map((v,i)=>Math.max(v,payoff[i]));
    const weighted=Math.max(...next.map((v,i)=>Math.abs(v-option[i])/z[i]));
    option=next;
    if(periods===null&&weighted*contraction/(1-contraction)*Math.max(...z)<1e-8){converged=true;break;}
    if(periods!==null&&k+1===periods)converged=true;
  }
  if(!converged)throw new RangeError('옵션 계산이 수렴하지 않습니다.');
  return {bond,option,residual:periods===null?err(option,matVec(A,option).map((v,i)=>Math.max(v,payoff[i]))):null};
}
export function simulateGrowth({n=7,rho=.96,sigma=.25,length=80,seed=42}={}) {
  if(!Number.isInteger(length)||length<1||length>1000||!Number.isInteger(seed)||seed<0||seed>4294967295)throw new RangeError('시드와 기간을 확인하세요.');
  const {states,P,growth}=discretizeGrowth({n,rho,sigma});
  let state=Math.floor(n/2), s=seed>>>0, total=0;
  const x=[],g=[],d=[],log=[];
  for(let t=0;t<length;t++){
    x.push(states[state]);g.push(growth[state]); total+=states[state];log.push(total);d.push(Math.exp(total));
    s=(Math.imul(s,1664525)+1013904223)>>>0;
    const u=s/4294967296;
    let sum=0,j=0;
    for(;j<n-1;j++){sum+=P[state][j];if(u<sum)break;}
    state=j;
  }
  return {x,g,d,log};
}
export function markovExercise() {
  const growth=[.95,.975,1,1.025,1.05];
  const P=growth.map((_,i)=>growth.map((_,j)=>i===j?.95:.0125));
  const params={P,growth,beta:.94,gamma:2,coupon:1,strike:150};
  return {states:growth,tree:markovTree(params),...markovConsol(params),finite5:markovConsol({...params,periods:5}).option,finite25:markovConsol({...params,periods:25}).option};
}
