# WearCast v2
내 위치의 오늘~글피 날씨로 옷차림과 색 조합을 추천하는 PWA. 서버·로그인·API 키 없음.
- index.html / style.css / app.js(화면·통신) / logic.js(계산) / sw.js(오프라인) / manifest / icons
- 날씨·도시 검색: Open-Meteo (비상업적 무료, CC BY 4.0 출처 표시 필요)
- 주소: https://jaysrhee-star.github.io/wearcast/ (GitHub Pages, main 브랜치 루트). 주소와 저장 키를 바꾸면 기기의 옷장이 이어지지 않음
- 저장 키: localStorage `wearcast.v1` = {act, sens, last}. 버전을 올려도 키를 바꾸지 말 것
- 버전 올리기: app.js의 VER, sw.js의 CACHE를 함께 변경
- 테스트: `node tests/logic.test.js`

v1.1: PIN 잠금. localStorage `wearcast.pin` = {on, salt, hash(PBKDF2-SHA256 150000), len, fails, until}. 첫 실행 때 설정(건너뛰기 가능), 1분 넘게 떠나면 다시 잠금. 위치 확인은 잠금을 푼 뒤 시작.

v2: 내 옷장. localStorage `wearcast.closet` = {v:1, items:[{id, kind, name, size, color, hex, thick, brand, material, code, care, note, photo(320px JPEG), at}]}. closet.js(라벨 해석·색·코디 계산), ocr.js(Tesseract.js 7.0.0, jsDelivr에서 필요할 때만 내려받음, 사진은 기기 밖으로 보내지 않음). 테스트: node tests/closet.test.js
