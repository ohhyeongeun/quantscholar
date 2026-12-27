import test from 'node:test';
import assert from 'node:assert/strict';
import { discretizeGrowth, markovTree, markovConsol, simulateGrowth, markovExercise } from '../site/js/quant/index.js';
const close=(got,expected,tol=1e-7)=>got.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<=tol,`${v} vs ${expected[i]}`));

test('QuantEcon lecture 142 exercise 2 published values',()=>{
  const e=markovExercise();
  close(e.tree,[29.47401578,21.93570661,17.57142236,14.72515002,12.72221763]);
  close(e.bond,[753.87100476,242.55144082,148.67554548,109.25108965,87.56860139]);
  close(e.option,[603.87100476,176.8393343,108.67734499,80.05179254,64.30843748],2e-6);
  assert.ok(e.residual<1e-8);
  e.finite5.forEach((v,i)=>assert.ok(v<=e.finite25[i]&&e.finite25[i]<=e.option[i]+1e-8));
});
test('risk-neutral monotonicity, log preference constant, CRRA monotonicity',()=>{
  const p=discretizeGrowth({rho:.96});
  const val=markovTree({...p,beta:.9,gamma:0});
  assert.ok(val.every((v,i)=>i===0||v>val[i-1]));
  const q=discretizeGrowth();
  close(markovTree({...q,gamma:1}),Array(25).fill(24));
  const r=markovTree({...q,gamma:2});
  assert.ok(r.every((v,i)=>i===0||v<r[i-1]));
  q.P.forEach(row=>assert.ok(Math.abs(row.reduce((a,b)=>a+b,0)-1)<1e-12));
});
test('nonconvergent model, invalid inputs, finite horizon zero and reproducible seed',()=>{
  assert.throws(()=>markovTree({P:[[1]],growth:[2],beta:.9,gamma:0}),RangeError);
  assert.throws(()=>discretizeGrowth({rho:1}),RangeError);
  assert.throws(()=>simulateGrowth({seed:-1}),RangeError);
  assert.deepEqual(markovConsol({P:[[1]],growth:[1],beta:.9,periods:0}).option,[0]);
  const x=simulateGrowth(),y=simulateGrowth();
  assert.deepEqual(x,y);
  assert.equal(x.x.length,80);
  close(x.log,x.d.map(Math.log),1e-10);
});
