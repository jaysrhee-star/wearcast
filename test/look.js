/* 코디 이미지: 옷 배치(옷 사진 또는 옷 모양 그림)와 실사(Google Gemini). 실사는 사용자가 버튼을 누를 때만 만듦 */
(function (root) {
  'use strict';
  const MODEL = 'gemini-nano-banana-2.1', USD = 0.0336, API = 'https://generativelanguage.googleapis.com/v1beta/models/';
  // ---------- 옷 모양 그림 ----------
  const TYPES = [[/롱\s?패딩|롱\s?다운/, 'long'], [/패딩|다운/, 'puffer'], [/트렌치|코트/, 'coat'], [/레깅스|바지|팬츠|슬랙스|진$|데님/, 'pants'], [/재킷|블레이저|점퍼|야상|바람막이|가디건|윈드|집업|플리스|후리스/, 'jacket'], [/반바지|쇼츠/, 'shorts'], [/치마|스커트/, 'skirt'], [/부츠/, 'boot'], [/샌들|스니커즈|운동화|러닝화|트레킹화|등산화|로퍼|구두|신발/, 'shoe'], [/민소매/, 'tank'], [/반팔/, 'tee'], [/티셔츠/, 'top'], [/셔츠|블라우스/, 'shirt'], [/후드|맨투맨/, 'hood'], [/니트|터틀넥|긴팔|티셔츠|상의|스웨터|내의/, 'top'], [/목도리|스카프/, 'scarf'], [/모자|비니|캡/, 'cap'], [/장갑/, 'glove'], [/넥타이/, 'tie'], [/벨트/, 'belt'], [/가방/, 'bag']];
  const typeOf = (t, slot) => { if (/반바지|쇼츠/.test(t)) return 'shorts'; const h = TYPES.find(x => x[0].test(t)); return h ? h[1] : { 겉옷: 'jacket', 상의: 'top', 하의: 'pants', 신발: 'shoe' }[slot] || 'bag'; };
  const body = (b, w) => `M${60 - w} 26 Q60 38 ${60 + w} 26 L88 34 L96 58 L86 62 L86 ${b} Q60 ${b + 4} 34 ${b} L34 62 L24 58 L32 34 Z`;
  const sleeves = b => `M32 33 L14 ${b} L25 ${b + 3} L36 62 Z M88 33 L106 ${b} L95 ${b + 3} L84 62 Z`;
  const quilt = b => { let s = ''; for (let y = 48; y < b; y += 13) s += `M35 ${y} Q60 ${y + 4} 85 ${y} `; return s; };
  const SH = {
    long: c => [[sleeves(98), c], [body(146, 14), c], [quilt(142) + 'M60 34 V147', ''], ['M44 27 Q60 12 76 27 Q60 38 44 27 Z', c]], puffer: c => [[sleeves(98), c], [body(108, 14), c], [quilt(104) + 'M60 34 V110', ''], ['M46 27 Q60 16 74 27 Q60 37 46 27 Z', c]],
    coat: c => [[sleeves(102), c], [body(144, 14), c], ['M46 27 L60 62 L74 27 M60 62 V146', ''], ['M46 27 L39 46 L60 62 Z M74 27 L81 46 L60 62 Z', c]], jacket: c => [[sleeves(98), c], [body(108, 14), c], ['M60 34 V110 M42 86 h10 M68 86 h10', ''], ['M46 27 L42 40 L60 48 L78 40 L74 27 Q60 36 46 27 Z', c]],
    top: c => [[sleeves(98), c], [body(106, 13), c], ['M35 100 Q60 104 85 100', ''], ['M47 27 Q60 38 73 27 L71 20 Q60 26 49 20 Z', c]], tee: c => [['M34 32 L12 56 L26 68 L38 58 Z M86 32 L108 56 L94 68 L82 58 Z', c], [body(110, 13), c], ['M47 27 Q60 42 73 27', '']], tank: c => [['M44 24 Q60 50 76 24 L82 26 Q80 46 90 54 L88 112 Q60 116 32 112 L30 54 Q40 46 38 26 Z', c]],
    shirt: c => [[sleeves(98), c], [body(110, 13), c], ['M60 38 V112 M60 52 h.1 M60 68 h.1 M60 84 h.1', ''], ['M47 26 L43 38 L60 40 L77 38 L73 26 L60 38 Z', c]], hood: c => [[sleeves(98), c], [body(108, 14), c], ['M42 78 L48 96 H72 L78 78 Z M55 40 v14 M65 40 v14', ''], ['M42 30 Q44 10 60 10 Q76 10 78 30 Q60 46 42 30 Z', c]],
    pants: c => [['M38 16 H82 L88 142 H67 L60 56 L53 142 H32 Z', c], ['M38 24 H82 M60 24 V54', '']], shorts: c => [['M36 34 H84 L92 96 H65 L60 66 L55 96 H28 Z', c], ['M36 43 H84 M60 43 V66', '']], skirt: c => [['M42 28 H78 L94 118 Q60 126 26 118 Z', c], ['M42 36 H78 M52 38 L44 120 M68 38 L76 120', '']],
    shoe: c => [['M14 84 Q14 70 22 66 L40 60 Q50 76 72 80 Q104 84 106 98 V102 H14 Z', c], ['M12 102 H108 V110 Q60 114 12 110 Z', '#efeeea'], ['M44 66 l8 -5 M50 71 l8 -5 M57 75 l8 -5', '']], boot: c => [['M34 28 H68 V74 Q98 78 100 98 V104 H34 Z', c], ['M32 104 H102 V113 H32 Z', '#3a332e'], ['M34 38 H68 M50 50 l12 0 M50 60 l12 0 M52 70 l12 0', '']],
    scarf: c => [['M34 34 Q60 22 86 34 Q90 48 60 54 Q30 48 34 34 Z', c], ['M62 50 L82 46 L88 116 H68 Z', c], ['M69 104 v12 M75 104 v12 M81 104 v12', '']], cap: c => [['M30 72 Q32 28 60 28 Q88 28 90 72 Z', c], ['M26 72 H94 V88 H26 Z', c], ['M44 34 L40 72 M60 28 V72 M76 34 L80 72', '']], glove: c => [['M40 108 V58 Q40 34 48 34 Q54 34 55 46 Q58 26 65 30 Q70 32 69 48 Q76 34 81 42 Q84 48 80 66 L78 108 Z', c], ['M40 96 H78', '']],
    tie: c => [['M50 20 H70 L66 36 L76 104 L60 122 L44 104 L54 36 Z', c], ['M54 36 H66', '']], belt: c => [['M12 66 H108 V84 H12 Z', c], ['M44 60 H72 V90 H44 Z', '#c9b26b'], ['M52 67 H64 V83 H52 Z', c], ['M84 75 h.1 M92 75 h.1 M100 75 h.1', '']], bag: c => [['M28 54 H92 L98 116 H22 Z', c], ['M44 54 Q44 28 60 28 Q76 28 76 54 M28 70 H92', '']]
  };
  const shape = (text, slot, hex) => `<svg viewBox="0 0 120 152" aria-hidden="true"><g stroke="rgba(20,30,36,.42)" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${SH[typeOf(text, slot)](hex).map(([d, c]) => `<path d="${d}" fill="${c || 'none'}"/>`).join('')}</g></svg>`;

  // ---------- 만든 실사 보관 (이 기기, 최근 30장) ----------
  const DB = 'wearcast-looks'; let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('p', mode), r = fn(t.objectStore('p')); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); };
  const get = async k => { try { const r = await tx('readonly', s => s.get(k)); return r ? r.b : null; } catch (e) { return null; } };
  async function put(k, b) { try { await tx('readwrite', s => s.put({ k, b, at: Date.now() })); const all = await tx('readonly', s => s.getAll()); const old = all.sort((a, c) => c.at - a.at).slice(30); if (old.length) await tx('readwrite', s => { old.forEach(x => s.delete(x.k)); }); } catch (e) { /* 보관 못 해도 이번에는 보임 */ } }
  const wipe = () => new Promise(ok => { dbp = null; const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = ok; });

  // ---------- 실사 만들기 ----------
  const SLOT = { 겉옷: 'outerwear', 상의: 'top', 하의: 'bottom', 신발: 'shoes', 소품: 'accessory' }, WHO = { man: 'an adult man', woman: 'an adult woman', doll: 'a plain white fashion mannequin' };
  function parts(items, who, place) {
    const out = [], lines = []; let n = 0;
    items.forEach(i => { const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(i.photo || ''); if (m) { n++; out.push({ inline_data: { mime_type: m[1], data: m[2] } }); } lines.push(`- ${SLOT[i.slot] || 'item'}: ${i.color} ${i.text}${i.brand ? ` (${i.brand})` : ''}, color ${i.hex}${m ? `. Copy it exactly from reference image ${n} (color, print, logo, shape)` : ''}`); });
    return [...out, { text: `Create one photorealistic fashion lookbook photo of ${WHO[who] || WHO.man}, full outfit visible from the neck down to the shoes, standing naturally. Crop the photo just above the collar so no face is shown.\nThe outfit (item names are in Korean):\n${lines.join('\n')}\nRules: wear every listed item and nothing else. If there is outerwear, wear it open so the top is visible. If a reference image contains a person or background, use only the garment. Natural fabric folds and realistic fit. Setting: ${place}, soft daylight, simple uncluttered background. No text, no watermark, no collage, a single person only.` }];
  }
  const fail = (m, code) => Object.assign(new Error(m), { code });
  async function make(key, items, who, place) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 90000); let r, j;
    try { r = await fetch(`${API}${MODEL}:generateContent`, { method: 'POST', signal: ac.signal, credentials: 'omit', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: parts(items, who, place) }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '3:4' } } }) }); j = await r.json(); }
    catch (e) { throw fail(e.name === 'AbortError' ? '1분 30초가 지나도 답이 없어 멈췄어요. 요금은 나갔을 수 있어요.' : 'Google에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.', 'net'); } finally { clearTimeout(tm); }
    if (!r.ok) { const e = j.error || {}, t = JSON.stringify(e); throw fail(/API_KEY_INVALID|API key not valid/i.test(t) ? 'API 키가 올바르지 않아요. 키를 다시 확인해 주세요.' : r.status === 429 ? '사용 한도를 넘었거나 결제 등록이 안 된 키예요. Google AI Studio에서 결제 설정을 확인해 주세요.' : r.status === 403 ? '이 키로는 쓸 수 없어요. 키 제한이나 결제 설정을 확인해 주세요.' : r.status >= 500 ? 'Google 서버가 바빠요. 잠시 후 다시 눌러 주세요.' : `만들지 못했어요. (${r.status} ${String(e.message || '').slice(0, 120)})`, r.status); }
    const p = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(x => x.inlineData || x.inline_data).find(Boolean); if (!p) throw fail('이번에는 이미지가 만들어지지 않았어요. 다시 누르거나 다른 코디로 해 보세요.', 'empty');
    const b = Uint8Array.from(atob(p.data), c => c.charCodeAt(0)); return new Blob([b], { type: p.mimeType || p.mime_type || 'image/png' });
  }
  root.WearLook = { shape, typeOf, parts, make, get, put, wipe, USD, MODEL };
})(window);
