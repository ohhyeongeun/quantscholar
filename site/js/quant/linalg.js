// 포트폴리오 계산에 필요한 작은 선형대수 도구 (가우스–조르단 역행렬 등).

export function matVec(A, x) {
  return A.map((row) => row.reduce((acc, a, j) => acc + a * x[j], 0));
}

export function dot(x, y) {
  return x.reduce((acc, v, i) => acc + v * y[i], 0);
}

export function quadForm(A, x) {
  return dot(x, matVec(A, x));
}

/** 부분 피벗 가우스–조르단 역행렬. 특이행렬이면 오류 */
export function inverse(A) {
  const n = A.length;
  const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-14) throw new RangeError('역행렬이 없습니다 (공분산 행렬이 특이)');
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const p = M[col][col];
    for (let j = 0; j < 2 * n; j++) M[col][j] /= p;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      if (f === 0) continue;
      for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[col][j];
    }
  }
  return M.map((row) => row.slice(n));
}

/** 변동성과 상관행렬 → 공분산 행렬 */
export function covFromCorr(vols, corr) {
  return vols.map((si, i) => vols.map((sj, j) => si * sj * corr[i][j]));
}
