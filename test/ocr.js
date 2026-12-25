/* 라벨 글자 읽기 (Tesseract.js, 기기 안에서 처리). 처음 한 번 약 9MB를 내려받고 이후에는 저장된 것을 사용 */
(function () {
  'use strict';
  const CDN = 'https://cdn.jsdelivr.net/npm/', SRC = CDN + 'tesseract.js@7.0.0/dist/tesseract.min.js', SRI = 'sha384-2BQ3U3OdKOb0Uczxqr41I9UvZkzr4V9Hv8uSzMMZAlmhsFClvdZX5wi5fDCzG+tM';
  let lib = null, worker = null, onP = () => {};
  function loadLib() {
    return lib = lib || new Promise((ok, no) => { const s = document.createElement('script'); s.src = SRC; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = () => ok(window.Tesseract); s.onerror = () => { lib = null; no(new Error('ocr_load')); }; document.head.appendChild(s); });
  }
  async function getWorker() {
    if (worker) return worker;
    const T = await loadLib();
    const w = await T.createWorker(['kor', 'eng'], 1, { workerPath: CDN + 'tesseract.js@7.0.0/dist/worker.min.js', corePath: CDN + 'tesseract.js-core@7.0.0', logger: m => onP(m), errorHandler: () => {} });
    await w.setParameters({ preserve_interword_spaces: '1' });
    return worker = w;
  }
  async function decode(file) {
    try { const i = await createImageBitmap(file, { imageOrientation: 'from-image' }); return { i, w: i.width, h: i.height }; } catch (e) {}
    const u = URL.createObjectURL(file);
    try { const i = await new Promise((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = () => no(new Error('bad_image')); x.src = u; }); return { i, w: i.naturalWidth, h: i.naturalHeight }; } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); }
  }
  /** 사진을 turn(90도 단위)만큼 돌리고 crop(돌린 뒤 기준 0~1 비율)만 잘라 긴 변을 max 이하로. up: 작은 글씨 확대 배율 한도 */
  async function toCanvas(file, max, turn, crop, up) {
    const { i, w, h } = await decode(file), t = ((turn || 0) % 4 + 4) % 4, W = t % 2 ? h : w, H = t % 2 ? w : h, k = crop || { x: 0, y: 0, w: 1, h: 1 };
    const cw = k.w * W, ch = k.h * H, s = Math.min(up || 1, max / Math.max(cw, ch)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(cw * s)); c.height = Math.max(1, Math.round(ch * s));
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.scale(s, s); x.translate(-k.x * W, -k.y * H); x.translate(W / 2, H / 2); x.rotate(t * Math.PI / 2); x.drawImage(i, -w / 2, -h / 2);
    x.setTransform(1, 0, 0, 1, 0, 0); if (i.close) i.close(); return c;
  }
  /** 주변 밝기와 비교해 흑백으로 바꿈: 그림자와 얼룩에 강함. 어두운 라벨은 반전 */
  function binarize(c, bias) {
    const x = c.getContext('2d'), W = c.width, H = c.height, d = x.getImageData(0, 0, W, H), p = d.data, n = W * H, g = new Float32Array(n);
    let sum = 0; for (let i = 0; i < n; i++) { g[i] = (p[i * 4] * 77 + p[i * 4 + 1] * 150 + p[i * 4 + 2] * 29) / 256; sum += g[i]; }
    const hist = new Uint32Array(256); for (let i = 0; i < n; i++) hist[g[i] | 0]++; let med = 0, a = 0; while ((a += hist[med]) < n / 2) med++;
    if (med < 105) for (let i = 0; i < n; i++) g[i] = 255 - g[i];
    const I = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let q = 0; q < W; q++) { r += g[y * W + q]; I[(y + 1) * (W + 1) + q + 1] = I[y * (W + 1) + q + 1] + r; } }
    const R = Math.max(12, Math.round(Math.max(W, H) / 40)), o = c.cloneNode(), ox = o.getContext('2d'), od = ox.createImageData(W, H), q = od.data;
    for (let y = 0; y < H; y++) { const y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1); for (let z = 0; z < W; z++) { const x0 = Math.max(0, z - R), x1 = Math.min(W, z + R + 1), m = (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((y1 - y0) * (x1 - x0)); const v = g[y * W + z], j = (y * W + z) * 4, e = Math.max(0, Math.min(255, 128 + (v - m * bias) * 5)); q[j] = q[j + 1] = q[j + 2] = e; q[j + 3] = 255; } }
    ox.putImageData(od, 0, 0); return o;
  }
  async function pass(w, c, mode) { await w.setParameters({ tessedit_pageseg_mode: mode }); const r = await w.recognize(c); return { text: r.data.text || '', conf: r.data.confidence || 0 }; }
  /** o = { turn, crop, progress, score(text) → 찾은 항목 수, enough(texts) } → { texts, turn } */
  async function read(file, o) {
    let step = ''; onP = m => o.progress && o.progress(m.status === 'recognizing text' ? `글자를 읽는 중${step}` : '글자 인식 도구를 준비하는 중 (처음 한 번만 조금 걸려요)');
    const w = await getWorker(), base = await toCanvas(file, 2200, o.turn, o.crop, 2), bw = binarize(base, .86);
    let turn = o.turn || 0, best = { c: bw, r: await pass(w, bw, '6') }; const val = r => o.score(r.text) * 40 + r.conf;
    if (o.score(best.r.text) < 2) for (const d of [1, 3, 2]) { // 옆으로 누운 사진: 방향을 바꿔 가며 가장 잘 읽히는 쪽 선택
      step = ' (방향 확인)'; const c = spin(bw, d), r = await pass(w, c, '6'); if (val(r) > val(best.r)) { best = { c, r, d }; turn = (o.turn || 0) + d; } if (o.score(r.text) >= 3) break;
    }
    const texts = [best.r.text]; step = ' (한 번 더 확인)';
    if (!o.enough(texts)) texts.push((await pass(w, best.c, '11')).text);
    if (!o.enough(texts)) texts.push((await pass(w, best.d ? spin(base, best.d) : base, '6')).text);
    return { texts, turn: ((turn % 4) + 4) % 4, turned: !!best.d };
  }
  function spin(c, d) { const o = document.createElement('canvas'); o.width = d % 2 ? c.height : c.width; o.height = d % 2 ? c.width : c.height; const x = o.getContext('2d', { willReadFrequently: true }); x.translate(o.width / 2, o.height / 2); x.rotate(d * Math.PI / 2); x.drawImage(c, -c.width / 2, -c.height / 2); x.setTransform(1, 0, 0, 1, 0, 0); return o; }
  window.WearOCR = { read, toCanvas };
})();
