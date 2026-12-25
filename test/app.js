/* WearCast 화면 */
(function () {
  'use strict';
  const L = window.WearLogic, VER = 'v2 테스트 16', KEY = 'wearcast-test.v1';
  const $ = s => document.querySelector(s), r0 = L.r0;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let P = { act: 'daily', sens: 0, last: null };           // 저장: 할 일, 추위 민감도, 마지막 날씨
  try { P = Object.assign(P, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (!L.ACT[P.act]) P.act = 'daily';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };
  // 옷장: 별도 저장. 읽지 못하면 원본을 지우지 않고 따로 보관
  const K = window.WearCloset, CK = 'wearcast-test.closet';
  let closet = [], D = null; // D: 작성 중인 옷 (잠금이 걸려도 유지)
  { const raw = localStorage.getItem(CK); if (raw) try { closet = K.merge([], JSON.parse(raw).items); } catch (e) { try { localStorage.setItem(CK + '.damaged', raw); } catch (e2) {} } }
  function saveCloset(next) {
    try { localStorage.setItem(CK, JSON.stringify({ v: 1, items: next })); closet = next; Gd.changed(); return true; }
    catch (e) { alert('저장 공간이 부족해 저장하지 못했어요. 옷 사진을 빼고 저장하거나, 쓰지 않는 옷을 지워 주세요.'); return false; }
  }
  // Google Drive 보관: 연결 정보와 마지막 저장 시각은 이 기기에만 둠
  const DK = 'wearcast-test.drive', W = window.WearDrive;
  const Gd = (() => {
    let g = {}, tm = 0, busy = null, err = ''; try { g = JSON.parse(localStorage.getItem(DK) || '{}') || {}; } catch (e) {}
    const keep = () => { try { localStorage.setItem(DK, JSON.stringify(g)); } catch (e) {} }, show = () => { const b = $('#main [data-gd]'); if (b) gdBox(b); };
    const on = () => !!(g.url && g.key), wrap = fn => { if (busy) return busy; err = ''; busy = fn().then(x => { err = ''; return x; }, e => { err = e.message; throw e; }).finally(() => { busy = null; show(); }); show(); return busy; };
    // 다른 기기에서 먼저 바뀌었으면 두 옷장을 합친 뒤 저장
    async function put() {
      for (let n = 0; n < 3; n++) {
        const sent = closet, r = await W.call(g, { op: 'save', base: g.rev || '', data: { app: 'wearcast', v: 1, items: sent } });
        if (r.ok) { g.rev = r.rev; g.at = r.savedAt; g.dirty = closet !== sent; keep(); return r; }
        const m = K.merge(closet, (r.data && r.data.items) || []); g.rev = r.rev; keep(); if (m.length !== closet.length && !keepLocal(m)) throw new Error('이 기기의 저장 공간이 부족해 합치지 못했어요.');
      }
      throw new Error('다른 기기와 동시에 저장하고 있어요. 잠시 후 다시 저장해 주세요.');
    }
    const keepLocal = m => { try { localStorage.setItem(CK, JSON.stringify({ v: 1, items: m })); closet = m; return true; } catch (e) { return false; } };
    return {
      on, get g() { return g; }, get busy() { return !!busy; }, get err() { return err; },
      changed() { if (!on()) return; g.dirty = true; keep(); clearTimeout(tm); tm = setTimeout(() => this.auto(), 2500); },
      auto() { if (on() && g.dirty && navigator.onLine && !busy) wrap(put).then(() => { refreshCloset(); if (g.dirty) this.changed(); }, () => {}); },
      save: () => wrap(put),
      load: () => wrap(async () => { const r = await W.call(g, { op: 'load' }); if (!r.data) return -1; const n = closet.length, m = K.merge(closet, r.data.items || []), had = JSON.stringify(m) !== JSON.stringify(K.merge([], r.data.items || [])); if (!keepLocal(m)) throw new Error('이 기기의 저장 공간이 부족해 불러오지 못했어요.'); g.rev = r.rev; g.at = r.data.savedAt; g.dirty = had; keep(); return m.length - n; }),
      draft() { if (!g.newKey) { g.newKey = W.newKey(); keep(); } return g.newKey; },
      async connect(c) { await W.call(c, { op: 'ping' }); g = { url: c.url, key: c.key, rev: '', dirty: true }; keep(); },
      off() { clearTimeout(tm); g = {}; err = ''; localStorage.removeItem(DK); show(); }
    };
  })();
  addEventListener('online', () => Gd.auto()); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Gd.auto(); });
  // mode: 'here' 내 위치 / 'city' 직접 고른 곳 / 'trip' 여행·출장
  let U = { tab: 'look', cat: '', mode: 'here', place: null, data: null, at: 0, day: 0, look: 0, own: true, trip: null, err: null, busy: false, stale: false };
  let seq = 0, locked = true;

  // ---------- 그림 ----------
  const cloud = '<path class="w-cloud" d="M9 22a5 5 0 0 1 .6-9.9A7 7 0 0 1 23 13.6 4.3 4.3 0 0 1 23 22z"/>';
  const I = {
    clear: '<circle class="w-sun" cx="16" cy="16" r="7"/>', partly: '<circle class="w-sun" cx="20" cy="11" r="6"/>' + cloud, cloud,
    fog: '<path class="w-line" d="M7 11h18M5 16h18M9 21h16"/>', rain: `<g transform="translate(0 -4)">${cloud}</g><path class="w-drop" d="M11 22l-1.5 5M17 22l-1.5 5M23 22l-1.5 5"/>`,
    snow: `<g transform="translate(0 -4)">${cloud}</g><g class="w-snow"><circle cx="10" cy="23" r="1.9"/><circle cx="16" cy="26" r="1.9"/><circle cx="22" cy="23" r="1.9"/></g>`,
    storm: `<g transform="translate(0 -4)">${cloud}</g><path class="w-bolt" d="M17 19l-5 6h4l-1.5 5 5.500-7h-4z"/>`,
    wind: '<path class="w-line" fill="none" d="M4 12h15a3.500 3.500 0 1 0-3.500-3.500M4 17h20a3.500 3.500 0 1 1-3.500 3.500M4 22h9"/>',
    heat: '<path class="w-hot" d="M16 4a3 3 0 0 0-3 3v11a6 6 0 1 0 6 0V7a3 3 0 0 0-3-3z"/>', cold: '<path class="w-cold" d="M16 4a3 3 0 0 0-3 3v11a6 6 0 1 0 6 0V7a3 3 0 0 0-3-3z"/>'
  };
  I.rise = I.heat; I.drop = I.cold;
  const icon = (k, label) => `<svg viewBox="0 0 32 32" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${I[k] || I.cloud}</svg>`;
  function figure(f) {
    const sk = '#d9ab87', st = 'stroke="rgba(20,30,36,.28)" stroke-width="1.2" stroke-linejoin="round"', o = [];
    const el = (d, c) => o.push(`<path d="${d}" fill="${c}" ${st}/>`);
    // 다리·하의
    if (f.shortBottom) { el('M50 168h9v46h-9zM73 168h9v46h-9z', sk); el('M46 122h40l2 54H69l-3-26-3 26H44z', f.cBottom); }
    else el('M46 122h40l1 92H70l-4-62-4 62H45z', f.cBottom);
    // 신발
    if (f.boots) el('M44 198h18v26H38v-5l6-4zM70 198h18v17l6 4v5H70z', f.cShoes); else el('M46 212h16v12H37v-4zM70 212h16l9 8v4H70z', f.cShoes);
    // 팔
    const arm = f.outer ? f.cOuter : f.shortTop ? sk : f.cTop;
    if (!f.outer && f.shortTop) { el('M35 82l-7 42h9l8-38zM97 82l7 42h-9l-8-38z', sk); el('M44 60l-12 26 12 6 6-14zM88 60l12 26-12 6-6-14z', f.cTop); }
    else { const w = /puffer/.test(f.outer) ? 4 : 0; el(`M44 60l-${14 + w} 62 ${11 + w} 3 12-46zM88 60l${14 + w} 62-${11 + w} 3-12-46z`, arm); }
    el(f.gloves ? 'M29 121l11 3-1 10-9 0zM103 121l-11 3 1 10 9 0z' : 'M30 122l9 2-1 8-7 0zM102 122l-9 2 1 8 7 0z', f.gloves ? f.cPoint : sk);
    // 목·상의
    el('M60 46h12v14H60z', sk); el('M56 56q10 7 20 0l14 6-3 66H45l-3-66z', f.cTop);
    // 겉옷 (앞을 열어 안쪽 색이 보임)
    if (f.outer) {
      const b = { jacket: 130, puffer: 134, coat: 176, 'long-puffer': 186 }[f.outer], x = /puffer/.test(f.outer) ? 4 : 0;
      el(`M55 55l-13 5-${3 + x} ${b - 60}h${20 + x}l1-${b - 78}zM77 55l13 5 ${3 + x} ${b - 60}h-${20 + x}l-1-${b - 78}z`, f.cOuter);
      if (x) for (let y = 78; y < b - 6; y += 16) o.push(`<path d="M${38} ${y}h20M${74} ${y}h20" stroke="rgba(20,30,36,.28)" stroke-width="1.2"/>`);
    }
    // 머리
    o.push(`<circle cx="66" cy="32" r="16" fill="${sk}" ${st}/>`);
    o.push(`<path d="M50 32a16 16 0 0 1 32 0q-5-9-16-9t-16 9z" fill="#3a2d26"/>`);
    if (f.scarf) { el('M54 47q12 8 24 0l2 9q-14 9-28 0z', f.cPoint); el('M70 56l9-2 2 30-9 1z', f.cPoint); }
    if (f.glasses) o.push('<path d="M54 31h10v4a5 4 0 0 1-10 0zM68 31h10v4a5 4 0 0 1-10 0z" fill="#1d1d20"/><path d="M64 32h4" stroke="#1d1d20" stroke-width="2"/>');
    if (f.beanie) { el('M49 28q1-17 17-17t17 17v4H49z', f.cPoint); o.push(`<circle cx="66" cy="9" r="4.500" fill="${f.cPoint}" ${st}/>`); }
    else if (f.cap) el('M50 25q1-12 16-12t16 12l14 3v3H50z', f.cPoint);
    if (f.umbrella) { o.push('<path d="M106 92v52q0 6-5 6" fill="none" stroke="#5a6b75" stroke-width="2.500" stroke-linecap="round"/>'); el('M106 82l-6 44q6 5 12 0z', f.cPoint); }
    return `<svg class="fig" viewBox="22 0 94 230" role="img" aria-label="추천 옷차림 그림">${o.join('')}</svg>`;
  }

  // ---------- 통신 ----------
  async function getJson(url) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 15000);
    try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('http_' + r.status); return await r.json(); } finally { clearTimeout(tm); }
  }
  const HOURLY = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,snowfall,weather_code,wind_speed_10m,uv_index';
  async function forecast(pl, days) { // 위치는 약 1km 단위로 줄여서 보냄
    const q = new URLSearchParams({ latitude: pl.lat.toFixed(2), longitude: pl.lon.toFixed(2), hourly: HOURLY, wind_speed_unit: 'ms', timezone: 'auto', forecast_days: String(days) });
    return L.parseForecast(await getJson('https://api.open-meteo.com/v1/forecast?' + q));
  }
  async function searchCity(q) {
    const mine = L.findCity(q); let more = [];
    if (q.length >= 2) try {
      const j = await getJson('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: q, count: '6', language: 'ko', format: 'json' }));
      more = (j.results || []).filter(c => isFinite(c.latitude) && isFinite(c.longitude)).map(c => ({ name: c.name, lat: c.latitude, lon: c.longitude, area: [c.country, c.admin1].filter(Boolean).join(' ') }));
    } catch (e) { if (!mine.length) throw e; }
    return mine.concat(more.filter(c => !mine.some(m => L.km(m.lat, m.lon, c.lat, c.lon) < 15))).slice(0, 8);
  }
  function position() {
    return new Promise((ok, no) => {
      if (!navigator.geolocation) return no({ code: 0 });
      navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), no, { timeout: 15000, maximumAge: 0 });
    });
  }

  async function load(place, days) {
    const my = ++seq; U.busy = true; U.err = null; render();
    try {
      const d = await forecast(place, days);
      if (my !== seq) return;
      U.place = place; U.data = d; U.at = Date.now(); U.stale = false;
      if (U.mode === 'here') { P.last = { place, data: { offset: d.offset, hours: d.hours }, at: U.at }; save(); }
    } catch (e) {
      if (my !== seq) return;
      const l = P.last, same = l && L.km(l.place.lat, l.place.lon, place.lat, place.lon) < 25;
      U.place = place;
      if (U.mode === 'here' && same && Date.now() - l.at < 2 * 864e5) { U.data = l.data; U.at = l.at; U.stale = true; }
      else { U.data = null; U.err = navigator.onLine ? '날씨 서버에 연결하지 못했어요.' : '오프라인이에요. 연결되면 다시 시도해 주세요.'; }
    }
    U.busy = false; render();
  }
  /** 내 위치 확인 → 그곳 날씨로 추천. 앱을 열 때, 위치 버튼을 누를 때 실행 */
  async function here() {
    const my = ++seq; U.mode = 'here'; U.trip = null; U.err = null; U.busy = true; U.day = firstDay(); render();
    let pos;
    try { pos = await position(); } catch (e) {
      if (my !== seq) return;
      U.busy = false; U.place = null; U.data = null;
      U.err = e && e.code === 1 ? '위치 권한이 꺼져 있어요. 휴대폰 설정에서 이 브라우저의 위치 접근을 허용하거나, 지역을 직접 골라 주세요.' : '현재 위치를 찾지 못했어요. 다시 시도하거나 지역을 직접 골라 주세요.';
      return render();
    }
    if (my !== seq) return;
    load({ lat: pos.lat, lon: pos.lon, name: L.nearest(pos.lat, pos.lon) }, 8);
  }
  const firstDay = () => new Date().getHours() >= 20 ? 1 : 0; // 밤 8시 이후에는 내일을 먼저 보여 줌
  function city(c) { U.mode = 'city'; U.trip = null; U.day = 0; load({ lat: c.lat, lon: c.lon, name: c.name }, 8); }

  // ---------- 화면 ----------
  const DOW = '일월화수목금토', dow = d => DOW[new Date(d + 'T00:00:00Z').getUTCDay()], md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const rng = (a, b) => r0(a) === r0(b) ? `${r0(a)}°` : `${r0(a)}° ~ ${r0(b)}°`;
  const dayName = (i, d) => ['오늘', '내일', '모레'][i] || `${md(d)}(${dow(d)})`;
  function render() {
    if (locked) return;
    const own = U.tab === 'closet'; document.body.classList.toggle('in-closet', own); $('#place').disabled = own;
    [['#tabLook', !own], ['#btnClo', own]].forEach(([q, on]) => { if (on) $(q).setAttribute('aria-current', 'page'); else $(q).removeAttribute('aria-current'); });
    if (own) { $('#placeName').textContent = '내 옷장'; $('#placeSub').textContent = closet.length ? `옷 ${closet.length}벌` : '아직 등록한 옷이 없어요'; if (!$('#main .clo')) closetDlg(); return; }
    $('#placeName').textContent = U.place ? U.place.name : U.busy ? '위치 확인 중' : '지역 선택';
    const hm = U.at ? new Date(U.at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : '';
    $('#placeSub').textContent = U.busy ? '날씨를 확인하고 있어요' : U.mode === 'trip' && U.trip ? `${md(U.trip.from)} ~ ${md(U.trip.to)} ${U.trip.act === 'work' ? '출장' : '여행'}` : U.data ? `${U.stale ? '연결 안 됨 · 저장된 날씨 ' : U.mode === 'here' ? '내 위치 기준 · ' : '직접 고른 지역 · '}${hm}` : 'WearCast';
    const m = $('#main');
    if (U.busy && (!U.data || U.mode === 'trip')) { m.innerHTML = '<div class="card msg wide2"><p>내 위치와 날씨를 확인하고 있어요.<br><span class="mut">위치 허용 창이 뜨면 ‘허용’을 눌러 주세요.</span></p></div>'; return; }
    if (U.err || !U.data) { m.innerHTML = `<div class="card msg wide2"><h2>날씨를 보여 드릴 수 없어요</h2><p class="mut">${esc(U.err || '')}</p><div class="chips" style="justify-content:center"><button class="btn" data-a="retry">다시 시도</button><button class="btn sec" data-a="place">지역 직접 고르기</button></div></div>`; return; }
    m.innerHTML = U.mode === 'trip' ? tripView() : dayView(); drawReal();
  }
  function dayView() {
    const now = L.localNow(U.data.offset), d0 = now.slice(0, 10), H = U.data.hours, list = [];
    for (let i = 0; i < 4; i++) { const s = L.summarize(H, L.addDays(d0, i), now); if (s) list.push(s); }
    if (!list.length) return '<div class="card msg wide2"><p>예보가 오래됐어요.</p><button class="btn" data-a="retry">다시 확인</button></div>';
    if (U.day >= list.length) U.day = 0;
    const s = list[U.day], f = L.outfit(s, { act: P.act, sens: P.sens, look: isOwn() ? 0 : U.look }), mine = myCombo(f, s), ch = L.changes(H, now);
    const hrs = H.filter(x => x.date === s.date && (s.date !== d0 || x.h >= Number(now.slice(11, 13))));
    return `<nav class="days" aria-label="날짜">${list.map((x, i) => `<button class="day" data-day="${i}" aria-pressed="${i === U.day}"><b>${dayName(L.dayDiff(d0, x.date), x.date)}</b>${icon(x.kind, L.KIND_KO[x.kind])}<span>${r0(x.tMin)}°/${r0(x.tMax)}°</span></button>`).join('')}</nav>
      <section class="hero"><div><div class="c">${L.KIND_KO[s.kind]}, ${f.stepKo}</div><div class="t">${r0(s.tMin)}°<span aria-label="에서"> / </span>${r0(s.tMax)}°</div><div class="f">체감 ${rng(s.fMin, s.fMax)}</div>
        <dl>${s.pop != null ? `<div><dt>강수확률</dt><dd>${r0(s.pop)}%</dd></div>` : ''}${s.snow >= 0.5 ? `<div><dt>눈</dt><dd>${s.snow}cm</dd></div>` : s.mm >= 0.5 ? `<div><dt>비</dt><dd>${s.mm}mm</dd></div>` : ''}<div><dt>바람</dt><dd>${r0(s.wind)}m/s</dd></div>${s.uv >= 3 ? `<div><dt>자외선</dt><dd>${r0(s.uv)}</dd></div>` : ''}</dl></div></section>
      ${wearCard(f, `${dayName(L.dayDiff(d0, s.date), s.date)} ${L.ACT[P.act].ko} 옷차림`, mine, s)}
      <section class="card"><h3>무엇을 하나요?</h3><form class="plan" data-plan><input name="q" placeholder="예: 등산, 결혼식, 부산 출장" aria-label="할 일 입력" autocomplete="off" enterkeyhint="done"><button class="btn">추천</button></form>
        <div class="chips">${Object.entries(L.ACT).map(([k, a]) => `<button class="chip" data-act="${k}" aria-pressed="${k === P.act}">${a.ko}</button>`).join('')}<button class="chip" data-a="trip">여행·출장</button></div></section>
      <section class="chg" aria-label="날씨 변화">${ch.length ? ch.map(c => `<div class="${c.on ? 'on' : ''}">${icon(c.kind)}<div><b>${esc(c.title)}</b><p>${esc(c.body)}</p><p class="mut">${esc(c.tip)}</p></div></div>`).join('') : `<div>${icon('clear')}<div><b>큰 날씨 변화가 없어요</b><p class="mut">앞으로 며칠간 눈·비, 무더위, 강추위, 강풍 예보가 없어요.</p></div></div>`}</section>
      <section class="card wide2"><h3>시간별 날씨</h3><div class="hrs" tabindex="0" aria-label="시간별 날씨">${hrs.map(x => `<div>${x.h}시${icon(L.kindOf(x.code), L.KIND_KO[L.kindOf(x.code)])}<b>${r0(x.temp)}°</b><small>체감 ${r0(x.feel)}°</small><small>${x.pop ? r0(x.pop) + '%' : ''}</small></div>`).join('')}</div></section>${foot()}`;
  }
  const isOwn = () => U.own && closet.length > 0;
  function myCombo(f, s) { if (!isOwn()) return null; const l = K.combos(closet, f, s); if (!l.length) return null; const c = l[U.look % l.length]; c.n = l.length; return c; }
  const pic = i => i.photo || i.img ? `<img class="th${i.img || i.cut ? ' fit' : ''}" src="${esc(i.photo || i.img)}" alt="" style="background:${i.img || i.cut ? '#fff' : i.hex}" onerror="this.removeAttribute('src')">` : `<span class="sw" style="background:${i.hex}"></span>`;
  // 옷장에 없는 옷: 추천 옷, 대신 입을 만한 종류, 찾아보기, 등록
  const needBox = list => list.length ? `<div class="need"><b>내 옷장에 없는 옷 ${list.length}</b><p class="mut">이 코디에 필요한 옷이에요.</p>${list.map(({ i, m }) => { const alt = m.kinds.filter(k => i.text.replace(/ /g, '').indexOf(k.replace(/ /g, '')) < 0); return `<div class="nd"><span class="sw" style="background:${i.hex}"></span><div><b>${i.color} ${esc(i.text)}</b>${alt.length ? `<p class="mut">이런 옷도 어울려요: ${esc(alt.join(', '))}</p>` : ''}<div class="chips"><a class="chip" href="https://search.naver.com/search.naver?query=${encodeURIComponent(i.color + ' ' + i.text)}" target="_blank" rel="noopener">비슷한 옷 찾아보기</a><button class="chip" data-reg="${esc((m.kinds[0] || K.KIND.find(k => k.slot === i.slot).name) + '|' + i.color)}">이미 있어요, 등록하기</button></div></div></div>`; }).join('')}</div>` : '';
  const seg = () => closet.length ? `<div class="seg"><button data-own="1" aria-pressed="${U.own}">내 옷으로</button><button data-own="0" aria-pressed="${!U.own}">추천 코디</button></div>` : `<button class="btn sec wide" data-a="closet" style="margin-top:12px">내 옷 등록하고 코디 받기</button>`;
  // ---------- 코디 이미지: 옷 배치 / 실사 / 그림 ----------
  const V = window.WearLook, AK = 'wearcast-test.ai'; let ai = {}; try { ai = JSON.parse(localStorage.getItem(AK) || '{}') || {}; } catch (e) {}
  const keepAi = () => { try { localStorage.setItem(AK, JSON.stringify(ai)); } catch (e) {} }, mon = () => new Date().toISOString().slice(0, 7), used = () => ai.mon === mon() ? ai.n || 0 : 0;
  const A = { cur: null, busy: '', err: '', url: '', urlKey: '' }; // cur: 지금 보이는 코디, busy: 만드는 중인 코디
  const hash = t => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  function lookBox(items, fig, f) {
    const v = P.view || 'board', place = { sport: 'an outdoor running path', outdoor: 'a hiking trail', formal: 'an elegant building entrance', smart: 'a modern city street' }[f.style] || 'a quiet city street';
    A.cur = { items, place, key: hash(JSON.stringify([items.map(i => [i.slot, i.text, i.color, i.hex, i.own && i.own.id, i.own && i.own.at]), ai.who, place])) };
    const cell = (i, sm) => `<figure class="${sm ? 'sm' : ''}">${i.own && (i.own.photo || i.own.img) ? `<img src="${esc(i.own.photo || i.own.img)}" alt="" onerror="this.remove()">` : V.shape(i.text, i.slot, i.hex)}<figcaption>${i.color} ${esc(i.text)}${!closet.length || i.own ? '' : '<span class="tag no">옷장에 없음</span>'}</figcaption></figure>`;
    return `<div class="seg view" role="group" aria-label="코디 이미지 종류">${[['board', '옷 배치'], ['real', '실사'], ['fig', '그림']].map(([k, t]) => `<button data-view="${k}" aria-pressed="${k === v}">${t}</button>`).join('')}</div>
      ${v === 'board' ? `<div class="board">${items.filter(i => i.slot !== '소품').map(i => cell(i)).join('')}${items.filter(i => i.slot === '소품').map(i => cell(i, 1)).join('')}</div>` : v === 'fig' ? `<div class="board one">${figure(fig)}</div>` : '<div class="real" data-real></div>'}`;
  }
  async function drawReal() {
    const b = $('#main [data-real]'), c = A.cur; if (!b || !c) return;
    const cost = `1장 약 $${V.USD.toFixed(3)}, 대략 50원`, n = used(), foot2 = n ? `<p class="mut">이번 달 ${n}장, 약 $${(n * V.USD).toFixed(2)}</p>` : '';
    if (!ai.key) { b.innerHTML = '<p>모델이 이 옷을 입은 사진을 AI로 만들어요.</p><p class="mut">구글 Gemini를 쓰며 유료예요. 내 API 키를 한 번 연결해야 해요.</p><button class="btn" data-ai="set">실사 연결하기</button>'; return; }
    if (A.busy === c.key) { b.innerHTML = '<div class="wait"><i></i><p role="status">실사 이미지를 만드는 중이에요. 30초쯤 걸릴 수 있어요.</p></div>'; return; }
    if (A.urlKey !== c.key) { const blob = await V.get(c.key); if (A.cur !== c || !b.isConnected) return; if (A.url) URL.revokeObjectURL(A.url); A.url = blob ? URL.createObjectURL(blob) : ''; A.urlKey = c.key; }
    const ph = c.items.filter(i => i.own && i.own.photo).length, err = A.err && A.errKey === c.key ? `<p class="bad" role="status">${esc(A.err)}</p>` : '';
    b.innerHTML = A.url ? `<img class="shot-ai" src="${A.url}" alt="AI로 만든 코디 실사 이미지">${err}<p class="mut">AI로 만든 이미지라 실제 옷과 색, 무늬, 핏이 다를 수 있어요.</p><div class="chips"><button class="chip" data-ai="go" ${A.busy ? 'disabled' : ''}>다시 만들기 (${cost})</button><button class="chip" data-ai="set">연결 관리</button></div>${foot2}`
      : `${err}<p>이 코디의 실사 이미지는 아직 없어요.</p><p class="mut">${ph ? `내 옷 사진 ${ph}장과 옷 정보를 구글로 보내요.` : '옷 이름과 색을 구글로 보내요.'}</p><button class="btn" data-ai="go" ${A.busy ? 'disabled' : ''}>${A.busy ? '다른 코디를 만드는 중' : '실사로 만들기'}</button><p class="mut">${cost}</p><div class="chips"><button class="chip" data-ai="set">연결 관리</button></div>${foot2}`;
  }
  async function makeReal() {
    const c = A.cur; if (!c || A.busy || !ai.key) return; const d = new Date().toISOString().slice(0, 10); if (ai.day !== d) { ai.day = d; ai.dn = 0; }
    if (ai.dn >= 20 && !confirm(`오늘 ${ai.dn}장을 만들었어요. 계속 만들까요?`)) return;
    A.busy = c.key; A.err = ''; drawReal();
    try {
      const blob = await V.make(ai.key, c.items.map(i => ({ slot: i.slot, text: i.text, color: i.color, hex: i.hex, brand: i.own && i.own.brand, photo: i.own && i.own.photo })), ai.who, c.place);
      ai.n = used() + 1; ai.mon = mon(); ai.dn++; keepAi(); await V.put(c.key, blob); if (A.urlKey === c.key || (A.cur && A.cur.key === c.key)) { if (A.url) URL.revokeObjectURL(A.url); A.url = URL.createObjectURL(blob); A.urlKey = c.key; }
    } catch (e) { A.err = e.message; A.errKey = c.key; }
    A.busy = ''; drawReal(); if (!$('#main [data-real]') && !A.err) toast('실사 이미지를 만들었어요');
  }
  function aiDlg() {
    const has = !!ai.key;
    open('실사 이미지 연결', `<p class="mut">구글 Gemini 이미지 모델을 써요. 1장에 약 $${V.USD.toFixed(3)}(대략 50원)이고 무료 등급이 없어 <b>결제 등록이 필요해요.</b> 요금은 내 구글 계정으로 나와요.</p><ol class="steps">
      <li><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>에서 API 키를 만들고 <b>Gemini API 전용</b>으로 제한하세요.</li><li>같은 곳에서 결제를 등록하고, 요금 알림을 켜 두세요.</li><li>키를 아래에 붙여넣으세요. 다른 사람이나 채팅에 보내지 마세요.</li></ol>
      <label class="f">API 키<input name="ak" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has ? '저장된 키가 있어요. 바꿀 때만 넣으세요' : '여기에 붙여넣기'}"></label>
      <label class="f">입을 모델<select name="who"><option value="man">남성</option><option value="woman">여성</option><option value="doll">마네킹</option></select></label>
      <p class="mut" style="margin-top:12px">키는 이 기기에만 저장하고 Google Drive 백업에는 넣지 않아요. 얼굴이 나오지 않는 사진으로 만들어요.</p>
      <button class="btn wide" data-go style="margin-top:12px">저장</button>${has ? '<button class="btn sec wide del" data-x style="margin-top:8px">키 지우기</button>' : ''}`, b => {
      const w = b.querySelector('[name=who]'); w.value = ai.who || 'man';
      b.querySelector('[data-go]').onclick = () => { const k = b.querySelector('[name=ak]').value.trim(); if (!k && !has) return toast('API 키를 넣어 주세요'); if (k && !/^[\w.-]{20,200}$/.test(k)) return toast('키 모양이 올바르지 않아요. 앞뒤 빈칸 없이 붙여넣어 주세요'); if (k) ai.key = k; ai.who = w.value; A.err = ''; keepAi(); dlg.close(); render(); toast('저장했어요'); };
      const x = b.querySelector('[data-x]'); if (x) x.onclick = () => { if (!confirm('이 기기에서 API 키를 지울까요?')) return; delete ai.key; keepAi(); dlg.close(); render(); toast('키를 지웠어요'); };
    });
  }
  function ownCard(f, title, c, s) {
    const miss = c.items.filter(i => i.missing), B = c.items.map(i => ({ slot: i.slot, text: i.text, color: i.color, hex: i.hex, own: i.own || null })).concat(c.extra.map(x => ({ slot: '소품', text: x.name || x.kind, color: x.color, hex: x.hex, own: x })));
    return `<section class="card"><div class="look"><div><h3>${esc(title)}</h3><p class="mut">내 옷장 코디 ${c.n > 1 ? `${U.look % c.n + 1}/${c.n}` : ''}</p></div>${c.n > 1 ? '<button class="btn sec" data-a="look">다른 코디</button>' : ''}</div>${seg()}${lookBox(B, K.figOf(f, c), f)}
      <ul class="wear">${c.items.map(i => i.missing ? `<li><span>${i.slot}</span><span class="sw" style="background:${i.hex}"></span><span><b>${i.color}</b> ${esc(i.text)} <span class="tag no">옷장에 없음</span></span></li>` : `<li><span>${i.slot}</span>${pic(i.own)}<span><b>${i.color}</b> ${esc(i.text)} <span class="mut">${esc([i.own.size, i.own.brand].filter(Boolean).join(' · '))}</span></span></li>`).join('')}
      ${c.extra.map(i => `<li><span>소품</span>${pic(i)}<span><b>${i.color}</b> ${esc(i.name || i.kind)}</span></li>`).join('')}
      ${f.extra.filter(e => !c.extra.some(x => e.text.indexOf(x.kind) >= 0)).map(e => `<li><span>챙기기</span><span class="sw none"></span><span><b>${esc(e.text)}</b> <span class="mut">${esc(e.why)}</span></span></li>`).join('')}</ul>
      <p class="mut" style="margin-top:8px">${esc(c.why)}</p>${f.tips.length ? `<ul class="tips">${f.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${needBox(miss.map(i => ({ i, m: K.match(closet, i, f, s) })))}<button class="btn sec wide" data-a="closet" style="margin-top:12px">내 옷장</button></section>`;
  }
  function wearCard(f, title, c, s) {
    if (c) return ownCard(f, title, c, s);
    const chk = closet.length ? f.items.map(i => ({ i, m: K.match(closet, i, f, s) })) : null, lack = chk ? chk.filter(x => !x.m.have && !x.m.like) : [];
    const B = f.items.map((i, n) => { const o = chk && chk[n].m.have; return { slot: i.slot, text: o ? o.name || o.kind : i.text, color: o ? o.color : i.color, hex: o ? o.hex : i.hex, own: o || null }; });
    const none = isOwn() && U.mode !== 'trip';
    return `<section class="card"><div class="look"><div><h3>${esc(title)}</h3><p class="mut">${esc(f.look.name)}</p></div><button class="btn sec" data-a="look">다른 코디</button></div>${U.mode === 'trip' ? '' : seg()}${none ? '<p class="mut" style="margin-top:10px">이 날씨와 할 일에 맞는 내 옷이 아직 없어 추천 코디를 보여 드려요.</p>' : ''}${lookBox(B, f.fig, f)}
      <ul class="wear">${f.items.map((i, n) => { const m = chk && chk[n].m, o = m && (m.have || m.like); return `<li><span>${i.slot}</span>${o ? pic(o) : `<span class="sw" style="background:${i.hex}"></span>`}<span><b>${i.color}</b> ${esc(i.text)}${!m ? '' : m.have ? ` <span class="tag">있음: ${esc(o.name || o.kind)}</span>` : m.like ? ` <span class="tag alt">대신: ${o.color} ${esc(o.name || o.kind)}</span>` : ' <span class="tag no">옷장에 없음</span>'}</span></li>`; }).join('')}
      <li><span>포인트</span><span class="sw" style="background:${f.look.pointHex}"></span><span><b>${f.look.point}</b> 소품 (${f.act === 'run' ? '모자, 양말' : f.style === 'formal' ? '넥타이, 스카프' : f.extra.some(e => /목도리/.test(e.text)) ? '목도리, 가방' : '가방, 양말, 모자'})</span></li>
      ${f.extra.map(e => `<li><span>챙기기</span><span class="sw none"></span><span><b>${esc(e.text)}</b> <span class="mut">${esc(e.why)}</span></span></li>`).join('')}</ul>
      <p class="mut" style="margin-top:8px">${esc(f.look.why)}</p>${f.tips.length ? `<ul class="tips">${f.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${needBox(lack)}</section>`;
  }
  function tripView() {
    const T = U.trip, H = U.data.hours, now = L.localNow(U.data.offset), days = [];
    for (let d = T.from; d <= T.to; d = L.addDays(d, 1)) { const s = L.summarize(H, d, now); if (s) days.push(s); }
    const back = '<button class="btn sec wide wide2" data-a="here">내 위치 날씨로 돌아가기</button>';
    if (!days.length) return `<div class="card msg wide2"><h2>아직 예보가 없는 날짜예요</h2><p class="mut">예보는 오늘부터 약 2주까지만 나와요. 출발이 가까워지면 다시 확인해 주세요.</p><button class="btn" data-a="trip">날짜 바꾸기</button></div>${back}`;
    const outs = days.map(s => L.outfit(s, { act: T.act, sens: P.sens, look: U.look })), pk = L.packing(outs), miss = L.dayDiff(T.from, T.to) + 1 - days.length;
    if (U.day >= days.length) U.day = 0;
    const f = outs[U.day], s = days[U.day], lo = Math.min(...days.map(x => x.tMin)), hi = Math.max(...days.map(x => x.tMax));
    return `<section class="hero"><div><div class="c">${esc(U.place.name)} ${days.length}일</div><div class="t">${r0(lo)}° / ${r0(hi)}°</div><div class="f">${days.some(x => x.snow >= 0.5) ? '눈 오는 날이 있어요' : days.some(x => x.mm >= 1) ? '비 오는 날이 있어요' : '큰 눈비는 없어요'}</div></div></section>
      <section class="card"><h3>날짜별 날씨</h3>${days.map((x, i) => `<button class="row" data-day="${i}" aria-pressed="${i === U.day}"><span style="width:28px">${icon(x.kind, L.KIND_KO[x.kind])}</span><span style="flex:1">${i === U.day ? '<b>' : ''}${md(x.date)}(${dow(x.date)}) ${L.KIND_KO[x.kind]}${i === U.day ? '</b>' : ''}</span><span>${r0(x.tMin)}° / ${r0(x.tMax)}°</span></button>`).join('')}${miss > 0 ? `<p class="mut">나머지 ${miss}일은 아직 예보가 없어요.</p>` : ''}</section>
      ${wearCard(f, `${md(s.date)}(${dow(s.date)}) ${L.ACT[T.act].ko} 옷차림`, null, s)}
      <section class="card"><h3>짐 목록</h3>${pk.items.map(i => `<div class="row"><span><span class="mut">${i.slot}</span> ${esc(i.text)}</span><span class="mut">${i.days}일</span></div>`).join('')}${pk.extra.map(i => `<div class="row"><span><span class="mut">소품</span> ${esc(i.text)}</span><span class="mut">${i.days}일</span></div>`).join('')}<p class="mut">숫자는 그 옷이 맞는 날 수예요.</p></section>
      ${back}<button class="btn sec wide wide2" data-a="trip">목적지·날짜 바꾸기</button>${foot()}`;
  }
  const foot = () => `<p class="foot wide2">날씨 데이터: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). 날씨 변화 안내는 이 앱의 자체 기준이며 기상청 특보가 아니에요. 위험한 날씨에는 기상청 특보를 확인하세요. WearCast ${VER}</p>`;

  // ---------- 대화상자 ----------
  const dlg = $('#dlg');
  function open(t, h, f) { $('#dlgT').textContent = t; $('#dlgB').innerHTML = h; if (!dlg.open) dlg.showModal(); if (f) f($('#dlgB')); }
  $('#dlgX').onclick = () => dlg.close(); dlg.addEventListener('click', e => { if (e.target === dlg && !D) dlg.close(); });
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
  const pickerHtml = (q, ph) => `<form class="plan" data-s><input name="c" value="${esc(q || '')}" placeholder="${ph}" aria-label="도시 이름" autocomplete="off" enterkeyhint="search"><button class="btn">찾기</button></form><div data-r style="margin-top:8px"></div>`;
  function picker(b, onPick) {
    const R = b.querySelector('[data-r]'), F = b.querySelector('[data-s]'); let n = 0;
    const show = list => { R.innerHTML = list.map((c, i) => `<button type="button" class="row" data-i="${i}"><b>${esc(c.name)}</b><span class="mut">${esc(c.area)}</span></button>`).join(''); R.querySelectorAll('[data-i]').forEach(x => { x.onclick = () => onPick(list[x.dataset.i], R); }); };
    const go = async () => {
      const q = F.c.value.trim(), my = ++n; if (!q) return;
      R.innerHTML = '<p class="mut">찾는 중…</p>';
      try { const l = await searchCity(q); if (my !== n) return; if (l.length) show(l); else R.innerHTML = '<p class="mut">찾지 못했어요. 도시 이름만 넣거나 영문으로 입력해 보세요.</p>'; }
      catch (e) { if (my === n) R.innerHTML = '<p class="mut">검색 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.</p>'; }
    };
    F.onsubmit = e => { e.preventDefault(); go(); }; if (F.c.value) go();
  }
  function placeDlg() {
    open('어디 날씨를 볼까요?', `<button class="btn wide" data-h>내 위치로 확인</button>${pickerHtml('', '예: 강릉, 도쿄')}`, b => { b.querySelector('[data-h]').onclick = () => { dlg.close(); here(); }; picker(b, c => { dlg.close(); city(c); }); });
  }
  function tripDlg(q, act) {
    const t = L.localNow(-new Date().getTimezoneOffset() * 60).slice(0, 10), T = U.trip || {}; let pick = U.mode === 'trip' && !q ? U.place : null;
    open('여행·출장', `<p class="mut">목적지가 어디인가요? 그곳 날씨로 옷과 짐을 추천해요.</p>${pickerHtml(q, '예: 부산, 오사카')}
      <p data-p style="font-weight:650;margin-top:8px">${pick ? '목적지: ' + esc(pick.name) : ''}</p>
      <div class="two"><label class="f">출발<input type="date" name="from" value="${T.from || t}" min="${t}"></label><label class="f">도착(마지막 날)<input type="date" name="to" value="${T.to || L.addDays(t, 2)}" min="${t}"></label></div>
      <label class="f">주로 할 일<select name="act">${Object.entries(L.ACT).map(([k, a]) => `<option value="${k}" ${k === (act || T.act || 'daily') ? 'selected' : ''}>${k === 'daily' ? '관광' : k === 'work' ? '출장 업무' : a.ko}</option>`).join('')}</select></label>
      <button class="btn wide" data-go style="margin-top:14px">날씨와 옷 보기</button>`, b => {
      picker(b, (c, R) => { pick = c; b.querySelector('[data-p]').textContent = '목적지: ' + c.name; R.innerHTML = ''; });
      b.querySelector('[data-go]').onclick = () => {
        const g = n => b.querySelector(`[name=${n}]`).value, from = g('from'), to = g('to');
        if (!pick) return toast('목적지를 검색해서 골라 주세요');
        if (!from || !to || to < from) return toast('날짜를 확인해 주세요');
        if (L.dayDiff(from, to) > 30) return toast('기간은 31일까지 넣을 수 있어요');
        dlg.close(); U.mode = 'trip'; U.trip = { from, to, act: g('act') }; U.day = 0; U.look = 0; load({ lat: pick.lat, lon: pick.lon, name: pick.name }, 16);
      };
    });
  }
  function setDlg() {
    const S = [[-1, '더위를 많이 타요'], [0, '보통이에요'], [1, '추위를 많이 타요']];
    open('설정', `<h3>체질</h3><div class="chips">${S.map(([v, t]) => `<button class="chip" data-v="${v}" aria-pressed="${v === P.sens}">${t}</button>`).join('')}</div><p class="mut" style="margin-top:8px">한 단계 얇거나 두꺼운 쪽으로 추천을 조절해요.</p>
      <h3 style="margin-top:18px">PIN 잠금</h3><p class="mut">${Lock.on() ? '켜짐. 앱을 열 때와 1분 넘게 떠났다 돌아올 때 PIN을 물어요.' : '꺼짐. 누구나 이 기기에서 앱을 열 수 있어요.'}</p><div class="chips" data-l>${Lock.on() ? '<button class="chip" data-k2="change">PIN 변경</button><button class="chip" data-k2="off">잠금 끄기</button><button class="chip" data-k2="lock">지금 잠그기</button>' : '<button class="chip" data-k2="setup">PIN 설정</button>'}</div>
      <h3 style="margin-top:18px">위치 정보</h3><p class="mut">앱을 열 때마다 내 위치를 확인해요. 위치는 약 1km 단위로 줄여 날씨 서버(Open-Meteo)에만 보내고, 마지막 위치와 날씨는 이 기기에만 저장해요.</p>
      <h3 style="margin-top:18px">홈 화면에 추가</h3><p class="mut">아이폰: Safari 공유 버튼에서 ‘홈 화면에 추가’. 안드로이드: Chrome 메뉴에서 ‘홈 화면에 추가’.</p><p class="mut" style="margin-top:18px">WearCast ${VER}</p>`, b => {
      b.querySelector('[data-l]').addEventListener('click', e => { const k = e.target.dataset.k2; if (k) { dlg.close(); Lock[k](); } });
      b.querySelectorAll('[data-v]').forEach(x => { x.onclick = () => { P.sens = Number(x.dataset.v); save(); render(); b.querySelectorAll('[data-v]').forEach(y => y.setAttribute('aria-pressed', y === x)); }; });
    });
  }

  // ---------- 동작 ----------
  $('#place').onclick = placeDlg; $('#btnSet').onclick = setDlg; $('#btnLoc').onclick = here; $('#btnClo').onclick = () => { if (U.tab !== 'closet' || $('#main .pick')) closetDlg(); else scrollTo(0, 0); }; $('#tabLook').onclick = () => { U.tab = 'look'; render(); scrollTo(0, 0); };
  $('#main').addEventListener('click', e => {
    const t = e.target.closest('[data-day],[data-act],[data-own],[data-a],[data-reg],[data-view],[data-ai]'); if (!t || U.tab === 'closet') return;
    if (t.dataset.day) { U.day = Number(t.dataset.day); U.look = 0; render(); }
    else if (t.dataset.act) { P.act = t.dataset.act; U.look = 0; save(); render(); }
    else if (t.dataset.view) { P.view = t.dataset.view; A.err = ''; save(); render(); }
    else if (t.dataset.ai) { if (t.dataset.ai === 'set') aiDlg(); else makeReal(); }
    else if (t.dataset.reg) { const [kind, color] = t.dataset.reg.split('|'), c = K.COLORS[color] ? color : '블랙'; itemDlg({ kind, color: c, hex: K.COLORS[c], thick: 0, isNew: true, kindSet: true }); }
    else if (t.dataset.own) { U.own = t.dataset.own === '1'; U.look = 0; render(); }
    else ({ closet: closetDlg, look: () => { U.look++; render(); }, trip: () => tripDlg(), here, place: placeDlg, retry: () => refresh() })[t.dataset.a]();
  });
  $('#main').addEventListener('submit', e => {
    if (!e.target.matches('[data-plan]')) return; e.preventDefault();
    const q = e.target.q.value.trim(); if (!q) return; const r = L.readPlan(q);
    if (r.trip) { const c = L.findCity(q)[0]; return tripDlg(c ? c.name : q.replace(/(여행|출장|관광|휴가).*/, '').trim(), r.act); }
    if (!r.act) return toast('할 일을 찾지 못했어요. 아래 버튼에서 골라 주세요');
    P.act = r.act; U.look = 0; save(); render(); toast(`‘${L.ACT[r.act].ko}’에 맞춰 추천했어요`);
  });
  // ---------- 옷장 ----------
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  function closetDlg(sel) {
    D = null; if (dlg.open) dlg.close(); U.tab = 'closet'; if (!(sel instanceof Set)) sel = null; // sel: 지울 옷을 고르는 중이면 고른 id들
    // 카테고리별로 묶고, 고른 카테고리가 비면 전체로
    const cats = K.CATS.map(c => ({ name: c.name, l: closet.filter(i => K.catOf(i.kind) === c.name).sort((a, b) => b.at - a.at) })).filter(c => c.l.length); if (!cats.some(c => c.name === U.cat)) U.cat = '';
    const seen = closet.filter(i => !U.cat || K.catOf(i.kind) === U.cat), full = sel && seen.every(i => sel.has(i.id));
    $('#main').innerHTML = `<section class="card wide2 closet">${sel ? `<div class="pick"><b role="status">${sel.size ? `${sel.size}벌을 골랐어요` : '지울 옷을 눌러 고르세요'}</b><div class="chips"><button class="btn danger" data-dl ${sel.size ? '' : 'disabled'}>${sel.size ? `${sel.size}벌 ` : ''}지우기</button><button class="chip" data-all>${full ? '모두 해제' : U.cat ? `${U.cat} 모두 고르기` : '모두 고르기'}</button><button class="chip" data-cx>취소</button></div></div>` : `<div class="tools"><button class="btn" data-add>옷 추가</button>${closet.length ? '<button class="btn sec" data-ds>옷 지우기</button>' : ''}</div>`}<div class="clo">${cats.length > 1 ? `<div class="cats" role="group" aria-label="카테고리">${[['', '전체', closet.length], ...cats.map(c => [c.name, c.name, c.l.length])].map(([v, t, n]) => `<button class="chip" data-ct="${v}" aria-pressed="${v === U.cat}">${t} ${n}</button>`).join('')}</div>` : ''}${closet.length ? cats.filter(c => !U.cat || c.name === U.cat).map(c => `<h3>${c.name} ${c.l.length}</h3><div class="tiles">` + c.l.map(i => `<button class="tile" data-e="${i.id}" ${sel ? `aria-pressed="${sel.has(i.id)}"` : ''}>${pic(i)}<span class="sz">${i.size ? '사이즈 ' + esc(i.size) : '사이즈 없음'}</span><span class="mk${i.brand ? '' : ' mut'}">${esc(i.brand || '메이커 없음')}</span><b>${esc(i.name || i.kind)}</b><span class="mut">${esc(i.color)}</span>${i.bought ? `<span class="mut">${i.bought.replace(/-/g, '.')} 구매</span>` : ''}</button>`).join('') + '</div>').join('') : '<p class="mut" style="margin-top:14px">아직 등록한 옷이 없어요. 라벨을 찍으면 사이즈, 색상, 소재를 읽어 채워 드려요.</p>'}</div>
      <div class="chips" style="margin-top:18px">${closet.length ? '<button class="chip" data-exp>옷장 백업</button>' : ''}<button class="chip" data-imp>백업 가져오기</button></div><div class="gd" data-gd></div><input type="file" accept=".json,application/json" data-f hidden></section>`; render(); scrollTo(0, 0);
    { const b = $('#main'); gdBox(b.querySelector('[data-gd]'));
      b.querySelectorAll('[data-ct]').forEach(x => { x.onclick = () => { const l = b.querySelector('.cats').scrollLeft; U.cat = x.dataset.ct; closetDlg(sel); const c = $('#main .cats'); if (c) c.scrollLeft = l; }; });
      if (sel) {
        const again = n => { const y = scrollY; closetDlg(n); scrollTo(0, y); };
        b.querySelectorAll('[data-e]').forEach(x => { x.onclick = () => { const n = new Set(sel); if (!n.delete(x.dataset.e)) n.add(x.dataset.e); again(n); }; });
        b.querySelector('[data-all]').onclick = () => { const n = new Set(sel); seen.forEach(i => full ? n.delete(i.id) : n.add(i.id)); again(n); }; b.querySelector('[data-cx]').onclick = () => closetDlg();
        b.querySelector('[data-dl]').onclick = () => { const n = sel.size, all = n === closet.length; if (n && confirm(`${all ? `옷장의 옷 ${n}벌을 모두` : `고른 옷 ${n}벌을`} 지울까요? 지우면 되돌릴 수 없어요.`) && saveCloset(closet.filter(i => !sel.has(i.id)))) { U.look = 0; closetDlg(); render(); toast(`옷 ${n}벌을 지웠어요`); } };
      } else b.querySelector('[data-add]').onclick = () => itemDlg({ kind: '맨투맨·후드', color: '블랙', hex: K.COLORS.블랙, thick: 0, isNew: true });
      if (!sel) b.querySelectorAll('[data-e]').forEach(x => { x.onclick = () => itemDlg(Object.assign({}, closet.find(i => i.id === x.dataset.e))); });
      const ds = b.querySelector('[data-ds]'); if (ds) ds.onclick = () => closetDlg(new Set());
      const ex = b.querySelector('[data-exp]'); if (ex) ex.onclick = exportCloset;
      const f = b.querySelector('[data-f]'); b.querySelector('[data-imp]').onclick = () => f.click();
      f.onchange = async () => { try { const j = JSON.parse(await f.files[0].text()); if (j.app !== 'wearcast' || !Array.isArray(j.items)) throw 0; const n = closet.length; if (saveCloset(K.merge(closet, j.items))) { closetDlg(); toast(`옷 ${closet.length - n}벌을 더했어요`); } } catch (e) { toast('WearCast 백업 파일이 아니에요'); } };
    }
  }
  // ---------- Google Drive ----------
  const when = t => t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  function gdBox(b) {
    const g = Gd.g, st = Gd.busy ? 'Google Drive와 주고받는 중' : Gd.err ? Gd.err : g.dirty ? '아직 Drive에 저장하지 않은 변경이 있어요.' : g.at ? `마지막 저장: ${when(g.at)}` : '';
    b.innerHTML = Gd.on() ? `<b>Google Drive 자동 저장 켜짐</b><p class="${Gd.err && !Gd.busy ? 'bad' : 'mut'}" role="status">${esc(st)}</p><div class="chips"><button class="chip" data-g="save" ${Gd.busy || !closet.length ? 'disabled' : ''}>지금 저장</button><button class="chip" data-g="load" ${Gd.busy ? 'disabled' : ''}>Drive에서 불러오기</button><button class="chip" data-g="set">연결 관리</button></div>`
      : `<b>Google Drive에 보관하기</b><p class="mut">지금은 옷장이 이 기기에만 저장돼 있어요. 연결하면 바뀔 때마다 내 Drive에 자동으로 저장하고, 휴대폰을 바꿔도 불러올 수 있어요.</p><div class="chips"><button class="btn" data-g="set">Google Drive 연결</button></div>`;
    b.onclick = async e => {
      const k = e.target.dataset.g; if (!k) return; if (k === 'set') return gdDlg();
      try { if (k === 'save') { const r = await Gd.save(); refreshCloset(); toast(`Drive에 옷 ${r.count}벌을 저장했어요`); } else { const n = await Gd.load(); refreshCloset(); Gd.auto(); toast(n < 0 ? 'Drive에 저장된 옷장이 아직 없어요' : n ? `옷 ${n}벌을 불러왔어요` : 'Drive와 같아요. 새로 더할 옷이 없어요'); } } catch (er) { toast(er.message); }
    };
  }
  const refreshCloset = () => { if (U.tab === 'closet' && !dlg.open && !$('#main .pick')) closetDlg(); };
  function gdDlg() {
    if (Gd.on()) return open('Google Drive 연결 관리', `<p class="mut">내 Drive의 ‘WearCast 백업’ 폴더에 저장해요. 날짜별 사본은 14개까지 남아요.</p>
      <h3 style="margin-top:16px">다른 휴대폰에서 쓰기</h3><p class="mut">연결 주소를 복사해 새 휴대폰의 WearCast에 붙여넣으세요. 이 주소가 있으면 누구나 옷장을 볼 수 있으니 다른 사람에게 보내지 마세요.</p><div class="chips"><button class="chip" data-c>연결 주소 복사</button></div>
      <h3 style="margin-top:16px">연결 끊기</h3><p class="mut">이 기기의 옷장과 Drive에 저장된 파일은 그대로 남아요.</p><div class="chips"><button class="chip del" data-x>연결 끊기</button></div>`, b => {
      b.querySelector('[data-c]').onclick = () => copy(`${Gd.g.url}#${Gd.g.key}`, '연결 주소를 복사했어요'); b.querySelector('[data-x]').onclick = () => { if (confirm('Google Drive 자동 저장을 끌까요?')) { Gd.off(); dlg.close(); toast('연결을 끊었어요'); } };
    });
    const key = Gd.draft();
    open('Google Drive 연결', `<p class="mut">처음 한 번만 하면 돼요. <b>컴퓨터에서 하면 편해요.</b></p><ol class="steps">
      <li><button class="btn" data-s>스크립트 복사</button></li>
      <li><a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">Google Apps Script 새 프로젝트</a>를 열고, 있던 내용을 모두 지운 뒤 붙여넣고 저장하세요.</li>
      <li><b>배포 → 새 배포 → 웹 앱</b>을 고르고, 실행 계정은 <b>나</b>, 액세스 권한은 <b>모든 사용자</b>로 배포하세요. 권한을 물으면 내 계정으로 허용하세요.</li>
      <li>나온 <b>웹 앱 URL</b>을 아래에 붙여넣으세요.</li></ol>
      <label class="f">웹 앱 URL 또는 다른 기기의 연결 주소<input name="gu" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url"></label><p class="stat" data-gs role="status"></p><button class="btn wide" data-go style="margin-top:8px">연결하기</button>
      <details><summary>안전한가요?</summary><p class="mut">스크립트는 내 Google 계정 안에서만 돌아가고 ‘WearCast 백업’ 폴더의 파일만 다뤄요. 다만 Google의 권한 화면에는 Drive 전체 권한으로 표시돼요. ‘모든 사용자’로 배포해도 이 앱이 만든 열쇠가 없으면 읽거나 쓸 수 없어요.</p></details>`, b => {
      const q = s => b.querySelector(s), say = (m, bad) => { q('[data-gs]').textContent = m; q('[data-gs]').className = 'stat' + (bad ? ' bad' : ''); };
      q('[data-s]').onclick = () => copy(W.script(key), '스크립트를 복사했어요');
      q('[data-go]').onclick = async () => {
        const c = W.parse(q('[name=gu]').value); if (!c) return say('주소를 확인해 주세요. https://script.google.com/macros/s/ 로 시작하고 /exec 로 끝나야 해요.', true); if (!c.key) c.key = key;
        q('[data-go]').disabled = true; say('연결을 확인하는 중');
        try { await Gd.connect(c); say('Drive에 있던 옷장을 확인하는 중'); const n = await Gd.load(); Gd.g.dirty = true; if (closet.length) await Gd.save(); if (dlg.open) dlg.close(); closetDlg(); toast(n > 0 ? `연결했어요. Drive에서 옷 ${n}벌을 불러왔어요` : closet.length ? `연결했어요. 옷 ${closet.length}벌을 저장했어요` : '연결했어요'); }
        catch (er) { q('[data-go]').disabled = false; say(er.message, true); }
      };
    });
  }
  async function copy(t, ok) {
    try { await navigator.clipboard.writeText(t); return toast(ok); } catch (e) {}
    const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; (dlg.open ? dlg : document.body).appendChild(a); a.select(); const y = document.execCommand('copy'); a.remove(); toast(y ? ok : '복사하지 못했어요. 다시 눌러 주세요');
  }
  // 옷 입력 창을 닫고 열었던 화면으로 (코디에서 열었으면 코디로)
  const leave = () => { if (U.tab === 'closet') closetDlg(); else { D = null; dlg.close(); render(); } };
  async function exportCloset() {
    const name = `WearCast-옷장-${L.localNow(-new Date().getTimezoneOffset() * 60).slice(0, 10)}.json`, file = new File([JSON.stringify({ app: 'wearcast', v: 1, items: closet })], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) try { return await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const FLD = [['name', '이름 (선택)', '예: 회사용 니트'], ['size', '사이즈', '예: 100 (L)'], ['brand', 'Maker명', '예: 언더아머'], ['material', '소재', '예: 면 80%, 폴리에스터 20%'], ['code', '제품번호', '예: 1383382 426'], ['care', '세탁', '예: 드라이클리닝']];
  const TOP = ['brand', 'code', 'size']; // 위 상자에 모아 두는 칸 (구매 날짜 포함)
  function itemDlg(d) {
    D = d; const mine = D;
    open(D.isNew ? '옷 추가' : '옷 수정', `<div class="shot"><button class="btn" data-lab>라벨 찍기<br><small>여러 장 가능</small></button><button class="btn sec" data-gar>옷 사진 찍기<br><small>색상 찾기</small></button></div><input type="file" accept="image/*" multiple data-lf hidden><input type="file" accept="image/*" data-gf hidden>
      <p class="stat" data-st role="status"></p><div data-raw></div>
      <div class="find idbox"><div class="two">${TOP.map(k => FLD.find(x => x[0] === k)).map(([k, t, ph]) => `<label class="f">${t}<input name="${k}" placeholder="${ph}" autocomplete="off" ${k === 'brand' ? 'list="makers"' : k === 'code' ? 'autocapitalize="characters" enterkeyhint="search"' : ''}></label>`).join('')}<label class="f">구매 날짜<input type="date" name="bought" max="${today()}" autocomplete="off"></label></div><datalist id="makers">${K.MAKERS.map(x => `<option value="${esc(x)}">`).join('')}</datalist><div data-imgs></div><div data-ph></div></div><div data-find></div>
      <label class="f">종류<select name="kind">${K.SLOTS.map(sl => `<optgroup label="${sl}">${K.KIND.filter(k => k.slot === sl).map(k => `<option>${k.name}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <div class="f" style="margin-top:12px;font-size:14px;color:var(--mut)">색상 <b data-cn style="color:var(--ink)"></b><div class="cols">${Object.entries(K.COLORS).map(([n, h]) => `<button type="button" data-c="${n}" aria-label="${n}" title="${n}"><i style="background:${h}"></i></button>`).join('')}</div></div>
      ${FLD.filter(x => !TOP.includes(x[0])).map(([k, t, ph]) => `<label class="f">${t}<input name="${k}" placeholder="${ph}" autocomplete="off"></label>`).join('')}
      <label class="f">두께<select name="thick"><option value="-1">얇은 편</option><option value="0">보통</option><option value="1">두꺼운 편</option></select></label>
      <label class="f">메모<textarea name="note" placeholder="예: 살짝 큼, 검정 바지와 잘 어울림"></textarea></label>
      <button class="btn wide" data-save style="margin-top:16px">저장</button><button class="btn sec wide" data-back style="margin-top:8px">옷장으로</button>${D.isNew ? '' : '<button class="btn sec wide del" data-del style="margin-top:8px">이 옷 지우기</button>'}`, b => {
      const q = s => b.querySelector(s), live = () => D === mine && document.contains(q('[data-st]') || document.createElement('i'));
      // 라벨 사진 목록. 사진마다 { f 원본, turn, crop, pv 미리보기, th 작은 그림, texts 읽은 글자 }
      const MAXL = 6, labs = () => mine.labs || (mine.labs = []), cur = () => labs()[mine.li || 0] || null;
      const readTxt = () => labs().length > 1 ? `${labs().length}장 모두 읽기` : cur() && cur().crop ? '선택한 부분 읽기' : '전체 읽기';
      const openLab = async x => { x.pv = await window.WearOCR.toCanvas(x.f, 900, x.turn); const k = 120 / Math.max(x.pv.width, x.pv.height), c = document.createElement('canvas'); c.width = Math.max(1, x.pv.width * k); c.height = Math.max(1, x.pv.height * k); c.getContext('2d').drawImage(x.pv, 0, 0, c.width, c.height); x.th = c.toDataURL('image/jpeg', .7); };
      const cap = () => [mine.size ? '사이즈 ' + mine.size : '사이즈 없음', K.dateOf(mine.bought) && `${mine.bought.replace(/-/g, '.')} 구매`].filter(Boolean).join(' · ');
      const fill = () => {
        if (!live()) return;
        ['kind', 'thick', 'note', 'bought'].concat(FLD.map(x => x[0])).forEach(k => { q(`[name=${k}]`).value = mine[k] == null ? '' : mine[k]; });
        q('[data-cn]').textContent = mine.color; b.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === mine.color));
        q('[data-ph]').innerHTML = mine.photo || mine.img ? `<img src="${esc(mine.photo || mine.img)}" alt="제품 이미지" class="big"><small class="sz" data-sz>${esc(cap())}</small><div class="chips">${mine.photo ? `<button class="chip" data-cut ${mine.busy ? 'disabled' : ''}>${mine.cut && mine.orig ? '원래 사진으로' : '옷만 남기기'}</button>` : ''}<button class="chip" data-np ${mine.busy ? 'disabled' : ''}>사진 빼기</button></div><p class="stat" data-pm role="status">${esc(mine.pmsg || '')}</p>` : '';
        const np = q('[data-np]'); if (np) np.onclick = () => { mine.photo = mine.img = mine.pmsg = ''; mine.orig = null; mine.cut = false; fill(); };
        const cb = q('[data-cut]'); if (cb) cb.onclick = cutMine;
        const st = q('[data-st]'); st.textContent = mine.msg || ''; st.className = 'stat' + (mine.bad ? ' bad' : '');
        const box = q('[data-raw]');
        const L1 = cur(), many = labs().length;
        box.innerHTML = (L1 && !mine.busy ? `<div class="crop">${many > 1 ? `<div class="labs" role="group" aria-label="라벨 사진 ${many}장">${labs().map((x, i) => `<button type="button" data-li="${i}" aria-pressed="${x === L1}" aria-label="라벨 사진 ${i + 1}${x.texts ? ' 읽음' : ''}"><img src="${x.th}" alt=""><i>${x.texts ? '✓' : i + 1}</i></button>`).join('')}</div>` : ''}<p><b>${many > 1 ? `${mine.li + 1}번째 사진: ` : ''}라벨 글자 부분을 손가락으로 네모나게 그려 주세요.</b></p><canvas data-cv role="img" aria-label="찍은 라벨 사진"></canvas><div class="chips"><button class="btn" data-read>${readTxt()}</button><button class="chip" data-turn>사진 돌리기</button>${many < MAXL ? '<button class="chip" data-more>사진 더하기</button>' : ''}<button class="chip" data-lx>이 사진 빼기</button></div></div>` : '') + (mine.raw && !mine.busy ? `<details><summary>라벨에서 읽은 글자 보기</summary><pre>${esc(mine.raw)}</pre></details>` : '');
        if (q('[data-cv]')) {
          cropUi(q('[data-cv]'), q('[data-read]')); q('[data-read]').onclick = readLabel; const mo = q('[data-more]'); if (mo) mo.onclick = () => q('[data-lf]').click();
          q('[data-turn]').onclick = async () => { L1.turn = (L1.turn + 1) % 4; L1.crop = L1.texts = null; mine.busy = true; say('사진을 돌리는 중'); fill(); try { await openLab(L1); say(''); } catch (e) { say('사진을 돌리지 못했어요.', true); } mine.busy = false; fill(); };
          q('[data-lx]').onclick = () => { mine.labs = labs().filter(x => x !== L1); mine.li = Math.max(0, Math.min(mine.li, mine.labs.length - 1)); if (!mine.labs.length) mine.raw = ''; say(''); fill(); };
          b.querySelectorAll('[data-li]').forEach(x => { x.onclick = () => { mine.li = +x.dataset.li; fill(); }; });
        }
        findBox(); imgBox();
        b.querySelectorAll('[data-lab],[data-gar],[data-save]').forEach(x => { x.disabled = !!mine.busy; });
      };
      // 대표이미지: 번호로 공식 이미지가 있는지 확인하고, 없으면 못 찾았다고 알림
      const f0 = () => mine.find || (mine.find = { st: '', list: [], n: 0 });
      function imgBox() {
        const box = live() && q('[data-imgs]'), F = f0(); if (!box) return;
        const sel = mine.photo || mine.img, plan = K.imagePlans(mine).length;
        box.innerHTML = `<div>${F.st ? `<p class="${F.bad ? 'bad' : ''}" role="status">${esc(F.st)}</p>` : ''}${F.list.length > 1 || (F.list.length && !F.pick) ? `<div class="thumbs">${F.list.map((x, i) => `<button type="button" data-im="${i}" aria-pressed="${x.u === F.pick}" aria-label="${esc(x.brand)} 색상 ${esc(x.c)}"><img src="${esc(x.u)}" alt=""></button>`).join('')}</div>` : ''}${!F.busy && !mine.busy ? `<div class="chips"><button type="button" class="${sel ? 'chip' : 'btn'}" data-fi>${F.st ? '다시 찾기' : '대표이미지 찾기'}</button>${F.more ? '<button type="button" class="chip" data-mo>다른 색 더 찾기</button>' : ''}</div>` : ''}</div>`;
        box.querySelectorAll('[data-im]').forEach(x => { x.onclick = () => { if (!mine.busy) pickImg(F.list[x.dataset.im]); }; }); const fi = box.querySelector('[data-fi]'); if (fi) fi.onclick = findImg; const mo = box.querySelector('[data-mo]'); if (mo) mo.onclick = moreImg;
      }
      const probe = u => new Promise(ok => { const i = new Image(), t = setTimeout(() => { i.src = ''; ok('late'); }, 12000); i.onload = () => { clearTimeout(t); ok(i.naturalWidth > 20 ? 'ok' : 'no'); }; i.onerror = () => { clearTimeout(t); ok('no'); }; i.src = u; });
      // plan의 색들을 확인해 F.list에 모음. 모델 사진이면 같은 색의 옷만 나온 사진이 있는지도 봄
      async function scan(p, tries, F, my, set) {
        let late = 0;
        for (let i = 0; i < tries.length; i += 16) {
          set(`${p.brand} 공식 이미지를 찾는 중${tries.length > 16 ? ` ${Math.round(i / tries.length * 100)}%` : ''}`);
          await Promise.all(tries.slice(i, i + 16).map(async t => {
            for (const u of t.u) { const r = await probe(u); if (r === 'late') late++; if (r !== 'ok') continue;
              let v = u; if (K.onModel(u)) for (const f of t.flat || []) if (await probe(f) === 'ok') { v = f; break; }
              if (my === F.n) F.list.push({ u: v, c: t.c, brand: p.brand }); return; }
          }));
          if (my !== F.n) return late; imgBox();
        }
        return late;
      }
      const label = F => `${F.list[0].brand} 제품을 찾았어요. 내 옷과 같은 색을 눌러 주세요 (${F.list.length}가지).`;
      async function findImg() {
        const F = f0(), my = ++F.n, set = (st, bad) => { F.st = st; F.bad = !!bad; imgBox(); }; F.list = []; F.pick = ''; F.more = null;
        if (!mine.code) { F.busy = false; return set('제품번호가 없어 대표이미지를 찾지 못했어요. 라벨에서 번호를 찾아 ‘제품번호’ 칸에 넣어 주세요.', true); }
        const plans = K.imagePlans(mine), b = String(mine.brand || '').trim();
        if (!plans.length) { F.busy = false; return set(b && !K.AUTO.includes(K.brandOf(b) || b) ? `찾지 못했어요. ${b}은(는) 번호만으로 자동 확인이 안 되는 메이커예요. 아래 검색에서 찾은 사진을 휴대폰에 저장한 뒤 ‘옷 사진 찍기’로 넣어 주세요.` : `찾지 못했어요. 번호 ${mine.code}의 모양이 맞지 않아요. 라벨과 같은지 확인해 주세요.`, true); }
        F.busy = true; let late = 0, hit = null;
        for (const p of plans) { late += await scan(p, p.tries, F, my, set); if (my !== F.n) return; if (F.list.length) { hit = p; break; } } // 먼저 맞은 메이커로 판단
        if (!F.list.length) {
          // 못 찾은 것이 번호 때문인지, 서버가 막거나 인터넷이 끊긴 것인지 구분
          const up = navigator.onLine ? await Promise.all(plans.map(p => probe(p.ok + '&cb=' + Date.now()))) : []; if (my !== F.n) return; F.busy = false;
          if (!navigator.onLine || (late > 5 && !up.includes('ok'))) return set('인터넷 연결이 불안정해 확인하지 못했어요. 잠시 후 다시 찾아 주세요.', true);
          const shut = plans.filter((p, i) => up[i] !== 'ok').map(p => p.brand);
          if (shut.length) return set(`${shut.join(', ')} 이미지 서버가 지금 응답하지 않아 확인하지 못했어요. 번호가 틀린 것은 아닐 수 있으니 잠시 후 다시 찾아 주세요.`, true);
          F.more = plans.find(p => p.more.length) || null;
          return set(`찾지 못했어요. ${plans.map(p => p.brand).join(', ')} 공식 이미지에 ${mine.code} 번호가 없어요. 번호를 잘못 읽었거나 오래된 제품일 수 있어요.${F.more ? ' 드문 색이면 ‘다른 색 더 찾기’를 눌러 보세요.' : ''}`, true);
        }
        F.busy = false; F.more = hit.more.length ? hit : null; F.list.sort((x, y) => x.c.localeCompare(y.c));
        const nb = F.list[0].brand; if (!mine.brand) { mine.brand = nb; mine.auto = Object.assign(mine.auto || {}, { brand: true }); if (live()) q('[name=brand]').value = nb; findBox(); }
        if (F.list.length === 1 && !F.more) return pickImg(F.list[0]);
        set(label(F));
      }
      async function moreImg() {
        const F = f0(), p = F.more, my = ++F.n, had = F.list.length, set = (st, bad) => { F.st = st; F.bad = !!bad; imgBox(); }; if (!p) return; F.more = null; F.busy = true;
        await scan(p, p.more, F, my, set); if (my !== F.n) return; F.busy = false; F.list.sort((x, y) => x.c.localeCompare(y.c));
        set(F.list.length ? (F.list.length > had ? '' : '다른 색은 더 없어요. ') + label(F) : `찾지 못했어요. ${p.brand} 공식 이미지에 ${mine.code} 번호가 없어요.`, !F.list.length);
      }
      const canvasOf = (i, max) => { const w0 = i.naturalWidth || i.width, h0 = i.naturalHeight || i.height, k = Math.min(1, max / Math.max(w0, h0)), c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k); c.getContext('2d', { willReadFrequently: true }).drawImage(i, 0, 0, c.width, c.height); return c; };
      // 흰 바탕에 여백을 조금 두고 옮겨 작은 사진으로 저장
      const card = c => { const k = 296 / Math.max(c.width, c.height), o = document.createElement('canvas'); o.width = Math.round(c.width * k) + 24; o.height = Math.round(c.height * k) + 24; const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high'; g.drawImage(c, 12, 12, o.width - 24, o.height - 24); return o.toDataURL('image/jpeg', .8); };
      const white = h => { const v = [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16)), lo = Math.min(...v), d = Math.max(...v) - lo; return (d < 14 && lo >= 205) || (d < 22 && lo >= 228) ? K.COLORS.화이트 : h; }; // 그림자 진 흰옷
      const paint = h => { if (h && !mine.colorSet) { mine.hex = white(h); mine.color = K.colorName(mine.hex); } };
      const slotNow = () => mine.kindSet || !mine.isNew || (mine.kind && mine.kind !== '맨투맨·후드') ? K.kindOf(mine.kind).slot : '';
      const cutOut = async (c, say2) => { const r = await window.WearSeg.cut(c, slotNow(), say2); if (r) paint(K.dominant(r.getContext('2d').getImageData(0, 0, r.width, r.height).data)); return r; };
      const why = e => e && e.message === 'seg_load' ? '옷 추출 도구를 내려받지 못해' : '옷을 구분하지 못해';
      async function pickImg(x) {
        const F = f0(), my = ++F.n; F.busy = false; F.pick = x.u; mine.img = x.u; mine.photo = ''; mine.orig = null; mine.cut = false; let note = '';
        const model = K.onModel(x.u); mine.busy = true; F.st = '대표이미지를 저장하는 중'; F.bad = false; fill();
        try { // 허용된 곳은 작은 사본을 저장해 인터넷 없이도 보이게 함
          const i = await new Promise((ok, no) => { const m = new Image(), t = setTimeout(no, 15000); m.crossOrigin = 'anonymous'; m.onload = () => { clearTimeout(t); ok(m); }; m.onerror = no; m.src = (model ? x.u.replace('wid=400', 'wid=800') : x.u) + '&cb=1'; });
          const c = canvasOf(i, 900), g = c.getContext('2d', { willReadFrequently: true });
          const part = y => { const d = g.getImageData(Math.round(c.width * .35), Math.round(c.height * y), Math.round(c.width * .3), Math.round(c.height * (y < .3 ? .14 : .3))).data, o = []; for (let j = 0; j < d.length; j += 4) if (Math.min(d[j], d[j + 1], d[j + 2]) < 250) o.push(d[j], d[j + 1], d[j + 2], 255); return { o, full: o.length / d.length }; };
          const mid = part(.35), low = K.kindOf(mine.kind).slot === '하의' || mid.full < .5, use = low ? part(.2) : mid; // 하의는 가운데가 다리 사이 배경이라 허리 쪽에서 색을 찾음
          paint(use.full > (low ? .6 : .3) ? K.dominant(use.o) : K.COLORS.화이트); mine.photo = card(c);
          if (model) try { const r = await cutOut(c, m => { if (my === F.n) { F.st = m; imgBox(); } }); if (r && my === F.n) { mine.orig = c; mine.photo = card(r); mine.cut = true; note = ' 모델은 빼고 옷만 남겼어요.'; } else note = ' 옷을 구분하지 못해 모델 사진을 그대로 넣었어요.'; } catch (e) { note = ` ${why(e)} 모델 사진을 그대로 넣었어요.`; }
        } catch (e) { if (/uniqlo/.test(x.u) && !mine.colorSet) { mine.color = K.uqColor(x.c); mine.hex = K.COLORS[mine.color]; } if (model) note = ` ${x.brand}은(는) 사진을 고칠 수 없게 막아 두어 모델 사진을 그대로 넣었어요.`; }
        if (my !== F.n) { mine.busy = false; mine.photo = mine.img = ''; return fill(); }
        mine.busy = false; F.st = `${x.brand} 대표이미지를 넣었어요.${note} 같은 옷인지 확인해 주세요. 색상: ${mine.color}`; F.bad = false; fill();
        const big = live() && q('.big'); if (big) big.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      // 직접 넣은 사진에서 사람·배경을 빼고 옷만 남기기 / 되돌리기
      async function cutMine() {
        if (mine.cut) { mine.photo = card(mine.orig); mine.cut = false; mine.pmsg = '원래 사진으로 되돌렸어요.'; return fill(); }
        mine.busy = true; mine.pmsg = '사진을 준비하는 중'; fill(); const tell = m => { mine.pmsg = m; const e = live() && q('[data-pm]'); if (e) e.textContent = m; };
        try { if (!mine.orig) { const i = new Image(); i.src = mine.photo; await i.decode(); mine.orig = canvasOf(i, 900); }
          const r = await cutOut(mine.orig, tell); if (r) { mine.photo = card(r); mine.cut = true; tell(`옷만 남겼어요. 색상: ${mine.color}`); } else tell('사진에서 옷을 찾지 못해 원래 사진을 그대로 두었어요. 종류가 맞는지 확인해 주세요.');
        } catch (e) { tell(`${why(e)} 원래 사진을 그대로 두었어요.`); }
        mine.busy = false; fill();
      }
      // 품번으로 제품 찾기: 새 창에서 제품을 확인하고 이름을 붙여넣으면 종류까지 채움
      const findBox = () => {
        const box = q('[data-find]'), l = K.searchLinks(mine), key = l.map(x => x.url).join(); if (!box || box.dataset.key === key) return; box.dataset.key = key;
        box.innerHTML = l.length ? `<div class="find"><b>제품 이름 찾기 <span class="mut">번호 ${esc(mine.code)}</span></b><div class="chips">${l.map(x => `<a class="${x.id === 'uniqlo' ? 'btn' : 'chip'}" href="${esc(x.url)}" target="_blank" rel="noopener" data-lk="${x.id}">${x.label}</a>`).join('')}</div><p class="mut">열린 화면에서 같은 옷인지 확인하고, 제품 이름을 복사해 아래 ‘이름’에 붙여넣으세요. 종류는 이름을 보고 골라 드려요.</p></div>` : '';
        const u = box.querySelector('[data-lk=uniqlo]'); if (u) u.onclick = () => { if (!mine.brand) { mine.brand = '유니클로'; mine.auto = Object.assign(mine.auto || {}, { brand: true }); q('[name=brand]').value = mine.brand; } };
      };
      const say = (m, bad) => { mine.msg = m; mine.bad = bad; const st = live() && q('[data-st]'); if (st) { st.textContent = m; st.className = 'stat' + (bad ? ' bad' : ''); } };
      async function addLabs(files) {
        const room = MAXL - labs().length, take = files.slice(0, room), over = files.length - take.length; let bad = 0; mine.busy = true;
        for (const [i, f] of take.entries()) { say(`사진을 여는 중${take.length > 1 ? ` (${i + 1}/${take.length})` : ''}`); if (!i) fill(); const x = { f, turn: 0, crop: null, texts: null }; try { await openLab(x); labs().push(x); mine.li = labs().length - 1; } catch (e) { bad++; } }
        if (take.length > 1 && labs().length) mine.li = Math.max(0, labs().length - take.length + bad); mine.busy = false;
        const n = [bad && `사진 ${bad}장은 열 수 없어요. 다른 사진을 골라 주세요.`, over > 0 && `라벨 사진은 ${MAXL}장까지 넣을 수 있어 ${over}장은 뺐어요.`].filter(Boolean); say(n.join(' '), !!n.length); fill();
      }
      function cropUi(cv, btn) {
        const me = cur(), pv = me.pv, x = cv.getContext('2d'); cv.width = pv.width; cv.height = pv.height; let s = null;
        const draw = () => { x.drawImage(pv, 0, 0); const k = me.crop; if (!k) return; const X = k.x * cv.width, Y = k.y * cv.height, W = k.w * cv.width, H = k.h * cv.height; x.fillStyle = 'rgba(8,18,24,.55)'; x.beginPath(); x.rect(0, 0, cv.width, cv.height); x.rect(X, Y, W, H); x.fill('evenodd'); x.strokeStyle = '#ffd23f'; x.lineWidth = 5; x.strokeRect(X, Y, W, H); };
        const at = e => { const r = cv.getBoundingClientRect(), c = v => Math.max(0, Math.min(1, v)); return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]; };
        cv.onpointerdown = e => { s = at(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); };
        cv.onpointermove = e => { if (!s) return; const p = at(e); me.texts = null; me.crop = { x: Math.min(s[0], p[0]), y: Math.min(s[1], p[1]), w: Math.abs(p[0] - s[0]), h: Math.abs(p[1] - s[1]) }; draw(); };
        cv.onpointerup = cv.onpointercancel = () => { s = null; if (me.crop && (me.crop.w < .05 || me.crop.h < .03)) me.crop = null; draw(); btn.textContent = readTxt(); };
        draw();
      }
      async function readLabel() {
        mine.busy = true; mine.raw = ''; say('사진을 준비하는 중'); fill();
        try {
          const count = v => ['size', 'material', 'code', 'brand', 'care', 'color', 'madeIn'].filter(k => v[k]).length;
          const all = labs(), n = all.length, bad = [];
          for (const [i, x] of all.entries()) { // 이미 읽은 사진은 다시 읽지 않음
            if (x.texts) continue; const at = n > 1 ? `${i + 1}/${n}번째 사진: ` : '';
            const enough = t => { const y = K.parseAll(t); return !!(y.size && y.material && (y.code || y.color)); };
            const r = await window.WearOCR.read(x.f, { turn: x.turn, crop: x.crop, progress: m => say(at + m), score: t => count(K.parseLabel(t)), enough });
            if (r.turned) { x.turn = r.turn; x.crop = null; await openLab(x); } x.texts = r.texts; if (!count(K.parseAll(r.texts))) bad.push(i + 1);
          }
          const v = K.mergeLabels(all.map(x => x.texts)), got = [], txt = a => a.map(t => t.replace(/\n\s*\n/g, '\n').trim()).filter(Boolean).join('\n\n[다시 읽은 결과]\n');
          mine.raw = all.map((x, i) => (n > 1 ? `[${i + 1}번째 사진]\n` : '') + txt(x.texts)).join('\n\n').trim();
          // 직접 입력한 값은 지키고, 이전에 라벨에서 읽은 값만 새 값으로 바꿈
          mine.auto = mine.auto || {};
          const set = (k, x, ko) => { if (!x) return; if (!mine[k] || mine.auto[k]) { mine[k] = x; mine.auto[k] = true; got.push(ko); } };
          set('size', v.size, '사이즈'); set('material', v.material, '소재'); set('brand', v.brand, 'Maker명'); set('code', v.code, '제품번호'); set('care', v.care, '세탁');
          if (v.color && !mine.colorSet) { mine.color = v.color; mine.hex = K.COLORS[v.color]; got.push('색상'); }
          if (v.kind && !mine.kindSet && mine.isNew) { mine.kind = v.kind; got.push('종류'); }
          setTimeout(findImg, 50);
          mine.busy = false; const no = [!mine.size && '사이즈', !v.color && !mine.colorSet && '색상'].filter(Boolean);
          say(got.length ? `라벨${n > 1 ? ` ${n}장` : ''}에서 채웠어요: ${got.join(', ')}.${n > 1 && bad.length ? ` ${bad.join(', ')}번째 사진에서는 알아본 내용이 없어요.` : ''} 잘못 읽을 수 있으니 꼭 확인해 주세요.${no.length ? ` 찾지 못한 항목: ${no.join(', ')}` : ''}${v.brand || mine.brand ? '' : ' 메이커 이름은 라벨에서 찾지 못했어요.'}` : '글자를 알아보지 못했어요. 라벨 글자 부분만 네모로 그려 다시 읽거나, 라벨을 펴서 가까이 다시 찍어 주세요.', !got.length);
        } catch (e) { mine.busy = false; say(e && e.message === 'ocr_load' ? '글자 인식 도구를 내려받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.' : `읽는 중 오류가 났어요. 다시 눌러 보고, 계속되면 이 화면을 캡처해 주세요. (오류: ${String(e && e.message || e).slice(0, 120)})`, true); }
        fill();
      }
      q('[data-lab]').onclick = () => q('[data-lf]').click(); q('[data-gar]').onclick = () => q('[data-gf]').click();
      q('[data-lf]').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addLabs(f); };
      q('[data-gf]').onchange = async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        try { const big = await window.WearOCR.toCanvas(f, 900, 0), c = canvasOf(big, 320), w = Math.round(c.width * .4), h = Math.round(c.height * .4), px = c.getContext('2d').getImageData(Math.round(c.width * .3), Math.round(c.height * .3), w, h).data;
          mine.hex = K.dominant(px) || mine.hex; mine.color = K.colorName(mine.hex); mine.colorSet = true; mine.photo = c.toDataURL('image/jpeg', .7); mine.img = ''; mine.orig = big; mine.cut = false; mine.pmsg = ''; say(`사진 가운데 색: ${mine.color}. 다르면 아래에서 골라 주세요.`); }
        catch (er) { say('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.', true); } fill();
      };
      b.querySelectorAll('[name]').forEach(x => { x.oninput = () => { mine[x.name] = x.value; if (mine.auto) mine.auto[x.name] = false; if (x.name === 'kind') mine.kindSet = true;
        if ((x.name === 'size' || x.name === 'bought') && q('[data-sz]')) q('[data-sz]').textContent = cap();
        if (x.name === 'code' || x.name === 'brand') { mine.asked = false; findBox(); const F = f0(); F.n++; F.busy = false; F.st = ''; F.list = []; imgBox(); }
        if (x.name === 'name' && !mine.kindSet && mine.isNew) { const g = K.guessKind(x.value); if (g && g !== mine.kind) { mine.kind = g; q('[name=kind]').value = g; say(`이름을 보고 종류를 골랐어요: ${g}. 다르면 바꿔 주세요.`); } } }; });
      b.querySelectorAll('[data-c]').forEach(x => { x.onclick = () => { mine.color = x.dataset.c; mine.hex = K.COLORS[mine.color]; mine.colorSet = true; fill(); }; });
      q('[name=code]').onkeydown = e => { if (e.key === 'Enter' && !mine.busy && !f0().busy) { e.preventDefault(); e.target.blur(); if (!f0().busy && !f0().st) findImg(); } };
      // 번호나 메이커를 직접 넣고 칸을 벗어나면 제품 이미지를 바로 찾음
      ['code', 'brand'].forEach(k => { q(`[name=${k}]`).onchange = () => setTimeout(() => { const F = f0(); if (live() && !mine.busy && !F.busy && !F.st && K.imagePlans(mine).length) findImg(); }, 250); });
      q('[data-back]').onclick = leave; if (U.tab !== 'closet') q('[data-back]').textContent = '코디로';
      q('[data-save]').onclick = () => {
        const by = q('[name=bought]'); if (by.validity.badInput || (mine.bought && (!K.dateOf(mine.bought) || mine.bought > today()))) { by.scrollIntoView({ block: 'center' }); return toast('구매 날짜를 확인해 주세요. 오늘보다 뒤이거나 없는 날짜예요'); }
        // 대표이미지를 아직 안 고른 채 저장하면 한 번만 알려 줌 (다시 누르면 이미지 없이 저장)
        const F = f0(); if (!mine.photo && !mine.img && !mine.asked && !F.bad && K.imagePlans(mine).length) {
          mine.asked = true; if (!F.st) findImg(); q('[data-imgs]').scrollIntoView({ block: 'start' });
          return toast(F.list.length && !F.busy ? '내 옷과 같은 색 사진을 골라 주세요. 그냥 저장하려면 저장을 다시 누르세요' : '대표이미지를 찾는 중이에요. 그냥 저장하려면 저장을 다시 누르세요');
        }
        const it = K.clean(Object.assign({}, mine, { at: Date.now() })); if (saveCloset(closet.filter(i => i.id !== it.id).concat(it))) { U.look = 0; U.own = true; if (U.cat && K.catOf(it.kind) !== U.cat) U.cat = ''; leave(); toast('옷장에 저장했어요'); } };
      const dl = q('[data-del]'); if (dl) dl.onclick = () => { if (confirm('이 옷을 옷장에서 지울까요?') && saveCloset(closet.filter(i => i.id !== mine.id))) { U.look = 0; leave(); toast('지웠어요'); } };
      fill();
    });
  }
  dlg.addEventListener('cancel', e => { if (D && !locked) { e.preventDefault(); leave(); } });
  dlg.addEventListener('close', () => { if (!locked) D = null; });

  // ---------- PIN 잠금 (이 기기에서만, 서버 없음) ----------
  const Lock = (() => {
    const PK = 'wearcast-test.pin', IT = 150000, el = $('#lock'), enc = u => btoa(String.fromCharCode(...u)), dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const get = () => { try { return JSON.parse(localStorage.getItem(PK) || 'null'); } catch (e) { return null; } };
    const put = o => { try { localStorage.setItem(PK, JSON.stringify(o)); return true; } catch (e) { return false; } };
    const usable = !!(window.crypto && crypto.subtle), on = () => { const o = get(); return !!(o && o.on && o.hash); };
    let mode = '', buf = '', first = '', busy = false, title = '', cancel = false, next = null, away = 0, started = false;
    async function hash(pin, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']); return enc(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: IT }, k, 256))); }
    const max = () => mode === 'check' ? (get() || {}).len || 6 : 6;
    function draw(sub, bad) {
      el.innerHTML = `<div class="lk"><h1>WearCast</h1><h2>${title}</h2><p class="sub ${bad ? 'bad' : ''}" aria-live="polite">${sub}</p><div class="dots" aria-label="${buf.length}자리 입력됨">${Array.from({ length: max() }, (_, i) => `<i class="${i < buf.length ? 'on' : ''}"></i>`).join('')}</div>
        <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button class="fn" data-k="ok">확인</button><button data-k="0">0</button><button class="fn" data-k="del">지우기</button></div>
        ${cancel ? `<button class="lnk" data-k="cancel">${get() ? '취소' : 'PIN 없이 쓰기'}</button>` : ''}${mode === 'check' && !cancel ? '<button class="lnk" data-k="forgot">PIN을 잊었어요</button>' : ''}<small>${VER}</small></div>`;
    }
    function screen(m, t, sub, c) { mode = m; title = t; cancel = !!c; buf = ''; locked = true; document.body.classList.add('locked'); if (dlg.open) dlg.close(); $('#main').innerHTML = ''; el.hidden = false; draw(sub); }
    function enter() { mode = ''; buf = ''; locked = false; document.body.classList.remove('locked'); el.hidden = true; el.innerHTML = ''; const d = D; if (!started) { started = true; here(); } else if (!U.busy && Date.now() - U.at > 18e5) refresh(); else render(); if (d) itemDlg(d); }
    const askNew = c => screen('new', '새 PIN 설정', '4~6자리 숫자를 누르고 ‘확인’을 누르세요.', c);
    function lock() { if (on()) { next = enter; screen('check', 'PIN 입력', 'PIN을 입력하세요.'); } }
    async function submit() {
      if (mode === 'new') { if (buf.length < 4) return draw('4~6자리 숫자를 입력하세요.', true); first = buf; return screen('again', '한 번 더 입력', '같은 PIN을 다시 누르고 ‘확인’을 누르세요.', cancel); }
      if (mode === 'again') {
        if (buf !== first) { const c = cancel; screen('new', '새 PIN 설정', ''); cancel = c; return draw('PIN이 서로 달라요. 처음부터 다시 입력하세요.', true); }
        const salt = crypto.getRandomValues(new Uint8Array(16)), saved = put({ on: true, salt: enc(salt), hash: await hash(buf, salt), len: buf.length, fails: 0, until: 0 }); first = '';
        enter(); return toast(saved ? 'PIN을 설정했어요' : '저장 공간 문제로 PIN을 저장하지 못했어요');
      }
      const o = get(), left = Math.ceil((o.until - Date.now()) / 1000);
      if (left > 0) { buf = ''; return draw(`${left}초 후 다시 시도하세요.`, true); }
      if (buf.length < 4) return;
      if (await hash(buf, dec(o.salt)) === o.hash) { o.fails = 0; o.until = 0; put(o); buf = ''; return next(); }
      o.fails++; buf = ''; if (o.fails >= 5) { o.fails = 0; o.until = Date.now() + 30000; put(o); return draw('5번 틀렸어요. 30초 후 다시 시도하세요.', true); }
      put(o); draw(`PIN이 틀렸어요 (${o.fails}/5).`, true);
    }
    async function press(k) {
      if (busy || !mode) return;
      if (k === 'cancel') { if (!get()) put({ on: false }); return enter(); }
      if (k === 'forgot') { if (confirm('PIN은 찾을 수 없어요. 초기화하면 WearCast의 PIN, 설정, 내 옷장, Google Drive와 실사 연결이 모두 지워져요. Drive에 저장된 파일은 남아요. 다른 앱의 기록은 그대로예요. 초기화할까요?')) { localStorage.removeItem(PK); localStorage.removeItem(KEY); localStorage.removeItem(CK); localStorage.removeItem(CK + '.damaged'); localStorage.removeItem(DK); localStorage.removeItem(AK); V.wipe().then(() => location.reload()); } return; }
      if (k === 'del') { buf = buf.slice(0, -1); return draw(el.querySelector('.sub').textContent); }
      if (k !== 'ok') { if (buf.length >= max()) return; buf += k; draw(mode === 'check' ? 'PIN을 입력하세요.' : el.querySelector('.sub').textContent); if (!(mode === 'check' && buf.length === max())) return; }
      busy = true; try { await submit(); } finally { busy = false; }
    }
    el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
    document.addEventListener('keydown', e => { if (!mode || e.ctrlKey || e.metaKey || e.altKey) return; const k = /^[0-9]$/.test(e.key) ? e.key : { Backspace: 'del', Enter: e.target.closest && e.target.closest('[data-k]') && !/^\d$/.test(e.target.dataset.k) ? null : 'ok' }[e.key]; if (k) { e.preventDefault(); press(k); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) away = Date.now(); else if (!mode && away && Date.now() - away > 60000) lock(); });
    return {
      on, lock, setup: () => askNew(true),
      change: () => { next = () => askNew(true); screen('check', '현재 PIN 입력', 'PIN을 바꾸려면 현재 PIN을 입력하세요.', true); },
      off: () => { next = () => { put({ on: false }); enter(); toast('잠금을 껐어요'); }; screen('check', '현재 PIN 입력', '잠금을 끄려면 현재 PIN을 입력하세요.', true); },
      start: () => { if (!usable) enter(); else if (on()) lock(); else if (!get()) askNew(true); else enter(); }
    };
  })();
  const refresh = () => { if (U.mode === 'here' || !U.place) here(); else load(U.place, U.mode === 'trip' ? 16 : 8); };
  document.addEventListener('visibilitychange', () => { // 30분 이상 지나 돌아오면 위치와 날씨를 다시 확인
    if (document.hidden || locked || U.busy || dlg.open || Date.now() - U.at < 18e5) return;
    refresh();
  });
  Lock.start();
  if (false) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));
})();
