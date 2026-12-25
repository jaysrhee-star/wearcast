/* WearCast 옷장 로직: 라벨 글자 해석, 색 이름, 내 옷으로 코디 (화면·통신 없음, node 테스트 공용) */
(function (root) {
  'use strict';
  const L = root.WearLogic || require('./logic.js');
  const SLOTS = ['겉옷', '상의', '하의', '신발', '소품'];
  // 종류: [분류, 이름, 맞는 단계(0 한여름 ~ 8 한겨울) 시작, 끝, 어울리는 자리]
  const KIND = [
    ['겉옷', '롱패딩', 7, 8, 'casual smart outdoor'], ['겉옷', '숏패딩', 6, 8, 'casual outdoor'], ['겉옷', '경량 패딩', 5, 7, 'casual outdoor smart'], ['겉옷', '코트', 5, 8, 'casual smart formal'], ['겉옷', '트렌치코트', 4, 6, 'casual smart formal'],
    ['겉옷', '재킷·블레이저', 2, 5, 'casual smart formal'], ['겉옷', '정장 재킷', 1, 8, 'formal smart'], ['겉옷', '점퍼·야상', 4, 6, 'casual outdoor'], ['겉옷', '바람막이', 2, 6, 'casual sport outdoor'], ['겉옷', '가디건', 2, 4, 'casual smart'],
    ['상의', '민소매', 0, 1, 'casual sport'], ['상의', '반팔 티셔츠', 0, 2, 'casual sport outdoor'], ['상의', '반팔 셔츠', 0, 1, 'casual smart'], ['상의', '셔츠·블라우스', 1, 5, 'casual smart formal'], ['상의', '긴팔 티셔츠', 3, 5, 'casual sport outdoor'], ['상의', '맨투맨·후드', 4, 6, 'casual sport outdoor'],
    ['상의', '얇은 니트', 4, 6, 'casual smart'], ['상의', '두꺼운 니트', 6, 8, 'casual smart'], ['상의', '기능성 반팔', 0, 3, 'sport outdoor'], ['상의', '기능성 긴팔', 3, 8, 'sport outdoor'], ['상의', '플리스', 4, 8, 'casual outdoor'],
    ['하의', '반바지', 0, 1, 'casual sport outdoor'], ['하의', '얇은 바지', 0, 2, 'casual smart outdoor'], ['하의', '면바지', 1, 5, 'casual smart outdoor'], ['하의', '청바지', 2, 6, 'casual'], ['하의', '슬랙스', 1, 6, 'casual smart formal'], ['하의', '정장 바지', 1, 8, 'formal smart'], ['하의', '기모 바지', 6, 8, 'casual smart sport outdoor'], ['하의', '운동 바지', 3, 8, 'sport casual'], ['하의', '등산 바지', 1, 7, 'outdoor'], ['하의', '치마', 1, 5, 'casual smart formal'],
    ['신발', '샌들', 0, 1, 'casual'], ['신발', '스니커즈', 0, 6, 'casual smart'], ['신발', '운동화', 0, 8, 'sport casual'], ['신발', '로퍼', 0, 5, 'smart casual'], ['신발', '구두', 0, 8, 'formal smart'], ['신발', '앵클 부츠', 5, 8, 'casual smart'], ['신발', '방한 부츠', 6, 8, 'casual smart outdoor'], ['신발', '레인 부츠', 1, 6, 'casual smart'], ['신발', '트레킹화', 0, 8, 'outdoor'],
    ['소품', '목도리', 6, 8, 'casual smart formal'], ['소품', '모자', 0, 8, 'casual sport outdoor'], ['소품', '장갑', 6, 8, 'casual smart formal outdoor sport'], ['소품', '가방', 0, 8, 'casual smart formal'], ['소품', '벨트', 0, 8, 'casual smart formal'], ['소품', '넥타이', 0, 8, 'formal'], ['소품', '기타 소품', 0, 8, 'casual smart']
  ].map(k => ({ slot: k[0], name: k[1], from: k[2], to: k[3], styles: k[4].split(' ') }));
  const kindOf = n => KIND.find(k => k.name === n);
  // 옷장 목록에서 보는 큰 묶음 (보이는 순서대로)
  const CATS = [['패딩', '롱패딩 숏패딩 경량_패딩'], ['코트', '코트 트렌치코트'], ['재킷·점퍼', '재킷·블레이저 정장_재킷 점퍼·야상 바람막이'], ['가디건', '가디건'],
    ['민소매', '민소매'], ['반팔티', '반팔_티셔츠 기능성_반팔'], ['긴팔티', '긴팔_티셔츠 기능성_긴팔'], ['셔츠', '반팔_셔츠 셔츠·블라우스'], ['맨투맨·후드', '맨투맨·후드 플리스'], ['니트', '얇은_니트 두꺼운_니트'],
    ['반바지', '반바지'], ['긴바지', '얇은_바지 면바지 청바지 슬랙스 정장_바지 기모_바지 운동_바지 등산_바지'], ['치마', '치마'], ['신발', KIND.filter(k => k.slot === '신발').map(k => k.name.replace(/ /g, '_')).join(' ')], ['소품', KIND.filter(k => k.slot === '소품').map(k => k.name.replace(/ /g, '_')).join(' ')]].map(([name, k]) => ({ name, kinds: k.split(' ').map(x => x.replace(/_/g, ' ')) }));
  const catOf = n => (CATS.find(c => c.kinds.includes(n)) || { name: '기타' }).name;
  /** 구매 날짜 'YYYY-MM-DD'. 없는 날짜면 '' */
  const dateOf = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m || +m[1] < 1950) return ''; const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); return d.toISOString().slice(0, 10) === m[0] ? m[0] : ''; };

  // ---------- 색 ----------
  const COLORS = Object.assign({}, L.C, { 레드: '#b8232f', 핑크: '#e6a7b4', 옐로우: '#ecd06a', 그린: '#2f7a4b', 퍼플: '#6a4a8c' });
  const NEUTRAL = new Set(['네이비', '차콜', '블랙', '그레이', '라이트그레이', '화이트', '아이보리', '베이지', '카멜', '브라운', '카키', '올리브', '인디고']);
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  function lab(h) {
    const c = rgb(h).map(v => { v /= 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; });
    const f = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
    const x = f((c[0] * .4124 + c[1] * .3576 + c[2] * .1805) / .95047), y = f(c[0] * .2126 + c[1] * .7152 + c[2] * .0722), z = f((c[0] * .0193 + c[1] * .1192 + c[2] * .9505) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const LABS = Object.entries(COLORS).map(([n, h]) => [n, lab(h)]);
  /** 가장 가까운 색 이름 */
  function colorName(h) { const a = lab(h); return LABS.map(([n, b]) => [n, Math.hypot((a[0] - b[0]) * .8, a[1] - b[1], a[2] - b[2])]).sort((x, y) => x[1] - y[1])[0][0]; }
  /** RGBA 픽셀(가운데 부분)에서 가장 많이 나온 색 */
  function dominant(px) {
    const m = {};
    for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) continue; const k = (px[i] >> 5) << 6 | (px[i + 1] >> 5) << 3 | px[i + 2] >> 5, e = m[k] || (m[k] = [0, 0, 0, 0]); e[0]++; e[1] += px[i]; e[2] += px[i + 1]; e[3] += px[i + 2]; }
    const b = Object.values(m).sort((a, c) => c[0] - a[0])[0]; return b ? hex([b[1] / b[0], b[2] / b[0], b[3] / b[0]]) : null;
  }

  // ---------- 라벨 해석 ----------
  const COL_WORD = [['라이트그레이', /라이트\s?그레이|연회색|LIGHT\s?GR[AE]Y|멜란지|MELANGE/i], ['블랙', /블랙|검정|BLACK|\bBK\b|\bBLK\b/i], ['아이보리', /아이보리|크림|IVORY|CREAM|\bIV\b/i], ['화이트', /화이트|흰색|WHITE|\bWH\b|\bWHT\b/i], ['네이비', /네이비|감색|NAVY|\bNV\b|\bNVY\b/i], ['차콜', /차콜|먹색|CHARCOAL|\bCH\b|\bCHA\b/i], ['그레이', /그레이|회색|GR[AE]Y|\bGY\b/i],
    ['베이지', /베이지|BEIGE|\bBE\b|\bBG\b/i], ['카멜', /카멜|낙타색|CAMEL/i], ['브라운', /브라운|갈색|밤색|BROWN|\bBR\b/i], ['카키', /카키|KHAKI|\bKH\b|\bKK\b/i], ['올리브', /올리브|OLIVE/i], ['인디고', /인디고|데님|INDIGO|DENIM/i], ['하늘색', /하늘색|스카이|소라|SKY|\bSB\b/i], ['코발트', /코발트|블루|파랑|COBALT|ROYAL|BLUE|\bBL\b/i], ['버건디', /버건디|와인|BURGUNDY|WINE/i], ['핑크', /핑크|분홍|PINK|\bPK\b/i], ['레드', /레드|빨강|\bRED\b|\bRD\b/i], ['오렌지', /오렌지|주황|ORANGE/i], ['머스터드', /머스터드|겨자|MUSTARD/i], ['옐로우', /옐로우|노랑|YELLOW|\bYE\b/i], ['세이지', /세이지|SAGE/i], ['그린', /그린|초록|GREEN|\bGN\b/i], ['라벤더', /라벤더|연보라|LAVENDER/i], ['퍼플', /퍼플|보라|PURPLE/i]];
  const FIBER = [['오가닉 면', /ORGANIC\s?COTTON/i], ['면', /면|코튼|COTTON/i], ['폴리에스터', /폴리에스[터테]르?|폴리에스텔|POLYESTER/i], ['나일론', /나일론|NYLON|POLYAMIDE/i], ['캐시미어', /캐시미어|CASHMERE/i], ['울', /양모|모(?=\d)|울|WOOL/i], ['린넨', /린넨|아마|마(?=\d)|LINEN/i], ['레이온', /레이온|비스코스|RAYON|VISCOSE/i], ['아크릴', /아크릴|ACRYLIC/i], ['폴리우레탄', /폴리우레탄|스판덱스|엘라스탄|POLYURETHANE|SPANDEX|ELASTANE/i], ['오리 솜털', /오리\s?솜털|DUCK\s?DOWN/i], ['거위 솜털', /거위\s?솜털|GOOSE\s?DOWN/i], ['솜털', /솜털|DOWN/i], ['깃털', /깃털|FEATHER/i], ['실크', /견|실크|SILK/i], ['리오셀', /리오셀|텐셀|LYOCELL|TENCEL/i], ['모달', /모달|MODAL/i], ['가죽', /가죽|LEATHER/i]];
  const KIND_WORD = [['롱패딩', /롱\s?패딩|롱\s?다운/], ['경량 패딩', /경량/], ['숏패딩', /패딩|다운\s?(재킷|자켓|점퍼)|DOWN\s?JACKET|PADD/i], ['트렌치코트', /트렌치|TRENCH/i], ['코트', /코트|COAT/i], ['바람막이', /바람막이|윈드|WIND/i], ['가디건', /가디건|CARDIGAN/i], ['점퍼·야상', /점퍼|야상|JUMPER|BLOUSON/i], ['재킷·블레이저', /재킷|자켓|블레이저|JACKET|BLAZER/i], ['민소매', /민소매|나시|SLEEVELESS/i], ['맨투맨·후드', /맨투맨|후드|SWEATSHIRT|HOOD/i], ['플리스', /플리스|후리스|FLEECE/i], ['얇은 니트', /니트|스웨터|KNIT|SWEATER/i], ['반팔 티셔츠', /반팔|티셔츠|T-?\s?SHIRT/i], ['셔츠·블라우스', /셔츠|블라우스|남방|SHIRT|BLOUSE/i], ['청바지', /청바지|데님\s?(팬츠|바지)|JEAN/i], ['반바지', /반바지|쇼츠|SHORTS/i], ['슬랙스', /슬랙스|SLACKS|TROUSERS/i], ['면바지', /바지|팬츠|PANTS|CHINO/i], ['치마', /치마|스커트|SKIRT/i], ['앵클 부츠', /부츠|BOOTS/i], ['스니커즈', /스니커즈|SNEAKER/i], ['운동화', /운동화|러닝화/], ['구두', /구두/], ['목도리', /목도리|머플러|스카프|MUFFLER|SCARF/i], ['모자', /모자|비니|\bCAP\b|\bHAT\b/i]];
  /** 라벨에서 읽은 글자 → { size, color, material, code, brand, kind, care, madeIn }. 못 찾은 항목은 '' */
  function parseLabel(raw) {
    // OCR이 한글 사이에 넣는 공백 제거, 비슷한 기호 정리
    let t = String(raw || '').replace(/[：﹕]/g, ':').replace(/[％]/g, '%').replace(/[|]/g, ' ').replace(/\r/g, '');
    for (let i = 0; i < 2; i++) t = t.replace(/([가-힣]) (?=[가-힣])/g, '$1');
    // 자주 나오는 오독: 80% → 809%, (L) → (ㄴ)
    t = t.replace(/\b(100|[1-9]\d|\d)9\s?%?(?=\s|$|,)/gm, (m, a) => (/%/.test(m) && Number(m.replace(/\D/g, '')) > 100) ? a + '%' : m).replace(/\(\s?ㄴ+\s?\)/g, '(L)');
    t = t.replace(/™(?=\s*\d)/g, '면 ');
    // 언더아머·미국식 표기: SM, MD, LG 와 L/G/G(여러 나라 말 병기)
    t = t.replace(/(^|[\s:])(SM|MD|LG)(?=\s*(?:$|[\/,(]|\n))/gm, (m, a, b) => a + b[0]).replace(/^\s*(XS|S|M|L|XL|XXL|[2-5]XL)\s?\/\s?[A-Z0-9]{1,4}(?:\s?\/\s?[A-Z0-9]{1,4})*\s*$/gm, '$1');
    const lines = t.split('\n').map(s => s.trim()).filter(Boolean), one = lines.join('\n'), o = { size: '', color: '', material: '', code: '', brand: '', kind: '', care: '', madeIn: '' };
    const after = re => { for (let i = 0; i < lines.length; i++) { const m = lines[i].match(re); if (m) { const v = lines[i].slice(m.index + m[0].length).replace(/^[\s:.\-\])]+/, '').trim(); return v || (lines[i + 1] || '').replace(/^[\s:.\-]+/, '').trim(); } } return ''; };
    // 치수
    const sz = after(/(?:호칭|치수|사이즈|SIZE|\bSZ\b)(?:\s?\([^)]*\))?/i).replace(/(\d)\s?[mc]m\b/gi, '$1'), ALPHA = /(?:^|[^A-Z0-9])(XXXL|XXL|XS|XL|[2-5]XL|FREE|[SML])(?![A-Z0-9])/;
    const alpha = s => { const m = s.toUpperCase().match(ALPHA); return m ? m[1] : ''; };
    const body = one.match(/\b(\d{2,3})\s?[-/]\s?(\d{2,3})\s?[-/]\s?(\d{3})\b/) , foot = one.match(/\b(2[1-9][05]|300)\s?(?:mm|MM)?\b/);
    if (sz) { const n = sz.match(/\b(\d{2,3})(?:\s?\(?\s?(XXXL|XXL|XL|XS|[2-5]XL|[SML])\s?\)?)?(?![\d%])/i), a = alpha(sz); if (body && sz.includes(body[0])) o.size = body[0].replace(/\s/g, '') + (a ? ` (${a})` : ''); else if (n) o.size = n[1] + (n[2] ? ` (${n[2].toUpperCase()})` : a ? ` (${a})` : ''); else if (a) o.size = a; }
    if (!o.size && body) o.size = body[0].replace(/\s/g, '');
    if (!o.size) { const m = one.match(/\b(8[05]|9[05]|1[0-2][05])\s?\(?\s?(XXL|XL|XS|[SML])\s?\)?(?![A-Z0-9])/i); if (m) o.size = `${m[1]} (${m[2].toUpperCase()})`; }
    if (!o.size) { const l = lines.find(s => /^(XXXL|XXL|XL|XS|[2-5]XL|FREE|[SML]|\d{2,3})$/i.test(s) && !/%/.test(s)); if (l) o.size = l.toUpperCase(); }
    if (!o.size && foot && /mm/i.test(foot[0])) o.size = foot[1] + 'mm';
    // 색
    const cs = after(/(?:색상|색깔|컬러|COLOU?R|\bCOL\b)/i), hit = s => { const h = COL_WORD.find(c => c[1].test(s)); return h ? h[0] : ''; };
    o.color = hit(cs) || hit(one.replace(/\b[A-Z]{2}\b/g, ' '));
    // 혼용률
    const mats = []; let sec = '';
    lines.forEach(l => {
      const s = l.match(/겉감|안감|충전재|배색|SHELL|LINING|FILLING/i); if (s) sec = { SHELL: '겉감', LINING: '안감', FILLING: '충전재' }[s[0].toUpperCase()] || s[0];
      const re = /([가-힣A-Za-z][가-힣A-Za-z \t]*?)[\s:(]*(\d{1,3})\s?%|(\d{1,3})\s?%\s*([가-힣A-Za-z]+(?: [A-Za-z]+)?)/g; let m;
      while ((m = re.exec(l))) { const nm = m[1] || m[4], pc = Number(m[2] || m[3]), f = FIBER.find(x => x[1].test(nm + '0')); if (f && pc > 0 && pc <= 100) { const v = `${f[0]} ${pc}%`; if (!mats.some(x => x.v === v && x.sec === sec)) mats.push({ v, sec }); } }
    });
    const secs = [...new Set(mats.map(m => m.sec))];
    o.material = secs.map(s => (s && secs.length > 1 ? s + ' ' : '') + mats.filter(m => m.sec === s).map(m => m.v).join(', ')).join(' / ').slice(0, 120);
    // 품번, 브랜드, 종류, 세탁, 제조국
    const cd = after(/(?:품번|제품번호|모델명|스타일|STYLE(?:\s?(?:NO|CODE|#))?|ART(?:ICLE)?\.?\s?(?:NO)?|MODEL)\.?/i).match(/[A-Z0-9][A-Z0-9\-_/]{3,19}/i); o.code = cd && /\d/.test(cd[0]) ? cd[0].toUpperCase() : '';
    o.brand = brandOf(one) || after(/(?:브랜드|상표명?|BRAND)/i).slice(0, 30);
    { const own = styleNo(t, brandOf(one)), uq = /^(유니클로|지유\(GU\))?$/.test(brandOf(one)) ? productNo(t) : ''; if (uq || own) o.code = uq || own; }
    const kn = after(/(?:품명|제품명|품목|ITEM)/i), kd = KIND_WORD.find(k => k[1].test(kn)) || KIND_WORD.find(k => k[1].test(one)); o.kind = kd ? kd[0] : '';
    o.care = [[/드라이\s?클리닝|DRY\s?CLEAN/i, /드라이\s?클리닝\s?(금지|불가|하지)|DO NOT DRY\s?CLEAN/i, '드라이클리닝'], [/손\s?세탁|HAND\s?WASH/i, null, '손세탁'], [/단독\s?세탁/, null, '단독 세탁'], [/기계\s?세탁|MACHINE\s?WASH/i, /기계\s?세탁\s?(금지|불가)/, '기계 세탁']].filter(c => c[0].test(one) && !(c[1] && c[1].test(one))).map(c => c[2]).join(', ');
    const mi = one.match(/(?:제조국|원산지|MADE\s?IN)\s?[:(]?\s?([가-힣A-Za-z]+)/i); o.madeIn = mi ? mi[1].slice(0, 20) : '';
    return o;
  }

  /** 여러 번 읽은 결과를 합침: 앞의 결과를 우선하고 빈 항목만 뒤의 결과로 채움. 사이즈는 더 자세한 쪽 */
  function parseAll(texts) {
    const l = texts.map(parseLabel), o = l[0] || parseLabel('');
    l.slice(1).forEach(x => { Object.keys(o).forEach(k => { if (!o[k]) o[k] = x[k]; }); if (x.size.length > o.size.length && x.size.indexOf(o.size) === 0) o.size = x.size; });
    return o;
  }
  /** 한 옷의 라벨 사진 여러 장을 하나로. 앞 사진의 값을 먼저 쓰고 빈 항목만 뒤 사진으로 채움.
      메이커와 번호가 서로 다른 사진에 있으면 그 메이커의 번호 모양으로 다시 찾음 */
  function mergeLabels(list) {
    const l = list.map(parseAll), o = l[0] || parseLabel(''); if (l.length < 2) return o;
    l.slice(1).forEach(x => Object.keys(o).forEach(k => { if (!o[k]) o[k] = x[k]; }));
    const own = l.find(x => x.brand); if (own && !own.code) { const n = own.brand === '유니클로' || own.brand === '지유(GU)' ? productNo : t => styleNo(t, own.brand); for (const t of list.flat()) { const m = n(t); if (m) { o.code = m; break; } } }
    return o;
  }
  // ---------- 제품 찾기 ----------
  /** 라벨 글자에서 유니클로식 6자리 상품번호. 예: 341-465185(46-27) → 465185 */
  function productNo(raw) {
    const t = String(raw || '').replace(/[–—−~]/g, '-').replace(/[Oo](?=\d{2})|(?<=\d{2})[Oo]/g, '0');
    const m = t.match(/(?:^|[^\d])\d{2,3}\s?-\s?(\d{6})(?!\d)/) || t.match(/(?:^|[^\d-])([1-5]\d{5})\s?\(\s?\d{2}/) || t.match(/^\s*([1-5]\d{5})\s*$/m);
    return m ? m[1] : '';
  }
  // 한국에서 흔한 메이커: 라벨 글자(또는 RN 번호)로 알아봄
  const BRAND = [['유니클로', /UNIQLO|유니클로|에프알엘/i], ['지유(GU)', /\bGU\b|지유코리아/], ['언더아머', /UNDER\s?ARMOU?R|언더\s?아머|RN\s?#?\s?96510/i], ['아식스', /ASICS|아식스/i], ['컬럼비아', /COLUMBIA|컬럼비아|콜롬비아스포츠/i], ['뉴발란스', /NEW\s?BALANCE|뉴\s?발란스/i], ['리바이스', /LEVI'?S|LEVI STRAUSS|리바이스/i],
    ['나이키', /\bNIKE\b|나이키|RN\s?#?\s?56323/i], ['조던', /\bJORDAN\b/i], ['아디다스', /ADIDAS|아디다스/i], ['푸마', /\bPUMA\b|푸마/i], ['휠라', /\bFILA\b|휠라/i], ['리복', /REEBOK|리복/i], ['데상트', /DESCENTE|데상트/i], ['르꼬끄', /LE\s?COQ|르꼬끄/i], ['엄브로', /UMBRO|엄브로/i], ['프로스펙스', /PROSPECS|프로스펙스/i], ['미즈노', /MIZUNO|미즈노/i], ['챔피온', /CHAMPION|챔피온/i], ['룰루레몬', /LULULEMON|룰루레몬/i], ['젝시믹스', /XEXYMIX|젝시믹스/i], ['안다르', /ANDAR|안다르/i],
    ['노스페이스', /NORTH\s?FACE|노스\s?페이스|영원아웃도어/i], ['K2', /\bK2\b|케이투코리아/], ['블랙야크', /BLACK\s?YAK|블랙야크/i], ['코오롱스포츠', /KOLON|코오롱/i], ['네파', /\bNEPA\b|네파/i], ['아이더', /EIDER|아이더/i], ['밀레', /MILLET|밀레/i], ['디스커버리', /DISCOVERY|디스커버리/i], ['내셔널지오그래픽', /NATIONAL\s?GEOGRAPHIC|내셔널지오/i], ['파타고니아', /PATAGONIA|파타고니아/i], ['아크테릭스', /ARC'?TERYX|아크테릭스/i], ['스노우피크', /SNOW\s?PEAK|스노우피크/i], ['마무트', /MAMMUT|마무트/i], ['몽벨', /MONT-?\s?BELL|몽벨/i],
    ['스파오', /\bSPAO\b|스파오/i], ['탑텐', /TOPTEN|TOP\s?10|탑텐/i], ['에잇세컨즈', /8\s?SECONDS|에잇세컨즈/i], ['미쏘', /\bMIXXO\b|미쏘/i], ['무신사 스탠다드', /MUSINSA|무신사/i], ['자라', /\bZARA\b|자라리테일/i], ['H&M', /H\s?&\s?M|에이치앤엠/i], ['갭', /\bGAP\b/], ['무인양품', /\bMUJI\b|무인양품/i], ['COS', /\bCOS\b/], ['망고', /\bMANGO\b/i], ['지오다노', /GIORDANO|지오다노/i], ['베이직하우스', /BASIC\s?HOUSE|베이직하우스/i], ['폴햄', /POLHAM|폴햄/i],
    ['폴로 랄프로렌', /RALPH\s?LAUREN|폴로\s?랄프/i], ['타미힐피거', /HILFIGER|타미\s?힐피거/i], ['라코스테', /LACOSTE|라코스테/i], ['캘빈클라인', /CALVIN\s?KLEIN|캘빈\s?클라인/i], ['빈폴', /BEANPOLE|빈폴/i], ['헤지스', /HAZZYS|헤지스/i], ['게스', /\bGUESS\b/i], ['MLB', /\bMLB\b/], ['커버낫', /COVERNAT|커버낫/i], ['디젤', /\bDIESEL\b/i], ['칼하트', /CARHARTT|칼하트/i], ['스톤아일랜드', /STONE\s?ISLAND/i], ['몽클레르', /MONCLER/i], ['버버리', /BURBERRY|버버리/i], ['메종키츠네', /KITSUNE/i], ['아미', /AMI\s?PARIS/i], ['띠어리', /\bTHEORY\b/i],
    ['갤럭시', /\bGALAXY\b|갤럭시/i], ['로가디스', /ROGATIS|로가디스/i], ['지오지아', /ZIOZIA|지오지아/i], ['앤드지', /ANDZ|앤드지/i], ['TNGT', /\bTNGT\b/], ['타임', /\bTIME\s?HOMME|타임옴므/i], ['시리즈', /\bSERIES;?\b/], ['올젠', /OLZEN|올젠/i], ['닥스', /\bDAKS\b|닥스/i], ['마에스트로', /MAESTRO|마에스트로/i], ['타이틀리스트', /TITLEIST|타이틀리스트/i], ['PXG', /\bPXG\b/], ['지포어', /G\/?FORE|지포어/i], ['말본', /MALBON|말본/i], ['닥터마틴', /DR\.?\s?MARTENS|닥터\s?마틴/i], ['크록스', /CROCS|크록스/i], ['컨버스', /CONVERSE|컨버스/i], ['반스', /\bVANS\b/i], ['팀버랜드', /TIMBERLAND|팀버랜드/i], ['스케쳐스', /SKECHERS|스케쳐스/i], ['호카', /\bHOKA\b|호카/i], ['살로몬', /SALOMON|살로몬/i]];
  const brandOf = raw => { const b = BRAND.find(x => x[1].test(String(raw || ''))); return b ? b[0] : ''; };
  // ---------- 대표이미지 자동 찾기: 번호로 공식 이미지 주소가 정해지는 메이커 ----------
  const C3 = '001 100 002 003 004 005 009 010 011 012 013 014 016 019 020 025 034 035 036 040 041 044 048 053 057 069 090 101 102 103 104 105 107 110 111 112 200 201 202 211 221 236 237 243 250 257 271 278 279 289 290 291 294 299 300 302 304 310 311 314 315 323 324 330 338 340 347 348 349 357 361 366 368 369 370 381 382 390 391 392 400 401 402 404 406 408 410 411 412 413 414 425 426 430 431 432 433 434 435 437 438 449 452 453 456 464 465 466 467 468 469 470 474 476 477 478 481 484 486 494 499 500 501 509 511 521 535 538 540 554 570 572 587 597 598 600 601 602 603 604 605 607 610 611 613 616 619 625 626 628 633 640 647 652 653 659 664 676 683 689 690 691 695 696 697 698 700 709 711 712 730 731 739 743 750 767 773 781 787 800 808 810 814 824 842 847 848 850 860 870 889 919 993'.split(' ');
  const C2 = Array.from({ length: 80 }, (_, i) => String(i).padStart(2, '0'));
  // 자주 쓰는 색 번호만 먼저 확인하고 나머지는 '다른 색 더 찾기'로 (한꺼번에 많이 조회하면 이미지 서버가 막음)
  const H3 = '001 100 002 003 004 005 010 011 012 014 016 019 025 035 036 040 044 090 101 110 112 200 289 294 300 330 338 349 357 390 400 408 410 426 432 464 465 500 600 610 625'.split(' '), R3 = C3.filter(c => !H3.includes(c));
  const UQ = 'https://image.uniqlo.com/', S7 = '.scene7.com/is/image/', UA = `https://underarmour${S7}Underarmour/`;
  // u: 있는지 확인할 주소(앞에서부터), flat: 같은 색의 옷만 나온 사진, ok: 서버가 응답하는지 볼 때 쓰는 확실한 주소
  const uq = (br, id) => c => { const p = r => `${UQ}${br}/ST3/${r}/imagesgoods/${id}/item/goods_${c}_${id}.jpg?width=300`; return { c, u: br === 'UQ' ? [`${UQ}UQ/ST3/kr/imagesgoods/${id}/item/krgoods_${c}_${id}_3x4.jpg?width=300`, p('AsianCommon')] : [p('AsianCommon')], flat: br === 'UQ' ? [p('AsianCommon'), p('WesternCommon')] : [] }; };
  const FIND = [
    { brand: '유니클로', re: /^(?:\d{2,3}-)?([1-5]\d{5})(?:\D.*)?$/, ok: `${UQ}UQ/ST3/kr/imagesgoods/465185/item/krgoods_69_465185_3x4.jpg?width=300`, one: m => uq('UQ', m[1]), cs: () => [C2, []] },
    { brand: '지유(GU)', re: /^(?:\d{2,3}-)?([1-5]\d{5})(?:\D.*)?$/, ok: `${UQ}GU/ST3/AsianCommon/imagesgoods/350000/item/goods_09_350000.jpg?width=300`, one: m => uq('GU', m[1]), cs: () => [C2, []] },
    { brand: '언더아머', re: /^([1-9]\d{6})(?:[-\s.]?(\d{3}))?$/, ok: `${UA}V5-1326799-001_FC?wid=400`, one: m => c => { const p = `${m[1]}-${c}`, a = /^[36]/.test(m[1]) ? [p + '_DEFAULT', `V5-${p}_FC`] : [`V5-${p}_FC`, `PS${p}_HF`]; return { c, u: a.map(x => `${UA}${x}?wid=400`), flat: /^[36]/.test(m[1]) ? [] : [`${UA}PS${p}_HF?wid=400`] }; } },
    { brand: '컬럼비아', re: /^([12]\d{6})(?:[-_\s.]?(\d{3}))?$/, ok: `https://columbia${S7}ColumbiaSportswear2/1556532_010_f?wid=400`, one: m => c => ({ c, u: [`https://columbia${S7}ColumbiaSportswear2/${m[1]}_${c}_f?wid=400`] }) },
    { brand: '아식스', re: /^(\d{4}[A-Z]\d{3})(?:[-_\s.]?(\d{3}))?$/i, ok: 'https://images.asics.com/is/image/asics/1011B547_001_SR_RT_GLB?wid=400', one: m => c => ({ c, u: ['SR_RT', 'SM_FT'].map(x => `https://images.asics.com/is/image/asics/${m[1].toUpperCase()}_${c}_${x}_GLB?wid=400`) }) },
    { brand: '리바이스', re: /^0{0,2}(\d{3,5})-(\d{4})$/, ok: `https://lsco${S7}lsco/005010114-front-pdp?wid=400`, one: m => c => { const p = `https://lsco${S7}lsco/${m[1].padStart(5, '0')}${c}-front-pdp`; return { c, u: [`${p}?wid=400`], flat: [`${p}-ld?wid=400`] }; } },
    { brand: '뉴발란스', re: /^([A-Z]{1,4}\d{3,5}[A-Z0-9]{1,4})$/i, ok: `https://nb${S7}NB/mr530sg_nb_02_i?wid=400`, one: m => () => ({ c: '', u: ['02', '70'].map(x => `https://nb${S7}NB/${m[1].toLowerCase()}_nb_${x}_i?wid=400`) }), cs: () => [[''], []] }];
  /** 모델이 입고 있는 사진 주소인지 */
  const onModel = u => /\/V5-[^/]*_FC\?|\/krgoods_|ColumbiaSportswear2\/[^/]*_f\?|-front-pdp\?|_SM_FT_/.test(u);
  const AUTO = FIND.map(f => f.brand);
  /** 이 번호로 확인해 볼 메이커들. 메이커를 알면 그곳만, 모르면 번호 모양이 맞는 곳 모두 */
  function imagePlans(x) {
    const code = String(x.code || '').trim().replace(/[–—]/g, '-'), b = brandOf(x.brand) || String(x.brand || '').trim();
    return FIND.filter(f => (!b || f.brand === b) && f.re.test(code)).map(f => { const m = code.match(f.re), [h, r] = f.cs ? f.cs(m) : m[2] ? [[m[2]], []] : [H3, R3], one = f.one(m); return { brand: f.brand, ok: f.ok, tries: h.map(one), more: r.map(one) }; });
  }
  const okImg = u => /^https:\/\/(image\.uniqlo\.com|underarmour\.scene7\.com|columbia\.scene7\.com|images\.asics\.com|lsco\.scene7\.com|nb\.scene7\.com)\/[\w\-./?=&]+$/.test(u) ? u : '';
  /** 유니클로 색 번호 → 대략적인 색 이름 */
  function uqColor(c) { const n = Number(c), T = [[0, '화이트'], [1, '아이보리'], [4, '라이트그레이'], [7, '그레이'], [8, '차콜'], [9, '블랙'], [13, '핑크'], [17, '레드'], [19, '버건디'], [29, '오렌지'], [30, '아이보리'], [33, '베이지'], [34, '카멜'], [39, '브라운'], [49, '옐로우'], [53, '세이지'], [55, '그린'], [57, '올리브'], [59, '그린'], [62, '하늘색'], [68, '인디고'], [70, '네이비'], [79, '퍼플']]; return T.find(t => n <= t[0])[1]; }
  /** 라벨 글자에서 메이커별 제품번호 */
  function styleNo(raw, brand) {
    const t = String(raw || '').replace(/[–—−~]/g, '-').replace(/\b(RN|CA|TEL|전화)\s?[#:.]?\s?[\d-]+/gi, ' ');
    const P = { 언더아머: /\b([136]\d{6})(?:[ \t]?[-. \t][ \t]?(\d{3})(?![\d%]|\s?%))?(?!\d)/, 컬럼비아: /\b([12]\d{6})(?:[ \t]?[-. \t][ \t]?(\d{3})(?![\d%]|\s?%))?(?!\d)/, 아식스: /\b(\d{4}[A-Z]\d{3})(?:\s?[-.]\s?(\d{3}))?\b/i, 리바이스: /\b(\d{3,5})\s?-\s?(\d{4})\b/, 뉴발란스: /\b([A-Z]{1,4}\d{4,5}[A-Z]{1,4}\d?)\b/ };
    const go = re => { const m = t.match(re); return m ? m[1] + (m[2] ? '-' + m[2] : '') : ''; };
    if (P[brand]) return go(P[brand]);
    if (brand) return go(/\b([A-Z]{2}\d{4})(?:\s?-\s?(\d{3}))?\b/) || go(/\b(\d{6})\s?-\s?(\d{2,3})\b/) || go(/\b(?!\d+\b)([A-Z]{1,5}\d[A-Z0-9]{4,12})\b/);
    return go(/\b([136]\d{6})[ \t]?[-. \t][ \t]?(\d{3})(?![\d%]|\s?%)/) || go(P.아식스) || go(/\b(1[23]\d{5})\b(?!-)/);
  }
  /** 찾기 링크. 유니클로 상품번호(6자리)면 공식몰, 그 밖은 일반 검색 */
  function searchLinks(x) {
    const code = String(x.code || '').trim(), brand = String(x.brand || '').trim(), n = (code.match(/^(?:\d{2,3}-)?(\d{6})(?:\D|$)/) || [])[1], out = [], e = encodeURIComponent;
    const uq = n && (!brand || /유니클로|uniqlo/i.test(brand)); if (uq) out.push({ id: 'uniqlo', label: '유니클로에서 찾기', url: 'https://www.uniqlo.com/kr/ko/search?q=' + n });
    const ua = /언더아머|under\s?armou?r/i.test(brand) && (code.match(/^\d{7}/) || [])[0]; if (ua) out.push({ id: 'ua', label: '언더아머 공식몰', url: 'https://www.underarmour.co.kr/ko-kr/search/?q=' + ua });
    if (code) { const q = [brand || (uq ? '유니클로' : ''), n || code].filter(Boolean).join(' '); out.push({ id: 'naver', label: '네이버', url: 'https://search.naver.com/search.naver?query=' + e(q) }, { id: 'google', label: '구글', url: 'https://www.google.com/search?q=' + e(q) }); }
    return out;
  }
  const NAME_KIND = [['경량 패딩', /울트라\s?라이트\s?다운|경량/], ['롱패딩', /(다운|패딩|puff).*(롱|코트)/i], ['숏패딩', /다운|패딩|PUFF\s?TECH/i], ['바람막이', /윈드|블럭테크|포켓터블/], ['플리스', /후리스|플리스|보아/], ['가디건', /가디건|카디건/], ['점퍼·야상', /블루종|점퍼|파카/], ['트렌치코트', /트렌치|스텐칼라/], ['맨투맨·후드', /스웨트(셔츠|풀)|스웨트.*(파카|후드)|맨투맨|후드/],
    ['운동 바지', /(스웨트|드라이|울트라스트레치).*(팬츠|조거)|조거|트레이닝/], ['반바지', /쇼트\s?팬츠|쇼츠|하프\s?팬츠|반바지/], ['청바지', /진\s?(\(|$)|데님|청바지|배럴레그진|스트레이트진/], ['슬랙스', /슬랙스|스마트\s?앵클|스마트\s?팬츠|턱\s?팬츠/], ['얇은 바지', /(리넨|린넨|이지).*팬츠/], ['면바지', /치노|팬츠|바지/], ['치마', /스커트|치마/], ['두꺼운 니트', /터틀넥\s?스웨터|캐시미어.*스웨터|로우게이지|수플레얀/], ['얇은 니트', /스웨터|니트/],
    ['셔츠·블라우스', /셔츠|블라우스/], ['반팔 티셔츠', /(크루넥|V넥|U넥|그래픽|포켓|오버사이즈|에어리즘|AIRism).*(\(5부\)|\(반팔\))|반팔|T\(5부\)/i], ['민소매', /민소매|탱크\s?탑|슬리브리스|나시/], ['긴팔 티셔츠', /긴팔|9부|히트텍|티셔츠|T(\(|$)/]];
  const guessKind = nm => { const s = String(nm || ''); const k = (s && NAME_KIND.find(x => x[1].test(s))) || (s && KIND_WORD.find(x => x[1].test(s))); return k ? k[0] : ''; };

  // ---------- 저장 항목 ----------
  const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  function clean(x) {
    if (!x || typeof x !== 'object') return null; const k = kindOf(x.kind); if (!k) return null;
    return { id: str(x.id, 40).replace(/[^\w-]/g, '') || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), kind: k.name, name: str(x.name, 40), size: str(x.size, 30), color: COLORS[x.color] ? x.color : '블랙', hex: /^#[0-9a-f]{6}$/i.test(x.hex) ? x.hex.toLowerCase() : COLORS[x.color] || COLORS.블랙,
      thick: [-1, 0, 1].includes(Number(x.thick)) ? Number(x.thick) : 0, brand: str(x.brand, 30), material: str(x.material, 160), code: str(x.code, 30), care: str(x.care, 60), note: str(x.note, 200), bought: dateOf(x.bought), img: okImg(x.img), cut: !!x.cut, photo: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.photo) && x.photo.length < 120000 ? x.photo : '', at: Number(x.at) || Date.now() };
  }
  function merge(a, b) { const m = new Map(a.map(x => [x.id, x])); b.map(clean).filter(Boolean).forEach(x => { const c = m.get(x.id); if (!c || x.at >= c.at) m.set(x.id, x); }); return [...m.values()]; }

  // ---------- 내 옷 코디 ----------
  function harmony(list) { // 낮을수록 잘 어울림
    let s = 0; const nm = list.map(x => x.color), lb = list.map(x => lab(x.hex)), acc = [...new Set(nm.filter(n => !NEUTRAL.has(n)))];
    if (acc.length === 1) s -= .6; if (acc.length >= 2) s += 2.2 * (acc.length - 1);
    const Ls = lb.map(x => x[0]); if (list.length > 2 && Math.max(...Ls) - Math.min(...Ls) < 22) s += 1.2;
    const has = n => nm.includes(n); if (has('블랙') && has('네이비')) s += .7; if (has('블랙') && has('브라운')) s += .7;
    return s;
  }
  function fit(it, slot, f, s) {
    const k = kindOf(it.kind); if (k.slot !== slot) return 99;
    const a = k.from + it.thick, b = k.to + it.thick, far = f.step < a ? a - f.step : f.step > b ? f.step - b : 0;
    let p = far * 2.5 + (k.styles.includes(f.style) ? 0 : f.style === 'formal' || f.style === 'sport' ? 8 : 4);
    if (slot === '신발' && (s.snow >= .5 || s.kind === 'snow') && !/부츠|트레킹화/.test(it.kind)) p += 3;
    if (slot === '신발' && s.mm >= 5 && it.kind === '레인 부츠') p -= 1; if (slot === '신발' && it.kind === '레인 부츠' && s.mm < 1) p += 5;
    return p;
  }
  /** 추천 f(outfit 결과)의 각 자리를 내 옷으로 채운 조합들. 맞는 옷이 없는 자리는 추천 그대로 둠 */
  function combos(closet, f, s) {
    const slots = f.items.map(i => i.slot), pool = slots.map(sl => closet.map(it => ({ it, p: fit(it, sl, f, s) })).filter(x => x.p <= 5.2).sort((a, b) => a.p - b.p).slice(0, 7));
    if (pool.every(x => !x.length)) return [];
    const out = []; (function go(i, cur, p) { if (i === slots.length) { out.push({ cur, p }); return; } if (!pool[i].length) return go(i + 1, cur.concat(null), p); pool[i].forEach(x => go(i + 1, cur.concat(x.it), p + x.p)); })(0, [], 0);
    const acc = closet.filter(x => kindOf(x.kind).slot === '소품');
    return out.map(c => ({ cur: c.cur, score: c.p + harmony(c.cur.map((x, i) => x || f.items[i]).map(x => ({ color: x.color, hex: x.hex }))) })).sort((a, b) => a.score - b.score).slice(0, 12).map(c => {
      const base = c.cur.map((x, i) => x || f.items[i]);
      const extra = ['목도리', '모자', '장갑', '가방', '넥타이'].map(n => acc.filter(a => a.kind === n && f.step >= kindOf(n).from && kindOf(n).styles.includes(f.style)).map(a => ({ a, h: harmony(base.concat(a)) })).sort((x, y) => x.h - y.h)[0]).filter(Boolean).map(x => x.a).slice(0, 3);
      return { items: c.cur.map((x, i) => x ? { slot: slots[i], own: x, text: x.name || x.kind, color: x.color, hex: x.hex } : Object.assign({ missing: true }, f.items[i])), extra, why: why(base), score: Math.round(c.score * 10) / 10 };
    });
  }
  function why(list) {
    const acc = [...new Set(list.map(x => x.color).filter(n => !NEUTRAL.has(n)))], Ls = list.map(x => lab(x.hex)[0]), gap = Math.max(...Ls) - Math.min(...Ls);
    if (acc.length === 1) return `차분한 색 사이에서 ${acc[0]} 하나가 포인트가 돼요.`;
    if (acc.length > 1) return `${acc.join(', ')}이 함께 있어 색이 강해요. 소품은 무채색으로 눌러 주세요.`;
    return gap > 45 ? '차분한 색끼리 밝고 어두운 차이를 줘서 깔끔해요.' : '비슷한 톤으로 맞춰 차분해 보여요. 밝은 소품을 하나 더하면 좋아요.';
  }
  /** 추천 옷 하나(item)가 옷장에 있는지. have: 거의 같은 옷, like: 자리와 날씨는 맞지만 색이 다른 옷, 둘 다 없으면 kinds에 대신 입을 만한 종류 */
  function match(closet, item, f, s) {
    const l = closet.map(it => ({ it, p: fit(it, item.slot, f, s) })).filter(x => x.p <= 5.2), a = lab(item.hex);
    const near = l.map(x => { const b = lab(x.it.hex); return { it: x.it, d: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), p: x.p }; }).sort((x, y) => x.d + x.p * 6 - y.d - y.p * 6)[0];
    const mid = k => Math.abs((k.from + k.to) / 2 - f.step);
    const kinds = KIND.filter(k => k.slot === item.slot && f.step >= k.from && f.step <= k.to && k.styles.includes(f.style) && !/치마|레인 부츠/.test(k.name)).sort((x, y) => mid(x) - mid(y)).slice(0, 3).map(k => k.name);
    return { have: near && near.d < 24 ? near.it : null, like: near && near.d >= 24 ? near.it : null, kinds };
  }
  /** 그림에 내 옷 색·모양 반영 */
  function figOf(f, c) {
    const g = Object.assign({}, f.fig), by = n => c.items.find(i => i.slot === n), o = by('겉옷'), t = by('상의'), b = by('하의'), s = by('신발'), e = c.extra[0];
    if (o) { g.cOuter = o.hex; if (o.own) g.outer = { 롱패딩: 'long-puffer', 숏패딩: 'puffer', '경량 패딩': 'puffer', 코트: 'coat', 트렌치코트: 'coat' }[o.own.kind] || 'jacket'; }
    if (t) { g.cTop = t.hex; if (t.own) g.shortTop = /반팔|민소매/.test(t.own.kind); } if (b) { g.cBottom = b.hex; if (b.own) g.shortBottom = b.own.kind === '반바지'; } if (s) { g.cShoes = s.hex; if (s.own) g.boots = /부츠/.test(s.own.kind); } if (e) g.cPoint = e.hex;
    return g;
  }
  const api = { MAKERS: BRAND.map(b => b[0]), SLOTS, KIND, kindOf, CATS, catOf, dateOf, COLORS, colorName, dominant, parseLabel, parseAll, mergeLabels, productNo, styleNo, brandOf, imagePlans, onModel, okImg, uqColor, AUTO, searchLinks, guessKind, clean, merge, combos, match, figOf, harmony };
  root.WearCloset = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
