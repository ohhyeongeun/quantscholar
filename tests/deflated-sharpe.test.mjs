import test from 'node:test';
import assert from 'node:assert/strict';
import { deflatedSharpeRatio as dsr, DSR_EXAMPLE as ex, dsrSensitivity } from '../site/js/quant/index.js';
const near=(a,b,tol=1e-4)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('DSR reproduces published example and both 95% cutoffs',()=>{
  const a=dsr(ex);near(a.hurdle,.11317209);near(a.dsr,.9003963);
  near(dsr({...ex,independentTrials:46}).dsr,.9505018);
  near(dsr({...ex,independentTrials:88,skewness:0,kurtosis:3}).dsr,.9504906);
});
test('DSR units, one trial, no dispersion and zero null',()=>{
  const a=dsr(ex);near(a.annualHurdle,a.hurdle*Math.sqrt(250),1e-12);
  for(const change of [{independentTrials:1},{annualTrialVariance:0}]) {
    const r=dsr({...ex,...change});assert.equal(r.hurdle,0);assert.equal(r.dsr,r.psr);
  }
  near(dsr({...ex,annualSharpe:0,independentTrials:1}).dsr,.5,1e-8);
  const b=dsr({...ex,annualSharpe:ex.annualSharpe/Math.sqrt(250),annualTrialVariance:ex.annualTrialVariance/250,observationsPerYear:1});
  near(a.dsr,b.dsr,1e-12);
});
test('DSR sensitivity is monotone and bounded, includes selected N',()=>{
  const s=dsrSensitivity(ex);
  assert.equal(s[0].n,1);assert.equal(s.at(-1).n,100);
  for(let i=1;i<s.length;i++){assert.ok(s[i].dsr<=s[i-1].dsr);assert.ok(s[i].annualHurdle>=s[i-1].annualHurdle);}
  const large=dsrSensitivity({...ex,independentTrials:1e6});
  assert.ok(large.length<=123);assert.equal(large.at(-1).n,1e6);
  assert.ok(large.every(r=>r.dsr>=0&&r.dsr<=1&&Number.isFinite(r.hurdle)));
});
test('DSR rejects missing or impossible parameters and degenerate standard errors',()=>{
  for(const v of [{annualSharpe:NaN},{annualTrialVariance:-1},{observationsPerYear:0},{observations:1},{independentTrials:0},{independentTrials:2.5},{independentTrials:1e6+1},{skewness:4},{kurtosis:9},{annualSharpe:2,observationsPerYear:1,skewness:1,kurtosis:2}])
    assert.throws(()=>dsr({...ex,...v}),RangeError);
});
