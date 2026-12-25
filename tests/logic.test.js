const L = require('../logic.js'), A = require('assert');
const mk = (days, f) => { const time = [], k = { temperature_2m: [], apparent_temperature: [], precipitation_probability: [], precipitation: [], snowfall: [], weather_code: [], wind_speed_10m: [], uv_index: [] };
  for (let d = 0; d < days; d++) for (let h = 0; h < 24; h++) { const x = Object.assign({ temp: 10, feel: 10, pop: 0, mm: 0, snow: 0, code: 0, wind: 2, uv: 1 }, f(d, h)); time.push(L.addDays('2026-12-25', d) + 'T' + String(h).padStart(2, '0') + ':00');
    k.temperature_2m.push(x.temp); k.apparent_temperature.push(x.feel); k.precipitation_probability.push(x.pop); k.precipitation.push(x.mm); k.snowfall.push(x.snow); k.weather_code.push(x.code); k.wind_speed_10m.push(x.wind); k.uv_index.push(x.uv); }
  return L.parseForecast({ utc_offset_seconds: 32400, hourly: Object.assign({ time }, k) }).hours; };
const now = '2026-12-25T10:20';
A.strictEqual(L.localNow(32400, Date.UTC(2026, 11, 25, 6, 7)), '2026-12-25T15:07');
A.strictEqual(L.addDays('2026-12-31', 1), '2027-01-01');
A.throws(() => L.parseForecast({}));
// 눈: 진행 중 → 언제 그치는지, 다음 눈은 언제 시작하는지
let ch = L.changes(mk(8, (d, h) => (d === 0 && h >= 8 && h <= 17) || (d === 2 && h >= 6 && h <= 9) ? { snow: 0.5, mm: 0.5, code: 73, temp: -2, feel: -6 } : { temp: -2, feel: -6 }), now).filter(x => x.kind === 'snow');
A.strictEqual(ch.length, 2); A.ok(ch[0].on && /오늘 저녁 6시쯤 그쳐요/.test(ch[0].body), ch[0].body); A.ok(/모레 오전 6시쯤 눈이 시작/.test(ch[1].title), ch[1].title);
// 폭염: 밤에 잠깐 내려가도 하나로 이어지고, 풀리는 때를 안내
ch = L.changes(mk(8, (d, h) => d <= 3 && h >= 11 && h <= 17 ? { temp: 34, feel: 36 } : { temp: 26, feel: 27 }), now).filter(x => x.kind === 'heat');
A.strictEqual(ch.length, 1); A.ok(/12\/28\(월\) 저녁 6시쯤 누그러져요/.test(ch[0].body), ch[0].body);
// 예보 끝까지 이어지는 강추위
ch = L.changes(mk(8, d => d >= 1 ? { temp: -10, feel: -16 } : { temp: 2, feel: 0 }), now);
A.ok(ch.some(x => x.kind === 'cold' && /예보 기간/.test(x.body))); A.ok(ch.some(x => x.kind === 'drop' && /내일 전날보다 16° 추워져요/.test(x.title)));
A.strictEqual(L.changes(mk(8, () => ({})), now).length, 0);
// 요약: 오늘은 지난 시간 제외
let s = L.summarize(mk(1, (d, h) => ({ temp: h, feel: h })), '2026-12-25', '2026-12-25T15:00'); A.strictEqual(s.fMin, 15); A.strictEqual(s.fMax, 22);
A.strictEqual(L.summarize([], '2026-12-25'), null);
// 단계가 온도 순서대로, 모든 할 일·코디 조합이 완전한 결과인지
const S = (lo, hi, x) => Object.assign({ date: '2026-12-25', kind: 'clear', tMin: lo, tMax: hi, fMin: lo, fMax: hi, pop: 0, mm: 0, snow: 0, wind: 2, uv: 1 }, x);
for (const act of Object.keys(L.ACT)) { let prev = 99; for (let t = -25; t <= 40; t++) for (let look = 0; look < 3; look++) { const f = L.outfit(S(t, t), { act, look }); A.ok(f.step <= prev); prev = f.step; A.ok(f.items.length >= 3 && f.items.every(i => i.text && i.color && /^#/.test(i.hex)), act + t); A.ok(f.look.pointHex && f.fig.cTop); } }
for (const st of Object.values(L.PAL)) for (const ar of Object.values(st)) for (const q of ar) for (const k of ['outer', 'top', 'bottom', 'shoes', 'point']) A.ok(L.C[q[k]], q.name + k);
for (const w of Object.values(L.W)) { A.strictEqual(w.length, 9); w.forEach(r => A.strictEqual(r.length, 4)); }
let f = L.outfit(S(-12, -4)); A.strictEqual(f.items[0].text, '롱패딩'); A.ok(['목도리', '장갑', '니트 모자', '핫팩'].every(x => f.extra.some(e => e.text === x)));
A.strictEqual(L.outfit(S(30, 34)).fig.outer, ''); A.ok(L.outfit(S(10, 15, { mm: 8, pop: 90 })).extra.some(e => e.text === '우산')); A.ok(L.outfit(S(10, 15, { mm: 8, pop: 90, wind: 12 })).extra.some(e => e.text === '우비'));
A.ok(/미끄럼/.test(L.outfit(S(-3, 1, { snow: 3, kind: 'snow' })).items.pop().text)); A.ok(L.outfit(S(8, 8), { sens: 1 }).step >= L.outfit(S(8, 8), { sens: -1 }).step); A.ok(L.outfit(S(8, 8), { act: 'run' }).step < L.outfit(S(8, 8)).step);
// 할 일 문장
A.deepStrictEqual(L.readPlan('부산 출장'), { act: 'work', trip: true }); A.deepStrictEqual(L.readPlan('친구 결혼식'), { act: 'formal', trip: false }); A.strictEqual(L.readPlan('ㅁㄴㅇ').act, null); A.strictEqual(L.readPlan('제주 여행').trip, true);
A.strictEqual(L.findCity('부산 출장')[0].name, '부산'); A.strictEqual(L.nearest(37.24, 127.18), '용인 근처'); A.strictEqual(L.nearest(0, -30), '현재 위치');
const pk = L.packing([L.outfit(S(-12, -4)), L.outfit(S(-12, -4)), L.outfit(S(10, 12))]); A.strictEqual(pk.items[0].slot, '겉옷'); A.strictEqual(pk.items[0].days, 2);
console.log('WearCast logic tests passed');
