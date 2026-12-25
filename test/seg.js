/* 사진에서 옷만 추출 (사람·배경 제거). 기기 안에서 계산하고 사진은 밖으로 보내지 않음
   엔진: onnxruntime-web (MIT) · 모델: Xenova/segformer_b0_clothes */
(function (root) {
  'use strict';
  const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/', S = 512, N = 18;
  const MODEL = 'https://huggingface.co/Xenova/segformer_b0_clothes/resolve/main/onnx/model_quantized.onnx';
  const PART = { 아우터: [4, 7], 상의: [4, 7], 하의: [5, 6], 신발: [9, 10], 소품: [1, 8, 16, 17] };
  const GROUP = [[4, 7], [5, 6], [9, 10]];
  let sess = {}, lib = null;
  const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('seg_load')); }; document.head.appendChild(s); });
  async function file(u, say) {
    let c = null; try { c = await caches.open('wearcast-model'); const r = await c.match(u); if (r) return await r.arrayBuffer(); } catch (e) { c = null; }
    let r; try { r = await fetch(u); if (!r.ok) throw 0; } catch (e) { throw new Error('seg_load'); }
    const all = Number(r.headers.get('content-length')) || 0, rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { let x; try { x = await rd.read(); } catch (e) { throw new Error('seg_load'); } if (x.done) break; parts.push(x.value); n += x.value.length; if (all) say(`옷 추출 도구를 내려받는 중 ${Math.min(99, Math.round(n / all * 100))}% (처음 한 번만)`); }
    const b = new Blob(parts); if (c) try { await c.put(u, new Response(b)); } catch (e) { /* 저장 공간이 없으면 다음에 다시 받음 */ }
    return b.arrayBuffer();
  }
  async function load(u, say) {
    if (sess[u]) return sess[u];
    if (!root.ort) { say('옷 추출 도구를 준비하는 중 (처음 한 번만)'); lib = lib || script(ORT + 'ort.wasm.min.js'); try { await lib; } catch (e) { lib = null; throw e; } }
    root.ort.env.wasm.wasmPaths = ORT; root.ort.env.wasm.numThreads = 1;
    const buf = await file(u, say); return sess[u] = await root.ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'] });
  }
  /** 캔버스 → 옷만 남긴 투명 캔버스. 옷을 못 찾으면 null. slot을 모르면 가장 크게 나온 옷 */
  async function cut(src, slot, say = () => {}, model = MODEL) {
    const se = await load(model, say); say('사진에서 옷만 추출하는 중');
    await new Promise(r => setTimeout(r, 30));
    const a = document.createElement('canvas'); a.width = a.height = S; const g = a.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.drawImage(src, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data, t = new Float32Array(3 * S * S), M = [.485, .456, .406], D = [.229, .224, .225];
    for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) t[k * S * S + i] = (d[i * 4 + k] / 255 - M[k]) / D[k];
    const out = await se.run({ [se.inputNames[0]]: new root.ort.Tensor('float32', t, [1, 3, S, S]) }), o = out[se.outputNames[0]], L = o.data, h = o.dims[2], w = o.dims[3], P = h * w;
    let ids = PART[slot];
    if (!ids) { const n = new Array(N).fill(0); for (let i = 0; i < P; i++) { let b = 0; for (let k = 1; k < N; k++) if (L[k * P + i] > L[b * P + i]) b = k; n[b]++; } ids = GROUP.map(x => [x, x.reduce((s, k) => s + n[k], 0)]).sort((x, y) => y[1] - x[1])[0][0]; }
    // 칸마다 (옷 점수 - 나머지 최고 점수). 0보다 크면 옷
    const m = new Float32Array(P); for (let i = 0; i < P; i++) { let y = -1e9, z = -1e9; for (let k = 0; k < N; k++) { const v = L[k * P + i]; if (ids.includes(k)) y = Math.max(y, v); else z = Math.max(z, v); } m[i] = y - z; }
    // 이어진 덩어리 중 작은 조각은 버림
    const lab = new Int32Array(P), size = [0]; for (let s = 0; s < P; s++) { if (m[s] <= 0 || lab[s]) continue; const id = size.length, q = [s]; lab[s] = id; let c = 0; while (q.length) { const i = q.pop(), x = i % w; c++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < P && m[j] > 0 && !lab[j]) { lab[j] = id; q.push(j); } } size.push(c); }
    const big = Math.max(...size); if (big < P * .015) return null;
    for (let i = 0; i < P; i++) if (m[i] > 0 && size[lab[i]] < big * .12) m[i] = -3;
    const W = src.width, H = src.height, c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(src, 0, 0); const im = q.getImageData(0, 0, W, H), px = im.data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) { const fy = Math.max(0, Math.min(h - 1, (y + .5) * h / H - .5)), a0 = Math.floor(fy), a1 = Math.min(h - 1, a0 + 1), v = fy - a0;
      for (let x = 0; x < W; x++) { const fx = Math.max(0, Math.min(w - 1, (x + .5) * w / W - .5)), b0 = Math.floor(fx), b1 = Math.min(w - 1, b0 + 1), u = fx - b0;
        const s = (m[a0 * w + b0] * (1 - u) + m[a0 * w + b1] * u) * (1 - v) + (m[a1 * w + b0] * (1 - u) + m[a1 * w + b1] * u) * v, al = Math.max(0, Math.min(1, s * 1.2 + .4));
        px[(y * W + x) * 4 + 3] = Math.round(al * 255); if (al > .5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } }
    q.putImageData(im, 0, 0); const r = document.createElement('canvas'); r.width = x1 - x0 + 1; r.height = y1 - y0 + 1; r.getContext('2d').drawImage(c, -x0, -y0); return r;
  }
  root.WearSeg = { cut, MODEL };
})(window);
