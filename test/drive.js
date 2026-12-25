/* Google Drive 보관. 사용자의 Google 계정에 만든 Apps Script 웹앱과만 통신함
   주소 형식: https://script.google.com/macros/s/…/exec#열쇠  (# 뒤는 서버 주소로 전송되지 않고 본문에만 넣음) */
(function (root) {
  'use strict';
  const URL_RE = /^(https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}\/exec)(?:#([\w-]{20,}))?$/;
  const newKey = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => A[b % A.length]).join(''); };
  function parse(s) { const m = URL_RE.exec(String(s || '').trim()); return m ? { url: m[1], key: m[2] || '' } : null; }
  // Google에 붙여넣을 스크립트. 'WearCast 백업' 폴더의 파일만 다룸
  const script = key => `// WearCast 옷장을 내 Google Drive에 보관하는 스크립트
var KEY = '${key}';            // 이 앱만 아는 열쇠. 다른 사람에게 보여 주지 마세요
var FOLDER = 'WearCast 백업', NAME = 'WearCast-옷장.json', KEEP = 14; // 날짜별 사본은 14개까지

function doPost(e) {
  var out;
  try {
    var q = JSON.parse(e.postData.contents);
    if (q.key !== KEY) out = { ok: false, error: 'key' };
    else if (q.op === 'load') out = load_();
    else if (q.op === 'save') out = save_(q);
    else out = { ok: true, ping: true };
  } catch (err) { out = { ok: false, error: String(err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function folder_() { var f = DriveApp.getFoldersByName(FOLDER); return f.hasNext() ? f.next() : DriveApp.createFolder(FOLDER); }
function file_(d, n) { var f = d.getFilesByName(n); return f.hasNext() ? f.next() : null; }
function load_() {
  var f = file_(folder_(), NAME); if (!f) return { ok: true, data: null, rev: '' };
  var d = JSON.parse(f.getBlob().getDataAsString('UTF-8')); return { ok: true, data: d, rev: d.rev || '' };
}
function save_(q) {
  if (!q.data || q.data.app !== 'wearcast' || !Array.isArray(q.data.items)) return { ok: false, error: 'data' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var now = load_(); if (now.rev && now.rev !== q.base) return { ok: false, error: 'newer', data: now.data, rev: now.rev };
    var d = folder_(), f = file_(d, NAME), day = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'), old = 'WearCast-옷장 ' + day + '.json';
    if (f && !file_(d, old)) f.makeCopy(old, d); // 그날 처음 바뀔 때 바뀌기 전 상태를 사본으로 남김
    q.data.rev = Utilities.getUuid(); q.data.savedAt = new Date().toISOString();
    var s = JSON.stringify(q.data); if (f) f.setContent(s); else d.createFile(NAME, s, 'application/json');
    var l = [], it = d.getFiles(); while (it.hasNext()) { var x = it.next(); if (/^WearCast-옷장 \\d{4}-\\d{2}-\\d{2}\\.json$/.test(x.getName())) l.push(x); }
    l.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; }).slice(KEEP).forEach(function (x) { x.setTrashed(true); });
    return { ok: true, rev: q.data.rev, savedAt: q.data.savedAt, count: q.data.items.length };
  } finally { lock.releaseLock(); }
}
`;
  const MSG = { key: '열쇠가 달라요. 앱에서 복사한 스크립트를 그대로 붙여넣고 새 버전으로 배포했는지 확인해 주세요.', access: 'Google이 로그인 화면을 보냈어요. 배포할 때 ‘액세스 권한이 있는 사용자’를 ‘모든 사용자’로 골랐는지 확인해 주세요.', net: '인터넷 연결이 불안정해 Google Drive에 연결하지 못했어요.', data: '저장할 내용이 올바르지 않아요.' };
  async function call(c, body) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 45000); let t;
    try { const r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ key: c.key }, body)), signal: ac.signal, credentials: 'omit' }); t = await r.text(); }
    catch (e) { throw Object.assign(new Error(MSG.net), { code: 'net' }); } finally { clearTimeout(tm); }
    let j; try { j = JSON.parse(t); } catch (e) { throw Object.assign(new Error(MSG.access), { code: 'access' }); }
    if (!j.ok && j.error !== 'newer') throw Object.assign(new Error(MSG[j.error] || `Google Drive에서 오류가 났어요. (${String(j.error).slice(0, 100)})`), { code: j.error });
    return j;
  }
  root.WearDrive = { parse, script, newKey, call };
})(window);
