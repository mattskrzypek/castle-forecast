// Ridge-penalised logistic regression, fitted by Newton's method.
const sigmoid = (z) => 1 / (1 + Math.exp(-z));

export function fit(rows, labels, penalty = 10) {
  const k = rows[0].length;
  const mean = Array(k).fill(0), sd = Array(k).fill(0);
  for (const r of rows) r.forEach((v, j) => { mean[j] += v / rows.length; });
  for (const r of rows) r.forEach((v, j) => { sd[j] += (v - mean[j]) ** 2 / rows.length; });
  const scale = (r) => [1, ...r.map((v, j) => (sd[j] > 1e-12 ? (v - mean[j]) / Math.sqrt(sd[j]) : 0))];
  const X = rows.map(scale);
  const n = k + 1;
  let w = Array(n).fill(0);

  for (let step = 0; step < 50; step++) {
    const g = w.map((v, j) => (j ? penalty * v : 0));
    const H = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => (a === b ? (a ? penalty : 1e-6) : 0)));
    X.forEach((x, i) => {
      const p = sigmoid(x.reduce((s, v, j) => s + v * w[j], 0));
      for (let a = 0; a < n; a++) {
        g[a] += (p - labels[i]) * x[a];
        for (let b = 0; b < n; b++) H[a][b] += p * (1 - p) * x[a] * x[b];
      }
    });
    const d = solve(H, g);
    w = w.map((v, j) => v - d[j]);
    if (Math.max(...d.map(Math.abs)) < 1e-8) break;
  }
  return (row) => sigmoid(scale(row).reduce((s, v, j) => s + v * w[j], 0));
}

function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) x[r] = (M[r][n] - M[r].slice(r + 1, n).reduce((s, v, j) => s + v * x[r + 1 + j], 0)) / M[r][r];
  return x;
}
