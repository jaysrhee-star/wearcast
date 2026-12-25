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
  /** 사진 → 방향 보정, 크기 조정, 흑백·대비 정리한 캔버스 */
  async function toCanvas(file, max, turn) {
    let src, w, h;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); w = src.width; h = src.height; }
    catch (e) { const u = URL.createObjectURL(file); src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('bad_image')); i.src = u; }); w = src.naturalWidth; h = src.naturalHeight; setTimeout(() => URL.revokeObjectURL(u), 1000); }
    const k = max / Math.max(w, h), s = max > 1000 ? Math.min(2, k) : Math.min(1, k), cw = Math.round(w * s), ch = Math.round(h * s), t = ((turn || 0) % 4 + 4) % 4, c = document.createElement('canvas');
    c.width = t % 2 ? ch : cw; c.height = t % 2 ? cw : ch;
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.translate(c.width / 2, c.height / 2); x.rotate(t * Math.PI / 2); x.drawImage(src, -cw / 2, -ch / 2, cw, ch); x.setTransform(1, 0, 0, 1, 0, 0);
    return c;
  }
  function contrast(c) {
    const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), p = d.data, H = new Uint32Array(256), n = p.length / 4;
    for (let i = 0; i < p.length; i += 4) { const g = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8; p[i] = g; H[g]++; }
    let lo = 0, hi = 255, a = 0; while (lo < 255 && (a += H[lo]) < n * .02) lo++; a = 0; while (hi > lo + 1 && (a += H[hi]) < n * .05) hi--;
    let dark = 0; for (let i = 0; i < 128; i++) dark += H[i]; const inv = dark > n * .6; // 어두운 라벨의 밝은 글자는 반전
    for (let i = 0; i < p.length; i += 4) { let g = Math.max(0, Math.min(255, (p[i] - lo) * 255 / (hi - lo))); if (inv) g = 255 - g; p[i] = p[i + 1] = p[i + 2] = g; }
    x.putImageData(d, 0, 0); return c;
  }
  async function read(file, turn, progress, enough) {
    onP = m => progress && progress(m.status === 'recognizing text' ? `글자를 읽는 중 ${Math.round((m.progress || 0) * 100)}%` : '글자 인식 도구를 준비하는 중 (처음 한 번만 조금 걸려요)');
    const c = contrast(await toCanvas(file, 1800, turn)), w = await getWorker(), texts = [];
    for (const mode of ['6', '11']) { // 줄글로 먼저 읽고, 빠진 항목이 있으면 흩어진 글자 방식으로 한 번 더
      await w.setParameters({ tessedit_pageseg_mode: mode }); texts.push((await w.recognize(c)).data.text || ''); if (enough && enough(texts)) break;
    }
    return texts;
  }
  window.WearOCR = { read, toCanvas };
})();
