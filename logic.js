/* WearCast 계산 로직 (브라우저 + node 테스트 공용, 화면·통신 없음) */
(function (root) {
  'use strict';
  const num = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
  const r0 = v => { const n = Math.round(v); return n === 0 ? 0 : n; };

  // ---------- 날씨 데이터 ----------
  const isSnowCode = c => (c >= 71 && c <= 77) || c === 85 || c === 86;
  const isRainCode = c => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
  function kindOf(code) {
    if (code == null) return 'cloud';
    if (isSnowCode(code)) return 'snow';
    if (code >= 95) return 'storm';
    if (isRainCode(code)) return 'rain';
    if (code === 45 || code === 48) return 'fog';
    if (code <= 1) return 'clear';
    if (code === 2) return 'partly';
    return 'cloud';
  }
  const KIND_KO = { clear: '맑음', partly: '구름 조금', cloud: '흐림', fog: '안개', rain: '비', snow: '눈', storm: '천둥번개' };

  /** Open-Meteo 응답 → 시간별 배열. 기온이 없는 시간은 버림 */
  function parseForecast(j) {
    const h = j && j.hourly;
    if (!h || !Array.isArray(h.time) || !h.time.length) throw new Error('bad_forecast');
    const g = (k, i) => num(h[k] && h[k][i]);
    const hours = h.time.map((t, i) => ({
      t, date: t.slice(0, 10), h: Number(t.slice(11, 13)), temp: g('temperature_2m', i),
      feel: g('apparent_temperature', i), pop: g('precipitation_probability', i), mm: g('precipitation', i) || 0,
      snow: g('snowfall', i) || 0, code: g('weather_code', i), wind: g('wind_speed_10m', i) || 0, uv: g('uv_index', i) || 0
    })).filter(x => x.temp !== null).map(x => { if (x.feel === null) x.feel = x.temp; return x; });
    if (!hours.length) throw new Error('bad_forecast');
    return { hours, offset: num(j.utc_offset_seconds) || 0 };
  }
  /** 그 지역의 현재 시각 'YYYY-MM-DDTHH:MM' */
  const localNow = (offset, ms) => new Date((ms == null ? Date.now() : ms) + offset * 1000).toISOString().slice(0, 16);
  function addDays(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  /** 하루 요약. 활동 시간(7~22시) 기준, 오늘은 지금 이후만. 남은 시간이 없으면 하루 전체 */
  function summarize(hours, date, now) {
    const all = hours.filter(x => x.date === date);
    if (!all.length) return null;
    let use = all.filter(x => x.h >= 7 && x.h <= 22);
    if (now && now.slice(0, 10) === date) use = use.filter(x => x.h >= Number(now.slice(11, 13)));
    if (!use.length) use = all;
    const mx = k => Math.max.apply(null, use.map(x => x[k] || 0)), sum = k => use.reduce((s, x) => s + x[k], 0);
    const snow = sum('snow'), mm = sum('mm'), pops = use.map(x => x.pop).filter(v => v !== null);
    const cnt = {}; use.forEach(x => { const k = kindOf(x.code); cnt[k] = (cnt[k] || 0) + 1; });
    let kind = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    if (cnt.storm) kind = 'storm'; else if (snow >= 0.5 || cnt.snow >= 2) kind = 'snow'; else if (mm >= 1 && (cnt.rain || 0) >= 2) kind = 'rain';
    return {
      date, kind, tMin: Math.min.apply(null, use.map(x => x.temp)), tMax: Math.max.apply(null, use.map(x => x.temp)),
      fMin: Math.min.apply(null, use.map(x => x.feel)), fMax: Math.max.apply(null, use.map(x => x.feel)),
      pop: pops.length ? Math.max.apply(null, pops) : null, mm: Math.round(mm * 10) / 10, snow: Math.round(snow * 10) / 10,
      wind: mx('wind'), uv: mx('uv')
    };
  }

  // ---------- 날씨 변화 알림 ----------
  const EV = {
    snow: { test: x => x.snow > 0 || (isSnowCode(x.code) && x.mm > 0), gap: 3, min: 1 },
    rain: { test: x => !(x.snow > 0) && x.mm >= 0.2 && !isSnowCode(x.code), gap: 3, min: 1 },
    heat: { test: x => x.feel >= 33, gap: 18, min: 2 },
    cold: { test: x => x.feel <= -10, gap: 18, min: 3 },
    wind: { test: x => x.wind >= 10, gap: 4, min: 2 }
  };
  /** 조건이 이어지는 구간. gap 시간 이내로 끊긴 것은 하나로 봄. end = 마지막 해당 시각의 다음 시각(null = 예보 끝까지) */
  function runs(hours, def) {
    const out = []; let cur = null;
    hours.forEach((x, i) => {
      if (!def.test(x)) return;
      if (cur && i - cur.b <= def.gap) { cur.b = i; cur.n++; }
      else { cur = { a: i, b: i, n: 1 }; out.push(cur); }
    });
    return out.filter(r => r.n >= def.min).map(r => {
      const part = hours.slice(r.a, r.b + 1), nx = hours[r.b + 1];
      return { start: hours[r.a].t, end: nx && hours.length - 1 - r.b > def.gap ? nx.t : null, n: r.n,
        snow: part.reduce((s, x) => s + x.snow, 0), mm: part.reduce((s, x) => s + x.mm, 0),
        fMin: Math.min.apply(null, part.map(x => x.feel)), fMax: Math.max.apply(null, part.map(x => x.feel)), wind: Math.max.apply(null, part.map(x => x.wind)) };
    });
  }
  function whenKo(t, now) {
    const d = dayDiff(now.slice(0, 10), t.slice(0, 10)), h = Number(t.slice(11, 13));
    const day = d === 0 ? '오늘' : d === 1 ? '내일' : d === 2 ? '모레' : `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))}(${'일월화수목금토'[new Date(t.slice(0, 10) + 'T00:00:00Z').getUTCDay()]})`;
    return `${day} ${h === 0 ? '0' : (h < 6 ? '새벽 ' : h < 12 ? '오전 ' : h < 18 ? '오후 ' : h < 21 ? '저녁 ' : '밤 ') + (h % 12 || 12)}시쯤`;
  }
  const EV_TXT = {
    snow: { on: '눈이 오고 있어요', st: '눈이 시작돼요', en: '그쳐요', tip: '미끄럼 방지 부츠와 방수 겉옷, 장갑을 준비하세요.', after: '그친 뒤에도 길이 얼 수 있으니 미끄럽지 않은 신발을 신으세요.' },
    rain: { on: '비가 오고 있어요', st: '비가 시작돼요', en: '그쳐요', tip: '우산과 젖어도 되는 신발을 준비하세요.', after: '' },
    heat: { on: '무더위가 이어지고 있어요', st: '무더위가 시작돼요', en: '누그러져요', tip: '통풍 잘되는 밝은색 옷과 모자를 고르고, 물을 자주 드세요.', after: '' },
    cold: { on: '강추위가 이어지고 있어요', st: '강추위가 시작돼요', en: '풀려요', tip: '내의와 두꺼운 패딩, 목도리·장갑·모자를 갖추세요.', after: '' },
    wind: { on: '바람이 강해요', st: '바람이 강해져요', en: '잦아들어요', tip: '바람막이가 좋아요. 우산은 뒤집힐 수 있어 우비가 나아요.', after: '' }
  };
  /** 앞으로의 변화: 언제 나빠지고 언제 풀리는지 + 옷 준비 */
  function changes(hours, now) {
    const key = now.slice(0, 13) + ':00', fut = hours.filter(x => x.t >= key), out = [];
    if (!fut.length) return out;
    Object.keys(EV).forEach(k => {
      runs(fut, EV[k]).slice(0, 2).forEach(r => {
        const T = EV_TXT[k], on = r.start === fut[0].t;
        const end = r.end ? `${whenKo(r.end, now)} ${T.en}` : '예보 기간이 끝날 때까지 이어질 수 있어요';
        const amt = k === 'snow' && r.snow >= 0.5 ? ` · 예상 적설 약 ${Math.round(r.snow * 10) / 10}cm` : k === 'rain' && r.mm >= 1 ? ` · 약 ${r0(r.mm)}mm` : k === 'heat' ? ` · 체감 최고 ${r0(r.fMax)}°` : k === 'cold' ? ` · 체감 최저 ${r0(r.fMin)}°` : k === 'wind' ? ` · 최대 ${r0(r.wind)}m/s` : '';
        out.push({ kind: k, on, start: r.start, title: on ? T.on : `${whenKo(r.start, now)} ${T.st}`, body: end + amt, tip: T.tip + (T.after ? ' ' + T.after : '') });
      });
    });
    // 전날보다 체감 최고가 8도 이상 달라지는 날 (3일 안)
    const d0 = now.slice(0, 10); let prev = summarize(hours, d0);
    for (let i = 1; i <= 3; i++) {
      const s = summarize(hours, addDays(d0, i)); if (!s || !prev) break;
      const df = r0(s.fMax - prev.fMax);
      if (Math.abs(df) >= 8) out.push({ kind: df < 0 ? 'drop' : 'rise', on: false, start: s.date + 'T07:00', title: `${whenKo(s.date + 'T07:00', now).split(' ')[0]} 전날보다 ${Math.abs(df)}° ${df < 0 ? '추워져요' : '따뜻해져요'}`,
        body: `낮 체감 ${r0(prev.fMax)}° → ${r0(s.fMax)}°`, tip: df < 0 ? '한 단계 두꺼운 겉옷을 미리 꺼내 두세요.' : '벗기 쉬운 겉옷으로 겹쳐 입으세요.' });
      prev = s;
    }
    return out.sort((a, b) => (b.on - a.on) || a.start.localeCompare(b.start)).slice(0, 5);
  }

  // ---------- 할 일 ----------
  const ACT = {
    daily: { ko: '일상 외출', style: 'casual', add: 0 }, work: { ko: '출근', style: 'smart', add: 0 },
    formal: { ko: '격식 있는 자리', style: 'formal', add: 0 }, date: { ko: '데이트·모임', style: 'smart', add: 0 },
    run: { ko: '운동·러닝', style: 'sport', add: 8 }, hike: { ko: '등산·캠핑', style: 'outdoor', add: 4 }, golf: { ko: '골프', style: 'outdoor', add: 2 },
    drive: { ko: '드라이브', style: 'casual', add: 3 }
  };
  const WORDS = [['formal', /결혼식|장례|면접|미팅|발표|격식|돌잔치|상견례|행사/], ['run', /러닝|달리기|조깅|운동|헬스|자전거|축구|테니스|농구/], ['hike', /등산|캠핑|트레킹|하이킹|낚시|산행/],
    ['golf', /골프|라운딩|라운드/], ['drive', /드라이브|운전|세차/], ['date', /데이트|모임|약속|저녁 식사|영화|공연|전시/], ['work', /출근|회사|업무|근무|회의|출장/], ['daily', /산책|외출|장보기|쇼핑|마트|여행|나들이|관광/]];
  /** 자유 입력 → { act, trip }. trip: 여행·출장이면 true */
  function readPlan(text) {
    const s = String(text || ''); const hit = WORDS.find(w => w[1].test(s));
    return { act: hit ? hit[0] : null, trip: /여행|출장|관광|휴가/.test(s) };
  }

  // ---------- 옷 ----------
  // 단계: 체감 기준 온도 하한. 위에서부터 첫 번째로 맞는 단계
  const STEPS = [28, 23, 20, 17, 12, 9, 5, -1, -99];
  const STEP_KO = ['한여름', '여름', '초여름', '선선함', '쌀쌀함', '서늘함', '추움', '겨울', '한겨울'];
  // [겉옷, 상의, 하의, 신발]  (겉옷 '' = 필요 없음)
  const W = {
    casual: [['', '민소매나 얇은 반팔', '린넨 반바지', '샌들'], ['', '반팔 티셔츠', '얇은 면바지', '스니커즈'], ['얇은 셔츠', '반팔 티셔츠', '면바지', '스니커즈'], ['가디건', '긴팔 티셔츠', '면바지', '스니커즈'], ['재킷', '맨투맨', '청바지', '스니커즈'], ['야상 점퍼', '니트', '청바지', '스니커즈'], ['울 코트', '니트와 얇은 내의', '두꺼운 청바지', '앵클 부츠'], ['숏패딩', '두꺼운 니트와 내의', '기모 바지', '방한 부츠'], ['롱패딩', '터틀넥 니트와 발열 내의', '기모 바지와 내의', '방한 부츠']],
    smart: [['', '린넨 반팔 셔츠', '얇은 슬랙스', '로퍼'], ['', '얇은 셔츠', '얇은 슬랙스', '로퍼'], ['얇은 재킷', '셔츠', '슬랙스', '로퍼'], ['가디건', '셔츠', '슬랙스', '로퍼'], ['블레이저', '얇은 니트', '슬랙스', '로퍼'], ['트렌치코트', '니트', '슬랙스', '더비 슈즈'], ['울 코트', '니트와 얇은 내의', '울 슬랙스', '더비 슈즈'], ['두꺼운 울 코트', '터틀넥 니트와 내의', '울 슬랙스', '앵클 부츠'], ['구스 다운 코트', '터틀넥 니트와 발열 내의', '기모 슬랙스와 내의', '방한 부츠']],
    formal: [['', '얇은 드레스 셔츠', '여름용 정장 바지', '구두'], ['여름용 정장 재킷', '드레스 셔츠', '정장 바지', '구두'], ['정장 재킷', '드레스 셔츠', '정장 바지', '구두'], ['정장 재킷', '드레스 셔츠', '정장 바지', '구두'], ['정장 재킷', '드레스 셔츠와 얇은 조끼', '정장 바지', '구두'], ['트렌치코트', '정장 재킷과 셔츠', '정장 바지', '구두'], ['울 코트', '정장 재킷과 셔츠', '울 정장 바지', '구두'], ['두꺼운 울 코트', '정장 재킷, 셔츠, 내의', '울 정장 바지', '구두'], ['두꺼운 울 코트', '정장 재킷, 셔츠, 발열 내의', '울 정장 바지와 내의', '구두']],
    sport: [['', '기능성 민소매', '운동용 반바지', '운동화'], ['', '기능성 반팔', '운동용 반바지', '운동화'], ['', '기능성 반팔', '운동용 반바지', '운동화'], ['', '기능성 긴팔', '운동용 반바지', '운동화'], ['얇은 바람막이', '기능성 반팔', '운동용 긴바지', '운동화'], ['바람막이', '기능성 긴팔', '운동용 긴바지', '운동화'], ['바람막이', '기모 기능성 긴팔', '기모 레깅스나 트레이닝 바지', '운동화'], ['방풍 재킷', '기모 긴팔과 기능성 내의', '기모 트레이닝 바지', '운동화'], ['방풍 재킷과 경량 조끼', '기모 긴팔과 발열 내의', '기모 바지와 내의', '운동화']],
    outdoor: [['', '기능성 반팔', '얇은 기능성 바지', '트레킹화'], ['', '기능성 반팔', '기능성 긴바지', '트레킹화'], ['얇은 바람막이', '기능성 반팔', '기능성 긴바지', '트레킹화'], ['바람막이', '기능성 긴팔', '기능성 긴바지', '트레킹화'], ['바람막이', '기능성 긴팔과 얇은 플리스', '기능성 긴바지', '트레킹화'], ['방풍 재킷', '플리스와 기능성 긴팔', '기능성 긴바지', '트레킹화'], ['경량 패딩', '플리스와 기능성 긴팔', '기모 기능성 바지', '트레킹화'], ['방수 재킷과 경량 패딩', '플리스와 기능성 내의', '기모 기능성 바지', '방한 등산화'], ['두꺼운 다운 재킷', '두꺼운 플리스와 발열 내의', '방풍 기모 바지와 내의', '방한 등산화']]
  };

  // ---------- 코디 색 ----------
  const C = { 네이비: '#1f2f4f', 차콜: '#3b3f46', 블랙: '#1d1d20', 그레이: '#8d939b', 라이트그레이: '#cfd3d8', 화이트: '#f7f6f2', 아이보리: '#efe6d2', 베이지: '#d3bd97', 카멜: '#b98448', 브라운: '#6d4a32', 카키: '#69704a', 올리브: '#565c38', 인디고: '#34507c', 하늘색: '#a9c9e6', 버건디: '#7a2437', 머스터드: '#d09a2c', 세이지: '#a3b39a', 테라코타: '#b9603f', 코발트: '#2a56b8', 라임: '#c3d94b', 오렌지: '#e07a34', 라벤더: '#b7abd6' };
  const p = (name, outer, top, bottom, shoes, point, why) => ({ name, outer, top, bottom, shoes, point, why });
  const PAL = {
    casual: { hot: [p('시원한 바다', '화이트', '화이트', '네이비', '화이트', '하늘색', '흰색과 네이비의 대비가 깔끔하고 시원해 보여요.'), p('내추럴', '아이보리', '세이지', '아이보리', '브라운', '베이지', '채도 낮은 초록에 아이보리를 받쳐 편안해요.'), p('석양', '베이지', '테라코타', '베이지', '화이트', '화이트', '따뜻한 색 하나만 살리고 나머지는 옅게 눌렀어요.')],
      mild: [p('클래식', '네이비', '화이트', '베이지', '화이트', '버건디', '네이비와 베이지는 실패 없는 조합이에요.'), p('데님 온 뉴트럴', '카키', '아이보리', '인디고', '화이트', '머스터드', '카키와 인디고에 밝은 상의로 숨통을 틔웠어요.'), p('톤온톤 그레이', '차콜', '라이트그레이', '블랙', '화이트', '코발트', '무채색 농도 차이에 파랑 하나로 포인트를 줬어요.')],
      cold: [p('차분한 겨울', '차콜', '아이보리', '인디고', '브라운', '버건디', '어두운 겉옷 안에 밝은 니트로 얼굴이 환해 보여요.'), p('따뜻한 흙빛', '카멜', '화이트', '차콜', '브라운', '올리브', '카멜이 주인공이 되도록 나머지를 무채색으로 맞췄어요.'), p('밤하늘', '네이비', '그레이', '블랙', '블랙', '머스터드', '짙은 톤에 머스터드 소품으로 답답함을 덜었어요.')] },
    smart: { hot: [p('린넨 오피스', '베이지', '화이트', '네이비', '브라운', '브라운', '흰 셔츠와 네이비 하의로 단정해요.'), p('연하늘', '그레이', '하늘색', '그레이', '브라운', '네이비', '하늘색 셔츠와 회색 하의는 시원하고 신뢰감 있어요.')],
      mild: [p('네이비 블레이저', '네이비', '하늘색', '그레이', '브라운', '버건디', '네이비와 회색 조합에 갈색 구두로 온기를 더했어요.'), p('부드러운 베이지', '베이지', '화이트', '차콜', '브라운', '세이지', '밝은 겉옷을 짙은 하의가 잡아 줘요.')],
      cold: [p('카멜 코트', '카멜', '아이보리', '차콜', '브라운', '네이비', '카멜과 차콜은 겨울 출근의 정석이에요.'), p('도시의 차콜', '차콜', '버건디', '블랙', '블랙', '그레이', '버건디 니트가 무채색에 깊이를 줘요.'), p('네이비 톤온톤', '네이비', '하늘색', '네이비', '브라운', '아이보리', '같은 파랑 계열의 농도 차이로 정돈돼 보여요.')] },
    formal: { any: [p('네이비 정장', '네이비', '화이트', '네이비', '브라운', '버건디', '어떤 자리에도 무난한 네이비와 흰 셔츠예요.'), p('차콜 정장', '차콜', '화이트', '차콜', '블랙', '네이비', '면접·발표처럼 신뢰감이 필요한 자리에 좋아요. 조문은 넥타이까지 검정으로 바꾸세요.')] },
    sport: { any: [p('가볍게', '코발트', '라이트그레이', '블랙', '화이트', '라임', '밝은 색 하나는 어두운 시간에 눈에 띄어 안전해요.'), p('모노톤 포인트', '블랙', '화이트', '차콜', '오렌지', '오렌지', '무채색에 신발로만 힘을 줬어요.')] },
    outdoor: { any: [p('숲길', '올리브', '아이보리', '차콜', '브라운', '오렌지', '자연색에 잘 보이는 오렌지 소품을 더했어요.'), p('능선', '코발트', '라이트그레이', '블랙', '그레이', '머스터드', '선명한 겉옷은 멀리서도 잘 보여요.')] }
  };
  const palettes = (style, step) => { const s = PAL[style]; return s.any || (step <= 1 ? s.hot : step <= 5 ? s.mild : s.cold); };

  /** 추천. o = { act, sens(-1 더위 많이 탐, 0, 1 추위 많이 탐), look(코디 번호) } */
  function outfit(s, o) {
    o = o || {};
    const act = ACT[o.act] ? o.act : 'daily', A = ACT[act], style = A.style;
    const base = s.fMin * 0.6 + s.fMax * 0.4, eff = base + A.add - (o.sens || 0) * 3;
    const step = STEPS.findIndex(v => eff >= v);
    let [outer, top, bottom, shoes] = W[style][step];
    const ps = palettes(style, step), n = ps.length, look = (((o.look || 0) % n) + n) % n, P = ps[look];
    const wet = s.mm >= 1 || (s.mm > 0 && (s.pop || 0) >= 50) || (s.pop || 0) >= 60, snow = s.snow >= 0.5 || s.kind === 'snow';
    const extra = [], tips = [], swing = s.fMax - s.fMin;
    if (snow) { if (step >= 5) shoes = style === 'outdoor' ? '방수 등산화와 아이젠' : style === 'sport' ? '미끄럼 방지 운동화' : '미끄럼 방지 부츠'; if (style === 'formal') { shoes = '미끄럼 방지 부츠'; tips.push('구두는 따로 챙겨 도착해서 갈아 신으세요.'); } if (style === 'sport') tips.push('길이 미끄러우니 오늘은 실내 운동을 권해요.'); }
    else if (s.mm >= 5) shoes = style === 'sport' || style === 'outdoor' ? '방수 ' + shoes.replace('방한 ', '') : '방수 부츠나 레인 부츠';
    if (wet && !snow) extra.push(s.wind >= 10 ? ['우비', '바람이 강해 우산보다 나아요'] : ['우산', s.pop != null ? `강수확률 최고 ${r0(s.pop)}%` : `약 ${s.mm}mm`]);
    if (snow) extra.push(['우산', s.snow >= 0.5 ? `예상 적설 약 ${s.snow}cm` : '눈 소식이 있어요']);
    if (s.fMin <= 3) extra.push(['목도리', `체감 최저 ${r0(s.fMin)}°`]);
    if (s.fMin <= 0) extra.push(['장갑', '손끝이 먼저 시려요']);
    if (s.fMin <= -5) extra.push([style === 'formal' ? '귀마개' : '니트 모자', '귀까지 덮는 것이 좋아요']);
    if (s.fMin <= -10) extra.push(['핫팩', '바깥에 오래 있다면 챙기세요']);
    if (s.uv >= 6) { extra.push(['선글라스', `자외선 지수 최고 ${r0(s.uv)}`]); if (style !== 'formal' && s.fMin > 0) extra.push(['챙 있는 모자', '햇볕이 강해요']); }
    if (swing >= 10) tips.push(`체감 온도 차이가 ${r0(swing)}°예요. 벗기 쉽게 겹쳐 입으세요.`);
    if (step <= 1 && !outer && style !== 'sport') tips.push('냉방이 센 실내라면 얇은 겉옷을 하나 챙기세요.');
    if (s.wind >= 10) tips.push(`바람이 최대 ${r0(s.wind)}m/s예요. 겉옷은 바람을 막는 소재가 좋아요.`);
    if (s.fMax >= 33) tips.push('한낮에는 야외 활동을 줄이고 물을 자주 드세요.');
    if (s.fMin <= -12) tips.push('바깥 활동 시간을 줄이고 젖은 옷은 바로 갈아입으세요.');
    if (act === 'drive' && outer && step >= 6) tips.push('두꺼운 겉옷은 벗고 안전벨트를 매세요.');
    const item = (slot, text, color) => ({ slot, text, color, hex: C[color] });
    const items = []; if (outer) items.push(item('겉옷', outer, P.outer));
    items.push(item('상의', top, P.top), item('하의', bottom, P.bottom), item('신발', shoes, P.shoes));
    const has = w => extra.some(e => e[0].indexOf(w) >= 0);
    return { act, style, step, stepKo: STEP_KO[step], eff: Math.round(eff * 10) / 10, items, extra: extra.map(e => ({ text: e[0], why: e[1] })), tips,
      look: { i: look, n, name: P.name, why: P.why, point: P.point, pointHex: C[P.point] },
      fig: { outer: !outer ? '' : /롱패딩|다운/.test(outer) ? 'long-puffer' : /패딩/.test(outer) ? 'puffer' : /코트/.test(outer) ? 'coat' : 'jacket', cOuter: C[P.outer], cTop: C[P.top], cBottom: C[P.bottom], cShoes: C[P.shoes], cPoint: C[P.point],
        shortTop: /반팔|민소매/.test(top), shortBottom: /반바지/.test(bottom), boots: /부츠|등산화/.test(shoes), scarf: has('목도리'), gloves: has('장갑'), beanie: has('니트 모자'), cap: has('챙 있는'), glasses: has('선글라스'), umbrella: has('우산') } };
  }

  /** 여행 짐: 날짜별 추천을 모아 중복 없이 정리 */
  function packing(list) {
    const m = new Map(), ex = new Map();
    list.forEach(f => { f.items.forEach(i => { const k = i.slot + '|' + i.text; m.set(k, (m.get(k) || 0) + 1); }); f.extra.forEach(e => ex.set(e.text, (ex.get(e.text) || 0) + 1)); });
    const order = ['겉옷', '상의', '하의', '신발'];
    return { items: [...m].map(([k, days]) => ({ slot: k.split('|')[0], text: k.split('|')[1], days })).sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot) || b.days - a.days), extra: [...ex].map(([text, days]) => ({ text, days })) };
  }

  // ---------- 장소 ----------
  function km(a, b, c, d) { const R = Math.PI / 180, x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); }
  const CITY = [['서울', 37.567, 126.978], ['인천', 37.456, 126.705], ['수원', 37.264, 127.029], ['용인', 37.241, 127.178], ['성남', 37.42, 127.127], ['화성', 37.2, 126.831], ['동탄', 37.2, 127.098], ['평택', 36.992, 127.113], ['안산', 37.322, 126.831], ['안양', 37.394, 126.957], ['고양', 37.658, 126.832], ['파주', 37.76, 126.78], ['의정부', 37.738, 127.034], ['남양주', 37.636, 127.217], ['이천', 37.272, 127.435], ['춘천', 37.881, 127.73], ['원주', 37.342, 127.92], ['강릉', 37.752, 128.876], ['속초', 38.207, 128.592], ['평창', 37.371, 128.39], ['대전', 36.35, 127.385], ['세종', 36.48, 127.289], ['청주', 36.642, 127.489], ['천안', 36.815, 127.114], ['아산', 36.79, 127.002], ['충주', 36.991, 127.926], ['서산', 36.785, 126.45], ['전주', 35.824, 127.148], ['군산', 35.968, 126.737], ['광주', 35.16, 126.853], ['목포', 34.812, 126.392], ['여수', 34.76, 127.662], ['순천', 34.951, 127.487], ['대구', 35.871, 128.602], ['구미', 36.12, 128.344], ['포항', 36.019, 129.343], ['경주', 35.856, 129.225], ['안동', 36.568, 128.73], ['부산', 35.18, 129.076], ['울산', 35.539, 129.311], ['창원', 35.228, 128.681], ['진주', 35.18, 128.108], ['거제', 34.881, 128.621], ['제주', 33.5, 126.531], ['서귀포', 33.254, 126.56], ['울릉도', 37.484, 130.906],
    ['도쿄', 35.69, 139.692, '일본'], ['오사카', 34.694, 135.502, '일본'], ['교토', 35.021, 135.754, '일본'], ['후쿠오카', 33.59, 130.402, '일본'], ['삿포로', 43.064, 141.347, '일본'], ['나고야', 35.181, 136.906, '일본'], ['오키나와', 26.212, 127.681, '일본'], ['베이징', 39.904, 116.407, '중국'], ['상하이', 31.23, 121.474, '중국'], ['선전', 22.543, 114.058, '중국'], ['우한', 30.593, 114.305, '중국'], ['청두', 30.573, 104.067, '중국'], ['허페이', 31.821, 117.227, '중국'], ['홍콩', 22.319, 114.169, '중국'], ['타이베이', 25.033, 121.565, '대만'], ['타이중', 24.148, 120.674, '대만'], ['방콕', 13.756, 100.502, '태국'], ['푸껫', 7.88, 98.392, '태국'], ['하노이', 21.028, 105.854, '베트남'], ['다낭', 16.054, 108.202, '베트남'], ['호찌민', 10.823, 106.63, '베트남'], ['싱가포르', 1.352, 103.82, '싱가포르'], ['쿠알라룸푸르', 3.139, 101.687, '말레이시아'], ['발리', -8.65, 115.217, '인도네시아'], ['세부', 10.316, 123.886, '필리핀'], ['괌', 13.444, 144.794, '미국령'], ['호놀룰루', 21.307, -157.858, '미국'], ['로스앤젤레스', 34.052, -118.244, '미국'], ['샌프란시스코', 37.775, -122.419, '미국'], ['피닉스', 33.448, -112.074, '미국'], ['뉴욕', 40.713, -74.006, '미국'], ['시카고', 41.878, -87.63, '미국'], ['톨레도', 41.653, -83.537, '미국 오하이오'], ['밴쿠버', 49.283, -123.121, '캐나다'], ['시드니', -33.869, 151.209, '호주'], ['런던', 51.507, -0.128, '영국'], ['파리', 48.857, 2.352, '프랑스'], ['프랑크푸르트', 50.11, 8.682, '독일'], ['뮌헨', 48.135, 11.582, '독일'], ['로마', 41.903, 12.496, '이탈리아'], ['바르셀로나', 41.385, 2.173, '스페인'], ['취리히', 47.377, 8.541, '스위스'], ['두바이', 25.205, 55.271, 'UAE'], ['뉴델리', 28.614, 77.209, '인도']]
    .map(c => ({ name: c[0], lat: c[1], lon: c[2], area: c[3] || '대한민국' }));
  function nearest(lat, lon) { let b = null, bd = 1e9; CITY.forEach(c => { const d = km(lat, lon, c.lat, c.lon); if (d < bd) { bd = d; b = c; } }); return bd <= 25 ? b.name + ' 근처' : '현재 위치'; }
  function findCity(q) { q = String(q || '').trim(); return q ? CITY.filter(c => c.name.indexOf(q) >= 0 || (c.name.length > 1 && q.indexOf(c.name) >= 0)).slice(0, 6) : []; }

  const api = { parseForecast, localNow, addDays, dayDiff, summarize, changes, whenKo, kindOf, KIND_KO, ACT, readPlan, outfit, packing, nearest, findCity, CITY, C, PAL, W, km, r0 };
  root.WearLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
