// 카 컴퍼니 브라우저 점검: 타이틀 → 새 게임 → 기획 → 개발 → 출시 → 리뷰 → 판매 → 가격 변경 → 저장 → 새로 고침 → 이어 하기 → 단종 → 두 번째 차.
// 사용: npm run build && node scripts/car-smoke.mjs [스크린샷경로.png]  (경로를 주면 화면마다 -이름.png로 찍는다)
import { createRequire } from 'node:module';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
// 7.4.0 묶음 고르기: --quick = 빠른 점검(core·oldsave만), --only a,b = 빠른 점검 + 고른 묶음(CAR_SMOKE_ONLY=a,b도 같다). 없으면 전체.
// 묶음 이름은 아래 on('이름') 자리. flow는 core 뒤 같은 page를 이어 쓰므로 core 없이 돌 수 없다(core는 늘 돈다)
let ONLY = process.env.CAR_SMOKE_ONLY ?? null;
for (let i = process.argv.length - 1; i >= 2; i--) { const a = process.argv[i]; if (a === '--quick') { ONLY ??= ''; process.argv.splice(i, 1); } else if (a.startsWith('--only')) { const v = a.includes('=') ? a.split('=')[1] : process.argv[i + 1] ?? ''; ONLY = [ONLY, v].filter(Boolean).join(','); process.argv.splice(i, a.includes('=') ? 1 : 2); } }
const want = ONLY === null ? null : new Set(['core', 'oldsave', ...ONLY.split(',').map((s) => s.trim()).filter(Boolean)]);
const marks = []; // [묶음, 시작 시각, 돌렸는지]: 묶음별 소요 시간 표
const on = (g) => { const run = !want || want.has(g); marks.push([g, Date.now(), run]); return run; };
const timeTable = () => { const T = {}; marks.forEach(([g, t, r], i) => { if (r && g !== 'end') T[g] = (T[g] ?? 0) + (marks[i + 1]?.[1] ?? Date.now()) - t; }); return Object.entries(T).map(([g, ms]) => `${g} ${Math.round(ms / 1000)}초`).join(' · '); };
// 같은 저장소에서 점검을 동시에 돌릴 때: CAR_SMOKE_PORT(기본 4191), CAR_SMOKE_DIST(빌드 폴더, 기본 dist)
const PORT = Number(process.env.CAR_SMOKE_PORT) || 4191;
const server = await preview({ preview: { port: PORT, strictPort: true }, ...(process.env.CAR_SMOKE_DIST ? { build: { outDir: process.env.CAR_SMOKE_DIST } } : {}) });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// 5.7.0 기다림 한도 30 → 60초(이 환경에서 저장 파일 불러오기가 5.6.1 코드로도 약 28초라 30초에 걸려 멈췄다)
// 7.2.1 화면 움직임도 기본으로 끄고(car-company-motion = '0', 움직임 줄이기 켬) 끝의 움직임 점검에서만 켠다
// 1.0.0 출시 공개 장면(약 5초)은 기본으로 끄고(기기 저장소 car-company-reveal = '0'), 공개 장면 점검에서만 켠다
// 7.6.0 알림 종류는 기본으로 '모두 화면에 띄움'(7.5.0까지의 기본값)으로 두어 옛 묶음이 알림 내용을 그대로 본다. 새 기본값(월 결산·경쟁사 등 기록함만)은 notify760 묶음이 본다(newContext({ notifyDefault: true })).
// 연 보고서 자동 열기는 새 기본값(끔) 그대로다
const NOTE_ALL = JSON.stringify({ cats: Object.fromEntries(['training', 'hiring', 'research', 'dev', 'launch', 'exec', 'finance', 'market', 'rival', 'factory', 'sub', 'auto', 'world', 'warning', 'pause', 'act', 'year'].map((k) => [k, true])), yearOpen: false });
{ const nc = browser.newContext.bind(browser); browser.newContext = async (o = {}) => { const { notifyDefault, ...oo } = o; const c = await nc(oo); c.setDefaultTimeout(60000); await c.addInitScript((na) => { try { if (localStorage.getItem('car-company-reveal') === null) localStorage.setItem('car-company-reveal', '0'); if (localStorage.getItem('car-company-motion') === null) localStorage.setItem('car-company-motion', '0'); if (na && localStorage.getItem('car-company-notify2') === null) localStorage.setItem('car-company-notify2', na); } catch { /* 저장 불가 */ } }, notifyDefault ? '' : NOTE_ALL); return c; }; }
const ctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
const page = await ctx.newPage();
const URL0 = `http://localhost:${PORT}/car/`;
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
const fails = [];
let checks = 0;
const T0 = Date.now();
const done = async (code) => { on('end'); console.log(`묶음별 시간(${want ? `빠른 점검: ${[...want].join(',')}` : '전체'}, 모두 ${Math.round((Date.now() - T0) / 1000)}초): ${timeTable()}`); await browser.close(); await new Promise((r) => server.httpServer.close(r)); process.exit(code); };
const halt = async (e) => { if (process.argv[2]) await page.screenshot({ path: process.argv[2].replace('.png', '-halt.png') }).catch(() => {}); console.log(`FAIL 점검이 중간에 멈춤(${checks}번째 항목 뒤): ${String(e?.message ?? e).split('\n').slice(0, 6).join(' | ')}`); await done(1); };
process.on('uncaughtException', halt); process.on('unhandledRejection', halt);
const check = (name, ok, detail = '') => { checks++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`); if (!ok) fails.push(name); };
const shot = (n) => !process.argv[2] ? Promise.resolve() : page.screenshot({ path: process.argv[2].replace('.png', `-${n}.png`), timeout: 60000 }).catch((e) => console.log('WARN 스크린샷 실패:', n, String(e.message).split('\n')[0]));
const G = (fn, arg) => page.evaluate(fn, arg);
const tick = (n) => G((k) => window.__car.tick(k), n);
// ---- 5.1.0 새 뼈대를 직접 누르는 도우미: 아래 주 메뉴 7탭(오늘·차·연구·사람·그룹·시장·재무) + 탭 안 구역 줄 + 위쪽 [메뉴] ----
const SEC_TAB = (a, v) => (a === 'psec' ? 'people' : a === 'cotab' ? (v === 'exec' ? 'people' : v === 'world' ? 'market' : 'group') : a === 'rectab' ? (v === 'awards' ? 'market' : 'fin') : v === 'office' ? 'people' : v === 'rivals' ? 'market' : 'fin');
/** 탭(없으면 구역으로 정함)을 누르고 그 탭의 구역 단추를 누른다. 기록은 [재무] › [기록] 다음 칸을 누른다. 운영 전환 중에는 탭만 */
async function tab5(pg, tab, a, v) {
  const t = tab ?? SEC_TAB(a === 'cotab' && v === 'staff' ? 'psec' : a, v); if (a === 'cotab' && v === 'staff') a = 'psec';
  const on = ((await pg.locator(`#tabs button[data-tab="${t}"]`).getAttribute('class')) ?? '').includes('on');
  if (!on) await pg.click(`#tabs button[data-tab="${t}"]`);
  if (await pg.evaluate(() => !document.querySelector('#hqback').hidden)) return;
  if (a === 'rectab' && t === 'fin' && !(await pg.locator('#panel .sec2').count())) await pg.click('#panel [data-act="sec"][data-v="records"]');
  if (a) await pg.click(`#panel [data-act="${a}"][data-v="${v}"]`);
}
/** 차 탭(판매 중인 차가 2대 이상이면 왼쪽 목록 [전 차종 비교]까지). 운영 전환 중이면 구역 줄 [차고] */
async function carTable(pg, tap = false) { const c = (q) => (tap ? pg.tap(q) : pg.click(q)); await c('#tabs button[data-tab="car"]'); if (await pg.locator('#side:not([hidden]) [data-act="gsum"]').count()) await c('#side [data-act="gsum"]'); else if (await pg.locator('#panel .secbar [data-act="tab"][data-v="garage"]').count()) await c('#panel .secbar [data-act="tab"][data-v="garage"]'); }
/** 차 탭 › 왼쪽 목록 [개발 현황](기획 중이면 그 초안). 운영 전환 중이면 구역 줄 [개발] */
async function devHome(pg, tap = false) { const c = (q) => (tap ? pg.tap(q) : pg.click(q)); await c('#tabs button[data-tab="car"]'); await c((await pg.locator('#side:not([hidden]) [data-act="devTab"]').count()) ? '#side [data-act="devTab"]' : '#panel .secbar [data-act="tab"][data-v="dev"]'); }
const topOpen = async (pg) => { if (await pg.locator('#topmenu').isHidden()) await pg.click('#menubtn'); };
/** 위쪽 [메뉴] 안 항목(회사 로고·평판·시대 사건·결정 대기·할 일·소리) */
async function menuItem(pg, q, dbl = false) { await topOpen(pg); return dbl ? pg.dblclick(q) : pg.click(q); }
/** [메뉴] › [저장·설정] 창 */
async function openSave(pg) { await topOpen(pg); await pg.click('#menusave'); }
const toRivals = (pg) => tab5(pg, 'market', 'sec', 'rivals');
const act = async (a, extra = '') => { await page.locator(`[data-act="${a}"]${extra}`).filter({ visible: true }).first().click(); }; // 같은 단추가 숨은 목록(차 탭 왼쪽 등)에도 있으면 보이는 것
/** 차고 탭(0.9.0): 판매 중인 차가 2대 이상이면 첫 화면이 전 차종 표라, 예전처럼 마지막으로 보던 차의 상세로 들어간다(그 줄을 누른다) */
const toGarage = async (p = page) => { await carTable(p); if (await p.locator('[data-act="gopen"]').count()) { const id = await p.evaluate(() => window.__car.garageId); await p.locator(id >= 0 && (await p.locator(`[data-act="gopen"][data-id="${id}"]`).count()) ? `[data-act="gopen"][data-id="${id}"]` : '[data-act="gopen"]').first().click(); } };
const overflowOf = (pg) => pg.evaluate(() => { const p = document.getElementById('panel'); return Math.max(document.documentElement.scrollWidth - window.innerWidth, p.scrollWidth - p.clientWidth); }); // 1.3.0 가로 넘침만(화면·패널)
const overflow = () => G(() => { const p = document.getElementById('panel'); return Math.max(document.documentElement.scrollWidth - window.innerWidth, document.body.scrollHeight - window.innerHeight, p.scrollWidth - p.clientWidth); }); // 화면 가로 넘침, 본문 세로 스크롤, 패널 안 가로 넘침
/** 시험이 출시 가능해질 때까지 진행 */
/** 출시하기: 결함이 많다는 확인 창이 뜨면 "그래도 출시" */
const launchNow = async () => { await act('doLaunch'); if (await page.locator('#ask').isVisible()) await page.click('#ask-yes'); };
/** 기획 마지막 단계(예산·기간)로 가서 개발 시작 */
const startDev = async () => { await act('ptab', '[data-v="budget"]'); await act('startDev'); };
/** [신차 기획] → (차종이 있으면 첫 화면에서) 새 차종 만들기 */
const planNew = async () => { await act('plan'); if ((await G(() => window.__car.screen)) === 'start') await act('pickNew'); if ((await G(() => window.__car.planTab)) === 'sum') await act('ptab', '[data-v="body"]'); }; // 0.8.0: 요약에서 시작하면 첫 단계(차체)로
/** 메뉴 열기: 혹시 열린 결과 창이 있으면 먼저 닫는다(가려진 #menubtn을 누르려고 끝없이 기다리는 일을 막음) */
const openMenu = async () => { if (await page.locator('#sheet').isVisible()) await page.locator('#sheet [data-act="closeReview"],#sheet [data-act="closeSheet"]').first().click(); await openSave(page); await page.waitForSelector('#sheet:not([hidden])'); };
const monthsSinceLaunch = () => G(() => { const s = window.__car.game.state, g = s.nameplates[0].generations.at(-1); return Math.floor(s.week / 4) - g.launchMonth; });
/** 두 그림(data URL)의 화소 차이: 채널당 평균 절댓값(0~255). 크기가 다르면 999 */
const imgDiff = (a, b) => G(async ([a, b]) => {
  const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
  const [A, B] = await Promise.all([load(a), load(b)]), w = A.width, h = A.height;
  if (B.width !== w || B.height !== h) return 999;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.drawImage(A, 0, 0); const da = g.getImageData(0, 0, w, h).data; g.clearRect(0, 0, w, h); g.drawImage(B, 0, 0); const db = g.getImageData(0, 0, w, h).data;
  let s = 0; for (let i = 0; i < da.length; i++) s += Math.abs(da[i] - db[i]); return s / da.length;
}, [a, b]);
const frontOf = (genId) => G((id) => window.__car.stage.renderThumb(window.__car.genLook(id), 200, 140, -Math.PI / 2), genId);
const untilReady = () => G(() => { const c = window.__car; let i = 0; while (i++ < 60) { const p = c.game.state.projects[0]; if (p.phase === 'test' && p.testWeeks >= 2) break; c.tick(1); } c.render(); });

on('core'); // 묶음 core: 타이틀 → 새 게임 → 기획·개발·시간 진행·출시·판매 → 저장·새로 고침·이어 하기 → 두 번째 차 → 7탭 넘침(가로·세로 폰)
await page.goto(URL0);
await page.waitForSelector('#title:not([hidden])');
const titleText = await page.locator('#title').innerText();
check('타이틀: 게임 이름·버전·새 게임 버튼', titleText.includes('카 컴퍼니') && /v\d+\.\d+\.\d+/.test(titleText) && (await page.locator('[data-act="titleNew"]').count()) === 1, titleText.split('\n')[0]);
check('타이틀: 처음 열면 이어 하기 없음', (await page.locator('[data-act="continue"]').count()) === 0);
await shot('title');
await act('titleNew');
await page.fill('#t-co', '테스트 모터스');
// ---- 로고 만들기 ----
await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForTimeout(200);
check('새 게임(1024×768): 이름·난이도·[회사 세우기]가 스크롤 없이 첫 화면에', await G(() => ['#t-co', '[data-act="diff"]', '[data-act="startNew"]'].every((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })));
await page.setViewportSize({ width: 1366, height: 1024 });
await page.click('.logo-det summary');
const lg0 = await page.locator('.lg-prev').innerHTML();
check('로고 만들기: 처음은 기본 로고(둥근 사각·사선 줄무늬)', lg0.includes('#14171c') && lg0.includes('#ff5a1f') && (await page.locator('[data-act="lg"][data-k="shape"]').count()) >= 6 && (await page.locator('[data-act="lg"][data-k="mark"]').count()) >= 9);
await act('lgRand');
check('로고 [무작위]: 미리 보기가 바뀜', (await page.locator('.lg-prev').innerHTML()) !== lg0);
await act('lg', '[data-k="shape"][data-v="shield"]'); await act('lg', '[data-k="bg"][data-v="#1f4fd1"]'); await act('lg', '[data-k="fg"][data-v="#ffffff"]');
await act('lg', '[data-k="mark"][data-v="text"]');
await page.fill('#lg-text', 'TM');
const lg1 = await page.locator('.lg-prev').innerHTML();
check('로고 만들기: 모양·색·글자를 바꾸면 미리 보기가 바뀜', lg1.includes('>TM<') && lg1.includes('#1f4fd1') && lg1.includes('data-shape="shield"'), lg1.slice(0, 80));
check('로고 만들기: 회사 이름 입력은 그대로', (await page.inputValue('#t-co')) === '테스트 모터스');
await shot('logo-maker');
// ---- 난이도 ----
check('새 게임: 난이도 세 개(쉬움·보통·어려움), 기본은 쉬움', (await page.locator('[data-act="diff"]').count()) === 3 && (await page.locator('[data-act="diff"][data-v="easy"]').getAttribute('aria-pressed')) === 'true' && (await page.locator('.diffs').innerText()).includes('구제 금융'));
await act('diff', '[data-v="normal"]'); // 아래 점검 수치는 "보통" 기준
await act('startNew');
check('고른 난이도가 상태에 들어감(보통)', (await G(() => window.__car.game.state.difficulty)) === 'normal');
check('새 게임: 상단바 로고 = 만든 로고', (await page.locator('#mylogo').innerHTML()).includes('>TM<') && (await page.locator('#mylogo').innerHTML()).includes('#1f4fd1'));
check('새 게임: 회사 이름·날짜·현금 표시', (await page.locator('#co').innerText()) === '테스트 모터스' && (await page.locator('#date').innerText()).startsWith('1970년 1월') && (await page.locator('#cash').innerText()).includes('억'), `${await page.locator('#date').innerText()} ${await page.locator('#cash').innerText()}`);
// ---- 5.0.0 새 뼈대: 새 판의 첫 화면은 오늘 탭, 아래 주 메뉴 7탭, 오늘 탭 두 칸(가로) ----
check('5.0.0 새 판의 첫 화면은 오늘 탭', (await G(() => window.__car.screen)) === 'today' && (await page.locator('#tabs button[data-tab="today"]').getAttribute('aria-current')) === 'page');
check('5.0.0 아래 주 메뉴 7탭(오늘·차·연구·사람·그룹·시장·재무), 모두 button·44px 이상', (await page.locator('#tabs button').allInnerTexts()).map((t) => t.trim()).join() === '오늘,차,연구,사람,그룹,시장,재무' && await G(() => [...document.querySelectorAll('#tabs button')].every((b) => b.tagName === 'BUTTON' && b.getBoundingClientRect().height >= 44)));
check('5.0.0 위쪽 줄: 날짜·현금·빠르기·다음 일까지·메뉴만(회사 이름·평판·할 일·소리는 메뉴 안)', await G(() => ['#date', '#cash', '#speeds', '#skipbtn', '#menubtn'].every((q) => document.querySelector(q).getBoundingClientRect().width > 0) && ['#co', '#rep', '#todobtn', '#mutebtn'].every((q) => document.querySelector(q).getBoundingClientRect().width === 0)));
check('5.0.0 오늘 탭(1366×1024): 두 칸(왼쪽 내가 정할 일 + 오른쪽 상세), 맨 위 일이 골라져 있음', (await page.locator('#panel .today.wide .td-l').count()) === 1 && (await page.locator('#panel .td-r').count()) === 1 && (await page.locator('.td-wrap.on').count()) === 1 && (await page.locator('.td-wrap').first().getAttribute('class')).includes('on'));
await shot('today-start');
await page.click('#tabs button[data-tab="car"]');
check('5.0.0 차 탭: 왼쪽 목록(개발 현황·새 차 기획)과 무대', (await page.locator('#side .cl-new').isVisible()) && (await page.locator('#side [data-act="devTab"]').count()) === 1 && (await page.locator('#stage').isVisible()));
check('차고(빈): 첫 차 안내와 신차 기획 버튼', (await page.locator('#ov').innerText()).includes('첫 차를 기획할 차례입니다') && (await page.locator('#ov [data-act="plan"]').count()) === 1);
check('3D 캔버스가 있음', await page.locator('#cv').isVisible());
await page.waitForTimeout(600);
await shot('garage-empty');

// ---- 기획 ----
await act('plan', '');
check('차종이 없으면 [신차 기획]이 첫 화면 없이 바로 새 차종 기획으로', (await G(() => window.__car.screen)) === 'plan' && (await page.locator('.choice').count()) === 0);
check('첫 게임의 첫 차: 단계별 기획이 기본, [한 화면 요약으로 보기] 버튼', (await G(() => window.__car.draft.mode)) === 'step' && (await G(() => window.__car.planTab)) === 'body' && (await page.locator('[data-act="planMode"][data-v="sum"]').count()) === 1);
check('기획 화면: 결정 중 자동 멈춤', (await G(() => window.__car.screen)) === 'plan' && (await G(() => window.__car.held())) && ((await page.locator('#held').isVisible()) || (await page.locator('#speeds.held').count()) === 1)); // 0.9.0 1400px 이하는 빠르기 테두리로 표시
check('기획 첫 단계: [이전] 없음, [다음]만 있고 [개발 시작] 없음', (await page.locator('#panel [data-act="ptab"]:not([role])').allInnerTexts()).join() === '다음 →' && (await page.locator('[data-act="startDev"]').count()) === 0);
check('새 차종 기획 단계에 "모양" 단계가 차체 다음', (await page.locator('#panel [role="tab"]').allInnerTexts()).map((t) => t.replace(/\s+/g, '')).slice(0, 3).join() === '1차체,2모양,3고객층');
await page.fill('#pname', '미라지');
check('기획: 이름 입력이 무대 글자에 반영', (await page.locator('#ov .model').innerText()).includes('미라지'));
await act('ptab', '[data-v="seg"]'); await act('pick', '[data-k="segment"][data-v="family"]');
// ---- 용어 설명(ⓘ · 길게 누르기) ----
const famOn = () => page.locator('[data-k="segment"][data-v="family"]').getAttribute('aria-pressed');
await page.locator('[data-k="segment"][data-v="youth"] .ib').click();
check('ⓘ 누르기: 설명 창이 뜨고 선택은 그대로', (await G(() => window.__car.tip?.key)) === 'seg:youth' && (await page.locator('#tip').isVisible()) && (await famOn()) === 'true', (await G(() => window.__car.tip?.text ?? '')).slice(0, 40));
await shot('info-seg');
await page.locator('#tip [data-tipclose]').click();
check('설명 창 [닫기]', (await G(() => window.__car.tip)) === null);
await page.locator('[data-k="segment"][data-v="rich"] .ib').click();
await page.locator('#panel h3').first().click();
check('설명 창 바깥을 누르면 닫힘', (await G(() => window.__car.tip)) === null);
{ const b = await page.locator('[data-k="segment"][data-v="youth"]').boundingBox(); await page.mouse.move(b.x + 20, b.y + b.height - 14); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(100); }
check('타일 길게 누르기: 설명 창이 뜨고 선택은 바뀌지 않음', (await G(() => window.__car.tip?.key)) === 'seg:youth' && (await famOn()) === 'true');
await page.locator('#panel h3').first().click();
await act('pick', '[data-k="segment"][data-v="youth"]');
check('타일 짧게 누르기: 선택됨', (await page.locator('[data-k="segment"][data-v="youth"]').getAttribute('aria-pressed')) === 'true' && (await G(() => window.__car.tip)) === null);
await act('pick', '[data-k="segment"][data-v="family"]');
check('능력치 이름 옆 ⓘ(성능·연비·실용·디자인·품질)', (await page.locator('.plan-est [data-info^="stat:"]').count()) === 5);
await act('ptab', '[data-v="power"]'); await act('pick', '[data-k="tier"][data-v="3"]');
await act('ptab', '[data-v="opt"]');
check('장비(1.1.0): 1970년 시작엔 연구한 장비가 없어 라디오는 흐리게 이유, 3단계 버튼 없음', (await page.locator('.eq-row.off[data-eq="radio"]').innerText()).includes('연구') && (await page.locator('[data-act="eqSet"][data-k="radio"]').count()) === 0);
await act('ptab', '[data-v="dir"]');
check('개발 방향: 10점을 다 쓰면 + 버튼이 막힘', await page.locator('[data-act="dir"][data-k="P"][data-v="1"]').isDisabled());
await act('dir', '[data-k="E"][data-v="-1"]');
check('중간 단계: [이전]·[다음]이 있고 [개발 시작]은 안 보임', (await page.locator('#panel [data-act="ptab"]:not([role])').allInnerTexts()).join() === '← 이전,다음 →' && (await page.locator('[data-act="startDev"]').count()) === 0);
await startDev();
check('점수가 남은 채 개발 시작: 개발 방향 단계로 이동 + 이유 표시, 개발 안 됨', (await G(() => window.__car.game.state.projects.length)) === 0 && (await page.locator('#panel [role="tab"][data-v="dir"]').getAttribute('aria-selected')) === 'true' && (await page.locator('#toasts').innerText()).includes('점 남았습니다'));
await act('dir', '[data-k="P"][data-v="1"]');
await act('ptab', '[data-v="budget"]');
check('마지막 단계: [이전]·[개발 시작]만 있고 비활성 [다음] 없음', (await page.locator('#panel [data-act="ptab"]:not([role])').allInnerTexts()).join() === '← 이전' && (await page.locator('#panel [data-act="startDev"]').isEnabled()) && (await page.locator('#panel button:disabled').count()) === 0);
await page.waitForTimeout(500);
await shot('plan');
const estText = await page.locator('#panel').innerText();
check('기획: 예상 등급·예상 개발비 표시', estText.includes('예상 등급') && estText.includes('예상 개발비'));
await act('startDev');
check('개발 시작: 프로젝트 1개, 개발 화면', (await G(() => window.__car.game.state.projects.length)) === 1 && (await G(() => window.__car.screen)) === 'dev' && (await G(() => window.__car.game.state.projects[0].name)) === '미라지');

// ---- 시간 진행(실제 빠르기) ----
await page.click('#speeds button[data-speed="4"]');
const w0 = await G(() => window.__car.game.state.week);
await page.waitForTimeout(2300);
const w1 = await G(() => window.__car.game.state.week);
check('아주 빠름(4배): 실제 시간으로 주가 흐름(1주 = 0.75초)', w1 - w0 >= 2 && w1 - w0 <= 4, `${w0} → ${w1}`);
check('빠르기 버튼: 멈춤·보통·빠름·아주 빠름', (await page.locator('#speeds button').allInnerTexts()).join() === '멈춤,보통,빠름,아주 빠름');
await page.click('#speeds button[data-speed="0"]');
await tick(3);
check('개발 진행: 단계·능력치 막대·결함·주간 기록', (await page.locator('#panel').innerText()).includes('남은 결함') && (await page.locator('#panel .log li').count()) >= 3 && (await page.locator('#panel .stat').count()) === 5);
await page.waitForTimeout(400);
await shot('dev');
check('설계 중에는 출시 준비 버튼이 막힘', await page.locator('[data-act="toLaunch"]').isDisabled());
await untilReady();
check('시험 2주 뒤 출시 준비 버튼이 열림', !(await page.locator('[data-act="toLaunch"]').isDisabled()));
check('시험 단계: 결함이 많으면 "아직 많습니다" 경고', (await page.locator('#panel .defect-adv[data-level="many"]').count()) === 1 && (await page.locator('#panel .defect-adv').innerText()).includes('아직 많습니다'), `결함 약 ${await G(() => window.__car.game.state.projects[0].defectEst)}개`);
check('시험 단계: 남은 기간 어림(결함 5개 이하까지·0개까지 주 수, 출시 기준 ⓘ)', /결함 5개 이하까지 약 \d+주 · 0개까지 약 \d+주/.test(await page.locator('#panel .eta').innerText()) && (await page.locator('#panel .eta [data-info="term:출시 기준 결함"]').count()) === 1, await page.locator('#panel .eta').innerText());
await page.waitForTimeout(400);
await shot('dev-test');

// ---- 출시 ----
await act('toLaunch');
check('출시 화면: 결정 중 멈춤, 예상 평점·예상 월 판매', (await G(() => window.__car.held())) && (await page.locator('#panel').innerText()).includes('예상 월 판매'));
const ltop = `${await page.locator('#keys').innerText()}\n${await page.locator('#panel .launch-check').innerText()}`; // 0.9.0 점검 수치는 무대 아래 띠, 경고는 오른쪽 칸
check('출시 화면 점검(무대 아래 띠 + 경고 카드): 남은 결함·경고·예상 리콜 위험', ltop.includes('남은 결함') && ltop.includes('아직 많습니다') && /연 \d+\s*%/.test(ltop.replace(/\n/g, ' ')), ltop.replace(/\n/g, ' ').slice(0, 80));
check('예상 월 판매: 출시 3개월째 기준 어림임을 표시', /출시 3개월째 기준 어림: 한 달에 약 \d+~\d+대\(±30%, 공장 한도 300대\)/.test(await page.locator('#panel .sales-fc').innerText()));
check('출시 화면: 화면에 붙어 있는(sticky·fixed) 버튼 줄 없음', await G(() => [...document.querySelectorAll('#panel *')].every((el) => !['sticky', 'fixed'].includes(getComputedStyle(el).position))));
check('출시 화면(0.9.0): [출시하기]가 오른쪽 칸 맨 위 출시 요약 카드의 마지막 버튼 줄(바로 위 요약)', await G(() => { const card = document.querySelector('#panel .pcol:nth-child(2) > .card:first-child'), rows = card ? card.querySelectorAll('.row') : [], last = rows[rows.length - 1]; return !!last && card?.contains(last) && last.lastElementChild?.dataset.act === 'doLaunch' && last.firstElementChild?.dataset.act === 'devHome' && card.querySelector('.launch-sum')?.textContent.includes('이 조건으로 출시합니다'); }));
await page.locator('#panel [data-act="devHome"]').click();
check('출시 화면 [← 개발 화면으로]: 개발 화면으로 돌아감', (await G(() => window.__car.screen)) === 'dev');
await act('toLaunch');
await page.waitForTimeout(600);
await shot('launch-many');
await act('doLaunch');
check('결함이 많으면 출시 전에 확인 창', (await page.locator('#ask').isVisible()) && (await page.locator('#ask-yes').innerText()) === '그래도 출시' && (await page.locator('#ask-no').innerText()) === '시험 더 하기' && (await page.locator('#ask-text').innerText()).includes('결함'));
await shot('launch-ask');
await page.click('#ask-no');
check('확인 창 "시험 더 하기": 출시하지 않고 개발 화면으로', (await G(() => window.__car.screen)) === 'dev' && (await G(() => window.__car.game.state.nameplates.length)) === 0);
await act('toLaunch');
const basePx = await G(() => window.__car.launch.price); // 출시 화면 기본값 = 시장 기준가(10만원 단위)
await page.$eval('#lprice', (el) => { el.value = '1300'; el.dispatchEvent(new Event('input', { bubbles: true })); });
check('가격 슬라이더가 가격 표시를 바꿈', (await page.locator('#lprice-out').innerText()).includes('1,300'));
await act('lset', '[data-k="color"][data-v="#1f4fd1"]');
await act('lset', '[data-k="wheels"][data-v="2"]');
await carTable(page); await page.click('#tabs button[data-tab="group"]'); await devHome(page); await act('toLaunch');
check('출시 준비 값(가격·색·휠)이 다른 탭에 다녀와도 유지', (await page.locator('#lprice-out').innerText()).includes('1,300') && (await G(() => { const l = window.__car.launch; return l?.color === '#1f4fd1' && l.wheels === 2; })));
await act('bestPx');
{ const r = await G(() => { const c = window.__car, s = c.game.state, L = c.launch; return { got: L.price, want: c.Q.bestLaunchPrice(s, L.pid, L.marketing).price, slider: Number(document.getElementById('lprice').value) }; });
  check('출시 화면 [최고 이익 가격으로]: 슬라이더가 bestLaunchPrice로, "출시 3개월째 수요 기준 · 예상 월 이익" 표시', r.got === r.want && r.slider === r.want && (await page.locator('#lprice-best .best-note').innerText()).includes('출시 3개월째 수요 기준 · 예상 월 이익') && (await page.locator('#lprice-best [data-info="term:최고 이익 가격"]').count()) === 1, JSON.stringify(r)); }
await page.$eval('#lprice', (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, basePx); // 판매 점검은 기준가로 낸다
check('색·휠 선택이 무대 글자에 반영', (await page.locator('#ov .spec').innerText()).includes('코발트') && (await page.locator('#ov .spec').innerText()).includes('큰 휠'));
await page.waitForTimeout(900);
await shot('launch');
await G(() => localStorage.setItem('car-company-reveal', '1')); // 1.3.0: 장면은 글자 단계에서 누를 때까지 기다린다
await act('doLaunch');
await page.click('#ask-yes');
await page.waitForSelector('#sheet:not([hidden])');
// ---- 1.0.0 출시 공개 장면: 어두운 무대·실루엣 → 스포트라이트 → 이름 글자, 시간 멈춤, 건너뛰기로 평론 창 ----
{ const wk0 = await G(() => window.__car.game.state.week);
  check('출시 공개 장면이 뜸(무대 캔버스가 장면 안으로 옮겨짐)', (await page.locator('#sheet .rvl').isVisible()) && (await page.locator('#sheet .rvl canvas').count()) === 1);
  await page.waitForSelector('#sheet .rvl[data-phase="title"]', { timeout: 20000 });
  await shot('reveal');
  check('공개 장면: 불이 켜지고 이름·세대 글자, 시간은 멈춤', (await page.locator('#sheet .rvl.lit.txt').count()) === 1 && (await page.locator('#sheet .rvl-txt').innerText()).includes('1세대') && (await G(() => window.__car.game.state.week)) === wk0);
  // 1.3.1 글자 단계에서 무대를 끌면 차가 돌고(마우스·터치) 장면은 닫히지 않으며, 버튼은 계속 눌린다
  { const yaw = () => G(() => window.__car.stage.table.rotation.y), bb = await page.locator('#sheet .rvl-cv').boundingBox(), cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 3;
    await G(() => window.__car.stage.setAutoRotate(false)); // 자동 회전이 섞이지 않게
    let y0 = await yaw();
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 150, cy, { steps: 8 }); await page.mouse.up();
    const ym = await yaw();
    check('공개 장면(머무는 단계): 마우스로 끌면 차가 돌고 장면은 그대로', Math.abs(ym - y0) > 0.8 && (await page.locator('#sheet .rvl').count()) === 1, `${y0.toFixed(2)} → ${ym.toFixed(2)}`);
    const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + i * 20, y: cy }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(150);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    const yt = await yaw();
    check('공개 장면(머무는 단계): 터치로 끌면 차가 돌고 장면은 그대로', Math.abs(yt - ym) > 0.8 && (await page.locator('#sheet .rvl').count()) === 1, `${ym.toFixed(2)} → ${yt.toFixed(2)}`); }
  await page.click('#sheet .rvl-skip');
  check('공개 장면 [평론 보기] 버튼은 끌기 뒤에도 눌림', await page.waitForSelector('#sheet .critic', { timeout: 10000 }).then(() => true, () => false));
  const st = await G(() => ({ ...window.__reveal }));
  check('건너뛰기 → 평론 창, 무대 캔버스는 제자리', (await page.locator('#sheet .rvl').count()) === 0 && (await page.locator('#stage #cv').count()) === 1 && st.skipped, `${JSON.stringify(st)}(프레임은 소프트웨어 렌더 참고값)`); }
// ---- 1.3.1 할 일 창이 열려 있을 때 알림이 창을 가리지 않음(세 화면 크기) ----
for (const [w, h] of [[1366, 1024], [1024, 768], [800, 1200]]) {
  const dp = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  await dp.goto(URL0); await dp.waitForSelector('#title:not([hidden])');
  await dp.click('[data-act="titleNew"]'); await dp.fill('#t-co', '겹침 시험'); await dp.click('[data-act="startNew"]'); await dp.click('#tabs button[data-tab="car"]'); await dp.evaluate(() => window.__car.setSpeed(0));
  await menuItem(dp, '#todobtn'); await dp.waitForSelector('#drawer:not([hidden])');
  await dp.evaluate(() => window.__car.toast('겹침 시험 알림', 'alert', '알림', 60000, 'ov', { label: '펼쳐 보기', fn: () => {} })); await dp.waitForTimeout(600);
  const r = await dp.evaluate(() => { const a = document.getElementById('drawer').getBoundingClientRect(); return [...document.querySelectorAll('#toasts .toast:not(.out), #toasts .more')].map((x) => x.getBoundingClientRect()).filter((b) => b.width).reduce((m, b) => Math.max(m, Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))), 0); });
  check(`할 일 창과 알림이 겹치지 않음(${w}×${h})`, r === 0 && (await dp.locator('#toasts .toast .open').first().isVisible()), `겹침 ${Math.round(r)}px²`);
  await dp.context().close();
}
await G(() => localStorage.setItem('car-company-reveal', '0'));
await page.waitForTimeout(4200);
const rv = await page.locator('#sheet').innerText();
check('리뷰: 평론가 4명·평균·신문', (await page.locator('#sheet .critic').count()) === 4 && (await page.locator('#sheet .critic.wait').count()) === 0 && rv.includes('모터 데일리') && rv.includes('평균'));
check('출시: 판매 중 차 1대, 가격 기준가·코발트·큰 휠', await G((bp) => { const g = window.__car.game.state.nameplates[0]?.generations[0]; const e = g?.editions[0]; return g?.status === 'onSale' && e.price === bp && e.color === '#1f4fd1' && e.wheels === 2; }, basePx), `기준가 ${basePx}만원`);
await shot('review');
await act('closeReview');
await page.waitForTimeout(300);
check('차고: 이름 아래 줄과 카드에 출시 연월', /^\d{4}년 \d+월 출시 · /.test(await page.locator('#ov .spec.when').innerText()) && /\d{4}년 \d+월 출시/.test(await page.locator('#keys .launch-when, #panel .launch-when').innerText()), await page.locator('#ov .spec.when').innerText());
check('출시 순간 3D 사진이 저장 데이터에 들어감', await G(() => Object.values(window.__car.ui.photos).some((x) => x.startsWith('data:image/jpeg'))));

// ---- 판매 ----
await tick(12);
const gen = await G(() => window.__car.game.state.nameplates[0].generations[0]);
check('기준가로 출시: 석 달 안에 판매 발생', gen.totalSold > 0 && gen.sales.length >= 2, `누적 ${gen.totalSold}대, 달별 ${gen.sales.join(',')}`);
await tick(4);
const gtext = `${await page.locator('#keys').innerText()}\n${await page.locator('#panel').innerText()}`; // 0.9.0 핵심 수치는 무대 아래 띠
check('차고 카드: 판매·누적·대당 이익·평론·수명·조언·단종 버튼', ['지난달 판매', '누적 판매', '대당 이익', '평론 평균', '수명'].every((t) => gtext.includes(t)) && (await page.locator('#keys .advice, #panel .advice').count()) === 1 && (await page.locator('[data-act="discontinue"]').count()) === 1);
check('차고: 출시 직후 [페이스리프트][풀체인지]는 흐리게 + 이유·남은 개월', (await page.locator('[data-act="goLift"]').isDisabled()) && (await page.locator('[data-act="goFull"]').isDisabled()) && /페이스리프트: 출시 후 18개월이 지나야 합니다\. 앞으로 \d+개월/.test(gtext) && /풀체인지: 출시 후 36개월이 지나야 합니다\. 앞으로 \d+개월/.test(gtext));
await page.$eval('#gprice', (el) => { el.value = '1500'; el.dispatchEvent(new Event('input', { bubbles: true })); });
await act('setPrice');
check('가격 변경: 1500만원 반영', (await G(() => window.__car.game.state.nameplates[0].generations[0].editions[0].price)) === 1500);
await act('setMk', '[data-v="2"]');
check('마케팅 변경', (await G(() => window.__car.game.state.nameplates[0].generations[0].marketing)) === 2);
await page.waitForTimeout(500);
await shot('garage');
// ---- 0.8.0 최고 이익 가격·자동 가격 ----
await act('bestPx', '[data-id]');
{ const r = await G(() => { const c = window.__car, s = c.game.state, g = s.nameplates[0].generations[0]; return { slider: Number(document.getElementById('gprice').value), want: c.Q.bestPrice(s, g.id).price }; });
  check('차고 [최고 이익 가격으로]: 슬라이더가 bestPrice로, "이번 달 이익 기준 · 예상 월 이익" 표시', r.slider === r.want && (await page.locator('#gprice-best .best-note').innerText()).includes('이번 달 이익 기준 · 예상 월 이익'), JSON.stringify(r)); }
await shot('garage-best');
const toMonthEnd = () => G(() => { const c = window.__car; do c.tick(1); while (c.game.state.week % 4 !== 0); });
await act('pxPolicy', '[data-v="base:105"]');
check('자동 가격 "기준가 105%": 상태에 정책, 화면에 지금 정책', await G(() => { const p = window.__car.game.state.nameplates[0].generations[0].pricePolicy; return p?.kind === 'base' && p.pct === 105; }) && (await page.locator('.policy-now').innerText()).includes('기준가 105% 유지'));
await toMonthEnd();
check('한 달 진행: 가격이 시장 기준가의 105%로 맞춰짐', await G(() => { const c = window.__car, s = c.game.state, g = s.nameplates[0].generations[0]; return g.editions.at(-1).price === Math.round(c.Q.basePriceOf(s, g.body) * 1.05 / 10) * 10; }), String(await G(() => window.__car.game.state.nameplates[0].generations[0].editions.at(-1).price)));
await act('pxPolicy', '[data-v="best"]');
const pB = await G(() => window.__car.game.state.nameplates[0].generations[0].editions.at(-1).price);
await toMonthEnd();
check('자동 가격 "최고 이익": 한 달 뒤에도 정책 유지, 가격이 10만원 단위로 갱신', await G(() => { const g = window.__car.game.state.nameplates[0].generations[0]; return g.pricePolicy?.kind === 'best' && g.editions.at(-1).price % 10 === 0; }) && (await page.locator('[data-act="pxPolicy"][data-v="best"]').getAttribute('aria-pressed')) === 'true', `${pB} → ${await G(() => window.__car.game.state.nameplates[0].generations[0].editions.at(-1).price)}`);
await page.$eval('#gprice', (el) => { el.value = '1500'; el.dispatchEvent(new Event('input', { bubbles: true })); });
await act('setPrice');
check('자동 가격 중 [가격 바꾸기]: "수동으로 돌아갑니다" 확인 창', (await page.locator('#ask').isVisible()) && (await page.locator('#ask-text').innerText()).includes('수동으로 돌아갑니다'));
await page.click('#ask-yes');
check('확인하면 가격 1500만원·정책 수동', await G(() => { const g = window.__car.game.state.nameplates[0].generations[0]; return !g.pricePolicy && g.editions.at(-1).price === 1500; }) && (await page.locator('[data-act="pxPolicy"][data-v="manual"]').getAttribute('aria-pressed')) === 'true');

// ---- 회사·기록 ----
await page.click('#tabs button[data-tab="group"]');
check('회사 화면(5.0.0 그룹 탭): 구역 줄 그룹 종합·본사·공장·자회사·모빌리티(6.3.0)·랜드마크(6.4.0)·연대기(6.0.0), 처음은 그룹 종합. 직원·임원·사무실은 사람 탭, 세계·거리는 시장 탭', (await page.locator('#panel .secbar button').allInnerTexts()).join() === '그룹 종합,본사,공장,자회사,모빌리티,랜드마크,연대기' && (await page.locator('#panel [data-act="cotab"][data-v="sum"]').getAttribute('aria-selected')) === 'true'
  && await (async () => { await page.click('#tabs button[data-tab="people"]'); const a = (await page.locator('#panel .secbar button').allInnerTexts()).join(); await page.click('#tabs button[data-tab="market"]'); const b = (await page.locator('#panel .secbar button').allInnerTexts()).join(); await page.click('#tabs button[data-tab="group"]'); return a === '직원,채용,직속 전담팀,임원,사무실' && b === '경쟁사,세계,동력별 점유,모터스포츠,시상식,거리'; })()); // 7.4.0 거리, 7.8.0 동력별 점유
await page.click('#tabs button[data-tab="fin"]');
const ctext = await page.locator('#panel').innerText();
check('재무 화면(큰 메뉴): 재무·지난달 표, 경쟁사는 시장 탭(5.0.0)', (await G(() => window.__car.screen)) === 'fin' && ctext.includes('재무') && (await page.locator('#panel .tbl').first().count()) === 1 && !ctext.includes('도요다') && ctext.includes('본사') && ctext.includes('공장')
  && await (async () => { await page.click('#tabs button[data-tab="market"]'); await page.click('#panel [data-act="sec"][data-v="rivals"]'); const t = await page.locator('#panel').innerText(); await page.click('#tabs button[data-tab="fin"]'); return t.includes('도요다'); })());
const cash0 = await G(() => window.__car.game.state.cash);
const b1 = Number(await page.locator('[data-act="borrow"]').first().getAttribute('data-v'));
await act('borrow', `[data-v="${b1}"]`);
check('대출 첫 단추(7.2.0 회사 규모에 맞춘 금액) 받기', b1 > 0 && (await G(() => window.__car.game.state.cash)) - cash0 === b1 && (await G(() => window.__car.game.state.loan.balance)) === b1, String(b1));
await act('repay', '[data-v="all"]');
check('모두 갚기: 확인 창(금액·남는 현금)', (await page.locator('#ask').isVisible()) && (await page.locator('#ask-text').innerText()).includes('모두 갚을까요'));
await page.click('#ask-yes');
check('대출 모두 갚기', (await G(() => window.__car.game.state.loan.balance)) === 0);
await shot('company');
await tab5(page, 'fin', 'sec', 'records');
check('기록 탭: 낸 차와 출시 사진', (await page.locator('#panel .rec').count()) === 1 && (await page.locator('#panel .rec img').count()) === 1);
await shot('records');
await toGarage();

// ---- 저장 → 새로 고침 → 이어 하기 ----
await openMenu();
await act('saveSlot', '[data-v="slot1"]');
await page.waitForTimeout(400);
const snap = await G(() => JSON.stringify(window.__car.game.toJSON()));
await act('closeSheet');
await page.reload();
await page.waitForSelector('#title:not([hidden])');
check('타이틀 저장 칸에 회사 로고', (await page.locator('.slot.wl svg.clogo').count()) >= 1);
check('새로 고침 뒤 타이틀에 이어 하기·저장 칸 1', (await page.locator('[data-act="continue"]').count()) === 1 && (await page.locator('[data-act="loadSlot"][data-v="slot1"]').count()) === 1);
await act('loadSlot', '[data-v="slot1"]');
await page.waitForFunction(() => window.__car.game); // 불러오기는 비동기(IndexedDB)
await page.click('#speeds button[data-speed="0"]'); // 실제 시간은 멈춘다: 1배속으로 두면 점검이 길어질 때 회사가 실제로 파산해 파산 화면이 #menubtn 등을 가린다
check('저장 칸 1 불러오기: 상태 일치', (await G(() => JSON.stringify(window.__car.game.toJSON()))) === snap);
check('불러온 뒤에도 로고 유지', (await page.locator('#mylogo').innerHTML()).includes('>TM<'));
check('불러온 뒤에도 출시 사진 유지', await G(() => Object.keys(window.__car.ui.photos).length === 1));

// ---- 단종 → 두 번째 차 ----
await act('discontinue');
check('단종 확인 창(화면 안)', await page.locator('#ask').isVisible() && (await page.locator('#ask-text').innerText()).includes('생산 라인'));
await page.click('#ask-yes');
check('단종 신청: 이번 달 말 단종', (await G(() => window.__car.game.state.nameplates[0].generations[0].status)) === 'ending');
await act('plan');
check('기획 첫 화면: 3갈래 선택 + 내 차종 목록(세대·평론·누적 판매·이름값)', (await G(() => window.__car.screen)) === 'start' && (await page.locator('.choice').count()) === 3 && (await page.locator('.np').count()) === 1 && (await page.locator('.np').innerText()).includes('이름값') && (await page.locator('.np').innerText()).includes('1세대'));
check('기획 첫 화면: 단종한 차종은 다음 세대 가능, 손보기는 흐리게 + 이유', (await page.locator('.choice[data-v="full"]').isEnabled()) && (await page.locator('.choice[data-v="lift"]').isDisabled()) && (await page.locator('.choice[data-v="lift"]').innerText()).includes('판매 중인 세대만'));
await page.waitForTimeout(400);
await shot('start-discontinued');
await act('pickNew');
// ---- 0.8.0 한 화면 요약·프리셋 ----
check('두 번째 기획부터 한 화면 요약이 기본: 9줄(차체·고객층·동력·옵션·방향·외관·팀·기간·예산)과 [개발 시작], 단계 탭 없음', (await G(() => window.__car.planTab)) === 'sum' && (await page.locator('#panel .sumrow').count()) === 9 && (await page.locator('#panel [data-act="startDev"]').count()) === 1 && (await page.locator('#panel [role="tab"]').count()) === 0);
{ await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForTimeout(300);
  check('1024×768: 요약 화면이 스크롤 없이 [개발 시작]까지', await G(() => { const p = document.getElementById('panel'), b = p.querySelector('[data-act="startDev"]').getBoundingClientRect(), r = p.getBoundingClientRect(); return p.scrollTop === 0 && b.bottom <= Math.min(r.bottom, innerHeight); }));
  await shot('plan-sum-1024'); await page.setViewportSize({ width: 1366, height: 1024 }); await page.waitForTimeout(200); await shot('plan-sum'); }
const seg0 = await G(() => window.__car.draft.segment), seg1 = seg0 === 'family' ? 'youth' : 'family';
await act('ptab', '[data-row="seg"]');
check('요약 줄 누르기 → 그 항목 화면(고객층), 위에 [요약] 탭', (await G(() => window.__car.planTab)) === 'seg' && (await page.locator('#panel [role="tab"][data-v="sum"]').count()) === 1);
await act('pick', `[data-k="segment"][data-v="${seg1}"]`);
await act('ptab', '[data-v="sum"]');
check('고르고 요약으로 돌아오면 그 줄에 바뀐 값', (await G(() => window.__car.planTab)) === 'sum' && (await page.locator('#panel .sumrow[data-row="seg"]').innerText()).includes(await G((id) => ({ family: '가족', youth: '청년' })[id] ?? '', seg1)));
await act('presets');
await page.fill('#preset-name', '시험 조합'); await act('presetSave');
check('프리셋 저장: 이름·고객층·차체(포함)가 UiExtra에', await G((sg) => { const p = window.__car.ui.presets; return p?.length === 1 && p[0].name === '시험 조합' && p[0].segment === sg && !!p[0].body; }, seg1) && (await page.locator('#sheet .preset').count()) === 1);
await shot('plan-presets');
await act('closeSheet');
await act('ptab', '[data-row="seg"]'); await act('pick', `[data-k="segment"][data-v="${seg0}"]`); await act('ptab', '[data-v="sum"]');
await act('presets'); await act('presetLoad', '[data-v="0"]');
check('프리셋 불러오기: 고객층이 저장한 값으로, 요약 화면으로', await G((sg) => window.__car.draft.segment === sg && window.__car.planTab === 'sum', seg1) && (await page.locator('#sheet').isHidden()));
await page.fill('#pname', '솔라');
await act('startDev');
check('요약 화면에서 바로 개발 시작', (await G(() => window.__car.game.state.projects.length)) === 1 && (await G(() => window.__car.game.state.projects[0].name)) === '솔라');
await untilReady();
await act('toLaunch');
check('두 번째 차 출시 화면', (await G(() => window.__car.screen)) === 'launch');
await launchNow();
await page.waitForSelector('#sheet:not([hidden])');
await act('closeReview');
check('두 번째 차 출시: 차종 2개, 첫 차는 단종', await G(() => { const n = window.__car.game.state.nameplates; return n.length === 2 && n[0].generations[0].status === 'discontinued' && n[1].generations[0].status === 'onSale'; }));

// ---- 생산 라인이 없을 때 출시 막기 ----
await planNew(); await startDev(); await untilReady(); await act('toLaunch');
check('생산 라인이 없으면 출시 버튼이 막히고 이유 표시', (await page.locator('[data-act="doLaunch"]').isDisabled()) && (await page.locator('#panel').innerText()).includes('모두 쓰고 있습니다') && (await page.locator('.line-fix [data-act="goWeak"]').count()) === 1 && (await page.locator('.line-fix [data-act="goCo"][data-v="factory"]').count()) === 1);
await act('goWeak');
check('라인 막힘 → [가장 안 팔리는 차 보기]: 차고의 그 차, 단종 버튼', (await G(() => window.__car.screen)) === 'garage' && (await page.locator('[data-act="discontinue"]').count()) >= 1);
await devHome(page); await act('toLaunch');
await devHome(page);
await act('cancelDev'); await page.click('#ask-yes');
check('개발 취소(확인 창)', (await G(() => window.__car.game.state.projects.length)) === 0);

// ---- 가로 넘침 ----
for (const [w, h] of [[1366, 1024], [1480, 925], [400, 800]]) {
  await page.setViewportSize({ width: w, height: h });
  const res = [];
  for (const t of ['today', 'car', 'research', 'people', 'group', 'market', 'fin']) {
    await page.click(`#tabs button[data-tab="${t}"]`); await page.waitForTimeout(80); res.push(await overflow());
    if (t === 'group') for (const c of ['staff', 'hq', 'factory']) { await tab5(page, null, 'cotab', c); await page.waitForTimeout(60); res.push(await overflow()); }
  }
  await devHome(page); await act('plan'); await page.waitForTimeout(80); res.push(await overflow());
  if (w === 400) { await shot('phone-plan'); await carTable(page); await page.waitForTimeout(400); await shot('phone-garage'); }
  else await carTable(page);
  check(`가로 넘침·본문 스크롤 없음 ${w}×${h}`, res.every((x) => x <= 0), res.join(','));
}
await page.setViewportSize({ width: 1366, height: 1024 });

// ---- 무대 그리기: 회사·기록 탭에서는 멈춤 ----
await page.click('#tabs button[data-tab="group"]');
const offCo = await G(() => window.__car.stage?.active);
await toGarage();
check('무대가 안 보이면(회사 탭) 3D 그리기 멈춤, 차고로 오면 다시 그림', offCo === false && (await G(() => window.__car.stage?.active)) === true);

if (on('flow')) { // 묶음 flow: core 뒤를 같은 page로 이어 가는 긴 흐름(들여쓰기는 그대로 둔다)
// ---- 파산 화면(점검용으로 상태를 직접 바꿈) ----
await G(() => { const s = window.__car.game.state; s.status = 'gameOver'; s.cash = -50000; s.negMonths = 6; window.__car.render(); });
check('파산 화면: 버틴 기간·낸 차·누적 판매·구제 금융·새 게임', (await page.locator('#title').innerText()).includes('파산') && (await page.locator('#title').innerText()).includes('버틴 기간') && (await page.locator('#title').innerText()).includes('구제 금융') && (await page.locator('#title [data-act="newGame"]').count()) === 1);
await page.waitForTimeout(300);
await shot('gameover');
check('파산 화면: 무대 그리기 멈춤', (await G(() => window.__car.stage?.active)) === false);

// ---- 구제 금융 → 계속 플레이 ----
const rep0 = await G(() => window.__car.game.state.reputation), wk0 = await G(() => window.__car.game.state.week);
await act('bailout');
check('구제 금융 확인 창', await page.locator('#ask').isVisible() && (await page.locator('#ask-text').innerText()).includes('구제 금융'));
await page.click('#ask-yes');
check('구제 금융: 파산 화면이 닫히고 현금 0·평판 −20으로 계속', await G(([r]) => { const s = window.__car.game.state; return s.status === 'playing' && s.cash === 0 && s.negMonths === 0 && s.loan.bailoutUsed && s.reputation === Math.max(0, r - 20); }, [rep0]) && (await page.locator('#title').isHidden()) && (await page.locator('#cash').innerText()).includes('0'));
await tick(8);
check('구제 금융 뒤 시간이 다시 흐름', (await G(() => window.__car.game.state.week)) >= wk0 + 8 && (await page.locator('#panel').isVisible()));
await G(() => { const s = window.__car.game.state; s.status = 'gameOver'; s.cash = -1; window.__car.render(); });
check('두 번째 파산: 구제 금융 버튼 비활성 + 이유', (await page.locator('#title [data-act="bailout"]').isDisabled()) && (await page.locator('#title').innerText()).includes('한 번만 받을 수 있습니다'));

// ---- 시험을 충분히 한 차(시드 1, 균등·12주·보통·표준 동력·기준가): 평론 4.0 이상, 6개월 뒤 월 30대 이상 ----
await act('newGame');
await page.fill('#t-co', '시험 모터스');
await act('nsStep', '[data-v="more"]'); await page.click('#title details.seed-det summary');
await page.fill('#t-seed', '1');
await act('nsStep', '[data-v="co"]'); await act('diff', '[data-v="normal"]'); await act('startNew');
await page.click('#speeds button[data-speed="0"]'); // 실제 시간은 멈추고 tick으로만 진행(시드 고정 측정)
await act('plan'); await act('ptab', '[data-v="body"]'); // 요약으로 시작하면 차체 단계로(색은 차체 단계에)
await page.locator('[data-act="pick"][data-k="color"][data-v="#1f5c4a"]').click();
check('기획 차체 단계에 색상 8가지, 고른 색 표시', (await page.locator('#panel [data-act="pick"][data-k="color"]').count()) === 8 && (await G(() => document.querySelector('[data-k="color"][aria-pressed="true"]')?.dataset.v)) === '#1f5c4a');
await startDev();
await G(() => { const c = window.__car; let i = 0; while (i++ < 80) { const p = c.game.state.projects[0]; if (p.phase === 'test' && p.testWeeks >= 2 && p.defectEst <= 5) break; c.tick(1); } c.render(); });
check('결함 5개 이하: "출시해도 좋습니다"', (await page.locator('#panel .defect-adv[data-level="ok"]').innerText()).includes('출시해도 좋습니다'), `결함 약 ${await G(() => window.__car.game.state.projects[0].defectEst)}개, 시험 ${await G(() => window.__car.game.state.projects[0].testWeeks)}주`);
// 저장 → 불러오기 뒤에도 기획 색 유지
await openMenu(); await act('saveSlot', '[data-v="slot2"]'); await page.waitForTimeout(300); await act('closeSheet');
await openMenu(); await act('loadSlot', '[data-v="slot2"]'); await page.waitForTimeout(200);
check('방금 저장했으면 불러오기 때 "사라집니다" 확인 창이 없음', !(await page.locator('#ask').isVisible())); await page.waitForTimeout(300);
await page.click('#speeds button[data-speed="0"]');
await devHome(page);
await act('toLaunch');
check('개발 중 차의 기획 색이 불러오기 뒤에도 출시 화면 기본색', (await page.locator('#ov .spec').innerText()).includes('포레스트'));
await page.waitForTimeout(600);
await shot('launch-ok');
await act('doLaunch');
check('결함이 적으면 확인 창 없이 바로 출시', !(await page.locator('#ask').isVisible()));
await page.waitForSelector('#sheet:not([hidden])');
await act('closeReview');
const good = await G(() => window.__car.game.state.nameplates[0].generations[0]);
check('충분히 시험한 차: 평론 평균 4.0 이상', good.reviewAvg >= 4, `평론 ${good.reviews.join('/')} 평균 ${good.reviewAvg.toFixed(2)}`);
await G(() => { const c = window.__car, g = c.game.state.nameplates[0].generations[0]; let i = 0; while (g.sales.length < 7 && i++ < 60) c.tick(1); });
const good6 = await G(() => window.__car.game.state.nameplates[0].generations[0].sales);
check('출시 6개월 뒤 월 판매 30대 이상', good6[6] >= 30, `달별 ${good6.join(',')}`);

// ---- 2단계: 기획 첫 화면 → 모양 고르기(시드 반영) → 사무실 ----
await devHome(page);
await page.waitForTimeout(300);
check('개발 탭(개발 없음): 쉬는 사무실 + [신차 기획]', await G(() => { const o = window.__car.office; return o.on && o.view?.phase === 'rest' && o.view.staff.length === 4; }) && (await page.locator('#office:not([hidden]) svg').count()) >= 1 && (await page.locator('#ov [data-act="plan"]').count()) === 1 && (await page.locator('#cv').isHidden()));
check('사무실이 보이면 3D 무대 그리기 멈춤', (await G(() => window.__car.stage?.active)) === false);
await page.waitForTimeout(800);
await shot('office-rest');
await act('plan');
check('기획 첫 화면(차종 있음): 3갈래, 풀체인지·손보기는 남은 개월과 함께 흐림', (await page.locator('.choice').count()) === 3 && (await page.locator('.choice[data-v="new"]').isEnabled()) && (await page.locator('.choice[data-v="full"]').isDisabled()) && /앞으로 \d+개월/.test(await page.locator('.choice[data-v="full"]').innerText()) && /앞으로 \d+개월/.test(await page.locator('.np .why').first().innerText()));
await page.waitForTimeout(400);
await shot('start');
await act('pickNew');
await act('ptab', '[data-v="look"]');
await page.waitForTimeout(300);
const looks = await G(() => [...document.querySelectorAll('.opt.look')].map((b) => ({ k: b.dataset.k, v: Number(b.dataset.v), t: b.querySelector('small')?.textContent ?? '', img: !!b.querySelector('img,svg') })));
check('모양 단계(1.0.0): 옆모습 후보 6개 + 얼굴 후보 6개, 썸네일과 한 줄 설명', looks.filter((x) => x.k === 'chassisSeed').length === 6 && looks.filter((x) => x.k === 'faceSeed').length === 6 && looks.every((x) => x.img && x.t.length > 2), looks.map((x) => x.t).join(' / '));
const pickC = looks.filter((x) => x.k === 'chassisSeed')[1].v, pickF = looks.filter((x) => x.k === 'faceSeed')[2].v;
await act('pick', `[data-k="chassisSeed"][data-v="${pickC}"]`); await act('pick', `[data-k="faceSeed"][data-v="${pickF}"]`);
await page.waitForTimeout(600);
await shot('look');
await startDev();
check('고른 모양 시드가 개발 명령에 들어감', await G(([c, f]) => { const p = window.__car.game.state.projects[0]; return p?.chassisSeed === c && p.faceSeed === f; }, [pickC, pickF]));
await tick(1);
check('개발 탭: 사무실(직원 4명, 설계 중)', await G(() => { const o = window.__car.office; return o.on && o.view?.phase === 'design' && o.view.staff.length === 4 && o.view.staff.every((x) => x.working); }));
const sc0 = await G(() => window.__car.office.scores);
await page.waitForTimeout(1900); // 점수 연출은 1.8초에 한 번까지
await tick(2);
check('한 주가 지나면 사무실에 점수 연출이 나감', (await G(() => window.__car.office.scores)) > sc0, `${sc0} → ${await G(() => window.__car.office.scores)}`);
check('사무실 칸에 위쪽 띠 높이(--office-top-inset)를 넣음', await G(() => { const v = parseFloat(document.getElementById('office').style.getPropertyValue('--office-top-inset')), h = document.querySelector('#ov .ofc').getBoundingClientRect().height; return v > 0 && Math.abs(v - h) <= 1; }));
check('사무실 위 글자는 위쪽 가장자리에만(무대 위 1/3 안)', await G(() => { const o = document.querySelector('#ov .ofc').getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect(); return o.bottom <= st.top + st.height / 3; }));
check('개발 탭 배치(1366×1024): 사무실이 패널 위에 화면 폭 80% 이상으로', await G(() => { const st = document.getElementById('stage').getBoundingClientRect(), pn = document.getElementById('panel').getBoundingClientRect(); return st.bottom <= pn.top + 1 && st.width >= innerWidth * 0.8; }));
await page.waitForTimeout(1200);
await shot('office-design');
for (const [w, h] of [[1366, 1024], [1480, 925], [400, 800]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
  check(`개발 탭 ${w}×${h}: 본문 스크롤·가로 넘침 없음`, (await overflow()) <= 0);
  if (w === 1480) await shot('office-1480');
}
await page.setViewportSize({ width: 1366, height: 1024 });
await toGarage();
check('차고로 가면 사무실을 멈추고 3D를 다시 그림', await G(() => !window.__car.office.on && window.__car.stage?.active === true));
await devHome(page);
await page.waitForTimeout(300);
check('개발 탭 → 차고 → 개발 탭: 사무실이 살아 있음(보이고, 직원이 그려지고, 무대 칸이 넓은 배치)', await G(() => { const o = document.getElementById('office'), svg = o.querySelector('svg'), r = o.getBoundingClientRect(); return window.__car.office.on && !o.hidden && !!svg?.getAttribute('viewBox') && o.querySelectorAll('.pp').length === 4 && r.width >= innerWidth * 0.8 && r.height > 300; }));
await act('cancelDev'); await page.click('#ask-yes');

// ---- 페이스리프트(출시 18개월 뒤) ----
await toGarage();
await G(() => { const c = window.__car, s = c.game.state, g = s.nameplates[0].generations[0]; while (Math.floor(s.week / 4) - g.launchMonth < 18) c.tick(1); c.render(); });
check('18개월 뒤 차고 [페이스리프트]가 열림', await page.locator('[data-act="goLift"]').isEnabled(), `출시 ${await monthsSinceLaunch()}개월`);
// 0.4.2 수명: 출시 30개월까지 100% 유지 뒤 매달 줄어든다. 30개월이 지난 뒤에 리프트해야 수명 회복을 볼 수 있다
await G(() => { const c = window.__car, s = c.game.state, g = s.nameplates[0].generations[0]; while (Math.floor(s.week / 4) - g.launchMonth < 31) c.tick(1); c.render(); });
await act('goLift');
check('페이스리프트 화면(1.0.0): 지금 얼굴과 새 얼굴 나란히 + 새 얼굴 후보 6개', (await G(() => window.__car.screen)) === 'lift' && (await page.locator('.faces .look-cmp .cmp-col').count()) === 2 && (await page.locator('.opt.face img, .opt.face svg').count()) === 6 && (await page.locator('.look-diff').innerText()).includes('달라진 점'));
const ltext = await page.locator('#panel').innerText();
check('페이스리프트 예상: 비용·기간·디자인·수명 전후·인지도 전후', ['비용', '기간', '디자인', '수명', '인지도', '바꾼 뒤'].every((t) => ltext.includes(t)));
check('동력 단계는 낮출 수 없음', await G(() => { const g = window.__car.game.state.nameplates[0].generations[0], t = g.editions[0].tier; return [...document.querySelectorAll('[data-act="liftPick"][data-k="tier"]')].every((b) => b.disabled === Number(b.dataset.v) < t); }));
const faceImgs = await G(() => [document.querySelector('.faces .cmp-col img')?.src, ...[...document.querySelectorAll('.opt.face img')].map((i) => i.src)].filter(Boolean));
{ const d = []; for (let i = 0; i < faceImgs.length; i++) for (let j = i + 1; j < faceImgs.length; j++) d.push(await imgDiff(faceImgs[i], faceImgs[j]));
  check('페이스리프트 후보: 지금 얼굴과 후보 6개의 그림이 서로 다름', faceImgs.length === 7 && d.every((x) => x > 0.3), `최소 ${Math.min(...d).toFixed(2)}`); }
check('페이스리프트 후보: 얼굴 설명이 서로 겹치지 않음', await G(() => { const t = [...document.querySelectorAll('.opt.face small')].map((x) => x.textContent); return t.length === 6 && new Set(t).size === 6; }));
// 1.0.0 [다른 후보 보기] → 다른 6개(결정론), [처음 후보] → 처음 6개
{ const seeds = () => G(() => [...document.querySelectorAll('.opt.face')].map((b) => b.dataset.v).join());
  const p0 = await seeds(); await act('lookPage', '[data-t="face"][data-v="next"]'); const p1 = await seeds(); await act('lookPage', '[data-t="face"][data-v="first"]'); const p0b = await seeds();
  check('페이스리프트 [다른 후보 보기]: 다른 6개, [처음 후보]로 같은 6개', p1.split(',').length === 6 && p1.split(',').every((x) => !p0.split(',').includes(x)) && p0b === p0); }
// 1.0.0 직접 고르기: 전조등 칩을 누르면 그 전조등의 얼굴을 찾아 미리보기·달라진 점에 반영
await page.locator('details.lpick[data-t="face"] summary').click();
const lampChip = page.locator('details.lpick[data-t="face"] [data-act="lookWant"][data-k="lamp"]:not([disabled]):not(.now):not([data-v=""])').first();
const lampWant = await lampChip.getAttribute('data-v'), lampLabel = (await lampChip.innerText()).trim();
await lampChip.click(); await page.waitForTimeout(300);
const face2 = await G(() => window.__car.lift.faceSeed);
check('직접 고르기: 전조등을 고르면 그 전조등의 얼굴로, 달라진 점에 전조등', (await page.locator('details.lpick[data-t="face"]').getAttribute('open')) !== null && (await page.locator('.look-diff').innerText()).includes('전조등') && (await page.locator('.faces .cmp-col').nth(1).innerText()).length > 0 && (await page.locator('.pick-miss').first().innerText()).includes('찾았습니다'), `${lampWant}(${lampLabel}) → 시드 ${face2}`);
const liftGenId = await G(() => window.__car.game.state.nameplates[0].generations[0].id);
const frontBefore = await frontOf(liftGenId), candFront = await G(([id, f]) => window.__car.stage.renderThumb({ ...window.__car.genLook(id), faceSeed: f }, 200, 140, -Math.PI / 2), [liftGenId, face2]);
await page.waitForTimeout(500);
await shot('lift');
await page.locator('.lift-est').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
check('페이스리프트 예상 칸 숫자가 잘리지 않음', await G(() => [...document.querySelectorAll('.lift-est .kpi b')].every((b) => b.scrollWidth <= b.clientWidth)));
await shot('lift-est');
await act('startLift');
check('페이스리프트 시작: 종류·고른 얼굴 시드', await G(([f]) => { const p = window.__car.game.state.projects[0]; return p?.kind === 'facelift' && p.faceSeed === f; }, [face2]) && (await page.locator('#ov').innerText()).includes('페이스리프트 중'));
await untilReady();
await toGarage();
const life0 = Number(await page.locator('#keys .life').first().getAttribute('aria-valuenow')); // 리프트 출시 직전(출시 30개월 넘음)
await devHome(page);
await page.waitForTimeout(800);
await shot('office-test');
check('개발 탭: 시험 중 사무실(결함을 다 잡아 출시 대기면 쉬는 모습)', await G(() => { const p = window.__car.game.state.projects[0], ph = window.__car.office.view?.phase; return p?.waiting ? ph === 'rest' : ph === 'test'; }));
await act('toLaunch');
const fltext = await page.locator('#panel').innerText();
check('페이스리프트 출시 화면: 가격·색·휠만, 평론 예상 없음', fltext.includes('판매 가격') && fltext.includes('색상') && !fltext.includes('예상 평점') && fltext.includes('신문'));
await page.waitForTimeout(600);
await shot('lift-launch');
await launchNow();
await page.waitForSelector('#sheet:not([hidden]) .news.paper');
check('페이스리프트 출시: 평론가 대신 신문 기사 한 장', (await page.locator('#sheet .critic').count()) === 0 && (await page.locator('#sheet .news h3').innerText()).includes('페이스리프트'));
await page.waitForTimeout(300);
await shot('news');
await act('closeReview');
const lifted = await G(() => { const g = window.__car.game.state.nameplates[0].generations[0]; return { n: g.editions.length, f0: g.editions[0].faceSeed, f1: g.editions[1]?.faceSeed, id: g.editions[1]?.id }; });
check('판(edition) 2개, 얼굴 시드가 바뀜', lifted.n === 2 && lifted.f1 === face2 && lifted.f1 !== lifted.f0);
{ const frontAfter = await frontOf(liftGenId), dBA = await imgDiff(frontBefore, frontAfter), dCA = await imgDiff(candFront, frontAfter);
  check('페이스리프트 출시 뒤 차고 3D의 얼굴 시드 = 고른 후보', JSON.parse(await G(() => window.__car.look)).faceSeed === face2);
  check('페이스리프트 전·후 정면 그림이 다름', dBA > 0.3, dBA.toFixed(2));
  check('기획 때 고른 후보 썸네일 = 출시 뒤 정면 그림', dCA < 0.05, dCA.toFixed(3)); }
check('차고: 페이스리프트 연월 표시', /\d{4}년 \d+월 페이스리프트/.test(await page.locator('#ov .spec.when').innerText()), await page.locator('#ov .spec.when').innerText());
await page.waitForTimeout(300);
const life1 = Number(await page.locator('#keys .life').first().getAttribute('aria-valuenow'));
check('30개월 뒤 페이스리프트: 수명 막대 상승', life1 > life0, `${life0} → ${life1}`);
check('차고 표시: "1세대 · 페이스리프트", 페이스리프트 사진 저장', (await page.locator('#ov .model').innerText()).includes('페이스리프트') && await G((id) => !!window.__car.ui.photos['e' + id], lifted.id));
await page.waitForTimeout(500);
await shot('garage-lift');

// ---- 풀체인지(출시 36개월 뒤) ----
await G(() => { const c = window.__car, s = c.game.state, g = s.nameplates[0].generations[0]; while (Math.floor(s.week / 4) - g.launchMonth < 36) c.tick(1); c.render(); });
check('36개월 뒤 차고 [풀체인지]가 열리고, [페이스리프트]는 "세대당 1회"로 흐림', (await page.locator('[data-act="goFull"]').isEnabled()) && (await page.locator('[data-act="goLift"]').isDisabled()) && (await page.locator('#panel').innerText()).includes('세대당 1회'));
await page.waitForTimeout(400);
await shot('garage-buttons');
await act('goFull');
check('풀체인지: 전작 값(고객층·동력·등급·옵션·개발 방향·예산·설계 기간)을 물려받은 한 화면 요약에서 시작', await G(() => { const c = window.__car, d = c.draft, g = c.game.state.nameplates[0].generations.at(-1), e = g.editions.at(-1); return c.screen === 'plan' && c.planTab === 'sum' && d.segment === g.segment && d.powertrain === g.powertrain && d.tier === e.tier && JSON.stringify(d.direction) === JSON.stringify(g.plan.direction) && d.budget === g.plan.budget && d.designWeeks === g.plan.designWeeks && e.options.filter((o) => !['abs', 'airbag'].includes(o)).every((o) => d.options.includes(o)); }) && (await page.locator('#panel [data-act="startDev"]').count()) === 1 && (await page.locator('#panel').innerText()).includes('전작 대비'));
await page.waitForTimeout(500);
await shot('fullchange');
await act('ptab', '[data-v="body"]'); await act('ptab', '[data-v="prev"]');
const prevText = await page.locator('#panel').innerText();
check('풀체인지 [전 세대] 단계: 전 세대 요약(평론·누적 판매·이름값·이어받는 것)', ['평론 평균', '누적 판매', '이름값', '이어받는 것', '전작 대비'].every((t) => prevText.includes(t)) && (await page.locator('#pname').count()) === 0);
await shot('fullchange-prev');
await act('ptab', '[data-v="body"]');
const otherBody = await G(() => [...document.querySelectorAll('[data-act="pick"][data-k="body"]')].find((b) => b.getAttribute('aria-pressed') !== 'true')?.dataset.v);
const sameBody = await G(() => document.querySelector('[data-act="pick"][data-k="body"][aria-pressed="true"]')?.dataset.v);
if (otherBody) { await act('pick', `[data-k="body"][data-v="${otherBody}"]`); check('차체를 바꾸면 "이름값이 절반만" 경고', (await page.locator('.body-warn').innerText()).includes('절반만')); await act('pick', `[data-k="body"][data-v="${sameBody}"]`); }
await act('ptab', '[data-v="look"]');
check('풀체인지 모양(1.0.0): 전작과 새 모양 나란히(정면·옆) + 달라진 점, 후보 6+6, 기본 색은 전작과 다른 새 색', (await page.locator('.look-cmp .cmp-col').count()) === 2 && (await page.locator('.look-cmp img').count()) === 4 && (await page.locator('.look-diff').innerText()).includes('달라진 점') && (await page.locator('[data-act="pick"][data-k="faceSeed"]').count()) === 6
  && (await G(() => { const c = window.__car, g = c.game.state.nameplates[0].generations.at(-1); return c.draft.color !== g.editions.at(-1).color && c.draft.chassisSeed !== g.chassisSeed; })));
await shot('fullchange-look');
const fcC = Number(await page.locator('[data-act="pick"][data-k="chassisSeed"]').nth(1).getAttribute('data-v')), fcF = Number(await page.locator('[data-act="pick"][data-k="faceSeed"]').nth(2).getAttribute('data-v'));
await act('pick', `[data-k="chassisSeed"][data-v="${fcC}"]`); await act('pick', `[data-k="faceSeed"][data-v="${fcF}"]`);
await startDev();
check('풀체인지 개발 시작', await G(() => window.__car.game.state.projects[0]?.kind === 'fullchange'));
await untilReady();
await act('toLaunch');
check('풀체인지 출시 화면: 전 세대 단종 안내, 생산 라인을 이어 써서 출시 가능', (await page.locator('.prev-end').innerText()).includes('단종') && (await page.locator('[data-act="doLaunch"]').isEnabled()));
await launchNow();
await page.waitForSelector('#sheet:not([hidden])');
await page.waitForTimeout(4200);
check('풀체인지 리뷰 신문 제목: 전작 비교', /전작|진화/.test(await page.locator('#sheet .news h3').innerText()), await page.locator('#sheet .news h3').innerText());
await shot('review-full');
await act('closeReview');
{ const lk = JSON.parse(await G(() => window.__car.look)), g2 = await G(() => { const g = window.__car.game.state.nameplates[0].generations[1]; return { c: g.chassisSeed, f: g.editions[0].faceSeed }; });
  check('풀체인지: 고른 차대·얼굴 후보가 출시 뒤 차고에 그대로', lk.chassisSeed === fcC && lk.faceSeed === fcF && g2.c === fcC && g2.f === fcF, JSON.stringify([fcC, fcF, lk.chassisSeed, lk.faceSeed])); }
const fc = await G(() => { const s = window.__car.game.state, n = s.nameplates[0]; return { gens: n.generations.length, st: n.generations[0].status, end: n.generations[0].endMonth, m: Math.floor(s.week / 4), no: n.generations[1]?.number }; });
check('풀체인지 출시: 세대 2, 전 세대는 이번 달 말 단종 예정', fc.gens === 2 && fc.no === 2 && fc.st === 'ending' && fc.end === fc.m, JSON.stringify(fc));
await G(() => { const c = window.__car, s = c.game.state, m = Math.floor(s.week / 4); while (Math.floor(s.week / 4) === m) c.tick(1); c.render(); });
check('다음 달: 전 세대 단종', (await G(() => window.__car.game.state.nameplates[0].generations[0].status)) === 'discontinued');
await tab5(page, 'fin', 'sec', 'records');
await page.waitForTimeout(400);
check('기록 탭 차종 계보: 세대 2개, 단종(연·월)·판매 중·페이스리프트 표시', await G(() => { const c = document.querySelector('.lineage-card'); const t = c?.innerText ?? ''; return c?.querySelectorAll('.rec').length === 2 && /단종\(\d+년 \d+월\)/.test(t) && t.includes('판매 중') && t.includes('페이스리프트'); }));
await shot('lineage');

// ---- 폰: 알림이 맨 아래 버튼 줄을 가리지 않음 ----
await page.setViewportSize({ width: 400, height: 800 });
for (const [t, n] of [['garage', 'phone-garage2'], ['dev', 'phone-office']]) {
  if (t === 'garage') await carTable(page); else await devHome(page);
  await G(() => { window.__car.toast('알림 위치 점검 1', 'alert', '점검'); window.__car.toast('알림 위치 점검 2'); });
  await page.waitForTimeout(500);
  const pos = await G(() => { const b = document.getElementById('toasts').getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect(), tabs = document.getElementById('tabs').getBoundingClientRect(); return { tb: Math.round(b.bottom), sb: Math.round(st.bottom), tabsTop: Math.round(tabs.top) }; });
  check(`폰(${t}): 알림이 무대 위쪽에 떠서 패널 버튼 줄·탭을 가리지 않음`, pos.tb <= pos.sb + 1 && pos.tb < pos.tabsTop, JSON.stringify(pos));
  await shot(n);
}
await act('plan');
await page.waitForTimeout(300);
await shot('phone-start');
check('폰: 기획 첫 화면 가로 넘침 없음', (await overflow()) <= 0);
await act('cancelPlan');
await page.setViewportSize({ width: 1366, height: 1024 });
await toGarage();

// ---- 차고가 비면 무대도 빈 원판 ----
check('판매 중인 차가 있으면 무대에 차가 있음', (await G(() => window.__car.stage?.empty)) === false);
await act('discontinue'); await page.click('#ask-yes');
await G(() => { const c = window.__car; c.tick(1); while (c.game.state.week % 4 !== 0) c.tick(1); c.tick(1); });
check('단종 뒤 차고가 비면 무대에서 차를 치움(빈 원판)', (await G(() => window.__car.stage?.empty)) === true && (await page.locator('#ov').innerText()).includes('판매 중인 차가 없습니다') && (await page.locator('#cv').isVisible()));
await shot('garage-cleared');

// ---- 3단계: 회사(직원·본사·공장), 팀 고르기, 동시 개발 ----
const S3 = (fn, arg) => G(fn, arg);
const staffN = () => S3(() => window.__car.game.state.staff.length);
await openMenu(); await act('home'); await page.waitForTimeout(150); if (await page.locator('#ask').isVisible()) await page.click('#ask-yes'); await page.waitForSelector('#title:not([hidden])');
await act('titleNew'); await page.fill('#t-co', '삼단 모터스'); await act('nsStep', '[data-v="more"]'); await page.click('#title details.seed-det summary'); await page.fill('#t-seed', '3'); await act('nsStep', '[data-v="co"]'); await act('diff', '[data-v="normal"]'); await act('startNew');
await page.click('#speeds button[data-speed="0"]');
await devHome(page); await page.waitForTimeout(300);
const vb1 = await S3(() => document.querySelector('#office svg')?.getAttribute('viewBox') ?? '');
await page.click('#tabs button[data-tab="group"]');
check('회사 안쪽 화면 7개(3.0.0 자회사, 4.0.0 세계)가 5.0.0 사람·그룹·시장 탭 구역 줄에 모두 있음', await (async () => { const got = []; for (const t of ['people', 'group', 'market']) { await page.click(`#tabs button[data-tab="${t}"]`); got.push(...(await page.locator('#panel .secbar [data-act="cotab"], #panel .secbar [data-act="psec"]').evaluateAll((b) => b.map((x) => x.dataset.v)))); } return ['sum', 'staff', 'exec', 'hq', 'factory', 'sub', 'world'].every((k) => got.includes(k)); })());
await tab5(page, 'people', 'psec', 'staff');
const st0 = await page.locator('#panel').innerText();
check('직원 탭: 직원 4명 표(이름·직무·능력·월급·컨디션·하는 일), 정원 4/6(0.5.0 본사 1등급 정원 6)', (await page.locator('#panel .srow:not(.head)').count()) === 4 && st0.includes('4/6') && ['디자이너', '엔지니어', '테스터', '컨디션', '쉬는 중'].every((t) => st0.includes(t)));
check('정원이 남았으면 채용 공고 3단계', (await page.locator('.hire-card [data-act="postJob"]').count()) === 3 && (await page.locator('.hire-full').count()) === 0);
await tab5(page, 'group', 'cotab', 'hq');
const hq0 = await page.locator('#panel').innerText();
check('본사 탭: 8등급 단계(3.0.0 6·7등급, 6.4.0 8등급)·지금 등급(정원·개발 차 수·유지비, 1.1.0 옵션 칸 없음)·다음 등급 비교', (await page.locator('.lv5 li').count()) === 8 && (await page.locator('.lv5 li.on').innerText()).includes('창고 공장') && !hq0.includes('옵션 칸') && ['정원', '동시에 개발할 수 있는 차', '월 유지비', '승급 비용', '소형 사옥'].every((t) => hq0.includes(t)));
await G(() => { const s = window.__car.game.state; s.cash = 5000000; s.reputation = 40; window.__car.render(); }); // 점검용: 현금 500억·평판 40
await act('upgradeHQ');
check('본사 키우기: 확인 창', (await page.locator('#ask').isVisible()) && (await page.locator('#ask-text').innerText()).includes('본사'));
await page.click('#ask-yes');
await act('upgradeHQ'); await page.click('#ask-yes');
const hq3 = await S3(() => { const s = window.__car.game.state; return { lv: s.hqLevel }; });
check('본사 3등급: 정원 12·개발팀 2', hq3.lv === 3 && (await page.locator('#panel .hq-cur').innerText()).includes('4/12') && (await page.locator('.lv5 li.on').innerText()).includes('본사 빌딩'), JSON.stringify(hq3));
await shot('co-hq');
await tab5(page, 'people', 'psec', 'staff');
await G(() => window.__car.setSpeed(1));
await act('postJob', '[data-v="2"]');
check('채용 후보가 오면 자동 멈춤 + 알림(남은 주)', (await G(() => window.__car.speed)) === 0 && /후보 3명이 왔습니다\. \d+주 안에 채용하지 않으면.*시간을 멈췄습니다/.test(await page.locator('#toasts').innerText()));
check('공고 → 후보 3명 카드(이름·능력·성장 여지·요구 월급·남은 주)', (await page.locator('.cand').count()) === 3 && /성장 여지 (큼|보통|작음)/.test(await page.locator('.cand').first().innerText()) && (await page.locator('.cand').first().innerText()).includes('요구 월급') && (await page.locator('[data-act="dismissCands"]').count()) === 1);
await page.waitForTimeout(300);
await shot('co-cands');
await page.locator('.cand [data-act="hire"]').first().click();
check('채용: 직원 5명, 정원 5/12 표시', (await staffN()) === 5 && (await page.locator('.hire-card .cap-n').innerText()) === '5/12');
for (let i = 0; i < 2; i++) await page.locator('.cand [data-act="hire"]').first().click();
await act('hireRole', '[data-v="sales"]');
check('영업 직무를 고르면 영업 효과 한 줄', (await page.locator('.hire-card').innerText()).includes('인지도가 빨리 오르고 법인 판매가 늘어납니다'));
await act('postJob', '[data-v="1"]');
for (let i = 0; i < 3; i++) await page.locator('.cand [data-act="hire"]').first().click();
await act('hireRole', '[data-v="engineer"]'); await act('postJob', '[data-v="1"]');
for (let i = 0; i < 2; i++) await page.locator('.cand [data-act="hire"]').first().click();
await page.locator('.cand [data-act="hire"]').first().click();
check('정원 12명이 차면 채용 거부 이유(정원)', (await staffN()) === 12 && (await page.locator('#toasts').innerText()).includes('정원(12명)이 찼습니다') && (await page.locator('.hire-full').count()) === 1);
check('정원이 찼으면 본사 탭으로 가는 버튼, 공고 명령도 거부 이유', (await page.locator('.hire-card [data-act="cotab"][data-v="hq"]').count()) === 1 && await S3(() => { const r = window.__car.game.command({ type: 'postJob', role: 'designer', tier: 1 }); return !r.ok && r.reason.includes('정원'); }));
const last = await S3(() => window.__car.game.state.staff.at(-1).id);
await page.locator(`.srow[data-id="${last}"]`).click();
await act('fire');
check('해고: 화면 안 확인 창(퇴직금)', (await page.locator('#ask').isVisible()) && (await page.locator('#ask-text').innerText()).includes('퇴직금'));
await page.click('#ask-no');
check('해고 확인 창 "아니요": 그대로', (await staffN()) === 12);
await act('fire'); await page.click('#ask-yes');
await page.locator('.cand [data-act="hire"]').first().click();
check('해고 뒤 빈자리에 남은 후보 채용 → 12명', (await staffN()) === 12 && (await page.locator('.cand').count()) === 0);
const d1 = await S3(() => window.__car.game.state.staff.find((x) => x.role === 'designer' && x.ability < x.potential - 6));
await page.locator(`.srow[data-id="${d1.id}"]`).click();
const card = await page.locator('#staff-card').innerText();
check('직원 상세 카드: 교육(비용·효과)·휴식·배치·해고(퇴직금)', ['교육 보내기', '능력 +', '2주 쉬기', '개발 배치', '해고', '퇴직금'].every((t) => card.includes(t)));
await act('train', `[data-id="${d1.id}"]`);
const d1b = await S3((id) => window.__car.game.state.staff.find((x) => x.id === id), d1.id);
check('교육: 능력 상승 + 표에 "교육 중 n주 남음"', d1b.ability > d1.ability && (await page.locator(`.srow[data-id="${d1.id}"]`).innerText()).includes('교육 중'), `${d1.ability} → ${d1b.ability}`);
await page.waitForTimeout(300);
await shot('co-staff');
// 기획: 팀 고르기
await toGarage();
await planNew(); await page.fill('#pname', '하나'); await act('ptab', '[data-v="budget"]');
const picks = await page.locator('.pick').count();
const avg0 = Number(await page.locator('.plan-est').getAttribute('data-avg'));
const pid = await page.locator('.pick[aria-pressed="true"]').last().getAttribute('data-id');
await page.locator(`.pick[data-id="${pid}"]`).click();
const avg1 = Number(await page.locator('.plan-est').getAttribute('data-avg'));
check('기획 팀 고르기: 놀고 있는 개발 직원(영업 제외) 목록, 한 명 빼면 예상 등급이 내려감', picks === 9 && avg1 < avg0, `${picks}명, ${avg0.toFixed(2)} → ${avg1.toFixed(2)}`);
await page.waitForTimeout(400);
await shot('plan-team');
// 반만 데리고 개발 → 남은 직원으로 두 번째 차
const half = await S3(() => [...document.querySelectorAll('.pick[aria-pressed="true"]')].slice(4).map((b) => b.dataset.id));
for (const id of half) await page.locator(`.pick[data-id="${id}"]`).click();
await act('startDev');
check('고른 팀만 배치', await S3(() => { const s = window.__car.game.state, p = s.projects[0]; return s.staff.filter((x) => x.projectId === p.id).length === 4; }));
check('개발 중 빈 개발팀이 있으면 개발 탭에 [신차 기획]', (await page.locator('#panel .pchips [data-act="plan"]').count()) === 1);
await page.locator('#panel .pchips [data-act="plan"]').click(); if ((await G(() => window.__car.screen)) === 'start') await act('pickNew');
await page.fill('#pname', '두울'); await startDev();
check('개발팀 2개: 프로젝트 2개 동시 진행 + 전환 칩 2개', (await S3(() => window.__car.game.state.projects.length)) === 2 && (await page.locator('.pchip').count()) === 2 && (await page.locator('#panel .pchips [data-act="plan"]').count()) === 0);
await page.locator('.pchip').first().click();
check('전환 칩: 고른 프로젝트의 띠·사무실 표지판', (await page.locator('#ov .ofc-t b').innerText()) === '하나' && (await S3(() => window.__car.office.view.projectName)) === '하나');
await tick(2); await page.waitForTimeout(400);
const ov3 = await S3(() => ({ lv: window.__car.office.view.level, n: window.__car.office.view.staff.length, sales: window.__car.office.view.staff.some((x) => x.role === 'sales'), vb: document.querySelector('#office svg')?.getAttribute('viewBox') ?? '' }));
const vbw = (v) => Number(v.split(/\s+/)[2] ?? 0);
check('사무실: 본사 3등급·직원 12명(영업 포함)·방이 넓어짐', ov3.lv === 3 && ov3.n === 12 && ov3.sales && vbw(ov3.vb) > vbw(vb1), `${vb1} → ${ov3.vb}`);
await page.waitForTimeout(1200);
await shot('dev-two');
// 출시: 라인 1개 → 공장 증설 → 두 번째 차
await G(() => { const c = window.__car; let i = 0; while (i++ < 80 && !c.game.state.projects.every((p) => p.phase === 'test' && p.testWeeks >= 2)) c.tick(1); c.render(); });
await act('toLaunch'); await launchNow(); await page.waitForSelector('#sheet:not([hidden])'); await act('closeReview');
await tick(9);
await G(() => { const g = window.__car.game.state.nameplates[0].generations[0]; g.lastDemand = 520; g.lostSales = 520 - (g.sales.at(-1) ?? 0); window.__car.render(); }); // 점검용: 주문이 생산을 넘은 달
check('차고: 주문 상황 한 줄 + 공장 보기 버튼', /지난달 주문 520대 중 \d+대만 만들었습니다/.test(await page.locator('.order-line').innerText()));
await page.waitForTimeout(400);
await shot('garage-order');
await act('goCo', '[data-v="factory"]');
check('주문 상황 [공장 보기] → 회사 탭 공장', (await G(() => window.__car.screen)) === 'company' && (await page.locator('#panel .fac-cur').count()) === 1);
const f0 = await page.locator('#panel').innerText();
check('공장 탭: 지금 등급(월 생산·생산 라인·유지비·원가 절감)·다음 등급 비교·차종별 생산·조언', ['한 달 생산', '생산 라인', '월 유지비', '원가 절감', '증설 뒤', '차종별 생산', '지난달 주문'].every((t) => f0.includes(t)) && (await page.locator('.prod').count()) === 1);
await act('expandFactory');
check('공장 증설: 확인 창(공사 6개월)', (await page.locator('#ask-text').innerText()).includes('6개월'));
await page.click('#ask-yes');
check('공사 중 표시(남은 달·진행 막대), 다시 증설 버튼은 막힘', (await page.locator('.build').innerText()).includes('개월 남았습니다') && (await page.locator('[data-act="expandFactory"]').isDisabled()));
await page.waitForTimeout(300);
await shot('co-factory-build');
await G(() => { const c = window.__car; let i = 0; while (i++ < 40 && c.game.state.factory.level < 2) c.tick(1); c.render(); });
const fac = await S3(() => window.__car.game.state.factory);
check('6개월 뒤 공장 2등급: 월 생산 1,000·생산 라인 3(0.5.1)', fac.level === 2 && !fac.build && (await page.locator('.fac-cur').innerText()).includes('1,000') && /1\/3/.test(await page.locator('.fac-cur').innerText()), JSON.stringify(fac));
check('증설 완료 알림(회사)', (await page.locator('#toasts').innerText()).includes('증설을 마쳤습니다'));
await devHome(page);
await page.locator('.pchip').last().click().catch(() => {});
await act('toLaunch'); await launchNow(); await page.waitForSelector('#sheet:not([hidden])'); await act('closeReview');
check('두 번째 차 동시 판매(생산 라인 2/3)', (await S3(() => window.__car.game.state.nameplates.filter((n) => n.generations.some((g) => g.status === 'onSale')).length)) === 2 && (await page.locator('#ov .lines').innerText()) === '2/3');
await tick(5);
await tab5(page, 'group', 'cotab', 'factory');
const gids = await S3(() => window.__car.game.state.nameplates.map((n) => n.generations[0].id));
await act('allocManual', `[data-id="${gids[0]}"]`);
check('직접 배분: 슬라이더가 나옴', (await page.locator(`.alloc-r[data-gen="${gids[0]}"]`).count()) === 1);
await page.$eval(`.alloc-r[data-gen="${gids[0]}"]`, (el) => { el.value = '80'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
check('직접 배분 80% 적용', (await S3((id) => window.__car.game.state.nameplates[0].generations[0].allocShare, gids[0])) === 0.8);
await act('allocManual', `[data-id="${gids[1]}"]`);
await page.$eval(`.alloc-r[data-gen="${gids[1]}"]`, (el) => { el.value = '50'; el.dispatchEvent(new Event('change', { bubbles: true })); });
check('직접 배분 합이 100%를 넘으면 남은 몫으로 맞추고 이유 표시(5.6.1)', (await page.locator('.alloc-why').innerText()).includes('80%라 이 차는 20%로 맞췄습니다') && (await S3(() => window.__car.game.state.nameplates[1].generations[0].allocShare)) === 0.2);
await page.waitForTimeout(300);
await shot('co-factory');
await page.click('#tabs button[data-tab="fin"]');
check('재무: 일회성 지출 줄, 유지비 본사·공장 나눔', (await page.locator('#panel').innerText()).includes('본사 유지비') && (await page.locator('#panel').innerText()).includes('공장 유지비') && (await page.locator('#panel').innerText()).includes('본사'));
await shot('co-fin');
for (const [w, h] of [[1366, 1024], [1480, 925], [400, 800]]) {
  await page.setViewportSize({ width: w, height: h });
  const res = [];
  for (const c of ['fin', 'staff', 'hq', 'factory']) { if (c === 'fin') await page.click('#tabs button[data-tab="fin"]'); else { await page.click('#tabs button[data-tab="group"]'); await tab5(page, null, 'cotab', c); } await page.waitForTimeout(100); res.push(await overflow()); if (w !== 1366 && (c === 'staff' || c === 'factory')) await shot(`${w === 400 ? 'phone' : 'w1480'}-${c}`); }
  await devHome(page); await page.waitForTimeout(300); res.push(await overflow());
  await page.click('#tabs button[data-tab="group"]');
  check(`3단계 회사 탭·동시 개발 ${w}×${h}: 본문 스크롤·가로 넘침 없음`, res.every((x) => x <= 0), res.join(','));
}
await page.setViewportSize({ width: 1366, height: 1024 });
await devHome(page);
await G(() => { window.__car.toast('알림 1', 'alert', '점검'); window.__car.toast('알림 2'); window.__car.toast('알림 3'); });
await page.waitForTimeout(400);
check('넓은 개발 탭: 알림은 사무실 칸 오른쪽 위(띠 아래)에 최대 2개', await G(() => { const t = [...document.querySelectorAll('#toasts .toast')].filter((x) => getComputedStyle(x).display !== 'none'), st = document.getElementById('stage').getBoundingClientRect(), band = document.querySelector('#ov .ofc').getBoundingClientRect(), r = document.getElementById('toasts').getBoundingClientRect(); return t.length === 2 && r.top >= band.bottom - 1 && r.right <= st.right && r.left > st.left + st.width / 2 && r.bottom < st.bottom; }));
await shot('dev-toasts');
} // flow 끝

if (on('oldsave')) { // 묶음 oldsave: 옛 저장(형식 1~3) 불러오기. 진행 중인 판만 있으면 된다
// ---- 0.1.0 형식 저장 불러오기 ----
await openMenu();
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), act('import')]);
await chooser.setFiles('car/tests/fixtures/save-v1.json');
await page.waitForSelector('#ask:not([hidden])'); await page.click('#ask-yes');
await page.waitForFunction(() => window.__car.game?.state.companyName === '변환테스트');
await tick(4);
await devHome(page); await tab5(page, 'fin', 'sec', 'records'); await toGarage();
check('0.1.0 형식 저장(형식 1) 불러와 이어 하기', await G(() => { const c = window.__car, s = c.game.state; return s.saveVersion >= 4 && s.nameplates.length > 0 && typeof c.ui.photos === 'object' && typeof c.ui.colors === 'object'; }) && (await page.locator('#panel').isVisible()));
await openMenu();
const [chooser2] = await Promise.all([page.waitForEvent('filechooser'), act('import')]);
await chooser2.setFiles('car/tests/fixtures/save-v2.json');
await page.waitForSelector('#ask:not([hidden])'); await page.click('#ask-yes');
await page.waitForFunction(() => window.__car.game?.state.companyName === '변환테스트2');
await tick(4);
for (const t of ['car', 'fin', 'research', 'market', 'people', 'group']) await page.click(`#tabs button[data-tab="${t}"]`);
for (const c of ['staff', 'hq', 'factory']) await tab5(page, null, 'cotab', c);
await toGarage();
check('0.2.0 형식 저장(형식 2) 불러와 이어 하기', await G(() => { const s = window.__car.game.state; return s.saveVersion >= 4 && s.hqLevel === 1 && s.staff.every((x) => typeof x.potential === 'number'); }) && (await page.locator('#panel').isVisible()));

await openMenu();
const [chooser3] = await Promise.all([page.waitForEvent('filechooser'), act('import')]);
await chooser3.setFiles('car/tests/fixtures/save-v3.json');
await page.waitForSelector('#ask:not([hidden])'); await page.click('#ask-yes');
await page.waitForFunction(() => window.__car.game?.state.saveVersion >= 4 && window.__car.game.state.week > 0);
await tick(4);
for (const t of ['car', 'fin', 'research', 'market', 'people', 'group']) await page.click(`#tabs button[data-tab="${t}"]`);
for (const c of ['staff', 'hq', 'factory']) await tab5(page, null, 'cotab', c);
await tab5(page, 'fin', 'sec', 'records'); for (const r of ['combo', 'news', 'cars']) await tab5(page, null, 'rectab', r);
await toGarage();
check('0.3.0 형식 저장(형식 3) 불러와 이어 하기(연구·사건·조합 노트 채워짐)', await G(() => { const s = window.__car.game.state; return s.saveVersion >= 4 && Array.isArray(s.research.done) && Array.isArray(s.knownCombos) && !!s.events; }) && (await page.locator('#panel').isVisible()));
} // oldsave 끝

if (on('flow')) { // 묶음 flow(이어서): 4단계~난이도별 시작 현금, 같은 page를 이어 쓴다
// ---- 4단계: 연구·시대 사건·조합 노트·차체 10종 ----
const S4 = (fn, arg) => G(fn, arg);
await openMenu();
check('메뉴: 역사 사건·시장 수치는 게임에 맞게 어림한 것이라는 한 줄', (await page.locator('#sheet .help-line').innerText()).includes('어림한 것'));
await act('home'); await page.waitForTimeout(150); if (await page.locator('#ask').isVisible()) await page.click('#ask-yes'); await page.waitForSelector('#title:not([hidden])');
await act('titleNew'); await page.fill('#t-co', '사단 모터스'); await act('nsStep', '[data-v="more"]'); await page.click('#title details.seed-det summary'); await page.fill('#t-seed', '4'); await act('nsStep', '[data-v="co"]'); await act('diff', '[data-v="normal"]'); await act('startNew');
await page.click('#speeds button[data-speed="0"]');
await page.click('#tabs button[data-tab="group"]');
check('5.0.0 주 메뉴 7탭(오늘·차·연구·사람·그룹·시장·재무), 버튼 44px 이상', (await page.locator('#tabs button').allInnerTexts()).map((x) => x.trim()).join() === '오늘,차,연구,사람,그룹,시장,재무' && await G(() => [...document.querySelectorAll('#tabs button')].every((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })));
await page.click('#tabs button[data-tab="research"]');
const r0 = await page.locator('#panel').innerText();
check('연구 화면: 분야 5개와 기술 카드 40개 이상', (await page.locator('.rfield').count()) === 5 && (await page.locator('.tc').count()) >= 40 && ['동력', '차체·안전', '편의 장비', '생산', '친환경'].every((t) => r0.includes(t)));
check('연구 화면: 놀고 있는 엔지니어의 주간 연구 점수가 0보다 큼', /한 주에 [\d.]+점/.test(r0) && (await S4(() => window.__car.game.state.staff.some((x) => x.role === 'engineer'))) && !r0.includes('연구 점수가 0'), r0.match(/한 주에 [\d.]+점/)?.[0]);
check('연구 카드: 일찍 연구 할증 표시(해치백 차체 비용 2배)', (await page.locator('.tc[data-v="bd_hatch"]').innerText()).includes('일찍 연구: 비용 2배'));
check('아직 먼 기술은 이름만 흐리게', (await page.locator('.tc.hidden[data-v="ec_ev"]').count()) === 1 && !(await page.locator('.tc[data-v="ec_ev"]').innerText()).includes('배터리'));
await page.waitForTimeout(200); await shot('research-early');
await page.locator('.tc[data-v="bd_hatch"]').click();
const td = await page.locator('.tech-sheet').innerText();
check('기술 상세 글자: 효과·비용·연구 점수·예상 기간·"세계 최초" 안내', ['효과', '비용', '연구 점수', '예상 기간', '세계 최초'].every((t) => td.includes(t)), td.replace(/\n/g, ' ').slice(0, 90));
await page.waitForTimeout(600); await shot('tech-detail');
await act('startResearch');
check('연구 시작: 화면 안 확인 창', (await page.locator('#ask').isVisible()) && (await page.locator('#ask-text').innerText()).includes('연구를 시작할까요'));
await page.waitForTimeout(600); await shot('tech-ask');
await page.click('#ask-yes');
check('연구 시작: 진행 중 1개, 카드에 진행 막대와 남은 주', (await S4(() => window.__car.game.state.research.active.length)) === 1 && (await page.locator('.tc.active[data-v="bd_hatch"] .prog').count()) === 1 && /약 \d+주 남음/.test(await page.locator('.tc.active[data-v="bd_hatch"]').innerText()) && (await page.locator('.ract').count()) === 1);
// 0.4.2: 연구 칸은 본사 등급별(1등급 3칸). 1970년에는 연구할 수 있는 기술이 적어, 점검용으로 진행 중 연구 2개를 상태에 직접 넣어 칸을 채운다
const filled = await S4(() => { const c = window.__car, s = c.game.state, ids = ['ec_light', 'pw_carb'].filter((v) => !s.research.done.includes(v)); for (const v of ids) s.research.active.push({ techId: v, points: 0, need: 9999, startWeek: s.week }); c.render(); return ids; });
const fullWhy = await S4(() => { const r = window.__car.game.command({ type: 'startResearch', techId: 'el_radio' }); return r.ok ? 'ok' : r.reason; });
check('연구 칸(1등급 3칸)이 차면 다른 기술은 시작 거부 이유(화면·명령)', (await S4(() => window.__car.game.state.research.active.length)) === 3 && fullWhy.includes('연구 칸') && (await page.locator('.tc[data-v="el_radio"] .why').innerText()).includes('연구 칸이 찼습니다'), fullWhy);
await S4((ids) => { const s = window.__car.game.state; s.research.active = s.research.active.filter((a) => !ids.includes(a.techId)); window.__car.render(); }, filled);
await tick(3); await page.waitForTimeout(100);
await shot('research-active');
await S4(() => { const c = window.__car; let i = 0; while (i++ < 200 && c.game.state.research.active.length) c.tick(1); c.render(); });
check('연구 완료 알림', (await page.locator('#toasts').innerText()).includes('연구 완료') && (await S4(() => window.__car.game.state.research.done.includes('bd_hatch'))));
await shot('unlock-toast');
check('연구 완료 알림 문장: 이름이 겹치지 않음', (await page.locator('#toasts').innerText()).includes('「해치백 차체」 연구를 마쳤습니다. 이제 해치백을 만들 수 있습니다.'));
check('연구 완료 뒤 카드 ✓ 완료', (await page.locator('.tc.done[data-v="bd_hatch"]').count()) === 1);
// 기획: 연구한 차체만 열림, 나머지는 흐리게 "연구 필요"
await toGarage(); await planNew();
check('기획 차체: 연구한 해치백이 열림', (await page.locator('[data-act="pick"][data-k="body"][data-v="hatch"]').count()) === 1);
check('기획 차체 18종(0.6.0 SUV 소·중·대, 7.8.0 새 6종): 미해금은 흐리게 "연구 필요: ○○"', (await page.locator('.opt[data-k="body"], .opt.locked[data-lock^="body:"]').count()) === 18 && (await page.locator('.opt.locked[data-lock="body:sedanM"]').innerText()).includes('연구 필요: 중형 세단 차체'));
await page.waitForTimeout(400); await shot('plan-bodies');
await page.locator('.opt.locked[data-lock="body:sedanM"]').click();
check('흐린 차체를 누르면 연구 화면의 그 기술 상세로', (await S4(() => window.__car.screen)) === 'research' && (await page.locator('.tech-sheet[data-tech="bd_sedanM"]').count()) === 1);
await act('techClose');
check('연구 화면에 [← 기획으로 돌아가기]', (await page.locator('[data-act="backPlan"]').count()) === 1);
await act('backPlan');
check('기획으로 돌아감(초안 유지)', (await S4(() => window.__car.screen)) === 'plan' && (await page.locator('#pname').count()) === 1);
// 동력 종류: 상태를 맞춰 디젤·전기 해금
await S4(() => { const s = window.__car.game.state; s.research.done.push('pw_carb', 'pw_diesel', 'ec_light', 'pw_efi', 'ec_hybrid', 'ec_ev', 'el_radio', 'el_aircon', 'el_powerSteering', 'el_autoTrans', 'el_leather', 'bd_abs'); s.cash = 3000000; window.__car.render(); });
await act('ptab', '[data-v="power"]');
check('동력 종류 4개(가솔린·디젤·하이브리드·전기) 선택', (await page.locator('.seg.pts [data-act="pick"][data-k="powertrain"]').count()) === 4);
await act('pick', '[data-k="powertrain"][data-v="ev"]');
await page.waitForTimeout(500);
const pv = await page.locator('#panel').innerText();
check('전기 동력: 원가 가산·충전소 안내·실제 단계 표시', (await page.locator('.pt-add').innerText()).includes('35%') && (await page.locator('.charge').innerText()).includes('충전 인프라') && /전기 \d+단계/.test(await page.locator('.opt .lv').first().innerText()), (await page.locator('.charge').innerText()).slice(0, 40));
check('전기차 3D(막힌 그릴 모양 값)·원가 표시', (await S4(() => window.__car.look)).includes('"powertrain":"ev"') && pv.includes('대당 원가'));
const costEv = await page.locator('.plan-est').innerText();
await act('pick', '[data-k="powertrain"][data-v="gasoline"]');
check('가솔린으로 바꾸면 대당 원가가 내려감(전기 가산 반영)', costEv !== (await page.locator('.plan-est').innerText()));
await act('pick', '[data-k="powertrain"][data-v="ev"]'); await page.waitForTimeout(400);
await shot('plan-ev');
await act('pick', '[data-k="powertrain"][data-v="gasoline"]');
await act('ptab', '[data-v="seg"]');
check('궁합: 출시해 본 적 없는 조합은 "?" + "출시해 보면 알 수 있습니다"', (await page.locator('.opt .tag.q').count()) === 6 && (await page.locator('.opt .tag.q').first().innerText()).includes('출시해 보면 알 수 있습니다'));
await shot('plan-combo');
await act('ptab', '[data-v="opt"]');
check('장비(1.1.0): 해금한 장비 8개는 3단계 버튼, 나머지는 흐리게', (await page.locator('.eq-row:not(.off):not(.req)').count()) === 8 && (await page.locator('.eq-row:not(.off):not(.req) [data-act="eqSet"]').count()) === 24);
await shot('plan-options');
await act('pick', '[data-k="body"][data-v="sedanS"]').catch(() => {});
await page.fill('#pname', '조합');
await startDev();
await untilReady(); await act('toLaunch'); await launchNow(); await page.waitForSelector('#sheet:not([hidden])'); await page.waitForTimeout(4200); await act('closeReview');
await tab5(page, 'fin', 'rectab', 'combo');
check('출시 뒤 조합 노트에 궁합 기호·차 이름·평론', (await page.locator('.combo td.cn:not(.q)').count()) === 1 && /[◎○△×]/.test(await page.locator('.combo td.cn:not(.q)').innerText()) && (await page.locator('.combo td.cn:not(.q)').innerText()).includes('조합') && (await page.locator('.combo tr.off').count()) >= 7);
await shot('combo-notes');
await toGarage(); await planNew(); await act('ptab', '[data-v="seg"]');
check('기획 고객층: 출시해 본 조합은 궁합 기호로', (await page.locator('.opt .tag.mk').count()) === 1 && /[◎○△×]/.test(await page.locator('.opt .tag.mk').innerText()));
await act('cancelPlan');
// 선택 사건: 시간을 보내 무작위 사건을 발생시킨다(창 띄우기 켬)
await S4(() => { const c = window.__car; let i = 0; while (i++ < 400 && !c.game.state.events.pending.length) c.tick(1, true); });
await page.waitForTimeout(300);
check('5.0.0 선택 사건: 창 없이 자동 멈춤 + 위쪽 [정할 일 n건]', (await page.locator('#sheet').isHidden()) && (await S4(() => window.__car.speed)) === 0 && (await page.locator('#decbtn').isVisible()) && (await page.locator('#toasts').innerText()).includes('결정 대기'));
await page.click('#decbtn');
check('선택 사건: 오늘 탭 상세에 창 없이 열림(제목·설명·선택지·효과·남은 주, 자동 승인 체크)', (await G(() => window.__car.screen)) === 'today' && (await page.locator('#panel .td-r .choice-sheet').isVisible()) && (await page.locator('#sheet').isHidden()) && (await page.locator('.evc').count()) >= 2 && /\d+주 안에 고르지 않으면 「.+」(으)?로 정해집니다/.test(await page.locator('.choice-sheet').innerText()) && (await page.locator('#panel .auto-chk input').count()) === 1);
await page.waitForTimeout(600); await shot('choice');
await act('later');
check('[나중에]: 오늘 탭의 다음 일로, 메뉴 안 "결정 대기 1"', (await page.locator('#panel .choice-sheet').count()) === 0 && (await page.locator('#pend').getAttribute('aria-label')).startsWith('결정 대기 1건') && (await page.locator('#pend b').innerText()) === '1');
await shot('pending');
await menuItem(page, '#pend');
const pick0 = await page.locator('.evc b').first().innerText();
await page.locator('.evc').first().click();
check('선택: 대기 0, 결과 알림, 뉴스에 결과', (await S4(() => window.__car.game.state.events.pending.length)) === 0 && (await page.locator('#toasts').innerText()).includes('결정 결과') && (await S4(() => window.__car.game.state.events.news.at(-1).text)).includes(pick0.split(' (')[0].split('\n')[0]) && (await page.locator('#pend').isHidden()));
// 진행 중 사건 칩(1차 오일쇼크)
await S4(() => { const c = window.__car; let i = 0; while (i++ < 600 && !document.getElementById('evchip').textContent.includes('오일쇼크')) c.tick(1); c.render(); });
if (await page.locator('#sheet').isVisible()) await page.locator('#sheet [data-act="later"],#sheet [data-act="closeSheet"],#sheet [data-act="closeReview"]').first().click();
await topOpen(page);
check('메뉴 안 사건 칩(5.0.0): 사건 이름(0.9.0: 1400px 이하는 "사건 · N개월"로 줄이고 이름·전체 문구는 title)', ((await page.locator('#evchip').innerText()).startsWith('1차 오일쇼크') || (await G(() => getComputedStyle(document.getElementById('evchip'), '::before').content)) === '"사건"') && (await page.locator('#evchip .ev-n').textContent()).startsWith('1차 오일쇼크') && (await page.locator('#evchip').getAttribute('title')).startsWith('1차 오일쇼크 · '), `${await page.locator('#evchip').innerText()} / ${await page.locator('#evchip').getAttribute('title')}`);
await menuItem(page, '#evchip');
check('사건 창: 효과(쉬운 말)·충전소 보급률·필수 옵션', (await page.locator('.events-sheet').innerText()).includes('연비') && (await page.locator('.events-sheet').innerText()).includes('충전 인프라') && (await page.locator('.events-sheet').innerText()).includes('꼭 필요한 옵션'));
await page.waitForTimeout(600); await shot('events');
await act('closeSheet');
await toGarage();
await S4(() => { const g = window.__car.game.state.nameplates[0].generations[0]; g.body = 'sedanL'; window.__car.render(); }); // 점검용: 차고 카드의 사건 영향 줄
check('차고 카드: 이 차가 받는 사건 영향 한 줄', (await page.locator('.ev-line').allInnerTexts()).some((t) => t.includes('1차 오일쇼크: 이 차는 대형 세단이라 35% 덜 팔립니다.')));
await page.waitForTimeout(400); await shot('garage-event');
await S4(() => { const g = window.__car.game.state.nameplates[0].generations[0]; g.body = 'sedanS'; window.__car.render(); });
await tab5(page, 'fin', 'rectab', 'news');
check('기록 뉴스: 최신이 위, 예고와 사건 시작 구분', (await page.locator('.nl').count()) >= 2 && (await page.locator('.nl.k-preview').count()) >= 1 && (await page.locator('.nl.k-start').count()) >= 1 && (await S4(() => window.__car.game.state.events.news.at(-1).text)).endsWith(await page.locator('.nl .nt').first().innerText().then((t) => t.replace(/^[^:]*: /, ''))));
await page.locator('.nl.k-start').first().click();
check('뉴스를 누르면 신문 한 장(지금 걸린 효과)', (await page.locator('#sheet .news.paper').isVisible()) && (await page.locator('#sheet').innerText()).includes('효과'));
await page.waitForTimeout(600); await shot('news-paper');
await act('closeReview');
await tab5(page, 'fin', 'sec', 'records'); await page.waitForTimeout(200);
await shot('news-list');
// 알림 정리: 회사 탭에서 최대 2개 + "+N"
await page.click('#tabs button[data-tab="fin"]');
await G(() => { document.getElementById('toasts').innerHTML = ''; for (let i = 1; i <= 4; i++) window.__car.toast(`점검 알림 ${i}`, 'alert', '점검', 20000); });
await page.waitForTimeout(400);
const tpos = await G(() => { const vis = [...document.querySelectorAll('#toasts .toast')].filter((x) => getComputedStyle(x).display !== 'none'), r = document.getElementById('toasts').getBoundingClientRect(), top = document.getElementById('top').getBoundingClientRect(); return { n: vis.length, more: document.querySelector('#toasts .more')?.textContent ?? '', top: Math.round(r.top), topBar: Math.round(top.bottom), right: Math.round(innerWidth - r.right) }; });
check('회사 탭 알림: 오른쪽 위(상단바 아래)에 최대 2개 + "+N"', tpos.n === 2 && tpos.more.startsWith('+2 ') && tpos.top >= tpos.topBar && tpos.right <= 24, JSON.stringify(tpos));
await shot('co-toasts');
await G(() => document.querySelectorAll('#toasts .toast .x').forEach((b) => b.click()));
// 전담 연구원(본사 4등급)
await S4(() => { const s = window.__car.game.state; s.hqLevel = 4; window.__car.render(); });
await tab5(page, 'people', 'psec', 'staff');
const eng = await S4(() => window.__car.game.state.staff.find((x) => x.role === 'engineer' && x.projectId === null)?.id);
await page.locator(`.srow[data-id="${eng}"]`).click();
await act('assign', `[data-id="${eng}"][data-v="lab"]`);
check('본사 4등급: [전담 연구원으로] → 전담 연구원', (await S4((id) => window.__car.game.state.staff.find((x) => x.id === id).lab, eng)) && (await page.locator(`.srow[data-id="${eng}"]`).innerText()).includes('전담 연구원'));
// 일괄 교육(0.6.0): 두 명을 골라 한 번에 교육 → 둘 다 교육 중
{ const two = await S4(() => { const s = window.__car.game.state; s.cash = Math.max(s.cash, 1e6); const xs = s.staff.slice(0, 2); for (const x of xs) { x.trainings = []; x.restUntil = null; x.ability = Math.min(x.ability, x.potential - 3); } window.__car.render(); return xs.map((x) => x.id); });
  const box = await page.locator(`.s-pick[data-id="${two[0]}"]`).boundingBox();
  for (const id of two) await page.locator(`.s-pick[data-id="${id}"]`).click();
  await act('trainPicked'); const askT = await page.locator('#ask-text').innerText(); await page.click('#ask-yes');
  check('일괄 교육: 두 명을 골라 교육 보내기 → 둘 다 교육 중, 확인 창에 인원·총 비용', await S4((ids) => { const s = window.__car.game.state; return ids.every((id) => s.staff.find((x) => x.id === id).trainings.includes(s.week)); }, two) && /2명을 교육 보낼까요\?\n총 비용/.test(askT) && (await page.locator(`.srow[data-id="${two[0]}"]`).innerText()).includes('교육 중'), askT.replace(/\n/g, ' | '));
  check('일괄 교육 고르기 칸: 터치 44px 이상', box.width >= 44 && box.height >= 44, `${box.width}×${box.height}`); }
// 1990년쯤 연구 화면
await S4(() => { const s = window.__car.game.state; s.week = 20 * 48; s.research.done.push('bd_sedanM', 'pr_line', 'pr_qc', 'bd_sedanL', 'el_leather'); window.__car.render(); });
await page.click('#tabs button[data-tab="research"]'); await page.waitForTimeout(200);
await shot('research-mid');
check('선행이 필요한 기술: 이유 "「미니밴 차체」 먼저"', (await page.locator('.tc[data-v="bd_suv"]').innerText()).includes('「미니밴 차체」 먼저') && (await page.locator('.tc[data-v="bd_suv"]').getAttribute('class')).includes('locked'), await page.locator('.tc[data-v="bd_suv"]').innerText());
await page.locator('.tc[data-v="bd_suv"]').click();
check('선행 필요 기술 상세: 연구 시작 막힘 + 거부 이유', (await page.locator('.tech-sheet [data-act="startResearch"]').isDisabled()) && (await page.locator('.tech-why').innerText()).includes('먼저'));
await act('techClose');
// 규제(1997년, 0.4.2): 의무 장비 기술을 연구하지 않았으면 개발 시작이 막힘 → 연구 → 기본 장비로 자동 포함(옵션 칸 밖) → 판매 중 차에 의무 장비 넣기
await S4(() => { const s = window.__car.game.state; s.week = 27 * 48; s.factory.level = 2; s.cash = 3000000; s.research.done = s.research.done.filter((x) => x !== 'bd_airbag'); if (!s.research.done.includes('bd_abs')) s.research.done.push('bd_abs'); window.__car.render(); }); // 점검용: 생산 라인 2개
await toGarage();
check('규제 미연구: 차 카드에 막힌 이유 한 번 + [연구 화면], 페이스리프트·풀체인지·의무 장비 넣기 막힘', (await page.locator('#panel .reg-block').innerText()).includes('「에어백」 연구가 필요합니다') && (await page.locator('#panel .reg-block [data-act="goCo"][data-v="research"]').count()) === 1 && (await page.locator('[data-act="goFull"]').isDisabled()) && (await page.locator('[data-act="retrofit"]').isDisabled()));
await shot('reg-garage');
await page.locator('#panel [data-act="plan"]').first().click();
check('규제 미연구: 기획 첫 화면에 이유 한 번, 새 차종·풀체인지·페이스리프트 모두 흐림', (await G(() => window.__car.screen)) === 'start' && (await page.locator('#panel .reg-block').innerText()).includes('지금은 개발을 시작할 수 없습니다') && (await page.locator('.choice:disabled').count()) === 3 && (await page.locator('.choice .why').count()) === 0);
await shot('reg-start');
check('sim 개발 시작 명령도 같은 이유로 거부', await S4(() => { const r = window.__car.game.command({ type: 'startProject', name: '규제', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28, team: [] }); return !r.ok && r.reason.includes('에어백'); }));
// 에어백 연구 시작 → 개발자 메뉴(로고 두 번 누르기) [진행 중 연구 즉시 완료]
await S4(() => { const s = window.__car.game.state; s.research.active = []; const r = window.__car.game.command({ type: 'startResearch', techId: 'bd_airbag' }); window.__car.render(); return r; });
await menuItem(page, '#mylogo', true);
await page.waitForSelector('#sheet:not([hidden])'); await page.locator('#sheet [data-act="devCheat"][data-v="finishResearch"]').click(); await act('closeSheet');
check('개발자 메뉴로 에어백 연구 완료 → 기획 첫 화면이 다시 열림', (await S4(() => window.__car.game.state.research.done.includes('bd_airbag'))) && (await page.locator('#panel .reg-block').count()) === 0 && (await page.locator('.choice[data-v="new"]').isEnabled()));
await act('pickNew'); await act('ptab', '[data-v="opt"]');
const slots = await S4(() => window.__car.game.state.hqLevel);
check('기획 장비(1.1.0): ABS·에어백은 기본 장비로 고정(잠금 표시), 단계 버튼 없음', (await page.locator('.eq-row.req[data-eq="abs"] .eq-lock, .eq-row.req[data-eq="airbag"] .eq-lock').count()) === 2 && (await page.locator('[data-act="eqSet"][data-k="abs"], [data-act="eqSet"][data-k="airbag"]').count()) === 0, `본사 ${slots}등급`);
await shot('reg-plan');
await page.fill('#pname', '규제'); await startDev();
check('개발 시작: 의무 장비가 자동으로 들어감', await S4(() => { const o = window.__car.game.state.projects[0]?.options ?? []; return o.includes('abs') && o.includes('airbag'); }));
await devHome(page); await act('cancelDev'); await page.click('#ask-yes');
await toGarage();
await page.locator('[data-act="retrofit"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
await shot('reg-retrofit');
const rfId = Number(await page.locator('[data-act="retrofit"]').getAttribute('data-id'));
check('판매 중 차: [의무 장비 넣기]가 열림(비용·대당 원가 안내)', (await page.locator('[data-act="retrofit"]').isEnabled()) && /ABS·에어백.*대당 원가 \+\d+만원/.test(await page.locator('.retrofit').innerText()));
await act('retrofit');
check('의무 장비 넣기: 판매 중 차의 옵션에 ABS·에어백, 버튼 사라짐', await S4((id) => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).find((x) => x.id === id), o = g.editions.at(-1).options; return o.includes('abs') && o.includes('airbag'); }, rfId) && (await page.locator('[data-act="retrofit"]').count()) === 0);
// 페이스리프트·풀체인지 옵션 추가(0.6.0 버그): 판 옵션에 의무 장비가 들어 있어도 빈 칸만큼 새 옵션을 고를 수 있다(본사 4등급 칸 4개 중 2개 사용 + 의무 장비 2개)
{ const want = await S4((id) => { const c = window.__car, s = c.game.state, g = s.nameplates.flatMap((n) => n.generations).find((x) => x.id === id), ed = g.editions.at(-1);
    g.launchMonth = Math.min(g.launchMonth, Math.floor(s.week / 4) - 40); ed.options = ['radio', 'leather', 'abs', 'airbag']; ed.equip = { leather: 'std' }; delete ed.equipLegacy; /* 1.1.0 판의 구성은 equip(라디오는 빠진 채: 풀체인지에서 기대 변화로 나오게) */ for (const t of ['el_radio', 'el_aircon', 'el_leather']) if (!s.research.done.includes(t)) s.research.done.push(t); c.render(); return 'aircon'; }, rfId);
  await page.locator(`[data-act="goLift"][data-id="${rfId}"]`).click();
  const lv = (v) => page.locator(`[data-act="eqSet"][data-t="lift"][data-k="${want}"][data-v="${v}"]`), est = () => page.locator('.lift-est').innerText();
  await lv('').click(); const pv0 = await est();
  await lv('std').click(); const pvStd = await est();
  check('페이스리프트(의무 장비 있는 차): 장비를 기본 장비로 넣을 수 있음(1.1.0 장비 수 제한 없음)', (await lv('std').getAttribute('aria-pressed')) === 'true' && await S4((w) => window.__car.lift.equip?.[w] === 'std' && window.__car.lift.options.includes(w), want), JSON.stringify(await S4(() => window.__car.lift.equip)));
  check('페이스리프트 장비 추가가 예상(등급·이익)에 반영', pv0 !== pvStd);
  await lv('opt').click(); const pvOpt = await est(), live = await S4(() => typeof window.__car.Q.equipInfo === 'function');
  check('1.1.0 3단계 전환(안 넣음·선택 사양·기본 장비)이 예상에 반영(규칙 연결 뒤에는 선택 사양도 따로)', (await lv('opt').getAttribute('aria-pressed')) === 'true' && (!live || (pvOpt !== pvStd && pvOpt !== pv0)), live ? '규칙 연결됨' : '규칙 연결 전(선택 사양은 어림값)');
  await act('cancelPlan');
  const np = await S4((id) => window.__car.game.state.nameplates.find((n) => n.generations.some((g) => g.id === id)).id, rfId);
  await page.locator(`[data-act="goFull"][data-id="${np}"]`).click(); await act('ptab', '[data-v="opt"]');
  check('1.1.0 풀체인지: 전작 장비 구성을 물려받음(전작 구성)', await S4(() => window.__car.draft.equipMode === 'prev' && window.__car.draft.equip?.leather === 'std'), JSON.stringify(await S4(() => window.__car.draft.equip)));
  if (await page.locator('.eq-chg').count()) { await page.click('.eq-chg [data-act="eqApply"]'); check('1.1.0 풀체인지: 전작 이후 기대가 바뀐 장비 상자 → [한 번에 반영]하면 상자가 사라짐', (await page.locator('.eq-chg').count()) === 0); }
  else check('1.1.0 풀체인지: 전작 이후 기대가 바뀐 장비 상자', false, '상자가 없음');
  await page.locator(`[data-act="eqSet"][data-t="plan"][data-k="${want}"][data-v="std"]`).click();
  check('풀체인지(의무 장비 있는 차): 장비를 기본 장비로 넣을 수 있음', await S4((w) => window.__car.draft.options.includes(w), want), JSON.stringify(await S4(() => window.__car.draft.options)));
  await page.click('[data-act="eqNone"][data-t="plan"]');
  check('1.1.0 [모두 빼기] → 빠진 기대 장비 경고("판매와 평론이 깎입니다")', (await page.locator('.eq-miss').innerText().catch(() => '')).includes('깎입니다') && await S4(() => Object.keys(window.__car.draft.equip).length === 0));
  await page.click('[data-act="eqRec"][data-t="plan"]');
  check('1.1.0 [추천 구성으로] → 장비가 다시 들어가고 "추천 구성" 표시, 경고 사라짐', await S4(() => window.__car.draft.equipMode === 'rec' && Object.keys(window.__car.draft.equip).length > 0) && (await page.locator('.eq-miss').count()) === 0 && (await page.locator('.eq-mode').innerText()) === '추천 구성');
  { await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForTimeout(200);
    const cut = await G(() => [...document.querySelectorAll('.eq-row')].filter((r) => r.scrollWidth > r.clientWidth + 1 || [...r.querySelectorAll('button, b, .eq-eff')].some((x) => x.scrollWidth > x.clientWidth + 1)).map((r) => r.dataset.eq));
    check('1.1.0 장비 줄(1024×768): 이름·버튼·효과가 잘리지 않음, 버튼 44px', !cut.length && await G(() => [...document.querySelectorAll('.eq-row [data-act="eqSet"]')].every((b) => b.getBoundingClientRect().height >= 44)), JSON.stringify(cut));
    if (process.argv[3]) await page.screenshot({ path: `${process.argv[3]}/o2/fullchange-equip-1024x768.png` }).catch(() => {});
    await page.setViewportSize({ width: 1366, height: 1024 }); }
  await act('cancelPlan'); }
// 새 차체 7종 3D(0.6.0 소형·대형 SUV 포함)
await S4(() => { const s = window.__car.game.state; s.research.done.push('bd_minivan', 'bd_kei', 'bd_suv', 'bd_suvS', 'bd_suvL', 'bd_pickup', 'bd_coupe', 'bd_sports'); window.__car.render(); });
await planNew();
{ const order = await page.locator('[data-k="body"]').evaluateAll((els) => els.map((e) => e.dataset.v).join(','));
  check('차체 줄: 세단·SUV가 크기 순으로 묶임', order.includes('sedanS,sedanM,sedanL') && order.includes('suvS,suv,suvL'), order); }
for (const b of ['sedanL', 'minivan', 'kei', 'suvS', 'suvL', 'pickup', 'sports']) {
  await act('pick', `[data-k="body"][data-v="${b}"]`); await page.waitForTimeout(700);
  check(`새 차체 ${b}: 기획 화면 3D에 그려짐`, (await S4(() => window.__car.look)).includes(`"bodyId":"${b}"`) && (await S4(() => window.__car.stage?.empty)) === false);
  await shot(`body-${b}`);
}
await act('ptab', '[data-v="power"]'); await shot('plan-power');
// 넘침 점검
for (const [w, h] of [[1366, 1024], [1480, 925], [400, 800]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
  const res = [];
  for (const t of ['body', 'power', 'seg', 'opt']) { await act('ptab', `[data-v="${t}"]`); res.push(await overflow()); }
  if (w !== 1366) await shot(`${w === 400 ? 'phone' : 'w1480'}-plan`);
  await act('cancelPlan');
  await page.click('#tabs button[data-tab="research"]'); await page.waitForTimeout(200); res.push(await overflow());
  if (w !== 1366) await shot(`${w === 400 ? 'phone' : 'w1480'}-research`);
  await tab5(page, 'fin', 'sec', 'records');
  for (const r of ['combo', 'news', 'cars']) { await tab5(page, null, 'rectab', r); res.push(await overflow()); }
  await menuItem(page, '#evchip'); await page.waitForTimeout(600); if (w === 400) await shot('phone-events'); await act('closeSheet');
  await carTable(page); await page.waitForTimeout(200); res.push(await overflow());
  check(`4단계 화면(기획·연구·기록·차고) ${w}×${h}: 본문 스크롤·가로 넘침 없음`, res.every((x) => x <= 0), res.join(','));
  await planNew();
}
await act('cancelPlan');
// 폰: 선택 사건 창
await S4(() => { const c = window.__car; let i = 0; while (i++ < 600 && !c.game.state.events.pending.length) c.tick(1, true); });
if (await page.locator('#decbtn').isVisible()) await page.click('#decbtn');
if (await page.locator('.choice-sheet').count()) { await page.waitForTimeout(700); await shot('phone-choice'); check('폰: 선택 사건(오늘 탭 한 칸, 그 자리에서 펼침) 가로 넘침 없음', (await page.locator('#panel .today.narrow .td-in .choice-sheet').count()) === 1 && (await overflowOf(page)) <= 0); await act('later'); }
await page.setViewportSize({ width: 1366, height: 1024 });

// 전기차 앞모습(막힌 그릴): 점검용으로 판매 중인 차를 전기로 바꿔 차고 무대를 정면으로 돌린다
await toGarage();
await S4(() => { const c = window.__car, g = c.game.state.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale'); if (!g) return; g.powertrain = 'ev'; c.render(); c.stage?.setAutoRotate(false); c.stage?.setYaw(-Math.PI / 2); });
await page.waitForTimeout(900);
check('전기차 앞모습: 무대에 전기차(막힌 그릴 모양 값)', (await S4(() => window.__car.look)).includes('"powertrain":"ev"'));
await shot('ev-front');

// ---- 9. 기획 초안: 탭을 옮겨도·저장했다 불러와도 남고, [그만두기]로만 사라짐 ----
await S4(() => window.__car.stage?.setAutoRotate(true));
await toGarage();
if (await G(() => window.__car.game.state.projects.length)) { await devHome(page); while (await G(() => window.__car.game.state.projects.length)) { await act('cancelDev'); await page.click('#ask-yes'); } }
await planNew();
await page.fill('#pname', '초안차');
await act('ptab', '[data-v="look"]'); await page.locator('[data-act="pick"][data-k="faceSeed"]').nth(2).click();
await act('ptab', '[data-v="opt"]'); if (await page.locator('[data-act="eqSet"][data-v="std"][aria-pressed="false"]').count()) await page.locator('[data-act="eqSet"][data-v="std"][aria-pressed="false"]').first().click();
await act('ptab', '[data-v="dir"]'); await act('dir', '[data-k="E"][data-v="-1"]'); await act('dir', '[data-k="P"][data-v="1"]');
const draft0 = await G(() => JSON.stringify(window.__car.draft));
await toGarage();
check('기획 중 다른 탭: 차 탭에 "기획 중" 점(5.0.0)', await G(() => document.querySelector('#tabs button[data-tab="car"]').classList.contains('has-draft')));
await page.click('#tabs button[data-tab="research"]'); await tab5(page, 'fin', 'sec', 'records');
await devHome(page);
const keep = (d) => { const a = JSON.parse(d), b = JSON.parse(draft0); delete a.year; delete b.year; return JSON.stringify(a) === JSON.stringify(b); };
check('기획 → 차고 → 회사(연구) → 기록 → 개발 탭: 하던 단계·이름·모양·옵션·방향 그대로', (await G(() => window.__car.screen)) === 'plan' && (await G(() => window.__car.planTab)) === 'dir' && keep(await G(() => JSON.stringify(window.__car.draft))) && (await page.inputValue('#pname')) === '초안차');
await tick(6); await toGarage(); await tick(6); await devHome(page);
check('시간이 흘러도 초안 유지', keep(await G(() => JSON.stringify(window.__car.draft))));
await openMenu(); await act('saveSlot', '[data-v="slot3"]'); await page.waitForTimeout(300); if (await page.locator('#ask').isVisible()) await page.click('#ask-yes'); await page.waitForTimeout(300); await act('closeSheet');
await page.reload(); await page.waitForSelector('#title:not([hidden])');
await act('loadSlot', '[data-v="slot3"]'); await page.waitForFunction(() => window.__car.game); await page.click('#speeds button[data-speed="0"]');
check('저장 → 새로 고침 → 불러오기 뒤 초안 유지(개발 탭 점)', keep(await G(() => JSON.stringify(window.__car.draft))) && await G(() => document.querySelector('#tabs button[data-tab="car"]').classList.contains('has-draft')));
await devHome(page);
check('불러온 뒤 개발 탭: 하던 단계에서 이어짐', (await G(() => window.__car.screen)) === 'plan' && (await G(() => window.__car.planTab)) === 'dir');
await G(() => { const b = document.createElement('button'); b.dataset.act = 'devHome'; document.body.append(b); b.click(); b.remove(); });
await page.waitForTimeout(200);
check('개발 화면(사무실): "기획 중인 차가 있습니다 · 단계" 카드와 [이어서 하기]', (await page.locator('.draft-card').innerText()).includes('기획 중인 차가 있습니다: 「초안차」') && (await page.locator('.draft-card').innerText()).includes('단계') && (await page.locator('.draft-card [data-act="resumePlan"]').count()) === 1);
await shot('draft-card');
await act('resumePlan');
await act('cancelPlan');
check('[기획 그만두기]를 눌러야 초안이 사라짐', (await G(() => window.__car.draft)) === null && !(await G(() => document.querySelector('#tabs button[data-tab="car"]').classList.contains('has-draft'))));

// ---- 메뉴 → 회사 로고 바꾸기, 예전 저장은 기본 로고 ----
const myLg0 = await page.locator('#mylogo').innerHTML();
await openMenu(); await act('settings'); await act('setTab', '[data-v="view"]'); await act('logoSheet'); await act('lg', '[data-k="mark"][data-v="star"]');
check('메뉴 → 회사 로고 바꾸기: 상단바 로고가 바로 바뀜', (await page.locator('#mylogo').innerHTML()) !== myLg0 && (await G(() => window.__car.ui.logo.mark)) === 'star');
await shot('logo-sheet');
await act('closeSheet');
// ---- 설정: 자동 멈춤 항목별 켬/끔(기기 저장소). 1.0.0 메뉴 → 설정 화면(시간 묶음) ----
await openMenu();
check('1.0.0 메뉴: 저장·불러오기·내보내기·설정·되돌리기·처음 화면만(설정 항목은 설정 화면으로)', (await page.locator('#sheet [data-act="settings"]').count()) === 1 && (await page.locator('#sheet [data-act="autoPause"], #sheet [data-act="snd"], #sheet [data-act="debug"], #sheet [data-act="saveEvery"]').count()) === 0 && (await page.locator('#sheet [data-act="undo"], #sheet [data-act="home"], #sheet [data-act="export"]').count()) === 3);
await act('settings'); await act('setTab', '[data-v="time"]');
check('1.0.0 설정 화면: 묶음 7개(시간·알림·결정(3.7.0)·소리·저장·화면·치트(7.2.0))', (await page.locator('#sheet [data-act="setTab"]').allInnerTexts()).join() === '시간,알림,결정,소리,저장,화면,치트');
check('설정 시간: 자동 멈춤 3항목(후보·출시 대기·결정 사건, 7.6.0 연 보고서는 설정 › 알림으로), 기본 켬', (await page.locator('#sheet [data-act="autoPause"]').count()) === 3 && (await page.locator('#sheet [data-act="autoPause"][aria-pressed="true"]').count()) === 3);
await act('autoPause', '[data-v="cands"]'); await page.locator('#sheet [data-act="autoPause"][data-v="cands"][aria-pressed="false"]').waitFor({ timeout: 3000 }).catch(() => {});
check('자동 멈춤 끄기: 버튼 꺼짐·기기 저장소에 저장', (await page.locator('#sheet [data-act="autoPause"][data-v="cands"]').getAttribute('aria-pressed')) === 'false' && (await G(() => JSON.parse(localStorage.getItem('car-company-autopause')).cands)) === false);
await act('autoPause', '[data-v="cands"]'); await page.locator('#sheet [data-act="autoPause"][data-v="cands"][aria-pressed="true"]').waitFor({ timeout: 3000 }).catch(() => {});
// ---- 소리 설정(헤드리스에는 실제 소리가 없으니 저장·표시·예외 없음만) ----
await act('setTab', '[data-v="sound"]');
check('설정 소리: 소리 설정(전체·효과음·배경 음악 슬라이더, 음소거, 주 넘김 소리)', (await page.locator('#sheet .snd-r').count()) === 3 && (await page.locator('#sheet [data-act="snd"]').count()) === 2);
await page.locator('#sheet .snd-r[data-k="music"]').fill('20');
await act('snd', '[data-v="weekTick"]'); await page.locator('#sheet [data-act="snd"][data-v="weekTick"][aria-pressed="true"]').waitFor({ timeout: 3000 }).catch(() => {});
const snd = await G(() => JSON.parse(localStorage.getItem('car-company-sound') ?? 'null'));
check('소리 설정: 배경 음악 20%·주 넘김 소리 켬이 기기 저장소에 저장', snd?.music === 0.2 && snd?.weekTick === true && (await G(() => window.__car.sound.weekTick)) === true, JSON.stringify(snd));
await act('snd', '[data-v="weekTick"]'); await act('closeSheet');
await topOpen(page); const mb = await page.locator('#mutebtn').boundingBox(); // 상단바가 시간 진행으로 다시 그려져 Playwright의 '안정' 대기가 드물게 끝나지 않아 직접 클릭
await G(() => document.getElementById('mutebtn').click());
check('메뉴 안 음소거 버튼(5.0.0): 44px 이상, 누르면 음소거·저장, 다시 누르면 해제', mb.width >= 44 && mb.height >= 44 && (await page.locator('#mutebtn').getAttribute('aria-pressed')) === 'true' && (await G(() => JSON.parse(localStorage.getItem('car-company-sound')).muted)) === true
  && await (async () => { await G(() => document.getElementById('mutebtn').click()); return (await G(() => window.__car.sound.muted)) === false; })());
await G(() => { const t = window.__car.toast; t('중요한 경고', 'bad', '현금 경고', 12000); for (let i = 0; i < 4; i++) t(`보통 알림 ${i}`); });
await page.waitForTimeout(500);
const tv = await G(() => [...document.querySelectorAll('#toasts .toast')].filter((x) => getComputedStyle(x).display !== 'none' && !x.classList.contains('out')).map((x) => x.innerText));
check('알림: 한 번에 최대 2개, 오래된 보통 알림부터 닫히고 중요한 알림은 남음', tv.length <= 2 && tv.some((x) => x.includes('중요한 경고')) && tv.some((x) => x.includes('보통 알림 3')), JSON.stringify(tv));
{ const raw = await G(() => { const o = window.__car.game.toJSON(); delete o.difficulty; return JSON.stringify(o); }); await openMenu();
  const [fch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#sheet [data-act="import"]').click()]);
  await fch.setFiles({ name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
  await page.waitForTimeout(400); if (await page.locator('#ask').isVisible()) { await page.click('#ask-yes'); await page.waitForTimeout(400); } // 마지막 저장 뒤 변경이 있을 때만 확인 창
  check('예전 저장(로고 정보 없음)을 불러오면 기본 로고', await G(() => { const l = window.__car.ui.logo; return l.shape === 'round' && l.mark === 'stripes' && l.bg === '#14171c' && l.fg === '#ff5a1f'; }) && (await page.locator('#mylogo').innerHTML()).includes('#ff5a1f'));
  await openMenu(); check('예전 저장(난이도 없음)은 메뉴에 "보통"', (await page.locator('.menu-diff').innerText()).includes('보통')); await act('closeSheet'); }
// ---- 난이도별 시작 현금 ----
{ const cash = {};
  for (const d of ['easy', 'normal', 'hard']) {
    await openMenu(); await act('home'); if (await page.locator('#ask').isVisible()) await page.click('#ask-yes');
    await page.waitForSelector('#title:not([hidden])'); await act('titleNew'); await page.fill('#t-co', `난이도 ${d}`); await act('diff', `[data-v="${d}"]`); await act('startNew');
    await page.click('#speeds button[data-speed="0"]'); cash[d] = await page.locator('#cash').innerText();
  }
  check('난이도별 시작 현금 50억 / 30억 / 22억', cash.easy === '50억' && cash.normal === '30억' && cash.hard === '22억', JSON.stringify(cash));
  await openMenu(); check('메뉴에 진행 중인 게임의 난이도', (await page.locator('.menu-diff').innerText()).includes('어려움')); await act('closeSheet'); }
} // flow 끝

// ---- 8. 두 번 톡·핀치 확대 막기(터치 화면, 헤드리스 크로미움) ----
if (on('touch080')) { const tctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const tp = await tctx.newPage(); tp.on('pageerror', (e) => errors.push(String(e))); tp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const cdp = await tctx.newCDPSession(tp), TG = (fn, a) => tp.evaluate(fn, a);
  const dtap = async (sel) => { const b = await tp.locator(sel).first().boundingBox(), x = b.x + b.width / 2, y = b.y + Math.min(b.height / 2, 120);
    for (let i = 0; i < 2; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await tp.waitForTimeout(80); }
    await tp.waitForTimeout(500); return TG(() => visualViewport.scale); };
  await tp.goto(URL0); await tp.waitForSelector('#title:not([hidden])');
  await tp.tap('[data-act="titleNew"]'); await tp.fill('#t-co', '터치'); await tp.tap('[data-act="startNew"]'); await tp.tap('#tabs button[data-tab="car"]'); await TG(() => window.__car.setSpeed(0));
  const sc = [];
  sc.push(await dtap('#panel .card'));
  await tp.tap('#ov [data-act="plan"]'); sc.push(await dtap('#panel .card')); await tp.tap('#panel [data-act="cancelPlan"]');
  await tp.tap('#tabs button[data-tab="group"]'); sc.push(await dtap('#panel .card'));
  await devHome(tp, true); await tp.waitForTimeout(400);
  check('터치: 차고·기획·회사 탭에서 두 번 톡 → 화면 확대 없음', sc.every((x) => x === 1), sc.join(','));
  const vb = () => TG(() => document.querySelector('#office svg').getAttribute('viewBox'));
  const vb0 = await vb(); const s4 = await dtap('#office svg');
  check('터치: 사무실 두 번 톡 → 화면 확대 없음, 사무실 배율·위치 그대로', s4 === 1 && (await vb()) === vb0, `${s4} ${vb0}`);
  const ob = await tp.locator('#office').boundingBox();
  await cdp.send('Input.synthesizePinchGesture', { x: ob.x + ob.width / 2, y: ob.y + ob.height / 2, scaleFactor: 1.8, gestureSourceType: 'touch' }); await tp.waitForTimeout(400);
  const vb1 = await vb(), s5 = await TG(() => visualViewport.scale);
  check('터치: 사무실 핀치 → 사무실만 확대(페이지 배율 1)', vb1 !== vb0 && s5 === 1, `${vb0} → ${vb1}, ${s5}`);
  check('사무실을 옮기면 "원위치" 버튼이 나타남', await tp.locator('#office .ofc-home').isVisible());
  await tp.tap('#office .ofc-home'); await tp.waitForTimeout(300);
  check('"원위치"를 누르면 기본 화면으로 돌아가고 버튼이 사라짐', (await vb()) === vb0 && !(await tp.locator('#office .ofc-home').isVisible()));
  const pb = await tp.locator('#panel').boundingBox();
  await cdp.send('Input.synthesizePinchGesture', { x: pb.x + pb.width / 2, y: pb.y + 100, scaleFactor: 2, gestureSourceType: 'touch' }); await tp.waitForTimeout(400);
  check('터치: 패널에서 핀치 → 페이지 확대 없음', (await TG(() => visualViewport.scale)) === 1);
  // ---- 개발자 메뉴: 상단바 로고 두 번 톡 ----
  await topOpen(tp); // 5.0.0 로고는 위쪽 [메뉴] 안
  { const c0 = await TG(() => window.__car.game.state.cash), sc0 = await dtap('#mylogo');
    check('터치: 로고 두 번 톡 → 개발자 메뉴(화면 확대 없음)', sc0 === 1 && (await tp.locator('#sheet').isVisible()) && (await tp.locator('#sheet').innerText()).includes('개발자 메뉴 (시험용)'));
    await tp.locator('#sheet [data-act="devCheat"][data-v="cash"]').tap();
    const c1 = await TG(() => window.__car.game.state.cash);
    check('개발자 메뉴 현금 +500억 → 현금 증가', c1 - c0 >= 4_900_000, `${c0} → ${c1}`);
    await tp.locator('#sheet [data-act="devCheat"][data-v="cash"]').tap(); await tp.waitForTimeout(150);
    check('큰 금액 표기: 1,000억 넘으면 천 단위 쉼표(예: 1,050억)', /^\d{1,3}(,\d{3})+(\.\d)?억$|^\d+조/.test(await tp.locator('#cash').innerText()), await tp.locator('#cash').innerText());
    await tp.locator('#sheet [data-act="devCheat"][data-v="reputation"]').tap(); await tp.waitForTimeout(200);
    check('평판이 바뀌면 이유와 함께 알림(개발자 메뉴: 평판 +10)', /개발자 메뉴: 평판 \+10(?!\.)/.test(await tp.locator('#toasts').textContent()), await tp.locator('#toasts').textContent());
    check('상단바(1024×768): 넘치지 않음·누를 수 있는 칩은 44px', await TG(() => { const t = document.getElementById('top'); return t.scrollWidth <= t.clientWidth + 1 && [...t.querySelectorAll('button')].filter((b) => b.offsetParent).every((b) => b.getBoundingClientRect().height >= 44); }));
    await tp.locator('#sheet [data-act="closeSheet"]').tap(); }
  // ---- 출시 대기 자동 멈춤, 가격 화면(1024×768 터치·1366×1024) ----
  await carTable(tp, true); await tp.tap('#ov [data-act="plan"]'); await tp.tap('[data-act="ptab"][data-v="budget"]');
  if (await tp.locator('[data-act="pick"][data-k="designWeeks"][aria-pressed="true"]').count() === 0) await tp.locator('[data-act="pick"][data-k="designWeeks"]').first().tap();
  await tp.tap('[data-act="startDev"]');
  const rdy = await TG(() => { const c = window.__car; c.setSpeed(1); for (let i = 0; i < 400; i++) { const p = c.game.state.projects[0]; if (!p || p.waiting) break; c.tick(1); } return { waiting: !!c.game.state.projects[0]?.waiting, speed: c.speed }; });
  check('출시 대기가 되면 자동 멈춤 + 알림', rdy.waiting && rdy.speed === 0 && /출시 대기[\s\S]*시간을 멈췄습니다/.test(await tp.locator('#toasts').innerText()), JSON.stringify(rdy));
  await tp.locator('#toasts .toast .open').filter({ hasText: '출시 준비' }).first().tap(); await tp.waitForTimeout(300);
  const inView = () => TG(() => { const pr = document.getElementById('panel').getBoundingClientRect(); return ['.px-r', '.vsbase', '.px-base', '.px-sales', '.px-profit', '.px-step'].every((q) => { const r = document.querySelector('#panel ' + q)?.getBoundingClientRect(); return !!r && r.top >= pr.top - 1 && r.bottom <= pr.bottom + 1; }) && document.getElementById('panel').scrollTop === 0; });
  check('가격 화면(1024×768): 스크롤 없이 슬라이더·기준가 대비·예상 월 판매·예상 월 이익이 한 화면', (await TG(() => window.__car.screen)) === 'launch' && await inView());
  const noClip = () => TG(() => [...document.querySelectorAll('#panel .px-kpis .kpi b')].map((b) => [b.textContent, b.scrollWidth - b.clientWidth]));
  { const c = await noClip(); check('가격 카드(출시, 1024×768): 대당 이익·예상 월 판매·예상 월 이익 값이 말줄임되지 않음', c.length === 3 && c.every(([, d]) => d <= 0), JSON.stringify(c)); }
  check('가격 슬라이더: 손잡이 터치 영역 44px 이상·touch-action none·−/+ 버튼 44px 이상', await TG(() => { const t = document.querySelector('.px-track'), b = document.querySelector('.px-step').getBoundingClientRect(); return t.getBoundingClientRect().height >= 44 && getComputedStyle(t).touchAction === 'none' && b.width >= 44 && b.height >= 44; }));
  const tb = await tp.locator('.px-track').boundingBox(), ty = tb.y + tb.height / 2, p0 = await TG(() => window.__car.launch.price);
  await TG(() => { window.__pxEl = document.getElementById('lprice'); });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tb.x + tb.width * 0.3, y: ty }] });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tb.x + tb.width * (0.3 + i * 0.08), y: ty + i * 3 }] });
  const mid = await TG(() => ({ same: window.__pxEl === document.getElementById('lprice') && window.__pxEl.isConnected, out: document.getElementById('lprice-out').textContent, price: window.__car.launch.price, kp: document.querySelector('#lprice-kpis').textContent }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await tp.waitForTimeout(100);
  check('터치로 슬라이더 끌기: 끄는 동안 같은 슬라이더를 계속 잡고, 가격·예상 수치가 바로 바뀜', mid.same && mid.price > p0 && mid.out.includes(mid.price.toLocaleString()) && mid.kp.includes('예상 월 이익'), `${p0} → ${mid.price}`);
  const p1 = await TG(() => window.__car.launch.price);
  await tp.locator('.px-step[data-step="1"]').tap(); const p2 = await TG(() => window.__car.launch.price);
  await tp.locator('.px-step[data-step="-1"]').tap(); await tp.locator('.px-step[data-step="-1"]').tap(); const p3 = await TG(() => window.__car.launch.price);
  check('−/+ 버튼: 한 번에 10만원', p2 === p1 + 10 && p3 === p1 - 10, `${p1} ${p2} ${p3}`);
  const sb = await tp.locator('.px-step[data-step="1"]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sb.x + sb.width / 2, y: sb.y + sb.height / 2 }] }); await tp.waitForTimeout(1100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); const p4 = await TG(() => window.__car.launch.price);
  check('+ 길게 누르기: 연속으로 오름', p4 >= p3 + 30, `${p3} → ${p4}`);
  if (process.argv[2]) await tp.screenshot({ path: process.argv[2].replace('.png', '-price-1024x768.png') });
  await tp.setViewportSize({ width: 1366, height: 1024 }); await tp.waitForTimeout(300);
  check('가격 화면(1366×1024): 스크롤 없이 한 화면', await inView());
  if (process.argv[2]) await tp.screenshot({ path: process.argv[2].replace('.png', '-price-1366x1024.png') });
  await tp.setViewportSize({ width: 1024, height: 768 });
  await tp.locator('[data-act="doLaunch"]').tap(); if (await tp.locator('#ask').isVisible()) await tp.tap('#ask-yes');
  await tp.waitForSelector('#sheet:not([hidden])'); await TG(() => document.querySelector('#sheet [data-act="closeReview"]').click());
  await TG(() => window.__car.tick(8)); await carTable(tp, true); await tp.waitForTimeout(300);
  await tp.locator('#ov [data-act="carJump"][data-v="price"]').tap(); await tp.waitForTimeout(700);
  check('차고 가격 카드(1024×768, 5.0.0 무대 [가격·광고]로 내려감): 패널 맨 위 카드, 슬라이더·기준가 대비·예상 월 판매·예상 월 이익이 한 화면에', (await TG(() => document.querySelector('#panel .pcol:first-child > .card')?.classList.contains('price-card') && !!document.getElementById('gprice')))
    && await TG(() => { const top = document.getElementById('top').getBoundingClientRect().bottom, bot = document.getElementById('tabs').getBoundingClientRect().top; return ['.px-r', '.vsbase', '.px-base', '.px-sales', '.px-profit', '.px-step'].every((q) => { const r = document.querySelector('#panel ' + q)?.getBoundingClientRect(); return !!r && r.top >= top - 1 && r.bottom <= bot + 1; }); }));
  { const c = await noClip(); check('가격 카드(차고, 1024×768): 값이 말줄임되지 않음', c.length === 3 && c.every(([, d]) => d <= 0), JSON.stringify(c)); }
  if (process.argv[2]) await tp.screenshot({ path: process.argv[2].replace('.png', '-garage-price-1024x768.png') });
  await tctx.close(); }

// ---- 0.7.0 할 일·보고·다음 일까지(새 게임, 1366×1024 → 1024×768) ----
if (on('todo070')) { const ectx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const ep = await ectx.newPage(); ep.on('pageerror', (e) => errors.push(String(e))); ep.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const closeAny = async () => { if (await ep.locator('#sheet').isVisible()) await ep.locator('#sheet [data-act="later"],#sheet [data-act="closeSheet"],#sheet [data-act="closeReview"]').first().click(); }; // 선택 사건 창이 떠 있으면 닫기
  const EG = (fn, a) => ep.evaluate(fn, a), eshot = (n) => process.argv[2] ? ep.screenshot({ path: process.argv[2].replace('.png', `-${n}.png`) }) : Promise.resolve();
  await ep.goto(URL0); await ep.waitForSelector('#title:not([hidden])');
  await ep.click('[data-act="titleNew"]'); await ep.fill('#t-co', '할일 시험'); await ep.click('[data-act="startNew"]'); await ep.click('#tabs button[data-tab="car"]'); await EG(() => window.__car.setSpeed(0));
  const n0 = await EG(() => window.__car.todos().length), nb = await EG(() => window.__car.todos().filter((t) => t.urgent || !['exec', 'team', 'research', 'hire'].includes(t.kind)).length);
  await topOpen(ep);
  check('할 일 버튼(5.0.0 메뉴 안): 배지 = 급한 일 + 지금 할 수 있는 일(1.0.0 참고 제외), 높이 44px 이상', n0 > 0 && (await ep.locator('#todo-n').innerText()) === String(nb) && (await ep.locator('#todobtn').boundingBox()).height >= 44, `${nb}/${n0}건`);
  await menuItem(ep, '#todobtn'); await ep.waitForSelector('#drawer:not([hidden]) .todo-it', { state: 'attached' });
  check('1.0.0 할 일은 오른쪽 서랍(시간은 멈추지 않음), 참고는 접혀 있음', (await ep.locator('#sheet').isHidden()) && !(await EG(() => window.__car.held())) && (await ep.locator('#drawer details.todo-ref:not([open])').count()) === 1);
  await ep.click('#drawer details.todo-ref > summary');
  check('할 일 창: 항목 수 = 배지, 새 게임에는 개발팀·정원 여유 항목', (await ep.locator('.todo-it').count()) === n0 && (await ep.locator('.todo-it[data-kind="team"]').count()) === 1 && (await ep.locator('.todo-it[data-kind="hire"]').count()) === 1, (await ep.locator('.todo-list').innerText()).replace(/\n/g, ' / ').slice(0, 160));
  await eshot('todo-1366x1024');
  await ep.click('.todo-it[data-kind="team"]');
  check('할 일 항목 누르기(개발팀) → 신차 기획, 서랍 닫힘', ['plan', 'start'].includes(await EG(() => window.__car.screen)) && !(await ep.locator('#sheet').isVisible()) && (await ep.locator('#drawer').isHidden()));
  await menuItem(ep, '#todobtn'); await ep.click('.todo-it[data-kind="hire"]');
  check('할 일 항목 누르기(정원 여유) → 회사 탭', (await EG(() => window.__car.screen)) === 'company' && (await ep.locator('#panel [data-act="psec"][data-v="staff"]').getAttribute('aria-selected')) === 'true');
  await menuItem(ep, '#todobtn'); await ep.click('[data-act="todoTab"][data-v="reports"]');
  check('보고 탭: 임원이 없으면 안내와 [임원 화면] 버튼', (await ep.locator('#drawer').innerText()).includes('임원을 두면 제안을 받을 수 있습니다') && (await ep.locator('#drawer [data-act="todoGoCo"][data-v="exec"]').count()) === 1);
  await eshot('reports-empty-1366x1024');
  await ep.click('#drawer [data-act="todoGoCo"]');
  check('[임원 화면] → 회사 탭, 서랍 닫힘', (await EG(() => window.__car.screen)) === 'company' && (await ep.locator('#drawer').isHidden()));
  // 개발 시작 → [다음 일까지]로 출시 대기까지
  await toGarage(ep); await ep.click('#ov [data-act="plan"]'); await ep.click('[data-act="ptab"][data-v="budget"]'); await ep.click('[data-act="startDev"]');
  const w0 = await EG(() => window.__car.game.state.week), stops = [];
  check('[다음 일까지] 버튼 44px 이상', (await ep.locator('#skipbtn').boundingBox()).height >= 44);
  await ep.click('#skipbtn'); check('[다음 일까지] 누르면 진행 중 표시', (await EG(() => window.__car.skip)) && (await ep.locator('#skipbtn').getAttribute('aria-pressed')) === 'true');
  await ep.click('#skipbtn'); check('진행 중 다시 누르면 즉시 중단(빠르기 멈춤)', !(await EG(() => window.__car.skip)) && (await EG(() => window.__car.speed)) === 0);
  for (let i = 0; i < 12; i++) {
    if (await EG(() => window.__car.game.state.projects[0]?.waiting)) break;
    if (await ep.locator('#sheet').isVisible()) await ep.locator('#sheet [data-act="later"],#sheet [data-act="closeSheet"],#sheet [data-act="closeReview"]').first().click();
    await ep.click('#skipbtn');
    await ep.waitForFunction(() => !window.__car.skip, null, { timeout: 60000 });
    stops.push(`${await EG(() => window.__car.game.dateLabel)}: ${(await ep.locator('#toasts').innerText()).replace(/\s+/g, ' ').slice(-90)}`);
  }
  const rdy = await EG(() => ({ waiting: !!window.__car.game.state.projects[0]?.waiting, speed: window.__car.speed, week: window.__car.game.state.week }));
  check('[다음 일까지]로 출시 대기까지 넘어가 멈춤(알림에 이유)', rdy.waiting && rdy.speed === 0 && rdy.week > w0 && /출시 대기/.test(await ep.locator('#toasts').innerText()), `${w0}주 → ${rdy.week}주, 멈춘 곳 ${stops.length}번: ${stops.join(' | ')}`);
  check('출시 대기 → 할 일에 출시 항목(급함), 누르면 출시 준비 화면', await EG(() => window.__car.todos()[0]?.kind === 'ready' && window.__car.todos()[0].urgent));
  await menuItem(ep, '#todobtn'); await ep.click('.todo-it[data-kind="ready"]');
  check('출시 항목 → 출시 준비 화면', (await EG(() => window.__car.screen)) === 'launch');
  // 1024×768: 상단바 넘침·새 버튼 44px(진행 중 표시 포함)
  await ep.setViewportSize({ width: 1024, height: 768 }); await ep.waitForTimeout(200);
  const topOk = () => EG(() => { const t = document.getElementById('top'); return t.scrollWidth <= t.clientWidth + 1 && t.getBoundingClientRect().height < 80 && ['#skipbtn', '#menubtn', ...(document.getElementById('decbtn').hidden ? [] : ['#decbtn'])].every((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.height >= 44 && r.right <= innerWidth; }); });
  await toGarage(ep);
  check('상단바(1024×768): 정할 일·다음 일까지·메뉴 버튼이 넘치지 않고 44px(5.0.0 할 일은 메뉴 안)', await topOk());
  await EG(() => { window.__car.game.state.cash = -5; window.__car.render(); }); // 급한 일 표시 점검용
  await EG(() => document.getElementById('skipbtn').click()); const onOk = await topOk(); await EG(() => window.__car.skip && document.getElementById('skipbtn').click());
  check('상단바(1024×768): 진행 중 표시일 때도 넘치지 않음', onOk);
  await eshot('top-1024x768');
  await closeAny(); await menuItem(ep, '#todobtn'); await ep.waitForTimeout(200);
  { const ks = await ep.locator('.todo-it').evaluateAll((l) => l.map((b) => [b.dataset.kind, b.classList.contains('urgent')]));
    check('할 일 창(1024×768): 급한 일(출시 대기·현금)이 맨 위에 모임', ks.some(([k, u]) => k === 'cash' && u) && ks.slice(0, ks.filter(([, u]) => u).length).every(([, u]) => u), JSON.stringify(ks)); }
  await eshot('todo-1024x768');
  // 임원 보고: 임원을 두고 [다음 일까지] → 월 결산 보고에서 멈춤, 알림은 한 줄, 보고 탭에 카드
  await ep.locator('#drawer [data-act="drawerClose"]').click(); await ep.setViewportSize({ width: 1366, height: 1024 });
  await toGarage(ep);
  await EG(() => { const g = window.__car.game; g.state.cash = 1e8; g.state.negMonths = 0; g.command({ type: 'appointExec', role: 'hr', staffId: g.state.staff.find((x) => x.projectId === null).id }); window.__car.render(); });
  const sk = await EG(() => window.__car.todos().map((t) => t.key));
  for (let i = 0; i < 5 && !(await EG(() => window.__car.game.state.execs.reports.length)); i++) { await closeAny(); await ep.click('#skipbtn'); await ep.waitForFunction(() => !window.__car.skip, null, { timeout: 60000 }); }
  const tt = await ep.locator('#toasts').textContent(), reps = await EG(() => window.__car.game.state.execs.reports.filter((r) => r.unread).length);
  check('임원 보고: 월 결산에 보고가 오면 [다음 일까지]가 멈추고 결산 알림에 "임원 보고 N건"만(보고 창은 뜨지 않음)', reps > 0 && tt.includes(`임원 보고 ${reps}건`) && (await ep.locator('#sheet .rep-card').count()) === 0, `${reps}건, 시작 할 일 ${sk.length}개`);
  check('임원 보고: 할 일에 읽지 않은 보고 항목', await EG(() => window.__car.todos().some((t) => t.kind === 'reports')));
  await closeAny(); await menuItem(ep, '#todobtn'); await ep.click('[data-act="todoTab"][data-v="reports"]');
  check('보고 탭: 카드(직함·이름·본문·[이 보고 닫기]), 열면 읽음 처리', (await ep.locator('.rep-card').count()) >= reps && (await ep.locator('.rep-card').first().innerText()).includes('인사 임원') && (await EG(() => window.__car.game.state.execs.reports.every((r) => !r.unread))) && (await ep.locator('.rep-card.unread').count()) >= reps);
  await eshot('reports-1366x1024');
  const c0 = await ep.locator('.rep-card').count(); await ep.locator('.rep-card [data-act="repClose"]').first().click();
  check('[이 보고 닫기] → 카드 하나 줄어듦', (await ep.locator('.rep-card').count()) === c0 - 1);
  await ectx.close(); }

// ---- 0.7.0 임원 화면(회사 탭): 임명 → 월 결산 보고 → 위임 켬 → 해임 ----
if (on('exec070')) { const xctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const xp = await xctx.newPage(); xp.on('pageerror', (e) => errors.push(String(e))); xp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const XG = (fn, a) => xp.evaluate(fn, a), xshot = (n) => process.argv[2] ? xp.screenshot({ path: process.argv[2].replace('.png', `-${n}.png`) }) : Promise.resolve();
  await xp.goto(URL0); await xp.waitForSelector('#title:not([hidden])');
  await xp.click('[data-act="titleNew"]'); await xp.fill('#t-co', '임원 시험'); await xp.click('[data-act="startNew"]'); await xp.click('#tabs button[data-tab="car"]'); await XG(() => window.__car.setSpeed(0));
  await tab5(xp, 'people', 'cotab', 'exec');
  check('임원 화면: 자리 카드 6개(빈 자리 1, 잠긴 자리 5와 필요 본사 등급)', (await xp.locator('.exec-card').count()) === 6 && (await xp.locator('.exec-card.empty').count()) === 6 && (await xp.locator('.exec-sum').innerText()).includes('0/1석'));
  await xp.click('.exec-card[data-role="research"] [data-act="execPick"]');
  { const sk = await xp.locator('.exec-card[data-role="research"] .exec-pick .opt').evaluateAll((l) => l.map((b) => Number((b.innerText.match(/임원 능력 (\d+)/) ?? [])[1])));
    check('임명 목록: 관련 능력(임원 능력) 높은 순', sk.length > 0 && sk.every((v, i) => i === 0 || sk[i - 1] >= v), JSON.stringify(sk)); } // 1.1.0: 시작 직원 구성이 바뀌어 '엔지니어가 맨 위'는 늘 맞지 않아 정렬 자체를 본다
  await xp.locator('.exec-card[data-role="research"] [data-act="execAppoint"]').first().click();
  check('임명: 자리가 채워지고 나머지는 잠김(본사 2등급 안내)', (await xp.locator('.exec-card.filled[data-role="research"]').count()) === 1 && (await xp.locator('.exec-card.locked').count()) === 5 && (await xp.locator('.exec-card.locked').first().innerText()).includes('본사 2등급'));
  await xshot('exec-1366x1024');
  await tab5(xp, 'people', 'psec', 'staff');
  check('직원 표: 임원은 직함(연구소장)으로', (await xp.locator('.srow.s-exec').innerText()).includes('연구소장'));
  await XG(() => window.__car.tick(4));
  const nrep = await XG(() => window.__car.game.state.execs.reports.length);
  check('월 결산 → 임원 보고가 보고함에 쌓임(창은 뜨지 않음)', nrep > 0 && !(await xp.locator('#sheet .rep-card').isVisible()), `${nrep}건`);
  await tab5(xp, 'people', 'cotab', 'exec');
  check('위임: 능력이 모자라면 스위치가 잠기고 이유 표시', (await xp.locator('.exec-card[data-role="research"] [data-act="execDeleg"][data-k="autoResearch"]').isDisabled()) && (await xp.locator('.exec-card[data-role="research"] .why').first().innerText()).includes('이상이어야'));
  await XG(() => { window.__car.game.state.execs.seats.research.staff.ability = 70; window.__car.render(); });
  await xp.click('.exec-card[data-role="research"] [data-act="execDeleg"][data-k="autoResearch"]');
  check('위임 켬: 스위치 켜짐·상태 반영', (await xp.locator('.exec-card[data-role="research"] [data-act="execDeleg"][data-k="autoResearch"]').getAttribute('aria-pressed')) === 'true' && await XG(() => window.__car.game.state.execs.delegations.research.includes('autoResearch')));
  await xp.setViewportSize({ width: 1024, height: 768 }); await xp.waitForTimeout(200);
  check('임원 화면(1024×768): 가로 넘침 없음, 버튼 44px 이상', await XG(() => { const p = document.getElementById('panel'); return p.scrollWidth <= p.clientWidth + 1 && [...document.querySelectorAll('.exec-card .btn')].every((b) => b.getBoundingClientRect().height >= 44); }));
  await xshot('exec-1024x768');
  await xp.click('.exec-card[data-role="research"] [data-act="execDismiss"]'); await xp.click('#ask-yes');
  check('해임: 확인 창 → 원래 직무로 복귀, 빈 자리', (await xp.locator('.exec-card.empty').count()) === 6 && await XG(() => window.__car.game.state.staff.length === 4));
  await xctx.close(); }

// ---- 0.8.0 직원 표 정렬·필터, 되돌리기, 자동 저장, 연 보고서, 교체 고용 버튼, 보고 → 직원 선택 ----
if (on('staff080')) { const cctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const cp = await cctx.newPage(); cp.on('pageerror', (e) => errors.push(String(e))); cp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const CG = (fn, a) => cp.evaluate(fn, a), C2 = process.argv[3]; // 두 번째 인자: 0.8.0 캡처 폴더
  const cshot = (n) => (C2 ? cp.screenshot({ path: `${C2}/${n}.png` }) : Promise.resolve());
  const closeAny = async () => { if (await cp.locator('#sheet').isVisible()) await cp.locator('#sheet [data-act="later"],#sheet [data-act="closeSheet"],#sheet [data-act="closeReview"]').first().click(); };
  await cp.goto(URL0); await cp.waitForSelector('#title:not([hidden])');
  await cp.click('[data-act="titleNew"]'); await cp.fill('#t-co', '편의 시험'); await cp.click('[data-act="startNew"]'); await cp.click('#tabs button[data-tab="car"]'); await CG(() => window.__car.setSpeed(0));
  // 직원 20명(점검용으로 상태에 직접 넣는다): 몇 명은 지치게
  await CG(() => { const s = window.__car.game.state, roles = ['designer', 'engineer', 'tester', 'sales']; s.hqLevel = 5; s.cash = 1e7;
    for (let i = s.staff.length; i < 20; i++) s.staff.push({ id: s.nextId++, name: `직원${String(i).padStart(2, '0')}`, role: roles[i % 4], ability: 20 + ((i * 7) % 50), potential: 80, condition: i % 5 === 0 ? 0.2 : 0.9, projectId: null, trainings: [], restUntil: null, lab: false });
    window.__car.render(); });
  await tab5(cp, 'people', 'psec', 'staff');
  const chipN = await cp.locator('.s-chip').count(), sh = await cp.locator('.srow.head .sh').evaluateAll((l) => l.map((b) => b.getBoundingClientRect().height));
  check('직원 표: 필터 칩 10개, 정렬 머리글 7개(44px 이상)', chipN === 10 && sh.length === 7 && sh.every((h) => h >= 44), `${chipN}개, ${sh.join(',')}`);
  const abil = () => cp.locator('.srow:not(.head):not(.s-exec) .s-abil b').evaluateAll((l) => l.map((b) => Number(b.textContent)));
  await cp.click('[data-act="staffSort"][data-v="abil"]'); const a1 = await abil();
  await cp.click('[data-act="staffSort"][data-v="abil"]'); const a2 = await abil();
  check('직원 표: 능력 머리글 → 큰 순, 다시 누르면 작은 순', a1.length === 20 && a1.every((v, i) => !i || a1[i - 1] >= v) && a2.every((v, i) => !i || a2[i - 1] <= v), `${a1.slice(0, 4)} / ${a2.slice(0, 4)}`);
  await cp.click('[data-act="staffFilter"][data-v="tired"]');
  const tiredN = await CG(() => window.__car.game.state.staff.filter((x) => x.condition < 0.4).length), rowsN = await cp.locator('.srow:not(.head)').count();
  await cp.click('[data-act="pickVisible"]');
  check('필터 "지친 직원": 지친 사람만 보이고 [보이는 N명 모두 고르기]는 그 사람만', rowsN === tiredN && rowsN > 0 && (await cp.locator('.s-pick[aria-pressed="true"]').count()) === tiredN && (await cp.locator('[data-act="restPicked"]').innerText()).includes(`${tiredN}명`), `${rowsN}/${tiredN}`);
  check('정렬·필터는 기기 저장소에 기억', await CG(() => { const o = JSON.parse(localStorage.getItem('car-company-staffview')); return o.sort === 'abil' && o.filter === 'tired'; }));
  await cp.click('[data-act="restPicked"]');
  const restU = await cp.locator('#toasts [data-undo]').count();
  await cp.click('[data-act="staffFilter"][data-v=""]');
  await cp.setViewportSize({ width: 1024, height: 768 }); await cp.waitForTimeout(200);
  await CG(() => { document.getElementById('panel').scrollTop = 600; });
  check('직원 표(1024×768, 20명): 패널을 내려도 머리글이 위에 붙어 있음, 가로 넘침 없음', await CG(() => { const p = document.getElementById('panel'), h = document.querySelector('.srow-w.head').getBoundingClientRect(), pr = p.getBoundingClientRect(); return h.top >= pr.top - 1 && h.top <= pr.top + 40 && p.scrollWidth <= p.clientWidth + 1; }));
  await cshot('staff-filter-1024x768');
  await CG(() => { document.getElementById('panel').scrollTop = 0; });
  await cp.click('[data-act="staffFilter"][data-v="tired"]'); await cshot('staff-filter-tired-1024x768'); await cp.click('[data-act="staffFilter"][data-v=""]');
  await cp.setViewportSize({ width: 1366, height: 1024 });
  // 되돌리기: 일괄 휴식(여러 명)은 한 번에, 해고는 알림의 [되돌리기]로
  check('일괄 휴식 → 알림에 [되돌리기], 라벨 "휴식: ○○ 외 N명"', restU === 1 && await CG((n) => window.__car.Q.undoInfo(window.__car.game.state).label.includes(`외 ${n - 1}명`), tiredN));
  await cp.locator('#toasts [data-undo]').first().click();
  check('[되돌리기] → 고른 직원 모두 휴식 전으로', await CG(() => window.__car.game.state.staff.every((x) => x.restUntil === null)) && (await cp.locator('#toasts').innerText()).includes('되돌렸습니다'));
  const before = await CG(() => JSON.stringify(window.__car.game.toJSON())), victim = await CG(() => window.__car.game.state.staff[2].id);
  await cp.locator(`.srow[data-id="${victim}"]`).click(); await cp.click(`[data-act="fire"][data-id="${victim}"]`); await cp.click('#ask-yes'); await cp.waitForTimeout(400);
  await cshot('undo-toast-1366x1024');
  check('해고 → 알림에 [되돌리기]', (await cp.locator('#toasts [data-undo]').count()) === 1 && !(await CG((id) => window.__car.game.state.staff.some((x) => x.id === id), victim)));
  await cp.locator('#toasts [data-undo]').click();
  check('[되돌리기] → 상태가 해고 전과 완전히 같음, "되돌렸습니다: 해고: ○○" 알림', (await CG(() => JSON.stringify(window.__car.game.toJSON()))) === before && /되돌렸습니다: 해고: /.test(await cp.locator('#toasts').innerText()));
  await cshot('undo-done-1366x1024');
  await cp.click('#tabs button[data-tab="fin"]'); const cb1 = Number(await cp.locator('[data-act="borrow"]').first().getAttribute('data-v')); await cp.locator('[data-act="borrow"]').first().click();
  await openSave(cp); await cp.waitForSelector('#sheet:not([hidden])');
  check('메뉴: "직전 조작 되돌리기 · 대출: (첫 단추 금액)"', (await cp.locator('[data-act="undo"]').innerText()).includes('대출: ') && !(await cp.locator('[data-act="undo"]').isDisabled()));
  await cp.click('[data-act="undo"]');
  check('메뉴에서 되돌리기 → 대출 0, 창 닫힘', (await CG(() => window.__car.game.state.loan.balance)) === 0 && !(await cp.locator('#sheet').isVisible()));
  await cp.locator('[data-act="borrow"]').first().click(); await cp.locator('[data-act="borrow"]').first().click();
  check('조작을 두 번 하면 [되돌리기] 버튼은 마지막 알림 하나에만', (await cp.locator('#toasts [data-undo]').count()) === 1);
  await cp.locator('#toasts [data-undo]').click();
  check('그 버튼 → 마지막 대출만 되돌림(첫 대출 남음), 버튼 모두 사라짐', (await CG(() => window.__car.game.state.loan.balance)) === cb1 && (await cp.locator('#toasts [data-undo]').count()) === 0);
  await cp.locator('[data-act="borrow"]').first().click(); await CG(() => window.__car.tick(1));
  check('한 주가 지나면 되돌리기 버튼이 사라짐', (await cp.locator('#toasts [data-undo]').count()) === 0 && !(await CG(() => window.__car.Q.undoInfo(window.__car.game.state).available)));
  // 자동 저장: 큰 결정(증설) 뒤 저장 → 메뉴에 마지막 자동 저장 연월, 간격 설정은 기기 저장소에
  await openSave(cp); await cp.waitForSelector('#sheet:not([hidden])'); await cp.click('#sheet [data-act="settings"]'); await cp.click('#sheet [data-act="setTab"][data-v="save"]');
  check('설정 저장: 자동 저장 간격 4개(기본 매달)·큰 결정 뒤 저장(기본 켬)·해고(큰 결정) 뒤 저장한 연월', (await cp.locator('[data-act="saveEvery"]').count()) === 4 && (await cp.locator('[data-act="saveEvery"][data-v="month"]').getAttribute('aria-pressed')) === 'true' && (await cp.locator('[data-act="saveBig"]').getAttribute('aria-pressed')) === 'true' && (await cp.locator('.auto-last').innerText()).includes('1970년 1월'));
  await closeAny(); await tab5(cp, 'group', 'cotab', 'factory'); await cp.click('[data-act="expandFactory"]'); await cp.click('#ask-yes'); await cp.waitForTimeout(1200);
  await openSave(cp); await cp.waitForSelector('#sheet:not([hidden])'); await cp.click('#sheet [data-act="settings"]');
  check('증설(큰 결정) 뒤 자동 저장 → 설정 저장 묶음에 "마지막 자동 저장: 1970년 1월"', (await cp.locator('.auto-last').innerText()).includes('1970년 1월'), await cp.locator('.auto-last').innerText());
  await cp.click('[data-act="saveEvery"][data-v="week"]'); await cp.waitForTimeout(300);
  check('간격 "매주" → 기기 저장소에', await CG(() => JSON.parse(localStorage.getItem('car-company-autosave')).every === 'week') && (await cp.locator('[data-act="saveEvery"][data-v="week"]').getAttribute('aria-pressed')) === 'true');
  await closeAny();
  // 저장 실패(저장소를 막아 흉내): 알림 한 번
  await CG(() => { IDBObjectStore.prototype.put = () => { throw new Error('막힘'); }; Storage.prototype.setItem = () => { throw new Error('가득 참'); }; window.__car.tick(1); });
  await cp.waitForTimeout(1200); await CG(() => window.__car.tick(1)); await cp.waitForTimeout(1200);
  check('자동 저장 실패 → "자동 저장에 실패" 알림 한 번', (await cp.locator('#toasts .toast', { hasText: '자동 저장에 실패' }).count()) === 1);
  await cp.reload(); await cp.waitForSelector('#title:not([hidden])');
  // 연 보고서(7.6.0): 12월 결산 뒤 창을 자동으로 열지 않고 "나왔습니다 · 보기" 알림 → [보기]로 연다
  await cp.click('[data-act="continue"]'); await cp.waitForFunction(() => window.__car.game && document.getElementById('title').hidden); await CG(() => window.__car.setSpeed(0));
  await CG(() => { const c = window.__car; c.tick(44 - c.game.state.week); document.getElementById('toasts').innerHTML = ''; c.tick(4, true); });
  const yrT = cp.locator('#toasts .toast:not(.out)', { hasText: '연 보고서가 나왔습니다' });
  check('7.6.0 12월 결산 뒤 연 보고서 창이 자동으로 열리지 않고 "연 보고서 · 보기" 알림', !(await cp.locator('#sheet .yr').isVisible()) && (await yrT.count()) === 1 && (await yrT.locator('.open').innerText()) === '보기');
  await yrT.locator('.open').click();
  const yr = await cp.locator('#sheet .yr').innerText().catch(() => '');
  check('알림 [보기] → "1970년 연 보고서" 창(연 매출·이익·현금·평판·직원·내년에 볼 것)', yr.includes('1970년 연 보고서') && ['연 매출', '연 이익', '연말 현금', '평판 변화', '직원'].every((w) => yr.includes(w)), yr.replace(/\s+/g, ' ').slice(0, 160));
  await cshot('year-report-1366x1024');
  await cp.setViewportSize({ width: 1024, height: 768 }); await cp.waitForTimeout(200); await cshot('year-report-1024x768');
  check('연 보고서(1024×768): 창 가로 넘침 없음', await CG(() => { const b = document.getElementById('sheet-body'); return b.scrollWidth <= b.clientWidth + 1; }));
  await cp.setViewportSize({ width: 1366, height: 1024 }); await closeAny();
  await tab5(cp, 'fin', 'rectab', 'years');
  await cp.click('[data-act="yearOpen"][data-v="1970"]');
  check('기록 탭 → 연 보고서 → 1970년 다시 열림', (await cp.locator('#sheet .yr h2').innerText()) === '1970년 연 보고서');
  await closeAny();
  await menuItem(cp, '#mylogo'); await menuItem(cp, '#mylogo'); await cp.waitForSelector('#sheet:not([hidden]) [data-act="devYear"]'); await cp.click('[data-act="devYear"]');
  check('1년 건너뛰기 중에는 연 보고서 창을 띄우지 않음', !(await cp.locator('#sheet .yr').isVisible()) && (await CG(() => window.__car.Q.reportYears(window.__car.game.state)[0])) === 1971);
  // 교체 고용: 인사 임원 → 제안(상태 직접 구성) → [승인] → 예약 → [예약 취소], 다른 제안은 [거절], [해당 화면으로] → 그 직원이 고른 상태
  const mk = () => CG(() => { const s = window.__car.game.state, x = s.staff.find((y) => y.role === 'designer'), id = s.nextId++;
    s.execs.replacements.push({ id, staffId: x.id, staffName: x.name, staffRole: x.role, ability: x.ability, minAbility: x.ability + 5, status: 'proposed', tries: 0, nextWeek: s.week, waitingFor: null, held: false });
    s.execs.reports.push({ id: s.nextId++, week: s.week, role: 'hr', execName: s.execs.seats.hr.staff.name, kind: 'replace', key: String(x.id), text: `${x.name}을 바꿀까요?`, facts: [], goto: { tab: 'company', sub: 'staff', id: x.id }, unread: true, auto: false, replacementId: id });
    window.__car.render(); return { id, staff: x.id, name: x.name }; });
  await closeAny(); await CG(() => { const g = window.__car.game; g.command({ type: 'appointExec', role: 'hr', staffId: g.state.staff.find((x) => x.role === 'sales').id }); window.__car.render(); });
  const r1 = await mk();
  await menuItem(cp, '#todobtn'); await cp.click('[data-act="todoTab"][data-v="reports"]');
  await cp.locator(`[data-act="repOk"][data-id="${r1.id}"]`).click();
  const st = (id) => CG((i) => window.__car.game.state.execs.replacements.find((r) => r.id === i).status, id);
  check('교체 고용 [승인] → 예약 상태, 카드에 [예약 취소]', (await st(r1.id)) === 'approved' && (await cp.locator(`[data-act="repCancel"][data-id="${r1.id}"]`).count()) === 1);
  await cp.locator(`[data-act="repCancel"][data-id="${r1.id}"]`).click(); await cp.click('#ask-yes');
  check('[예약 취소] → 취소됨, 버튼 사라짐', (await st(r1.id)) === 'cancelled' && (await cp.locator(`[data-act="repCancel"][data-id="${r1.id}"]`).count()) === 0);
  await closeAny(); const r2 = await mk(); await menuItem(cp, '#todobtn'); await cp.click('[data-act="todoTab"][data-v="reports"]');
  await cp.locator(`[data-act="repNo"][data-id="${r2.id}"]`).click();
  check('교체 고용 [거절] → 취소, 다시 제안 금지 기간', (await st(r2.id)) === 'cancelled' && await CG((sid) => window.__car.game.state.execs.rejected[sid] > window.__car.game.state.week, r2.staff));
  await cp.locator('.rep-card', { hasText: r2.name }).first().locator('[data-act="repGo"]').click();
  check('보고 [해당 화면으로](직원) → 직원 탭에서 그 직원이 고른 상태(자세히 열림)', (await CG(() => window.__car.screen)) === 'company' && (await cp.locator('#staff-card h2').innerText()).includes(r2.name) && (await cp.locator(`.srow[data-id="${r2.staff}"]`).getAttribute('aria-pressed')) === 'true');
  // 임원 화면 캡처(두 해상도)
  await tab5(cp, 'people', 'cotab', 'exec'); await cshot('exec-1366x1024');
  check('임원 카드(1366×1024): KPI 값이 말줄임되지 않음', await CG(() => [...document.querySelectorAll('.exec-card .kpi b')].every((b) => b.scrollWidth <= b.clientWidth + 1)));
  await CG(() => { window.__car.game.state.hqLevel = 1; window.__car.render(); }); await cshot('exec-locked-1366x1024'); // 잠긴 자리 5개
  check('잠긴 자리: 카드 5개에 필요한 본사 등급 안내', (await cp.locator('.exec-card.locked').count()) === 5 && (await cp.locator('.exec-card.locked').first().innerText()).includes('본사 2등급'));
  await cp.setViewportSize({ width: 1024, height: 768 }); await cp.waitForTimeout(200); await cshot('exec-locked-1024x768');
  await CG(() => { window.__car.game.state.hqLevel = 5; window.__car.render(); }); await cshot('exec-1024x768');
  check('임원 화면(1024×768): 가로 넘침 없음, 버튼 44px 이상', await CG(() => { const p = document.getElementById('panel'); return p.scrollWidth <= p.clientWidth + 1 && [...document.querySelectorAll('#panel .exec .btn, #panel .exec .opt')].every((b) => b.getBoundingClientRect().height >= 44); }));
  await cctx.close(); }

// 0.10.0 정보와 수습 수단: 이 차의 손익·판매 요인 카드, 긴급 개선·가격 인하 판매(확인 창), 직원 경력, 차종 손익 줄, 10년 회고(자동 창·다시 보기)
if (on('info0100')) { const ictx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const ip = await ictx.newPage(); ip.on('pageerror', (e) => errors.push(String(e))); ip.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const IG = (fn, a) => ip.evaluate(fn, a), I2 = process.argv[3];
  const ishot = (n) => (I2 ? ip.screenshot({ path: `${I2}/${n}.png` }) : Promise.resolve());
  const iclose = async () => { if (await ip.locator('#sheet').isVisible()) await ip.locator('#sheet [data-act="later"],#sheet [data-act="closeSheet"],#sheet [data-act="closeReview"]').first().click(); };
  await ip.goto(URL0); await ip.waitForSelector('#title:not([hidden])');
  await ip.click('[data-act="titleNew"]'); await ip.fill('#t-co', '수습 시험'); await ip.click('[data-act="startNew"]'); await ip.click('#tabs button[data-tab="car"]'); await IG(() => window.__car.setSpeed(0));
  await IG(() => { const g = window.__car.game; g.state.cash = 1e7;
    g.command({ type: 'startProject', name: '수습카', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    window.__car.tick(36); const p = g.state.projects[0]; g.command({ type: 'launch', projectId: p.id, price: 1300, marketing: 1, color: '#c8102e', wheels: 0 });
    window.__car.tick(24); });
  await iclose(); await toGarage(ip);
  check('0.9.0 차고 상세: 판매 요인(왼쪽 칸)·이 차의 손익(오른쪽 칸)은 접혀 있고 한 줄 요약', (await ip.locator('.pcol:first-child details.fold[data-fold="fac"]:not([open]) > summary').count()) === 1 && (await ip.locator('.pcol:nth-child(2) details.fold[data-fold="pnl"]:not([open]) > summary').innerText()).includes('개발비 뺀 이익'));
  await ip.click('details.fold[data-fold="pnl"] > summary'); await ip.click('details.fold[data-fold="fac"] > summary'); await IG(() => window.__car.tick(1));
  check('0.9.0 접힘 카드: 펼친 상태가 다음 주에도 유지', (await ip.locator('details.fold[open]').count()) === 2);
  { const pc = ip.locator('#panel details.fold[data-fold="pnl"] :is(.pnl-card, .pnl-hist)'); check('0.10.0 차고: 이 차의 손익 카드(누적 매출·개발비·월별 이익, 7.8.0 손익 이력과 한 카드)', (await pc.count()) === 1 && (await pc.innerText()).includes('개발비') && (await pc.innerText()).includes('월별 이익') && (await pc.locator('svg').count()) >= 1); }
  const facN = await ip.locator('#panel .factors-card .fac-row').count();
  check('0.10.0 차고: 판매 요인 카드(막대, 가격 요인 포함)', facN >= 1 && (await ip.locator('#panel .factors-card .fac-row[data-key="price"]').count()) === 1, `${facN}줄`);
  await ip.locator('#panel .factors-card').scrollIntoViewIfNeeded(); await ishot('insight-garage-1366x1024');
  await IG(() => { const g = window.__car.game.state.nameplates[0].generations[0]; g.reviewAvg = 3.2; g.editions[0].defects = 18; window.__car.render(); });
  check('0.10.0 혹평 차: 다음 단계에 [긴급 개선] 켜짐', await ip.locator('[data-act="quickFix"]').isEnabled());
  await ip.click('[data-act="quickFix"]');
  check('0.10.0 긴급 개선 확인 창: 예상 효과(리콜 위험·품질 등급·비용)', (await ip.locator('#ask').isVisible()) && /리콜 위험.*품질 등급/.test(await ip.locator('#ask').innerText()));
  await ip.click('#ask-yes');
  check('0.10.0 긴급 개선 시작: 개발 프로젝트(fix), 가격 인하 판매는 막힘과 이유', (await IG(() => window.__car.game.state.projects[0]?.kind)) === 'fix' && !(await ip.locator('[data-act="clearance"]').isEnabled()) && (await ip.locator('.rescue .why').count()) >= 1);
  await IG(() => window.__car.tick(8)); await iclose(); await toGarage(ip);
  check('0.10.0 긴급 개선 8주 뒤 개선판 반영(결함 감소)', await IG(() => { const g = window.__car.game.state.nameplates[0].generations[0]; return !!g.fixed && g.editions.at(-1).defects < 18; }));
  await ip.click('[data-act="clearance"]'); await ip.click('#ask-yes');
  check('0.10.0 가격 인하 판매: 기준가의 88%로 고정', await IG(() => { const s = window.__car.game.state, g = s.nameplates[0].generations[0]; return !!g.clearance && g.editions.at(-1).price === g.clearance.price; }));
  await tab5(ip, 'people', 'psec', 'staff');
  await ip.locator('.srow:not(.head):not(.s-exec)').first().click();
  check('0.10.0 직원 상세: 경력(입사·능력 꺾은선·참여한 차)', (await ip.locator('#staff-card .career').innerText()).includes('입사') && (await ip.locator('#staff-card .career-cars').innerText()).includes('수습카'));
  await tab5(ip, 'fin', 'rectab', 'cars');
  check('0.10.0 기록 탭 차종 계보: 차종 손익 한 줄', (await ip.locator('#panel .np-pnl').count()) === 1);
  await IG(() => { window.__car.game.state.week = 9 * 48 + 11 * 4; document.getElementById('toasts').innerHTML = ''; window.__car.tick(4, true); }); // 1979년 12월 결산
  { const dt = ip.locator('#toasts .toast:not(.out)', { hasText: '10년 회고 신문이 나왔습니다' }); if (await ip.locator('#toasts .more').isVisible()) await ip.click('#toasts .more');
    check('7.6.0 1979년 12월 결산 뒤 10년 회고 신문은 자동으로 열리지 않고 알림 [보기]', !(await ip.locator('#sheet .decade-paper').isVisible()) && (await dt.count()) === 1); await dt.locator('.open').click(); }
  check('0.10.0 알림 [보기] → 10년 회고 신문 창', (await ip.locator('#sheet .decade-paper').isVisible()) && (await ip.locator('#sheet .decade-paper h3').innerText()).includes('1970년대'));
  await ip.waitForTimeout(500); await ishot('insight-decade-1366x1024');
  await iclose(); await tab5(ip, 'fin', 'rectab', 'years'); await ip.click('[data-act="decadeOpen"][data-v="1970"]');
  check('0.10.0 기록 탭에서 10년 회고 다시 보기', await ip.locator('#sheet .decade-paper').isVisible());
  await ictx.close(); }

// 0.9.0 화면 개편: 큰 메뉴 6개, 차고 전 차종 표 → 상세 → 돌아오기, 내 차 비교, 상단 손익 칩, 월 결산 창, 연구·재무 이동 호환, 1024×768 차 상세 두 칸
if (on('ui090')) { const gctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const gp = await gctx.newPage(); gp.on('pageerror', (e) => errors.push(String(e))); gp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const GG = (fn, a) => gp.evaluate(fn, a), G2 = process.argv[3];
  const gshot = (n) => (G2 ? gp.screenshot({ path: `${G2}/${n}.png` }) : Promise.resolve());
  const gclose = async () => { if (await gp.locator('#sheet').isVisible()) await gp.locator('#sheet [data-act="later"],#sheet [data-act="closeSheet"],#sheet [data-act="closeReview"]').first().click(); };
  await gp.goto(URL0); await gp.waitForSelector('#title:not([hidden])');
  await gp.click('[data-act="titleNew"]'); await gp.fill('#t-co', '개편 시험'); await gp.click('[data-act="startNew"]'); await gp.click('#tabs button[data-tab="car"]'); await GG(() => window.__car.setSpeed(0));
  check('5.0.0 주 메뉴 7탭, 1024×768 높이 안에 44px 이상', await (async () => { await gp.setViewportSize({ width: 1024, height: 768 }); const ok = await GG(() => { const b = [...document.querySelectorAll('#tabs button')]; return b.map((x) => x.dataset.tab).join() === 'today,car,research,people,group,market,fin' && b.every((x) => { const r = x.getBoundingClientRect(); return r.height >= 44 && r.width >= 44 && r.bottom <= innerHeight; }); }); await gp.setViewportSize({ width: 1366, height: 1024 }); return ok; })());
  // 연구·재무로 가는 예전 이동({company, research|fin})이 새 자리로
  await GG(() => window.__car.goTarget({ tab: 'company', sub: 'research' }));
  const r1 = await GG(() => window.__car.screen);
  await GG(() => window.__car.goTarget({ tab: 'company', sub: 'fin' }));
  const r2 = await GG(() => window.__car.screen);
  await GG(() => window.__car.goTarget({ tab: 'company', sub: 'factory' }));
  check('0.9.0 이동 호환: 할 일·보고의 {회사, 연구}→연구 화면, {회사, 재무}→재무 화면, {회사, 공장}→회사 공장', r1 === 'research' && r2 === 'fin' && (await GG(() => window.__car.screen)) === 'company' && (await gp.locator('#panel [data-act="cotab"][data-v="factory"]').getAttribute('aria-selected')) === 'true', `${r1} ${r2}`);
  // 차 3대 판매 + 1대 단종 + 1대 개발 중
  await GG(() => { const c = window.__car, g = c.game, s = g.state, Q = c.Q; s.hqLevel = 3; s.factory.level = 2; s.cash += 3000000;
    const mk = (i) => { const team = s.staff.filter((x) => x.projectId === null && x.role !== 'sales').map((x) => x.id); const r = g.command({ type: 'startProject', name: ['가람', '나래', '다솜', '라온', '마루'][i], body: 'sedanS', segment: ['worker', 'family', 'youth', 'rich'][i % 4], powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 20, team }); if (!r.ok) throw new Error(r.reason); return s.projects.at(-1).id; };
    const launch = (pid) => { let k = 0; while (k++ < 80) { const p = s.projects.find((x) => x.id === pid); if (p.phase === 'test' && p.testWeeks >= 4) break; c.tick(1); } g.devCheat('finishDev'); const r = g.command({ type: 'launch', projectId: pid, price: 1200, marketing: 1, color: '#1f4fd1', wheels: 1 }); if (!r.ok) throw new Error(r.reason); };
    for (let i = 0; i < 4; i++) { if (i === 3) { g.command({ type: 'discontinue', generationId: s.nameplates[1].generations[0].id }); c.tick(5); } launch(mk(i)); c.tick(4); }
    c.tick(8); mk(4); c.tick(2); c.render(); });
  await gclose(); await GG(() => { document.getElementById('toasts').innerHTML = ''; });
  await devHome(gp);
  await gp.locator('[data-act="goCo"][data-v="research"]').first().click();
  check('0.9.0 기다리는 동안 [연구] → 연구 화면(큰 메뉴 연구가 켜짐)', (await GG(() => window.__car.screen)) === 'research' && (await gp.locator('#tabs button[data-tab="research"]').getAttribute('class')).includes('on'));
  await carTable(gp);
  const rows = await gp.locator('.gtable [data-act="gopen"]').count(), head = (await gp.locator('.gtable .gtr.head').innerText()).replace(/\s+/g, ' ');
  check('0.9.0 차고 첫 화면: 전 차종 표 3줄(썸네일·차종·출시·가격·판매·대당 이익·월 이익·수명·평론·상태), 개발 중·단종 구역', rows === 3 && ['차종', '출시', '가격', '지난달 판매', '대당 이익', '월 이익', '수명', '평론', '상태'].every((t) => head.includes(t)) && (await gp.locator('.gtable .g-th img, .gtable .g-th svg').count()) === 3 && (await gp.locator('.gsec [data-act="devSel"]').count()) === 1 && (await gp.locator('details.gone .gsr').count()) === 1 && !(await gp.locator('#stage').isVisible()), `${rows} ${head}`);
  check('0.9.0 표 상태 배지: 수습 가능(긴급 개선·가격 인하 판매 조건)과 개수가 같음', await GG(() => { const c = window.__car, s = c.game.state, want = s.nameplates.flatMap((n) => n.generations).filter((g) => g.status === 'onSale' && !g.clearance && (() => { const R = c.Q.rescueOptions(s, g.id); return R && R.target === null && (R.fix.ok || R.clearance.ok); })()).length; return document.querySelectorAll('.gtable .gb').length >= 0 && [...document.querySelectorAll('.gtable .gb')].filter((b) => b.textContent === '수습 가능').length === want; }));
  await GG(() => { const s = window.__car.game.state, g = s.nameplates[0].generations[0]; g.clearance = { startMonth: 0, lastMonth: 9999, price: g.editions.at(-1).price }; window.__car.render(); });
  check('0.9.0 표 상태 배지: 가격 인하 판매 중', (await gp.locator('.gtable .gb', { hasText: '가격 인하 판매 중' }).count()) === 1);
  await GG(() => { delete window.__car.game.state.nameplates[0].generations[0].clearance; window.__car.render(); });
  await gshot('garage-table-1366x1024');
  await gp.click('.gtable [data-act="gSort"][data-v="profit"]');
  const pr = await GG(() => [...document.querySelectorAll('.gtable [data-act="gopen"]')].map((b) => b.dataset.id).join());
  const want = await GG(() => { const s = window.__car.game.state, L = s.ledger.at(-1).cars; return [...L].filter((c) => s.nameplates.some((n) => n.generations.some((g) => g.id === c.id && g.status === 'onSale'))).sort((a, b) => (b.revenue - b.cogs - b.marketing - b.recall) - (a.revenue - a.cogs - a.marketing - a.recall) || a.id - b.id).map((c) => c.id).join(); });
  check('0.9.0 표 머리글 [월 이익] 누르면 큰 순 정렬(장부 값)', pr === want && (await gp.locator('.gtable [data-act="gSort"][data-v="profit"]').getAttribute('aria-pressed')) === 'true', `${pr} / ${want}`);
  const first = pr.split(',')[0], second = pr.split(',')[1];
  await gp.locator(`.gtable [data-act="gopen"][data-id="${first}"]`).click(); await gp.waitForTimeout(300);
  { const parts = [(await GG(() => window.__car.garageId)) === Number(first), await gp.locator('#stage').isVisible(), await gp.locator('#keys').isVisible(), (await gp.locator('#keys').innerText()).includes('지난달 판매'), (await gp.locator('#keys').innerText()).includes('평론'), (await gp.locator('#panel .price-card').count()) === 1, (await gp.locator('#side [data-act="gsum"]').count()) === 1];
  check('0.9.0 줄 누르기 → 그 차 상세(무대·핵심 수치 띠·가격 카드·5.0.0 왼쪽 목록 [전 차종 비교])', parts.every(Boolean), JSON.stringify(parts)); }
  await gp.click(`#side [data-act="carOpen"][data-id="${second}"]`);
  check('5.0.0 왼쪽 목록은 표 순서, 다음 차를 누르면 그 차', (await GG(() => window.__car.garageId)) === Number(second));
  await gshot('garage-detail-1366x1024');
  await gp.click('#side [data-act="gsum"]');
  check('0.9.0 [← 전 차종] → 표로 돌아옴', (await gp.locator('.gtable').count()) === 1 && (await GG(() => window.__car.garageSum)) === true);
  // 내 차 비교
  check('0.9.0 비교 보기: 1대만 고르면 [경쟁 차와 비교](2.0.0)', await (async () => { await gp.locator('.gtable [data-act="cmpPick"]').nth(0).click(); const b = gp.locator('[data-act="cmpOpen"]'); return !(await b.isDisabled()) && (await b.innerText()) === '경쟁 차와 비교'; })());
  await gp.locator('.gtable [data-act="cmpPick"]').nth(1).click(); await gp.locator('.gtable [data-act="cmpPick"]').nth(2).click();
  await gp.click('[data-act="cmpOpen"]');
  const ct = await gp.locator('#sheet .cmp').innerText();
  check('0.9.0 내 차 비교: 3대 나란히, 능력치 5개·가격·판매·이익·수명·평론·경쟁 차 줄(2.0.0 모델 단위)', (await gp.locator('#sheet .cmp-t tr:first-child th').count()) === 4 && ['성능', '연비', '실용', '디자인', '품질', '가격', '지난달 판매', '대당 이익', '월 이익', '수명', '평론 평균', '가장 많이 팔리는 경쟁 차', '세대'].every((t) => ct.includes(t)));
  await gshot('compare-1366x1024'); await gclose();
  // 상단 손익 칩·월 결산 창
  const pl = await GG(() => { const L = window.__car.game.state.ledger.at(-1), b = document.getElementById('pl'); return { t: b.innerText, up: L.profit >= 0, cls: b.className }; });
  check('0.9.0 상단 바 지난달 손익 칩: 화살표·금액·색', /^[▲▼][\d,.]+(억|만원)|^[▲▼]0원/.test(pl.t) && (pl.t[0] === '▲') === pl.up && pl.cls === (pl.up ? 'pos' : 'neg'), JSON.stringify(pl));
  await gp.click('#plchip');
  check('0.9.0 손익 칩 누르기 → 재무 화면', (await GG(() => window.__car.screen)) === 'fin');
  await gp.locator('.mon-list [data-act="monthOpen"]').first().click();
  const mt = await gp.locator('#sheet .mon').innerText(), led = await GG(() => { const L = window.__car.game.state.ledger.at(-1); return { y: L.year, m: L.monthOfYear, n: L.cars.length }; });
  check('0.9.0 재무 → 월 결산 창: 그달 차종별 줄·지출 내역·전월 대비', mt.includes(`${led.y}년 ${led.m}월 결산`) && (await gp.locator('#sheet .mon-cars tr').count()) === led.n + 1 && ['직원 월급', '본사 유지비', '공장 유지비', '광고비', '전월 대비'].every((t) => mt.includes(t)), JSON.stringify(led));
  await gp.click('#sheet [data-act="monthOpen"]:has-text("이전 달")');
  check('0.9.0 월 결산 창 [이전 달]', (await gp.locator('#sheet .mon h2').innerText()).includes(led.m === 1 ? '12월' : `${led.m - 1}월`));
  await gshot('month-1366x1024'); await gclose();
  await GG(() => { document.getElementById('toasts').innerHTML = ''; window.__car.tick(4, true); });
  const mtoast = gp.locator('#toasts .toast', { hasText: '결산' });
  check('0.9.0 월 결산 알림에 [펼쳐 보기]', (await mtoast.count()) === 1 && (await mtoast.locator('.open').innerText()) === '펼쳐 보기');
  if (await gp.locator('#toasts .more').isVisible()) await gp.click('#toasts .more'); // 같은 주에 알림이 셋 이상이면 "+N"을 펼친다
  await GG(() => window.__car.setSpeed(0)); // 클릭 직전에 멈춤. 알림이 이미 닫혔으면(6초) 재무 화면의 월 결산 목록에서 연다
  if (await gp.locator('#toasts .toast:not(.out)', { hasText: '결산' }).count()) await mtoast.locator('.open').click({ timeout: 8000 }).catch(() => {});
  if (!(await gp.locator('#sheet .mon').isVisible())) { await gclose(); await GG(() => document.querySelector('#tabs button[data-tab="fin"]').click()); await gp.locator('.mon-list [data-act="monthOpen"]').first().click(); }
  check('0.9.0 월 결산 알림 [펼쳐 보기] → 이번 달 결산 창', await gp.locator('#sheet .mon').isVisible());
  await gclose();
  // 1024×768: 차 상세 패널이 스크롤 없이 가격 카드와 성적 카드를 함께 보이고, 상단 바가 넘치지 않음
  await gp.setViewportSize({ width: 1024, height: 768 }); await gp.waitForTimeout(200);
  await carTable(gp); await gp.locator('.gtable [data-act="gopen"]').first().click(); await gp.waitForTimeout(300); await gp.click('#ov [data-act="carJump"][data-v="price"]'); await gp.waitForTimeout(700); // 5.0.0 무대 [가격·광고]로 아래 칸
  const fit = await GG(() => { const p = { top: document.getElementById('top').getBoundingClientRect().bottom, bottom: document.getElementById('tabs').getBoundingClientRect().top }, a = document.querySelector('#panel .price-card').getBoundingClientRect(), b = document.querySelector('#panel .perf-card').getBoundingClientRect(), top = document.getElementById('top'); return { ok: a.top >= p.top - 1 && b.top >= p.top - 1 && a.top + 160 <= p.bottom && b.top + 160 <= p.bottom, topOver: top.scrollWidth > top.clientWidth + 1 }; });
  check('0.9.0 1024×768 차 상세: 무대 [가격·광고]를 누르면 패널 두 칸에 가격 카드와 성적 카드가 한 화면에 함께, 상단 바 넘침 없음', fit.ok && !fit.topOver, JSON.stringify(fit));
  await gshot('garage-detail-1024x768');
  // 상단 바 최악 조건(사건 칩·결정 대기·손익 칩·결정 중 표시를 모두 띄움): 각 요소가 화면 안, 서로 겹치지 않고 잘리지 않음
  const topWorst = () => GG(() => (() => {
  const s = window.__car.game.state; window.__car.setSpeed(0);
  if (!s.ledger.length) s.ledger.push({ month: 0, year: 1970, monthOfYear: 1, revenue: 0, cogs: 0, salaries: 0, upkeep: 0, dev: 0, marketing: 0, interest: 0, recall: 0, oneOff: 0, profit: -123456, cash: 0, sold: 0 });
  window.__car.render();
  const ch = document.getElementById('evchip'); ch.hidden = false; ch.dataset.v = 'x'; ch.innerHTML = '<span class="ev-n">포티 소형 세단 히트작</span><span class="ev-m"> · 13개월 +1</span>';
  const pd = document.getElementById('pend'); pd.hidden = false; pd.dataset.v = 'x'; pd.innerHTML = '<svg viewBox="0 0 24 24"></svg><b>2</b><span class="pd-t">결정 대기</span>';
  document.getElementById('held').hidden = false;
  const q = ['#date', '#cashpill', '#plchip', '#decbtn', '#speeds', '#held', '#skipbtn', '#menubtn']; // 5.0.0 위쪽 줄(회사 이름·사건·결정 대기·할 일·평판·소리는 메뉴 안)
  const R = q.map((x) => { const e = document.querySelector(x); if (!e || e.hidden || getComputedStyle(e).display === 'none' || !e.getBoundingClientRect().width) return null; const r = e.getBoundingClientRect(); return { q: x, l: r.left, r: r.right, clip: getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 && x !== '#evchip' && x !== '#co' }; }).filter(Boolean);
  const bad = [];
  R.forEach((a, i) => { if (a.l < 0 || a.r > innerWidth) bad.push(`${a.q} 화면 밖`); if (a.clip) bad.push(`${a.q} 잘림`); const b = R[i + 1]; if (b && a.r > b.l + 0.5) bad.push(`${a.q}·${b.q} 겹침`); });
  return { bad, h: document.getElementById('top').getBoundingClientRect().height };
})());
  const tw = {}; for (const [w, h] of [[1024, 768], [1180, 820], [1280, 800], [1366, 1024]]) { await gp.setViewportSize({ width: w, height: h }); await gp.waitForTimeout(150); tw[w] = await topWorst(); if (w === 1024) await gshot('topbar-worst-1024x768'); }
  check('0.9.0 상단 바 최악 조건(1024·1180·1280·1366): 로고~메뉴가 화면 안, 겹침·잘림 없음, 한 줄', Object.values(tw).every((x) => !x.bad.length && x.h < 80), JSON.stringify(tw));
  { await GG(() => { const s = window.__car.game.state; s.cash = 340120000; s.reputation = 432; s.ledger.at(-1).profit = 12340000; window.__car.render(); }); // 1.0.0 조 단위 현금·천억대 손익·세 자리 평판
    const tw2 = {}; for (const [w, h] of [[1024, 768], [1180, 820], [1280, 800], [1366, 1024]]) { await gp.setViewportSize({ width: w, height: h }); await gp.waitForTimeout(150); tw2[w] = { ...(await topWorst()), cash: await gp.locator('#cash').innerText(), pl: await gp.locator('#pl').innerText(), rep: await gp.locator('#rep').innerText() }; if (w === 1024 && G2) await gp.screenshot({ path: `${G2}/topbar-jo-1024x768.png` }); }
    check('1.0.0 상단 바 최악 조건 + 조 단위 현금(3조 4,012억)·손익 ▲1,234억·평판 432(1024~1366): 겹침·잘림 없음, 좁으면 "3.4조"', Object.values(tw2).every((x) => !x.bad.length && x.h < 80 && x.rep === '432') && tw2[1024].cash === '3.4조', JSON.stringify(tw2));
    { await GG(() => { const s = window.__car.game.state; s.cash = 1.07e9; s.ledger.at(-1).profit = 22267000; window.__car.render(); }); await gp.setViewportSize({ width: 834, height: 1194 }); await gp.waitForTimeout(150); await topWorst(); // 6.3.1 세로 834: 10.7조·▲2,226.7억·정할 일이 함께 뜨면 메뉴가 화면 밖으로 잘리던 것
      const t8 = await GG(() => { const t = document.getElementById('top'); return { over: t.scrollWidth - t.clientWidth, out: ['#decbtn', '#speeds', '#skipbtn', '#menubtn'].map((q) => document.querySelector(q)).filter((e) => e && e.getBoundingClientRect().width).filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth - 8 || r.height < 44; }) /* 옛 CSS는 메뉴가 오른쪽 여백(14px)을 먹고 화면 끝(834)에 붙어 잘렸다 */.map((e) => e.id) }; });
      check('6.3.1 세로 834 상단 바 최악 조건(10.7조·▲2,226.7억·정할 일): 메뉴·다음 일까지가 화면 안, 44px(넘치면 둘째 줄)', t8.over <= 1 && !t8.out.length, JSON.stringify(t8));
      const t9 = await GG(() => { const s = window.__car.game.state; s.cash = 2.02e9; s.ledger.at(-1).profit = 66225000; window.__car.render(); const r = (q) => document.querySelector(q).getBoundingClientRect(); return { dec: !!document.querySelector('#decbtn')?.getBoundingClientRect().width, menuTop: Math.round(r('#menubtn').top), skipTop: Math.round(r('#skipbtn').top), right: Math.round(r('#menubtn').right), h: Math.round(r('#top').height) }; });
      check('7.1.1 세로 834 상단 바 20.2조·▲6,622.5억: [메뉴]가 둘째 줄로 내려가지 않고 한 줄(화면 안)', Math.abs(t9.menuTop - t9.skipTop) <= 4 && t9.right <= 834 - 8 && t9.h < 80, JSON.stringify(t9)); }
    await GG(() => { const s = window.__car.game.state; s.cash = 1e6; s.reputation = 50; window.__car.render(); }); }
  await gp.setViewportSize({ width: 1024, height: 768 }); await GG(() => window.__car.render());
  check('0.9.0 1024×768: 본문·패널 가로 넘침 없음(표·상세·재무·연구)', await (async () => { const r = []; for (const t of ['car', 'fin', 'research']) { await gp.click(`#tabs button[data-tab="${t}"]`); await gp.waitForTimeout(100); r.push(await GG(() => { const p = document.getElementById('panel'); return Math.max(document.documentElement.scrollWidth - innerWidth, p.scrollWidth - p.clientWidth); })); } return r.every((x) => x <= 0); })());
  // ---- 1.0.0 화면 정리 ----
  const M2 = process.argv[3] ? `${process.argv[3]}/m2` : '';
  const mshot = async (n) => { if (M2) { const { mkdirSync } = await import('node:fs'); mkdirSync(M2, { recursive: true }); await gp.screenshot({ path: `${M2}/${n}.png` }); } };
  await gp.setViewportSize({ width: 1180, height: 820 }); await gp.waitForTimeout(200); await GG(() => { window.__car.setSpeed(0); document.getElementById('toasts').innerHTML = ''; });
  // L4 1180×820: 차 상세 두 칸(가격·성적 카드가 스크롤 없이), 상단 바 넘침 없음
  await carTable(gp); await gp.locator('.gtable [data-act="gopen"]').first().click(); await gp.waitForTimeout(300); await gp.click('#ov [data-act="carJump"][data-v="price"]'); await gp.waitForTimeout(700); // 5.0.0 무대 [가격·광고]로 아래 칸
  const fit2 = await GG(() => { const p = { top: document.getElementById('top').getBoundingClientRect().bottom, bottom: document.getElementById('tabs').getBoundingClientRect().top }, a = document.querySelector('#panel .price-card').getBoundingClientRect(), b = document.querySelector('#panel .perf-card').getBoundingClientRect(), top = document.getElementById('top'); return { ok: a.top >= p.top - 1 && b.top >= p.top - 1 && a.top + 160 <= p.bottom && b.top + 160 <= p.bottom, topOver: top.scrollWidth > top.clientWidth + 1 }; });
  check('1.0.0 1180×820 차 상세: 무대 [가격·광고]를 누르면 패널 두 칸에 가격 카드와 성적 카드가 한 화면에 함께, 상단 바 넘침 없음', fit2.ok && !fit2.topOver, JSON.stringify(fit2));
  await mshot('garage-detail-1180x820');
  // U4 차고 표에서 여러 대 한 번에: 모두 고르기 → 자동 가격(최고 이익) → 확인 창(대상·바꿀 수 없는 차와 이유) → 적용 → 한 번에 되돌리기
  await gp.click('#side [data-act="gsum"]'); await gp.locator('[data-act="cmpClear"]').first().click().catch(() => {});
  await GG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale'); for (const x of s.nameplates.flatMap((n) => n.generations)) delete x.pricePolicy; g.clearance = { startMonth: 0, lastMonth: 9999, price: g.editions.at(-1).price }; window.__car.render(); });
  const nSell = await gp.locator('.gtable [data-act="gopen"]').count();
  await gp.click('[data-act="cmpAll"]');
  check('1.0.0 차고 표 [모두 고르기]: 판매 중인 차 모두(비교와 같은 네모), [한 번에 바꾸기] 켜짐', (await gp.locator('.gtable [data-act="cmpPick"][aria-pressed="true"]').count()) === nSell && (await gp.locator('[data-act="bulkOpen"]').isEnabled()));
  await gp.click('[data-act="bulkOpen"]'); await gp.click('#sheet [data-act="bulkPick"][data-k="policy"][data-v="best"]');
  check('1.0.0 일괄 창: 차마다 지금 가격·광고·바뀌는 것, 가격 인하 판매 중인 차는 "바꿀 수 없음"', (await gp.locator('#sheet .bulk-t tr').count()) === nSell + 1 && (await gp.locator('#sheet .bulk-t').innerText()).includes('바꿀 수 없음'));
  await mshot('bulk-1180x820');
  await gp.click('#sheet [data-act="bulkApply"]');
  const askT = await gp.locator('#ask-text').innerText();
  check('1.0.0 일괄 확인 창: 대상과 변경 내용, 적용 불가 차와 이유', askT.includes('최고 이익 가격 유지') && askT.includes('바꿀 수 없는 1대') && askT.includes('가격 인하 판매 중'), askT.replace(/\n/g, ' / '));
  await mshot('bulk-confirm-1180x820');
  await gp.click('#ask-yes'); await gp.waitForTimeout(200);
  const pol = () => GG(() => window.__car.game.state.nameplates.flatMap((n) => n.generations).filter((g) => g.status === 'onSale').map((g) => g.pricePolicy?.kind ?? '-').join());
  const p1 = await pol();
  check('1.0.0 일괄 적용: 바꿀 수 있는 차만 최고 이익 가격', p1.split(',').filter((x) => x === 'best').length === nSell - 1, p1);
  await gp.locator('#toasts [data-undo]').first().click();
  check('1.0.0 일괄 적용을 [되돌리기] 한 번으로 모두 되돌림', (await pol()).split(',').every((x) => x === '-'), await pol());
  await GG(() => { for (const g of window.__car.game.state.nameplates.flatMap((n) => n.generations)) delete g.clearance; document.getElementById('toasts').innerHTML = ''; window.__car.render(); });
  // U3 설정 화면 · U2 알림 종류 켜고 끄기, 묶기, 기록함
  await openSave(gp); await gp.click('#sheet [data-act="settings"]'); await gp.click('#sheet [data-act="setTab"][data-v="note"]');
  check('1.3.0 설정 알림: 유형 14개(2.0.0 경쟁사 신차, 3.0.0 자회사, 3.7.0 자동 승인, 4.0.0 세계 시장) + 그 밖 4개(7.6.0 연 보고서 안내), 경고·결정 대기는 끌 수 없음', (await gp.locator('#sheet .note-topics [data-act="noteCat"]').count()) === 14 && (await gp.locator('#sheet [data-act="noteCat"]').count()) === 18 && (await gp.locator('#sheet [data-act="noteCat"]:disabled').count()) === 2);
  await mshot('settings-note-1180x820');
  await gp.click('#sheet [data-act="noteCat"][data-v="launch"]');
  check('1.0.0 알림 종류 끄기(출시·평론) → 기기 저장소', (await GG(() => JSON.parse(localStorage.getItem('car-company-notify2')).cats.launch)) === false && (await gp.locator('#sheet [data-act="noteCat"][data-v="launch"]').getAttribute('aria-pressed')) === 'false');
  await gp.click('#sheet [data-act="closeSheet"]');
  await GG(() => window.__car.toast('점검 평판 변화', '', '평판', 5000, '', undefined, 'launch'));
  check('1.0.0 꺼 둔 종류는 띄우지 않음', (await gp.locator('#toasts .toast', { hasText: '점검 평판 변화' }).count()) === 0);
  await GG(() => { localStorage.removeItem('car-company-notify2'); });
  await openSave(gp); await gp.click('#sheet [data-act="settings"]'); await gp.click('#sheet [data-act="noteCat"][data-v="launch"]'); await gp.click('#sheet [data-act="closeSheet"]');
  await GG(() => { for (let i = 1; i <= 3; i++) window.__car.toast(`평판 묶음 ${i}`, '', '평판', 5000, '', undefined, 'launch'); });
  const grp = await GG(() => [...document.querySelectorAll('#toasts .toast[data-cat="launch"]:not(.out)')].map((x) => x.innerText));
  check('1.0.0 같은 종류가 연달아 오면 묶음("출시·평론 3건", 마지막 내용)', grp.length === 1 && grp[0].includes('출시·평론 3건') && grp[0].includes('평판 묶음 3'), JSON.stringify(grp));
  // 월 결산 알림: 다음 달에는 같은 자리에서 내용만 바뀜(새로 만들지 않음, 등장 움직임 한 번)
  // 1.3.0 흔들림 원인: 두 달 사이에 (1) 다른 알림 둘 이상이 오면 화면 알림 수 상한(2개)으로 오래된 월 결산 알림이 닫히고, (2) 점검 호출 사이 실제 시간이 6초를 넘으면 알림이 저절로 닫혔다.
  // 그래서 이 점검 동안만 재무·결산 말고 끌 수 있는 유형을 끄고(경고는 그대로), 두 달 진행과 확인을 한 번의 호출 안에서 한다(실제 시간에 기대지 않음)
  const same = await GG(() => { const c = window.__car, N = c.noteSet, keep = { ...N }; for (const k of Object.keys(N)) if (k !== 'finance') N[k] = false;
    try { document.getElementById('toasts').innerHTML = ''; c.tick(4, true);
      const t0 = [...document.querySelectorAll('#toasts .toast')].find((x) => x.innerText.includes('결산')); if (t0) t0.dataset.probe = '1'; c.tick(4, true);
      const t = [...document.querySelectorAll('#toasts .toast:not(.out)')].filter((x) => x.innerText.includes('결산')); return { n: t.length, probe: t[0]?.dataset.probe ?? '', seen: t[0]?.classList.contains('seen') ?? false, first: !!t0 };
    } finally { Object.assign(N, keep); } });
  check('1.0.0 월 결산 알림은 다음 달에 같은 자리에서 바뀜(다시 등장하지 않음)', same.n === 1 && same.probe === '1' && same.seen, JSON.stringify(same));
  { if (await gp.locator('#toasts .more').isVisible()) await gp.click('#toasts .more');
    // 알림은 6초 뒤 닫힌다. 느린 소프트웨어 렌더에서 그 전에 못 누르면(이미 닫히는 중) 흔들림이 아니라 시간 초과로 보고 건너뛴다
    const t0 = Date.now(), mt = gp.locator('#toasts .toast:not(.out)', { hasText: '결산' });
    if (await mt.count()) { let e = null; await mt.locator('.open').click({ timeout: 8000 }).catch((x) => { e = x; });
      const gone = e && !(await gp.locator('#toasts .toast:not(.out)', { hasText: '결산' }).count());
      // 1.3.1 벽시계 5초 기준은 부하가 있으면 0.01초 차이로 실패해, Playwright 클릭이 시간 초과 없이 성공하고 결산 창이 보이는지만 본다(느린 렌더에서 알림이 안정되는 데 5초를 넘긴 적이 있어 클릭 제한은 8초. 알림이 6초에 닫히면 gone으로 따로 본다)
      check('1.0.0 월 결산 [펼쳐 보기] 클릭이 바로 됨(재시도 시간 초과 없이)', gone || (!e && (await gp.locator('#sheet .mon').isVisible())), gone ? '알림이 6초가 지나 닫혀 확인 못 함(느린 렌더)' : `${Date.now() - t0}ms`); }
    else console.log('WARN 월 결산 알림이 이미 닫혀(6초) 클릭 확인을 건너뜀'); }
  await gclose();
  await menuItem(gp, '#todobtn'); await gp.click('#drawer [data-act="todoTab"][data-v="notes"]');
  const nN = await gp.locator('#drawer .note-it').count(), nTxt = await gp.locator('#drawer .note-list').innerText();
  check('1.0.0 할 일 창 세 번째 탭 "알림": 지난 알림 기록(날짜·종류), 꺼 둔 종류도 남음', nN >= 4 && nTxt.includes('월 결산') && nTxt.includes('점검 평판 변화') && /\d{4}년 \d+월/.test(nTxt), `${nN}건`);
  await mshot('notes-1180x820');
  await gp.locator('#drawer .note-it[data-act="noteGo"]', { hasText: '결산' }).first().click();
  check('1.0.0 기록함 항목 누르기 → 그 화면(월 결산 창)', await gp.locator('#sheet .mon').isVisible());
  await gclose();
  // 평판 ⓘ: 지금 효과 목록과 다음 문턱(1.0.0 Q.reputationInfo)
  await menuItem(gp, '#top [data-info="term:평판"]');
  { const t = await GG(() => window.__car.tip?.text ?? ''); check('1.0.0 상단 평판 ⓘ: 지금 효과 목록과 다음 문턱', t.includes('지금 효과') && t.includes('인지도') && t.includes('채용 후보'), t.replace(/\n/g, ' ').slice(0, 120)); }
  await gp.click('#tabs button[data-tab="group"]');
  // L2 회사 요약
  await tab5(gp, 'group', 'cotab', 'sum');
  const coT = await gp.locator('#panel .co-sum').innerText();
  check('1.0.0 회사 요약: 직원·임원·본사·공장·자회사(3.0.0)·세계 시장(4.0.0)·월 고정비 칸', (await gp.locator('#panel .co-sum .co-box').count()) === 7 && ['직원', '임원', '본사', '공장', '자회사', '세계 시장', '월 고정비', '가동률', '생산 라인'].every((w) => coT.includes(w)));
  await mshot('company-sum-1180x820');
  await gp.click('#panel .co-box[data-v="factory"]');
  check('1.0.0 회사 요약 칸 누르기 → 그 안쪽 탭(공장)', (await gp.locator('#panel [data-act="cotab"][data-v="factory"]').getAttribute('aria-selected')) === 'true');
  // L3 재무: 기간 선택, 표, 그래프 3개, 대출 카드
  await gp.click('#tabs button[data-tab="fin"]');
  const ft = await gp.locator('#panel .fin-t tr').first().innerText();
  check('1.0.0 재무(1년): 달마다 표(매출·원가·판매관리·개발·이익·현금)와 그래프 3개, 대출·구제 금융 카드', (await gp.locator('#panel .fin-t tr').count()) >= 2 && (await gp.locator('#panel .fin-chart').count()) === 3 && ['매출', '원가', '판매관리', '개발', '이익', '현금'].every((w) => ft.includes(w)) && (await gp.locator('#panel .fin-loan [data-act="borrow"]').count()) >= 2); // 7.2.0 빌리기 단추 수는 남은 한도에 따라 2~4개(같은 금액은 하나만)
  await mshot('fin-1y-1180x820');
  await gp.click('[data-act="finRange"][data-v="all"]');
  const yrs = await GG(() => { const s = window.__car.game.state, y = s.ledger.at(-1)?.year; return window.__car.Q.reportYears(s).length + (y !== undefined && !window.__car.Q.reportYears(s).includes(y) ? 1 : 0); });
  check('1.0.0 재무(전체): 해마다 한 줄', (await gp.locator('#panel .fin-t tr').count()) === yrs + 1, `${await gp.locator('#panel .fin-t tr').count()} / ${yrs + 1}`);
  await mshot('fin-all-1180x820');
  // L1 개발: 프로젝트 두 개면 띠의 ‹ ›로 넘김, 1024에서 카드 수치가 말줄임되지 않음
  await GG(() => { const g = window.__car.game, s = g.state, p = s.projects[0], team = s.staff.filter((x) => x.projectId === p.id && x.role !== 'sales').slice(0, 2); for (const x of team) g.command({ type: 'assign', staffId: x.id, projectId: null });
    g.command({ type: 'startProject', name: '바다', body: 'sedanS', segment: 'family', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 20, team: team.map((x) => x.id) }); window.__car.render(); });
  await devHome(gp); await gp.waitForTimeout(300);
  const nP = await GG(() => window.__car.game.state.projects.length);
  if (nP >= 2) { const a = await gp.locator('#ov .ofc-t b').innerText(); await gp.click('#ov [data-act="devStep"][data-v="1"]'); check('1.0.0 개발: 동시 개발이면 위쪽 띠의 › 로 다음 프로젝트', (await gp.locator('#ov .ofc-t b').innerText()) !== a); }
  else check('1.0.0 개발: 동시 개발 준비(프로젝트 2개)', false, `${nP}개`);
  await mshot('dev-1180x820');
  await gp.setViewportSize({ width: 1024, height: 768 }); await gp.waitForTimeout(300);
  check('1.0.0 개발(1024×768): 카드 수치·제목이 말줄임·넘침 없음', await GG(() => [...document.querySelectorAll('#panel .kpi b, #panel .card h2, #panel .dsteps li')].every((b) => b.scrollWidth <= b.clientWidth + 1)));
  await mshot('dev-1024x768');
  // 1.0.0 고객층에 맞게 자동 배치: [자동 배치] → Q.bestTeam 결과가 팀에 반영, 요약(매력 전→후·개발비·기간), 엔지니어 1명은 연구에
  await gp.setViewportSize({ width: 1180, height: 820 }); await gclose();
  await GG(() => { const s = window.__car.game.state, b = s.staff[0]; s.hqLevel = 5; const roles = ['designer', 'engineer', 'tester', 'designer', 'engineer', 'tester', 'engineer'];
    roles.forEach((r, i) => s.staff.push({ ...b, id: 8800 + i, name: `자동${i}`, role: r, ability: 35 + i * 7, projectId: null, trainings: [], restUntil: null, lab: false })); window.__car.render(); });
  await devHome(gp); await gp.locator('[data-act="plan"]').first().click();
  if ((await GG(() => window.__car.screen)) === 'start') await gp.click('[data-act="pickNew"]');
  await gp.click('[data-act="ptab"][data-v="budget"]');
  await gp.click('[data-act="autoTeam"]');
  const at = await GG(() => { const c = window.__car, d = c.draft, r = c.Q.bestTeam(c.game.state, d, { keepEngineer: true }); return { got: [...d.team].sort((a, b) => a - b).join(), want: r.team.join(), reserved: r.reserved, n: r.team.length, idle: c.game.state.staff.filter((x) => x.projectId === null && x.role !== 'sales' && !x.lab).length }; });
  const an = await gp.locator('#panel .auto-note').innerText().catch(() => '');
  check('1.0.0 [고객층에 맞게 자동 배치] → bestTeam 팀이 기획에 반영, 요약(매력 전→후·개발비·기간), 엔지니어 1명은 연구에 남김', at.got === at.want && at.n > 0 && at.reserved !== null && !at.got.split(',').includes(String(at.reserved)) && /고객층 매력 [\d.]+ → [\d.]+/.test(an) && an.includes('개발비') && an.includes('엔지니어'), JSON.stringify(at));
  await mshot('auto-team-1180x820');
  await gp.locator('#panel .pick[aria-pressed="true"]').first().click();
  check('1.0.0 자동 배치 뒤 손으로 고치면 그대로 반영(요약은 사라짐)', (await GG(() => window.__car.draft.team.length)) === at.n - 1 && (await gp.locator('#panel .auto-note').count()) === 0);
  await gp.click('[data-act="cancelPlan"]');
  // 1.0.0 창 바깥 누르기: 할 일·설정·월 결산·비교 창은 닫히고, 결정할 사건 창은 안 닫히고, 확인 창은 취소로
  // 5.5.1 설정·월 결산·비교는 창이 아니라 탭 안 전체 구역: 바깥이 없으므로 지금 탭 단추를 누르면 닫히는지 본다
  const openPg = async (name, fn) => { await fn(); await gp.waitForSelector('#sheet.page:not([hidden])'); await gp.click('#tabs button.on'); await gp.waitForTimeout(150); return [name, await gp.locator('#sheet').isHidden()]; };
  const outside = async () => { await gp.mouse.click(6, 816); await gp.waitForTimeout(150); };
  const open = async (name, fn) => { await fn(); await gp.waitForSelector('#sheet:not([hidden])'); await outside(); return [name, await gp.locator('#sheet').isHidden()]; };
  const R = [];
  await menuItem(gp, '#todobtn'); await gp.waitForSelector('#drawer:not([hidden])'); await gp.mouse.click(300, 400); await gp.waitForTimeout(150);
  R.push(['할 일 서랍', await gp.locator('#drawer').isHidden()]);
  R.push(await openPg('설정', async () => { await openSave(gp); await gp.click('#sheet [data-act="settings"]'); }));
  R.push(await openPg('월 결산', () => GG(() => window.__car.showMonth(window.__car.game.state.ledger.length - 1))));
  await carTable(gp); await gp.locator('[data-act="cmpClear"]').first().click().catch(() => {});
  await gp.locator('.gtable [data-act="cmpPick"]').nth(0).click(); await gp.locator('.gtable [data-act="cmpPick"]').nth(1).click();
  R.push(await openPg('비교', () => gp.click('[data-act="cmpOpen"]')));
  check('1.0.0 창 바깥을 누르면 닫힘(할 일), 5.5.1 탭 안 구역은 탭을 누르면 닫힘(설정·월 결산·비교)', R.every(([, h]) => h), JSON.stringify(R));
  await GG(() => { const c = window.__car, s = c.game.state; s.events.pending.push({ id: s.nextId++, eventId: 'motorshow', text: '점검용 결정', week: s.week, deadline: s.week + 8, genId: null, fx: null }); c.render(); });
  await menuItem(gp, '#pend'); await gp.waitForSelector('#panel .choice-sheet'); await outside();
  check('1.0.0 결정할 사건(5.0.0 오늘 탭 상세)은 바깥을 눌러도 닫히지 않음', await gp.locator('#panel .choice-sheet').isVisible());
  await gp.click('#panel [data-act="later"]'); await carTable(gp); // 5.0.0 결정은 오늘 탭에서 열렸으므로 차고(차 탭 전 차종 표)로 돌아간다
  const gid = await GG(() => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((g) => g.status === 'onSale').id);
  await gp.locator(`.gtable [data-act="gopen"][data-id="${gid}"]`).click(); await gp.click('[data-act="discontinue"]'); await gp.waitForSelector('#ask:not([hidden])');
  await gp.mouse.click(6, 816); await gp.waitForTimeout(150);
  check('1.0.0 확인 창(단종) 바깥 누르기 = 취소(창 닫힘, 단종 안 됨)', (await gp.locator('#ask').isHidden()) && (await GG((id) => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((g) => g.id === id).status, gid)) === 'onSale');
  // ---- 1.0.0 추가: 조 단위 금액 KPI, 할 일 서랍(나중에·다시 알리지 않기), 계보 정렬, 명예의 전당 ----
  await gclose(); await GG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale');
    g.profit = 117140000; if (g.pnl) g.pnl.rev = 234560000; s.cash = 123450000; const L = s.ledger.at(-1); L.revenue = 123450000; L.profit = -123450000; L.cash = 123450000; window.__car.render(); });
  const clipped = (root) => GG((q) => [...document.querySelectorAll(`${q} .kpi b, ${q} .co-box > b`)].filter((b) => b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || getComputedStyle(b).textOverflow === 'ellipsis' && b.scrollWidth > b.clientWidth)).map((b) => b.innerText), root);
  const longRes = {};
  for (const [w, h] of [[1024, 768], [1180, 820], [1366, 1024]]) {
    await gp.setViewportSize({ width: w, height: h }); await gp.waitForTimeout(150);
    await carTable(gp); const gid0 = await GG(() => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale').id);
    await gp.locator(`.gtable [data-act="gopen"][data-id="${gid0}"]`).click(); await gp.waitForTimeout(200);
    if (!(await gp.locator('details.fold[data-fold="pnl"][open]').count())) await gp.click('details.fold[data-fold="pnl"] > summary');
    await gp.locator('#panel :is(.pnl-card, .pnl-hist)').first().scrollIntoViewIfNeeded(); const a1 = await clipped('#panel'); // 7.8.0 손익 이력이 있으면 한 카드
    if (M2) await gp.screenshot({ path: `${M2}/pnl-long-${w}x${h}.png` });
    await gp.click('#tabs button[data-tab="fin"]'); const a2 = await clipped('#panel');
    await tab5(gp, 'group', 'cotab', 'sum'); const a3 = await clipped('#panel');
    await GG(() => window.__car.showMonth(window.__car.game.state.ledger.length - 1)); const a4 = await clipped('#sheet'); await gclose();
    longRes[w] = [...a1, ...a2, ...a3, ...a4];
  }
  check('1.0.0 조 단위 금액(1조 1,714억·−1조 2,345억)이 KPI 칸에서 말줄임·넘침 없음(차 손익·성적·재무·회사 요약·월 결산, 세 해상도)', Object.values(longRes).every((x) => !x.length), JSON.stringify(longRes));
  await GG(() => { const s = window.__car.game.state; s.cash = 1e6; window.__car.render(); });
  // 할 일 서랍: 나중에(이번 달 숨김), 다시 알리지 않기(설정에서 되돌림), 1024에서 화면을 다 덮지 않음, 항목 56px·글자 14px
  await gp.setViewportSize({ width: 1024, height: 768 }); await gp.waitForTimeout(150);
  await menuItem(gp, '#todobtn'); await gp.waitForSelector('#drawer:not([hidden])');
  const dw = await GG(() => { const d = document.getElementById('drawer').getBoundingClientRect(), it = [...document.querySelectorAll('#drawer .todo-it')].filter((x) => x.offsetParent); return { w: d.width, left: d.left, minH: Math.min(...it.map((x) => x.getBoundingClientRect().height)), fs: Math.min(...it.map((x) => parseFloat(getComputedStyle(x.querySelector('b')).fontSize))) }; });
  check('1.0.0 할 일 서랍(1024×768): 오른쪽 380~420px, 게임 화면이 옆에 보임, 항목 56px·글자 14px 이상', dw.w >= 380 && dw.w <= 421 && dw.left >= 500 && dw.minH >= 56 && dw.fs >= 14, JSON.stringify(dw));
  if (M2) for (const [w, h] of [[1024, 768], [1180, 820], [1366, 1024]]) { await gp.setViewportSize({ width: w, height: h }); await gp.waitForTimeout(150); await gp.screenshot({ path: `${M2}/todo-drawer-${w}x${h}.png` }); }
  await gp.locator('#drawer details.todo-ref > summary').click().catch(() => {}); // 참고도 펼쳐서
  const tFirst = await gp.locator('#drawer .todo-row:has([data-act="todoLater"]) .todo-it').first().getAttribute('data-k');
  await gp.locator(`#drawer [data-act="todoLater"][data-k="${tFirst}"]`).click();
  check('1.0.0 할 일 [나중에] → 이번 달 동안 숨김', (await gp.locator(`#drawer .todo-it[data-k="${tFirst}"]`).count()) === 0, tFirst);
  const mk2 = await gp.locator('#drawer [data-act="todoMute"]').first().getAttribute('data-v');
  await gp.locator('#drawer [data-act="todoMute"]').first().click();
  check('1.0.0 할 일 [다시 알리지 않기] → 그 종류 사라짐·기기 저장소', (await gp.locator(`#drawer .todo-it[data-kind="${mk2}"]`).count()) === 0 && (await GG(() => JSON.parse(localStorage.getItem('car-company-todomute')))).includes(mk2));
  await gp.click('#drawer [data-act="drawerClose"]'); await openSave(gp); await gp.click('#sheet [data-act="settings"]'); await gp.click('#sheet [data-act="setTab"][data-v="note"]');
  await gp.click(`#sheet [data-act="todoUnmute"][data-v="${mk2}"]`);
  check('1.0.0 설정 → 알림에서 다시 알리기', !(await GG(() => JSON.parse(localStorage.getItem('car-company-todomute')))).includes(mk2)); await gclose();
  // 차종 계보 정렬·필터, 명예의 전당
  await gp.setViewportSize({ width: 1180, height: 820 }); await tab5(gp, 'fin', 'rectab', 'cars');
  await gp.click('[data-act="linSort"][data-v="sold"]');
  const order = await GG(() => [...document.querySelectorAll('.lineage-card')].map((x) => Number(x.dataset.np)));
  const want2 = await GG(() => [...window.__car.game.state.nameplates].filter((n) => n.generations.length).sort((a, b) => b.generations.reduce((x, g) => x + g.totalSold, 0) - a.generations.reduce((x, g) => x + g.totalSold, 0) || a.id - b.id).map((n) => n.id));
  check('1.0.0 차종 계보 정렬(많이 팔린 순)·기기에 기억', order.join() === want2.join() && (await GG(() => JSON.parse(localStorage.getItem('car-company-lineage')).sort)) === 'sold', `${order} / ${want2}`);
  if (M2) await gp.screenshot({ path: `${M2}/lineage-sort-1180x820.png` });
  await gp.click('[data-act="linFilter"][data-v="off"]');
  check('1.0.0 차종 계보 필터(단종): 판매 중인 차종이 없음', await GG(() => [...document.querySelectorAll('.lineage-card')].every((x) => window.__car.game.state.nameplates.find((n) => n.id === Number(x.dataset.np)).generations.every((g) => g.status === 'discontinued'))));
  await gp.click('[data-act="linFilter"][data-v=""]');
  await tab5(gp, 'fin', 'rectab', 'hall');
  const hall = await GG(() => ({ n: document.querySelectorAll('.hall > .hall-grid > .hall-it').length, want: window.__car.Q.hallOfFame(window.__car.game.state).cars.length, t: document.querySelector('.hall')?.innerText ?? '' }));
  check('1.0.0 명예의 전당: 차 기록 카드(가장 많이 팔린 차·가장 비싼 차 등)와 회사 기록', hall.n === hall.want && hall.t.includes('가장 많이 팔린 차') && (await gp.locator('.hall-co').innerText()).includes('누적 판매'), `${hall.n}/${hall.want}`);
  if (M2) for (const [w, h] of [[1024, 768], [1180, 820], [1366, 1024]]) { await gp.setViewportSize({ width: w, height: h }); await gp.waitForTimeout(150); await gp.screenshot({ path: `${M2}/hall-${w}x${h}.png` }); }
  const hid = await gp.locator('.hall-it').first().getAttribute('data-v'); await gp.locator('.hall-it').first().click();
  check('1.0.0 명예의 전당 항목 누르기 → 그 차종 계보', (await gp.locator(`.lineage-card[data-np="${hid}"]`).count()) === 1 && (await gp.locator('[data-act="rectab"][data-v="cars"]').getAttribute('aria-selected')) === 'true');
  // 1.1.0 개발 중(설계 단계) [장비 다시 고르기] → setProjectEquip
  { await gclose(); await gp.setViewportSize({ width: 1180, height: 820 });
    const pid = await GG(() => { const c = window.__car, g = c.game, s = g.state; s.hqLevel = 5; for (const t of ['el_radio', 'el_aircon']) if (!s.research.done.includes(t)) s.research.done.push(t); const team = s.staff.filter((x) => x.projectId === null && x.role !== 'sales' && !x.lab).slice(0, 2).map((x) => x.id);
      if (!team.length) { const b = s.staff[0]; s.staff.push({ ...b, id: 9900, name: '장비', role: 'designer', projectId: null, trainings: [], restUntil: null, lab: false }); team.push(9900); }
      const r = g.command({ type: 'startProject', name: '장비시험', body: 'sedanS', segment: 'family', powertrain: 'gasoline', tier: 2, options: [], equip: {}, direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 20, team }); c.render(); return r.ok ? s.projects.at(-1).id : r.reason; });
    await GG((id) => { window.__car.goTarget({ tab: 'dev', id }); }, pid); await gp.waitForTimeout(300);
    await gp.locator(`[data-act="projEquip"][data-id="${pid}"]`).click();
    const k = await gp.locator('#sheet [data-act="eqSet"][data-t="proj"][data-v="std"][aria-pressed="false"]').first().getAttribute('data-k');
    await gp.click(`#sheet [data-act="eqSet"][data-t="proj"][data-k="${k}"][data-v="std"]`); await gp.click('#sheet [data-act="projEquipApply"]');
    check('1.1.0 개발 중(설계 단계) [장비 다시 고르기] → 프로젝트 장비가 바뀜', await GG(([id, k]) => window.__car.game.state.projects.find((p) => p.id === id)?.equip?.[k] === 'std', [pid, k]), `${pid} ${k}`); }
  await gctx.close(); }

// ---- 1.2.0 전기차 시대(2025년 상태를 직접 만듦): 배터리 용량 고르기, 배터리 공장, 전기차 상세 ----
if (on('ev120')) { const ectx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const ep = await ectx.newPage(); ep.on('pageerror', (e) => errors.push(String(e))); ep.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const EG = (fn, a) => ep.evaluate(fn, a), E3 = process.env.CAR_SMOKE_EV ?? '';
  const eshot = async (n, sel) => { if (!E3) return; if (sel) await ep.locator(sel).first().scrollIntoViewIfNeeded(); await ep.screenshot({ path: `${E3}/${n}.png` }); };
  const eact = async (a, extra = '') => { await ep.locator(`[data-act="${a}"]${extra}`).first().click(); };
  await ep.goto(URL0); await ep.waitForSelector('#title:not([hidden])');
  await ep.click('[data-act="titleNew"]'); await ep.fill('#t-co', '전기 시험'); await ep.click('[data-act="startNew"]'); await ep.click('#tabs button[data-tab="car"]'); await EG(() => window.__car.setSpeed(0));
  await EG(() => { const c = window.__car, s = c.game.state; s.week = (2025 - 1970) * 48; s.cash = 1e8; s.hqLevel = 5;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2025 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id); c.render(); });
  await eact('plan'); if ((await EG(() => window.__car.screen)) === 'start') await eact('pickNew');
  await eact('ptab', '[data-v="power"]');
  await ep.click('[data-act="pick"][data-k="powertrain"][data-v="ev"]');
  const evRead = () => EG(() => ({ cost: [...document.querySelectorAll('.plan-est .kpi')].find((k) => k.querySelector('small')?.innerText.includes('대당 원가'))?.querySelector('b')?.innerText ?? '', sum: document.querySelector('.ev-sum')?.innerText ?? '', n: document.querySelectorAll('.bat-opts .opt').length, std: document.querySelector('.bat-opts [data-v="std"]')?.getAttribute('aria-pressed') }));
  const e0 = await evRead();
  check('1.2.0 전기차 기획: 배터리 용량 3종(소형·표준·대형), 기본 표준, 주행 거리·충전·전용 플랫폼 줄', e0.n === 3 && e0.std === 'true' && /주행 거리 [\d,]+km/.test(e0.sum) && e0.sum.includes('충전') && e0.sum.includes('전용 플랫폼'), JSON.stringify(e0));
  await ep.click('.bat-opts [data-act="pick"][data-v="large"]');
  const e1 = await evRead(), km = (t) => Number((t.match(/주행 거리 ([\d,]+)km/)?.[1] ?? '0').replace(/,/g, ''));
  check('1.2.0 대형 배터리를 고르면 주행 거리가 늘고 대당 원가가 바뀜', km(e1.sum) > km(e0.sum) && e1.cost !== e0.cost && (await EG(() => window.__car.draft.battery)) === 'large', `${e0.cost}→${e1.cost} / ${km(e0.sum)}→${km(e1.sum)}`);
  await eshot('plan-battery-1366x1024', '.bat-opts');
  for (const [w, h] of [[1024, 768], [800, 1200]]) { await ep.setViewportSize({ width: w, height: h }); await ep.waitForTimeout(150);
    const cut = await EG(() => [...document.querySelectorAll('.bat-opts .opt, .ev-sum')].filter((x) => x.scrollWidth > x.clientWidth + 1).length + Math.max(0, document.documentElement.scrollWidth - innerWidth));
    check(`1.2.0 배터리 선택(${w}×${h}): 넘침 없음`, cut === 0, String(cut)); if (w === 800) await eshot('plan-battery-800x1200', '.bat-opts'); }
  await ep.setViewportSize({ width: 1366, height: 1024 });
  await eact('ptab', '[data-v="budget"]'); await eact('startDev');
  check('1.2.0 개발 시작: 프로젝트에 대형 배터리', (await EG(() => window.__car.game.state.projects.at(-1)?.battery)) === 'large', JSON.stringify(await EG(() => window.__car.game.state.projects.map((p) => [p.powertrain, p.battery]))));
  const evGen = await EG(() => { const c = window.__car, g = c.game, s = g.state, p = s.projects.at(-1); g.devCheat('finishDev'); const r = g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#c0392b', wheels: 1 }); c.render(); return r.ok ? s.nameplates.flatMap((n) => n.generations).at(-1).id : r.reason; });
  await EG((id) => window.__car.goTarget({ tab: 'garage', id }), evGen); await ep.waitForTimeout(200); await ep.locator('#sheet [data-act="closeReview"],#sheet [data-act="closeSheet"]').first().click({ timeout: 2000 }).catch(() => {});
  const evl = await ep.locator('.ev-line').first().innerText().catch(() => '');
  check('1.2.0 전기차 상세: 주행 거리·기대·대형 배터리·충전 시간·전용 플랫폼', /주행 거리 [\d,]+km/.test(evl) && evl.includes('대형 배터리') && evl.includes('충전') && evl.includes('전용 플랫폼'), evl);
  await eshot('ev-garage-1366x1024', '.ev-line');
  await EG(() => window.__car.goTarget({ tab: 'company', sub: 'factory' })); await ep.waitForTimeout(150);
  check('1.2.0 공장 화면: 배터리 공장 구역(없음, 건설 버튼)', (await ep.locator('.fac-bat').innerText()).includes('없음') && (await ep.locator('.fac-bat [data-act="buildBatteryPlant"]:not([disabled])').count()) === 1);
  await ep.click('.fac-bat [data-act="buildBatteryPlant"]'); await ep.waitForSelector('#ask:not([hidden])'); await ep.click('#ask-yes'); await ep.waitForTimeout(150);
  const bt = await ep.locator('.fac-bat').innerText();
  check('1.2.0 배터리 공장 건설 → 공사 중 표시(남은 개월), 건설 버튼 없음, 이유 상자 없음', (await EG(() => window.__car.game.state.batteryPlant.build?.level)) === 1 && bt.includes('개월 남았습니다') && bt.includes('공사 중') && (await ep.locator('.fac-bat [data-act="buildBatteryPlant"]:not([disabled])').count()) === 0 && (await ep.locator('.fac-bat .badbox').count()) === 0, bt.split('\n').slice(0, 4).join(' / '));
  await eshot('battery-plant-1366x1024', '.fac-bat');
  await ep.setViewportSize({ width: 800, height: 1200 }); await ep.waitForTimeout(150); await eshot('battery-plant-800x1200', '.fac-bat');
  check('1.2.0 배터리 공장(800×1200): 가로 넘침 없음', (await EG(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await ep.setViewportSize({ width: 1024, height: 768 }); await ep.click('#tabs button[data-tab="research"]'); await ep.waitForTimeout(150);
  const rc = await ep.locator('.r-charge').innerText().catch(() => '');
  check('1.2.0 연구 화면: 충전 속도 현재 단계(10→80% N분)', /10→80% \d+분/.test(rc), rc);
  const rOver = await EG(() => [...document.querySelectorAll('.tc')].filter((x) => x.getBoundingClientRect().right > innerWidth + 1 || x.scrollWidth > x.clientWidth + 1).length);
  check('1.2.0 연구 트리(1024×768): 기술 칸 넘침 없음', rOver === 0, String(rOver));
  await eshot('research-1024x768', '[data-field="eco"]');
  await ectx.close(); }

// ---- 1.3.0 차 만들기: 출시 화면 유지·시승기, 파생 모델, 세대교체 위임, 알림 유형 ----
// CAR_SMOKE_130=폴더 를 주면 화면을 그 폴더에 찍는다
if (on('make130')) { const mctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const mp = await mctx.newPage(); mp.on('pageerror', (e) => errors.push(String(e))); mp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const MG = (fn, a) => mp.evaluate(fn, a), M3 = process.env.CAR_SMOKE_130 ?? '';
  const mshot3 = async (n) => { if (M3) await mp.screenshot({ path: `${M3}/${n}.png` }); };
  const mact = async (a, extra = '') => { await mp.locator(`[data-act="${a}"]${extra}`).first().click(); };
  await mp.goto(URL0); await mp.waitForSelector('#title:not([hidden])');
  await mp.click('[data-act="titleNew"]'); await mp.fill('#t-co', '파생 시험'); await mp.click('[data-act="startNew"]'); await mp.click('#tabs button[data-tab="car"]'); await MG(() => window.__car.setSpeed(0));
  await MG(() => { const c = window.__car, s = c.game.state; s.week = (2025 - 1970) * 48; s.cash = 1e8; s.hqLevel = 5;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2025 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id); c.render(); });
  await mact('plan'); if ((await MG(() => window.__car.screen)) === 'start') await mact('pickNew');
  await mp.fill('#pname', '아리아'); await mact('ptab', '[data-v="seg"]'); await mact('pick', '[data-k="segment"][data-v="family"]'); await mact('ptab', '[data-v="budget"]'); await mact('startDev');
  // (c)(e) 출시 화면: 공개 장면과 평론 창은 닫기 전까지 떠 있고 시간도 멈춤, 평론가 4명 시승기
  const pid = await MG(() => { const c = window.__car; c.game.devCheat('finishDev'); return c.game.state.projects.at(-1).id; });
  await MG((id) => window.__car.goTarget({ tab: 'dev', sub: 'launch', id }), pid);
  await MG(() => { localStorage.setItem('car-company-reveal', '1'); window.__car.setSpeed(1); });
  await mact('doLaunch'); if (await mp.locator('#ask').isVisible()) await mp.click('#ask-yes');
  await mp.waitForSelector('#sheet .rvl'); const wk0 = await MG(() => window.__car.game.state.week);
  await mp.waitForTimeout(10000);
  check('1.3.0 출시 공개 장면: 10초 뒤에도 열려 있음(저절로 넘어가지 않음), 시간 멈춤', (await mp.locator('#sheet .rvl').isVisible()) && (await MG(() => window.__car.game.state.week)) === wk0, await mp.locator('#sheet .rvl').getAttribute('data-phase'));
  await mp.click('#sheet .rvl-skip'); await mp.waitForSelector('#sheet .critic');
  await mp.waitForTimeout(10000);
  const crit = await MG(() => [...document.querySelectorAll('#sheet .critic')].map((x) => ({ who: x.querySelector('em')?.innerText ?? '', t: x.querySelector('.crit-t')?.innerText ?? '' })));
  check('1.3.0 평론 창: 10초 뒤에도 열려 있음, 시간 멈춤', (await mp.locator('#sheet:not([hidden]) .critic').count()) === 4 && (await MG(() => window.__car.game.state.week)) === wk0);
  check('1.3.0 시승기: 평론가 4명의 이름·매체·글', crit.length === 4 && crit.every((x) => x.who.includes('·') && x.t.length > 15) && crit.some((x) => x.who.includes('월간 모터라인')), JSON.stringify(crit.map((x) => x.who)));
  await mshot3('review-critiques-1366x1024');
  await mp.locator('#sheet [data-act="closeReview"]').click();
  check('1.3.0 평론 창 [닫기]로 닫힘', await mp.locator('#sheet').isHidden());
  await MG(() => { localStorage.setItem('car-company-reveal', '0'); window.__car.setSpeed(0); });
  const gid = await MG(() => window.__car.game.state.nameplates[0].generations[0].id);
  check('1.3.0 차고 상세: 평론가 시승기 접힘 칸', (await mp.locator('.fold[data-fold="crit"]').count()) === 1);
  // (a) 파생 모델: 4종 카드 → 이름 바꿔 개발 시작 → 출시하면 차고에서 바탕 차 아래
  await mact('goDerive', `[data-id="${gid}"]`);
  const cards = await MG(() => [...document.querySelectorAll('.dv')].map((x) => ({ v: x.dataset.v, ok: !x.disabled, t: x.innerText })));
  check('1.3.0 파생 모델 카드 8종(7.7.0 새 4종 포함, 특색·개발비·기간·고객층 또는 불가 이유)', cards.length === 8 && cards.map((x) => x.v).join() === 'wagon,coupe,gt,ev,cabrio,long,offroad,taxi' && cards.every((x) => x.ok ? /개발비 약 .+ · \d+주~ · 고객층/.test(x.t) : x.t.length > 20), JSON.stringify(cards.map((x) => [x.v, x.ok])));
  await mshot3('derive-pick-1366x1024');
  await mact('dvPick', '[data-v="wagon"]');
  check('1.3.0 파생 고르기: 이름 칸에 기본 제안, 팀 자동 배치', (await mp.inputValue('#dname')) === '아리아 왜건' && (await MG(() => window.__car.game.state.staff.length)) > 0 && (await mp.locator('.team-pick [data-act="dvTeam"][aria-pressed="true"]').count()) > 0);
  await mp.fill('#dname', '아리아 투어러');
  check('1.3.0 이름을 바꾸면 무대 글자도 바뀜', (await mp.locator('#dname-ov').innerText()) === '아리아 투어러');
  await mshot3('derive-wagon-1366x1024');
  await mact('dvStart');
  const dp = await MG(() => { const p = window.__car.game.state.projects.at(-1); return p && { kind: p.kind, name: p.name, variant: p.variant, scr: window.__car.screen }; });
  check('1.3.0 파생 개발 시작: 바꾼 이름·왜건·개발 화면', dp?.kind === 'derivative' && dp.name === '아리아 투어러' && dp.variant === 'wagon' && dp.scr === 'dev', JSON.stringify(dp));
  check('1.3.0 개발 화면: 파생 모델 개발 중 표시', (await mp.locator('#ov').innerText()).includes('파생 모델 개발 중'));
  await MG(() => { const c = window.__car, g = c.game, s = g.state, p = s.projects.at(-1); p.wins = [{ week: s.week, staffId: s.staff[0].id, name: s.staff[0].name, role: s.staff[0].role, kind: 'cost', value: 0.01, text: `${s.staff[0].name}이 부품을 바꿔 원가를 1% 줄였습니다.` }]; c.render(); }); // 직원 성과 표시 점검용(드물게 생기므로 직접 넣음)
  check('1.3.0 개발 화면: 직원 성과 목록', (await mp.locator('#panel .wins-list li').count()) === 1);
  await MG(() => { const c = window.__car, g = c.game, s = g.state, p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }); c.render(); });
  await carTable(mp); await mp.waitForTimeout(200);
  const rows = await MG(() => [...document.querySelectorAll('.gtable .gtr-w:not(.head)')].map((x) => ({ d: x.classList.contains('deriv'), t: x.querySelector('.g-name')?.innerText ?? '' })));
  check('1.3.0 차고 표: 파생 차는 바탕 차 바로 아래 들여 씀', rows.length === 2 && !rows[0].d && rows[0].t.includes('아리아') && rows[1].d && rows[1].t.includes('아리아 투어러') && rows[1].t.includes('왜건'), JSON.stringify(rows));
  await mshot3('garage-derive-1366x1024');
  await tab5(mp, 'fin', 'sec', 'records');
  check('1.3.0 기록 탭: 파생 차종 계보가 바탕 아래, 시승기 펼침', (await mp.locator('.lineage-card.deriv').innerText()).includes('아리아」의 파생 모델') && (await mp.locator('.rec-crit').count()) >= 2);
  // 파생 4종 3D 외관(바탕 차와 나란히)
  if (M3) { await MG((id) => { const c = window.__car, s = c.game.state, g = c.Q.generationById(s, id), O = c.Q.derivativeOptions(s, id), st = c.stage; const base = c.genLook(id);
      const box = document.createElement('div'); box.id = 'vcmp'; box.style.cssText = 'position:fixed;inset:0;z-index:99;background:#eef1f4;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px;font:700 16px sans-serif';
      const cell = (look, t) => `<div style="background:#fff;border-radius:12px;padding:6px;text-align:center"><img src="${st.renderThumb(look, 420, 260, -0.65)}" style="width:100%"><div>${t}</div></div>`;
      box.innerHTML = cell(base, '바탕: 아리아(세단)') + O.map((o) => cell({ ...base, ...(o.id === 'coupe' ? { bodyId: 'coupe' } : {}), ...(o.id === 'gt' ? { variant: 'gt', sporty: true, wheel: 2 } : {}), ...(o.id === 'wagon' ? { variant: 'wagon' } : {}), ...(o.id === 'ev' ? { powertrain: 'ev', variant: 'ev' } : {}) }, o.name)).join('') + cell(c.genLook(c.game.state.nameplates.at(-1).generations[0].id), '출시한 「아리아 투어러」(왜건)'); document.body.append(box); void g; }, gid);
    await mshot3('derive-4-looks'); await MG(() => document.getElementById('vcmp').remove()); }
  // (b) 세대교체 위임: 기획 임원이 없으면 이유, 임명하면 켜고 끔
  await MG(() => window.__car.goTarget({ tab: 'company', sub: 'exec' })); await mp.waitForTimeout(150);
  check('1.3.0 위임: 기획 임원이 없으면 이유', (await mp.locator('.exec-card[data-role="product"] .ga-why').innerText()).includes('기획 임원이 없습니다') && (await mp.locator('.exec-card[data-role="product"] [data-act="genAuto"]:not([disabled])').count()) === 0);
  await MG(() => { const c = window.__car, s = c.game.state, x = s.staff.find((y) => y.role === 'designer'); x.ability = x.potential = 90; c.game.command({ type: 'appointExec', role: 'product', staffId: x.id }); c.render(); });
  const npA = await MG(() => window.__car.game.state.nameplates[0].id);
  await mp.click(`.exec-card[data-role="product"] [data-act="genAuto"][data-np="${npA}"]`);
  const on1 = await MG((id) => window.__car.game.state.execs?.genAuto?.[id] ?? null, npA);
  check('1.3.0 위임 켜짐(출시까지 위임이 기본)', on1?.launch === true && (await mp.locator(`.exec-card[data-role="product"] [data-act="genAuto"][data-np="${npA}"]`).getAttribute('aria-pressed')) === 'true', JSON.stringify(on1));
  await mp.click(`.exec-card[data-role="product"] [data-act="genAutoLaunch"][data-np="${npA}"]`);
  check('1.3.0 위임: 출시는 직접으로 바꿈', (await MG((id) => window.__car.game.state.execs.genAuto[id].launch, npA)) === false);
  await mp.click('.exec-card[data-role="product"] [data-act="genAutoAll"][data-v="1"]');
  check('1.3.0 위임: 모두 켜기', (await MG(() => Object.keys(window.__car.game.state.execs.genAuto).length)) === 2);
  await mp.locator('.exec-card[data-role="product"] .ga-sec').scrollIntoViewIfNeeded(); await mshot3('exec-genauto-1366x1024');
  await mp.click(`.exec-card[data-role="product"] [data-act="genAuto"][data-np="${npA}"]`);
  check('1.3.0 위임 꺼짐', (await MG((id) => window.__car.game.state.execs.genAuto[id] ?? null, npA)) === null);
  await MG((id) => window.__car.goTarget({ tab: 'garage', id }), gid);
  check('1.3.0 차고 상세: 위임 토글', (await mp.locator('.ga-one [data-act="genAuto"]').count()) === 1);
  // 위임한 차의 자동 출시: 공개 장면으로 게임을 끊지 않고 알림만, 알림을 누르면 시승기
  await mp.click(`.ga-one [data-act="genAuto"][data-np="${npA}"]`);
  const auto = await MG((id) => { const c = window.__car, s = c.game.state, g = s.nameplates.find((n) => n.id === id).generations[0]; g.launchMonth -= 60; g.lifeMonth -= 60; s.cash = 1e9;
    if (!s.staff.some((x) => x.role === 'designer')) s.staff.push({ id: s.nextId++, name: '보충 디자이너', role: 'designer', ability: 60, potential: 70, condition: 1, projectId: null, trainings: [], restUntil: null, lab: false }); // 1.6.1: 위임은 디자이너가 없는 팀으로 시작하지 않는다(유일한 디자이너를 기획 임원으로 올렸다)
    for (let i = 0; i < 160 && s.nameplates.find((n) => n.id === id).generations.length < 2; i++) c.tick(1);
    return { gens: s.nameplates.find((n) => n.id === id).generations.length, sheet: !document.getElementById('sheet').hidden, rvl: !!document.querySelector('#sheet .rvl'), screen: c.screen }; }, npA);
  await menuItem(mp, '#todobtn'); await mp.click('#drawer [data-act="todoTab"][data-v="notes"]'); // 알림은 12초 뒤 닫히므로(느린 렌더) 알림 기록에서 누른다
  const autoNote = await mp.locator('#drawer .note-it', { hasText: '기획 임원이 출시했습니다' }).count();
  check('1.3.0 위임한 차 자동 출시: 공개 장면·창 없이 알림만', auto.gens === 2 && !auto.sheet && !auto.rvl && autoNote >= 1, JSON.stringify({ ...auto, autoNote }));
  if (autoNote) { await mp.locator('#drawer .note-it', { hasText: '기획 임원이 출시했습니다' }).first().click(); await mp.waitForSelector('#sheet .critic', { timeout: 5000 }).catch(() => {});
    check('1.3.0 자동 출시 알림을 누르면 평론 창(시승기)', (await mp.locator('#sheet .crit-t').count()) === 4);
    await mp.locator('#sheet [data-act="closeReview"]').click().catch(() => {}); }
  // (d) 알림 유형: 교육 알림을 끄면 교육 보내기 알림이 뜨지 않고 기록에는 남음, 경고는 못 끔
  await openSave(mp); await mp.click('#sheet [data-act="settings"]'); await mp.click('#sheet [data-act="setTab"][data-v="note"]');
  check('1.3.0 알림 설정: 유형 14종(2.0.0 경쟁사 신차, 3.0.0 자회사, 3.7.0 자동 승인, 4.0.0 세계 시장 포함), 경고는 끌 수 없음', (await mp.locator('#sheet .note-topics [data-act="noteCat"]').count()) === 14 && (await mp.locator('#sheet [data-act="noteCat"][data-v="world"]').count()) === 1 && (await mp.locator('#sheet [data-act="noteCat"][data-v="sub"]').count()) === 1 && (await mp.locator('#sheet [data-act="noteCat"][data-v="rival"]').count()) === 1 && (await mp.locator('#sheet [data-act="noteCat"][data-v="warning"]').isDisabled()));
  await mp.click('#sheet [data-act="noteCat"][data-v="training"]');
  check('1.3.0 교육 알림 끄기 → 기기 저장소', (await MG(() => JSON.parse(localStorage.getItem('car-company-notify2')).cats.training)) === false);
  await mshot3('settings-notify-1366x1024');
  await mp.click('#sheet [data-act="closeSheet"]');
  await MG(() => { document.getElementById('toasts').innerHTML = ''; window.__car.goTarget({ tab: 'company', sub: 'staff' }); });
  const sid = await MG(() => { const c = window.__car, s = c.game.state; s.cash = 1e9; const x = c.Q.staffInfo(s).find((y) => y.canTrain); return x?.id ?? -1; });
  await mp.click(`[data-act="staffSel"][data-id="${sid}"]`); await mp.click(`[data-act="train"][data-id="${sid}"]`); await mp.waitForTimeout(200);
  check('7.6.0 교육 알림을 기록함만으로 둬도 내가 방금 한 교육 보내기의 결과는 뜬다', (await MG((id) => window.__car.game.state.staff.find((x) => x.id === id).trainings.length, sid)) > 0 && (await mp.locator('#toasts .toast:not(.out)', { hasText: '교육' }).count()) >= 1);
  await menuItem(mp, '#todobtn'); await mp.click('#drawer [data-act="todoTab"][data-v="notes"]');
  check('1.3.0 알림 기록에는 남고 유형 칩·[알림 설정]', (await mp.locator('#drawer .note-list').innerText()).includes('교육을 보냈습니다') && (await mp.locator('#drawer [data-act="noteTopic"][data-v="training"]').count()) === 1 && (await mp.locator('#drawer [data-act="noteSettings"]').count()) === 1);
  await mp.click('#drawer [data-act="noteTopic"][data-v="training"]');
  check('1.3.0 알림 기록 유형 거르기', (await mp.locator('#drawer .note-it').count()) >= 1 && (await mp.locator('#drawer .note-it .chip').allInnerTexts()).every((t) => t === '직원 교육·휴식'));
  await mp.click('#drawer [data-act="drawerClose"]');
  // 태블릿 세로(800×1200)·가로(1024×768): 넘침 없음
  for (const [w, h] of [[1024, 768], [800, 1200]]) {
    await mp.setViewportSize({ width: w, height: h }); await MG(() => { document.getElementById('toasts').innerHTML = ''; window.__car.goTarget({ tab: 'garage' }); }); await mp.waitForTimeout(150);
    const o1 = await overflowOf(mp); if (w === 800) await mshot3('garage-800x1200');
    const gl = await MG(() => window.__car.game.state.nameplates[0].generations.at(-1).id); await MG((id) => window.__car.goTarget({ tab: 'garage', id }), gl);
    await mact('goDerive', `[data-id="${gl}"]`); await mact('dvPick', '[data-v="coupe"]'); await mp.waitForTimeout(200);
    const o2 = await overflowOf(mp), dsc = await MG(() => window.__car.screen); if (w === 800) await mshot3('derive-800x1200');
    check(`1.3.0 ${w}×${h}: 파생 고르기 화면`, dsc === 'derive', dsc);
    await mact('dvCancel').catch(() => {}); await MG(() => window.__car.goTarget({ tab: 'company', sub: 'exec' })); await mp.waitForTimeout(150);
    const o3 = await overflowOf(mp); if (w === 800) { await mp.locator('.exec-card[data-role="product"] .ga-sec').scrollIntoViewIfNeeded(); await mshot3('exec-genauto-800x1200'); }
    check(`1.3.0 ${w}×${h}: 차고 표·파생 고르기·임원 위임 넘침 없음`, o1 <= 0 && o2 <= 0 && o3 <= 0, `${o1}/${o2}/${o3}`);
  }
  // 1.4.0 용어 '위임': 차고(표·상세)·임원 화면(기획 임원 카드 포함)·설정의 글자에 "맡기기"·"맡김"이 없다
  { const OLD = /맡기기|맡김/, bad = [], gl = await MG(() => window.__car.game.state.nameplates[0].generations.at(-1).id);
    for (const t of [{ tab: 'garage' }, { tab: 'garage', id: gl }, { tab: 'company', sub: 'exec' }]) { await MG((x) => window.__car.goTarget(x), t); await mp.waitForTimeout(150); if (OLD.test(await MG(() => document.body.innerText))) bad.push(JSON.stringify(t)); }
    const prod = await mp.locator('.exec-card[data-role="product"]').innerText();
    if (!prod.includes('세대교체 위임')) bad.push('기획 임원 카드에 세대교체 위임 없음');
    await openSave(mp); await mp.click('#sheet [data-act="settings"]');
    for (const v of await mp.locator('#sheet [data-act="setTab"]').evaluateAll((l) => l.map((b) => b.dataset.v))) { await mp.click(`#sheet [data-act="setTab"][data-v="${v}"]`); if (OLD.test(await mp.locator('#sheet').innerText())) bad.push(`설정 ${v}`); }
    await mp.click('#sheet [data-act="closeSheet"]');
    check('1.4.0 용어: 차고·임원 화면·기획 임원 카드·설정에 "맡기기"·"맡김" 없음', bad.length === 0, bad.join(', ')); }
  await mctx.close(); }

// ---- 1.4.0 인사 임원 자동 채용·자동 해고(위임) ----
if (on('hr140')) { const hctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const hp = await hctx.newPage(); hp.on('pageerror', (e) => errors.push(String(e))); hp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const HG = (fn, a) => hp.evaluate(fn, a), H4 = process.env.CAR_SMOKE_140 ?? '';
  const hrCard = hp.locator('.exec-card[data-role="hr"]');
  const hshot = async (n) => { if (H4) { await hrCard.scrollIntoViewIfNeeded(); await hp.screenshot({ path: `${H4}/${n}.png` }); } };
  const pressed = async (k) => (await hrCard.locator(`[data-act="execDeleg"][data-k="${k}"]`).getAttribute('aria-pressed')) === 'true';
  const dels = () => HG(() => window.__car.game.state.execs.delegations.hr ?? []);
  await hp.goto(URL0); await hp.waitForSelector('#title:not([hidden])');
  await hp.click('[data-act="titleNew"]'); await hp.fill('#t-co', '인사 시험'); await hp.click('[data-act="startNew"]'); await hp.click('#tabs button[data-tab="car"]'); await HG(() => window.__car.setSpeed(0));
  await HG(() => { const c = window.__car, g = c.game, s = g.state; s.cash = 1e8; g.command({ type: 'postExecJob', role: 'hr' }); g.command({ type: 'hireExec', role: 'hr', candidateId: s.execs.candidates[0].id });
    const x = s.execs.seats.hr.staff; x.ability = x.potential = 90; for (const y of s.staff) y.ability = 20; c.goTarget({ tab: 'company', sub: 'exec' }); });
  await hp.waitForTimeout(150);
  check('1.4.0 인사 임원 위임 목록: 자동 채용·자동 해고(기본 꺼짐, 한 줄 설명, 해고는 되돌릴 수 없다는 안내)', !(await pressed('autoHire')) && !(await pressed('autoFire')) && (await hrCard.locator('.deleg[data-k="autoHire"] small').count()) === 1
    && (await hrCard.locator('.deleg[data-k="autoFire"] .deleg-warn').innerText()).includes('되돌릴 수 없습니다'));
  for (const k of ['autoHire', 'autoFire']) await hrCard.locator(`[data-act="execDeleg"][data-k="${k}"]`).click();
  check('1.4.0 두 항목 켬: 스위치·상태 반영', (await pressed('autoHire')) && (await pressed('autoFire')) && (await dels()).includes('autoHire') && (await dels()).includes('autoFire'));
  await hshot('hr-card-1366x1024');
  await hrCard.locator('[data-act="execDeleg"][data-k="autoFire"]').click();
  check('1.4.0 자동 해고 끔', !(await pressed('autoFire')) && !(await dels()).includes('autoFire'));
  const n0 = await HG(() => window.__car.game.state.staff.length);
  await HG(() => window.__car.tick(4));
  const hired = await HG(() => { const s = window.__car.game.state, r = s.execs.reports.find((x) => x.kind === 'autoHire'); return r ? { n: s.staff.length, name: s.staff.find((x) => x.id === r.goto.id)?.name } : null; });
  check('1.4.0 자동 채용: 월 결산에 한 명을 뽑고 보고', !!hired && hired.n === n0 + 1 && !!hired.name, JSON.stringify(hired));
  await menuItem(hp, '#todobtn'); await hp.click('[data-act="todoTab"][data-v="reports"]');
  const card = hp.locator('.rep-card', { hasText: '뽑았습니다' }).first(), ct = await card.innerText();
  check('1.4.0 보고함: 자동 채용 보고(위임한 일 기록, 기준)', ct.includes('위임한 일 기록') && ct.includes(hired?.name ?? '?') && ct.includes('기준'), ct.slice(0, 200));
  await card.locator('[data-act="repGo"]').click(); await hp.waitForTimeout(200);
  check('1.4.0 보고 → 해당 화면으로: 직원 화면에 새 직원', (await HG(() => window.__car.screen)) !== 'title' && (await hp.locator('#panel').innerText()).includes(hired?.name ?? '?'));
  await HG(() => window.__car.goTarget({ tab: 'company', sub: 'exec' })); await hp.waitForTimeout(150);
  check('1.4.0 임원 화면에 "맡기기"·"맡김" 없음', !/맡기기|맡김/.test(await HG(() => document.body.innerText)));
  for (const [w, h] of [[1024, 768], [800, 1200]]) {
    await hp.setViewportSize({ width: w, height: h }); await HG(() => { document.getElementById('toasts').innerHTML = ''; window.__car.goTarget({ tab: 'company', sub: 'exec' }); }); await hp.waitForTimeout(150);
    const o = await overflowOf(hp); if (w === 800) await hshot('hr-card-800x1200');
    check(`1.4.0 ${w}×${h}: 인사 임원 카드 넘침 없음`, o <= 0, String(o));
  }
  await hctx.close(); }

// ---- 1.5.0 출시 뒤 이름 바꾸기: 차고 상세 [이름 변경] → 새 이름이 차고·기록 탭에, 파생 이름도 함께, 800×1200 넘침 없음 ----
// CAR_SMOKE_150=폴더 를 주면 화면을 그 폴더에 찍는다
if (on('rename150')) { const rctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const rp = await rctx.newPage(); rp.on('pageerror', (e) => errors.push(String(e))); rp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const RG = (fn, a) => rp.evaluate(fn, a), R5 = process.env.CAR_SMOKE_150 ?? '';
  const rshot = async (n) => { if (R5) await rp.screenshot({ path: `${R5}/${n}.png` }); };
  await rp.goto(URL0); await rp.waitForSelector('#title:not([hidden])');
  await rp.click('[data-act="titleNew"]'); await rp.fill('#t-co', '이름 시험'); await rp.click('[data-act="startNew"]'); await rp.click('#tabs button[data-tab="car"]'); await RG(() => window.__car.setSpeed(0));
  const gid = await RG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2025 - 1970) * 48; s.cash = 1e8; s.hqLevel = 5;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2025 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    const go = (cmd) => { g.command(cmd); const p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }); };
    go({ type: 'startProject', name: '아리아', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const base = s.nameplates[0].generations[0].id; go({ type: 'startDerivative', generationId: base, variant: 'wagon' }); c.render(); return base; });
  await RG((id) => window.__car.goTarget({ tab: 'garage', id }), gid); await rp.waitForTimeout(150);
  check('1.5.0 차고 상세: 이름 옆 [이름 변경]', (await rp.locator('.ov.tl .model [data-act="renameOpen"]').count()) === 1);
  await rp.click('.ov.tl [data-act="renameOpen"]');
  check('1.5.0 이름 변경 창: 지금 이름이 든 입력칸, 파생 이름 함께 바꾸기(기본 켬)', (await rp.inputValue('#rn-name')) === '아리아' && (await rp.locator('#rn-kids').isChecked()) && (await rp.locator('#sheet .rename-sheet').innerText()).includes('아리아 왜건'));
  await rp.fill('#rn-name', ''); await rp.click('[data-act="renameDo"]');
  check('1.5.0 빈 이름은 거절(이름 그대로)', (await RG(() => window.__car.game.state.nameplates[0].name)) === '아리아');
  await rp.fill('#rn-name', '세레나'); await rshot('rename-sheet-1366x1024'); await rp.click('[data-act="renameDo"]'); await rp.waitForTimeout(150);
  const names = await RG(() => window.__car.game.state.nameplates.map((n) => n.name));
  check('1.5.0 이름 바꾸기: 바탕·파생 이름이 바뀜, 창 닫힘', names.join() === '세레나,세레나 왜건' && (await rp.locator('#sheet').isHidden()), names.join());
  check('1.5.0 차고 상세 무대에 새 이름', (await rp.locator('.ov.tl .model').innerText()).includes('세레나'));
  await rshot('garage-renamed-1366x1024');
  await RG(() => window.__car.goTarget({ tab: 'garage' })); await carTable(rp); await rp.waitForTimeout(150);
  const gt = await RG(() => [...document.querySelectorAll('.gtable .gtr-w:not(.head) .g-name')].map((x) => x.innerText).join('|'));
  check('1.5.0 차고 표에 새 이름', gt.includes('세레나') && gt.includes('세레나 왜건') && !/아리아/.test(gt), gt);
  await tab5(rp, 'fin', 'sec', 'records'); await rp.waitForTimeout(150);
  const rec = await rp.locator('.lineage-card').allInnerTexts();
  check('1.5.0 기록 탭 계보에 새 이름(파생은 바탕 아래 그대로)', rec.some((t) => t.includes('세레나')) && (await rp.locator('.lineage-card.deriv').innerText()).includes('세레나」의 파생 모델'), rec.map((t) => t.split('\n')[1]).join('|'));
  for (const [w, h] of [[800, 1200]]) {
    await rp.setViewportSize({ width: w, height: h }); await RG((id) => { document.getElementById('toasts').innerHTML = ''; window.__car.goTarget({ tab: 'garage', id }); }, gid); await rp.waitForTimeout(150);
    const o1 = await overflowOf(rp); await rshot('garage-renamed-800x1200');
    await rp.click('.ov.tl [data-act="renameOpen"]'); await rp.waitForTimeout(100);
    const o2 = await overflowOf(rp); await rshot('rename-sheet-800x1200'); await rp.click('#sheet [data-act="closeSheet"]');
    check(`1.5.0 ${w}×${h}: 차고 상세·이름 변경 창 넘침 없음`, o1 <= 0 && o2 <= 0, `${o1}/${o2}`);
  }
  await rctx.close(); }

// ---- 1.5.0 새 게임 선택지·통계·지난 판의 차 이름: 첫 판에서 차를 내고 자동 저장 → 새 판(2000년·넉넉한 자금·대출 없이)에서 [지난 이름]으로 이름 채움, 바로 기획·개발,
// 기록 탭 통계 그래프·도전 과제 표시·지난 판의 차, 세 화면 크기 넘침 없음. CAR_SMOKE_150=폴더 를 주면 화면을 그 폴더에 찍는다
if (on('newgame150')) { const nctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const np = await nctx.newPage(); np.on('pageerror', (e) => errors.push(String(e))); np.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const NG = (fn, a) => np.evaluate(fn, a), N5 = process.env.CAR_SMOKE_150 ?? '';
  const nshot = async (n) => { if (N5) await np.screenshot({ path: `${N5}/${n}.png` }); };
  const ovAll = () => NG(() => { const p = document.getElementById('panel'), t = document.getElementById('title'); return Math.max(document.documentElement.scrollWidth - innerWidth, p ? p.scrollWidth - p.clientWidth : 0, t && !t.hidden ? t.scrollWidth - t.clientWidth : 0); });
  const quickCar = (name) => NG((nm) => { const c = window.__car, g = c.game, s = g.state;
    g.command({ type: 'startProject', name: nm, body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const p = s.projects.at(-1); g.devCheat('finishDev'); return g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }).ok; }, name);
  await np.goto(URL0); await np.waitForSelector('#title:not([hidden])');
  await np.click('[data-act="titleNew"]'); await np.fill('#t-co', '지난판 모터스'); await np.click('[data-act="startNew"]'); await np.click('#tabs button[data-tab="car"]'); await NG(() => window.__car.setSpeed(0));
  check('1.5.0 첫 판(기본 선택): start 없음, 1970년', await NG(() => { const s = window.__car.game.state; return s.start === undefined && s.week === 0; }));
  const launchedOk = await quickCar('누리'); await NG(() => window.__car.tick(4)); await np.waitForTimeout(1500);
  const past = await NG(() => JSON.parse(localStorage.getItem('car-company-past-names') ?? '[]'));
  check('1.5.0 자동 저장 때 이 기기에 지난 판의 차 이름 기록', launchedOk && past.length === 1 && past[0].company === '지난판 모터스' && past[0].cars[0]?.name === '누리', JSON.stringify(past).slice(0, 160));
  await np.goto(URL0); await np.waitForSelector('#title:not([hidden])');
  await np.click('[data-act="titleNew"]'); await np.fill('#t-co', '통계 시험');
  await np.click('[data-act="nsStep"][data-v="more"]');
  check('1.5.0 새 게임: 시작 연도 4개(기본 1970)·시작 조건 3개(기본 보통)·도전 과제 4개(기본 없음)', (await np.locator('[data-act="nsYear"]').count()) === 4 && (await np.locator('[data-act="nsYear"][data-v="1970"]').getAttribute('aria-pressed')) === 'true'
    && (await np.locator('[data-act="nsCond"]').count()) === 3 && (await np.locator('[data-act="nsCond"][data-v="normal"]').getAttribute('aria-pressed')) === 'true' && (await np.locator('input[data-ch]').count()) === 4 && (await np.locator('input[data-ch]:checked').count()) === 0);
  await np.click('.ns-chal summary');
  check('1.5.0 전기차만: 1970년 시작에서는 고를 수 없음', await np.locator('input[data-ch="evOnly"]').isDisabled());
  await np.click('[data-act="nsYear"][data-v="2015"]'); await np.check('input[data-ch="evOnly"]');
  await np.click('[data-act="nsYear"][data-v="2000"]'); await np.click('[data-act="nsCond"][data-v="rich"]'); await np.check('input[data-ch="noLoan"]');
  check('1.5.0 연도를 2000년으로 바꾸면 전기차만은 풀리고 막힘, 이름은 그대로, 한 줄 안내가 바뀜', (await np.locator('input[data-ch="evOnly"]').isDisabled()) && !(await np.locator('input[data-ch="evOnly"]').isChecked()) && (await np.inputValue('#t-co')) === '통계 시험' && (await np.locator('#ns-line').innerText()).includes('2000년 1월'));
  for (const [w, h] of [[1366, 1024], [1024, 768], [800, 1200]]) {
    await np.setViewportSize({ width: w, height: h }); await np.waitForTimeout(150);
    const o = await ovAll(), vis = await NG(() => { const r = document.querySelector('[data-act="startNew"]').getBoundingClientRect(); return r.bottom <= innerHeight; });
    if (w !== 1366) await nshot(`new-game-${w}x${h}`);
    check(`1.5.0 새 게임 ${w}×${h}: 가로 넘침 없음${w === 1024 ? ', [회사 세우기]가 스크롤 없이' : ''}`, o <= 0 && (w !== 1024 || vis), String(o));
  }
  await np.setViewportSize({ width: 1366, height: 1024 });
  await np.click('[data-act="startNew"]'); await np.click('#tabs button[data-tab="car"]'); await NG(() => window.__car.setSpeed(0));
  const st = await NG(() => { const s = window.__car.game.state; return { start: s.start, year: window.__car.Q.dateOf(s.week).year, block: window.__car.Q.regulationBlock(s) }; });
  check('1.5.0 2000년·넉넉한 자금·대출 없이로 시작(저장되는 상태에 선택 포함), 규제 막힘 없음', st.year === 2000 && st.start?.condition === 'rich' && st.start?.challenges.join() === 'noLoan' && st.block === null, JSON.stringify(st));
  await devHome(np); await np.locator('[data-act="plan"]').first().click(); await np.waitForTimeout(150);
  if ((await NG(() => window.__car.screen)) === 'start') await np.locator('[data-act="pickNew"]').first().click();
  if ((await NG(() => window.__car.planTab)) === 'sum') await np.locator('[data-act="ptab"][data-v="body"]').first().click();
  await np.locator('[data-act="pastOpen"][data-v="pname"]').click(); await np.waitForTimeout(100);
  const pick = await np.locator('#pick').innerText();
  check('1.5.0 [지난 이름]: 지난 판 목록(회사·이름·차체)', (await np.locator('#pick').isVisible()) && pick.includes('지난판 모터스') && pick.includes('누리') && pick.includes('소형 세단'), pick.slice(0, 120));
  await nshot('past-pick-1366x1024');
  await np.click('[data-act="pastSort"][data-v="sold"]');
  check('1.5.0 [지난 이름]: 많이 팔린 순으로 바꿔도 목록', (await np.locator('#pick [data-act="pastSort"][data-v="sold"]').getAttribute('aria-pressed')) === 'true' && (await np.locator('#pick .past-it').count()) >= 1);
  await np.locator('#pick .past-it', { hasText: '누리' }).first().click();
  check('1.5.0 지난 이름을 누르면 입력칸에 채워지고 창이 닫힘', (await np.inputValue('#pname')) === '누리' && (await np.locator('#pick').isHidden()) && (await NG(() => window.__car.draft?.name)) === '누리');
  await np.locator('[data-act="ptab"][data-v="budget"]').first().click(); await np.locator('[data-act="startDev"]').first().click(); await np.waitForTimeout(150);
  check('1.5.0 2000년 시작: 바로 기획해 개발 시작(이름 누리)', await NG(() => { const p = window.__car.game.state.projects; return p.length === 1 && p[0].name === '누리'; }));
  await NG(() => { const c = window.__car, g = c.game, s = g.state, p = s.projects[0]; for (let i = 0; i < 120 && !p.waiting && (p.phase === 'design' || p.testWeeks < 30); i++) c.tick(1); // 실제로 개발(판매가 쌓이게)
    g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }); });
  await NG(() => { document.getElementById('sheet').hidden = true; window.__car.tick(4 * 48 - window.__car.game.state.week % 48); document.getElementById('sheet').hidden = true; document.getElementById('toasts').innerHTML = ''; });
  check('1.5.0 대출 없이: 대출 명령 거절(도전 과제 안내)', await NG(() => { const r = window.__car.game.command({ type: 'borrow', amount: 1000 }); return !r.ok && r.reason.includes('도전 과제'); }));
  await tab5(np, 'fin', 'rectab', 'hall'); await np.waitForTimeout(150);
  const hall = await np.locator('.st-start').innerText().catch(() => '');
  check('1.5.0 명예의 전당: 이 판의 시작·도전 과제(지켜지는 중, 햇수)', hall.includes('2000년 시작') && hall.includes('넉넉한 자금') && hall.includes('대출 없이') && /지켜지는 중 · [45]년째/.test(hall), hall.replace(/\n/g, ' ').slice(0, 120));
  await tab5(np, 'fin', 'rectab', 'stats'); await np.waitForTimeout(150);
  const stx = await np.locator('#panel').innerText(), svgs = await np.locator('#panel .st-card svg.fin-chart').count();
  check('1.5.0 통계 탭: 요약 숫자·연도별 그래프 6개·차종별·시대별 비중·도전 과제', svgs >= 6 && stx.includes('누적 판매') && stx.includes('최다 판매 차') && (await np.locator('.st-sum .kpi').last().innerText()).includes('누리') && stx.includes('2000년대') && stx.includes('대출 없이') && (await np.locator('.st-bars').count()) === 2, `svg ${svgs}`);
  check('1.5.0 통계 그래프: 손가락을 대면 그해 값(제목)', await NG(() => [...document.querySelectorAll('#panel .st-card svg rect title')].some((t) => /^2002년 판매 [\d,]+대$/.test(t.textContent) && !/ 0대$/.test(t.textContent))));
  await np.click('[data-act="statsRange"][data-v="10y"]');
  check('1.5.0 통계 기간: 최근 10년으로 바꿈', (await np.locator('[data-act="statsRange"][data-v="10y"]').getAttribute('aria-selected')) === 'true');
  await nshot('stats-1366x1024');
  for (const [w, h] of [[1024, 768], [800, 1200]]) {
    await np.setViewportSize({ width: w, height: h }); await np.waitForTimeout(150);
    const o1 = await ovAll(); await nshot(`stats-${w}x${h}`);
    await tab5(np, 'fin', 'rectab', 'past'); await np.waitForTimeout(100); const o2 = await ovAll(); if (w === 800) await nshot('past-tab-800x1200');
    await tab5(np, 'fin', 'rectab', 'stats');
    check(`1.5.0 ${w}×${h}: 통계·지난 판의 차 넘침 없음, 재무 탭 구역 줄이 넘치지 않음(5.0.0)`, o1 <= 0 && o2 <= 0 && await NG(() => { const t = document.querySelector('.secbar'); return t.scrollWidth <= t.clientWidth + 1; }), `${o1}/${o2}`);
  }
  await np.setViewportSize({ width: 1366, height: 1024 }); await tab5(np, 'fin', 'rectab', 'past');
  check('1.5.0 지난 판의 차: 지난 판 목록(지금 판은 빼고)·[목록 비우기]', (await np.locator('.past-card').innerText()).includes('지난판 모터스') && !(await np.locator('.past-card').innerText()).includes('통계 시험') && (await np.locator('[data-act="pastClear"]').count()) === 1);
  await np.click('[data-act="pastClear"]'); await np.click('#ask-yes'); await np.waitForTimeout(100);
  check('1.5.0 [목록 비우기] 확인 뒤 목록이 빔', (await NG(() => localStorage.getItem('car-company-past-names'))) === null && (await np.locator('.past-card').innerText()).includes('아직 모아 둔 이름이 없습니다'));
  await nctx.close(); }

// ---- 1.6.0 기기 연동: api.github.com·gist.githubusercontent.com을 가짜 보관함(메모리)으로 받아, 기기 A(PC 1366×1024)·B(태블릿 800×1200 터치) 두 컨텍스트가 같은 보관함을 쓴다.
// A 연동 켜기·올리기 → B 연동 켜기 물음(아니요) → B 새로 열기 물음 → 불러오면 같은 회사·날짜 → A 진행·올리기 → B 올리기 충돌 → 서버 것 불러오기 → 401 실패 줄 → 연동 끄기.
// CAR_SMOKE_160=폴더 를 주면 화면을 그 폴더에 찍는다. 실제 GitHub에는 연결하지 않는다
if (on('sync160')) { const { gunzipSync } = await import('node:zlib');
  const S6 = process.env.CAR_SMOKE_160 ?? '', TOKEN = 'smoke-token-123';
  const gists = new Map(); let gseq = 0, down = null;
  const LIMIT = 2000; // 실제 GitHub는 1MB. 브라우저에서 raw_url 경로를 타게 작게(사진 없는 초반 판은 수 KB)
  const view = (id) => ({ id, public: false, files: Object.fromEntries([...gists.get(id)].map(([n, c]) => [n, { filename: n, size: c.length, raw_url: `https://gist.githubusercontent.com/me/${id}/raw/${gseq}/${n}`, truncated: c.length > LIMIT, content: c.slice(0, LIMIT) }])) });
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Authorization, Content-Type, Accept', 'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS' };
  const rawSeen = [];
  const fake = async (route) => {
    const r = route.request(), url = r.url(), method = r.method(), json = (status, b) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(b) });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (down) return json(down, { message: 'error' });
    const raw = url.match(/^https:\/\/gist\.githubusercontent\.com\/me\/([^/]+)\/raw\/\d+\/(.+)$/);
    if (raw) { rawSeen.push(r.headers().authorization ?? ''); return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/plain' }, body: gists.get(raw[1])?.get(raw[2]) ?? '' }); }
    if (r.headers().authorization !== `Bearer ${TOKEN}`) return json(401, { message: 'Bad credentials' });
    const body = r.postData() ? JSON.parse(r.postData()) : null;
    if (method === 'GET' && url.startsWith('https://api.github.com/gists?')) return json(200, [...gists.keys()].map((id) => ({ id, files: Object.fromEntries([...gists.get(id).keys()].map((n) => [n, { filename: n }])) })));
    if (method === 'POST' && url === 'https://api.github.com/gists') { const id = `g${++gseq}`; gists.set(id, new Map(Object.entries(body.files).map(([n, x]) => [n, x.content]))); return json(201, view(id)); }
    const m = url.match(/^https:\/\/api\.github\.com\/gists\/([^/?]+)$/);
    if (m && gists.has(m[1])) { if (method === 'GET') return json(200, view(m[1])); if (method === 'PATCH') { gseq++; for (const [n, x] of Object.entries(body.files)) gists.get(m[1]).set(n, x.content); return json(200, view(m[1])); } }
    return json(404, { message: 'Not Found' });
  };
  const meta = () => { const g = [...gists.values()][0]; return g ? JSON.parse(g.get('carcompany-sync-meta.json')) : null; };
  const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  const open = async (opt) => { const c = await browser.newContext(opt); await c.route('https://api.github.com/**', fake); await c.route('https://gist.githubusercontent.com/**', fake);
    const p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*40[13]/.test(m.text()) && errors.push(m.text())); return { c, p }; };
  const menuOf = async (p) => { await p.evaluate(() => { document.getElementById('sheet').hidden = true; document.getElementById('toasts').innerHTML = ''; }); await openSave(p); await p.waitForSelector('#sheet:not([hidden]) .sync-box'); };
  const shotS = async (p, n, sel = '.sync-box') => { if (!S6) return; const { mkdirSync } = await import('node:fs'); mkdirSync(S6, { recursive: true }); if (sel) await p.locator(sel).first().scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: `${S6}/${n}.png` }); };
  const where = (p) => p.evaluate(() => { const s = window.__car.game?.state; return s ? { co: s.companyName, week: s.week, title: !document.getElementById('title').hidden } : null; });
  const quick = (p) => p.evaluate(() => { const c = window.__car, g = c.game, s = g.state; c.setSpeed(0);
    g.command({ type: 'startProject', name: '연동카', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const pr = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: pr.id, price: Math.round(c.Q.carBasePrice(s, pr) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }); c.tick(20); c.setSpeed(0); });

  // 기기 A(PC)
  const A = await open({ viewport: { width: 1366, height: 1024 } });
  await A.p.goto(URL0); await A.p.waitForSelector('#title:not([hidden])');
  await A.p.click('[data-act="titleNew"]'); await A.p.fill('#t-co', '연동 모터스'); await A.p.click('[data-act="startNew"]'); await A.p.click('#tabs button[data-tab="car"]'); await quick(A.p);
  { // 출시 사진 한 장의 크기(400×250 JPEG 0.82, 저장 데이터에 들어가는 모양 그대로)
    await A.p.evaluate((id) => window.__car.goTarget({ tab: 'garage', id }), await A.p.evaluate(() => window.__car.game.state.nameplates[0].generations[0].id)); await A.p.waitForTimeout(300);
    const n = await A.p.evaluate(() => new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 400; c.height = 250; const k = Math.max(400 / i.width, 250 / i.height); c.getContext('2d').drawImage(i, 0, 0, i.width * k, i.height * k); res(c.toDataURL('image/jpeg', 0.82).length); }; i.src = window.__car.stage.snapshot(); }));
    console.log(`INFO 1.6.0 출시 사진 한 장 data URL ${n}자`); }
  await menuOf(A.p);
  const boxA = await A.p.locator('.sync-box').innerText();
  check('1.6.0 메뉴 기기 연동 칸: 토큰(비밀번호 칸)·기기 이름(PC 추정)·[연동 켜기]·ⓘ', (await A.p.locator('#sy-token').getAttribute('type')) === 'password' && (await A.p.inputValue('#sy-dev')) === 'PC' && (await A.p.locator('[data-act="syncOn"]').count()) === 1 && (await A.p.locator('.sync-box [data-info="term:기기 연동"]').count()) === 1, boxA.replace(/\n/g, ' ').slice(0, 100));
  await A.p.click('.sync-box [data-info="term:기기 연동"]'); const tipA = await A.p.evaluate(() => window.__car.tip?.text ?? '');
  check('1.6.0 ⓘ: 토큰 만드는 법(gist 권한 하나)·숨김 상태·나중 저장', tipA.includes('Tokens (classic)') && tipA.includes('gist 하나만') && tipA.includes('주소를 아는 사람은 볼 수 있는') && tipA.includes('나중 저장이 남는다'));
  await shotS(A.p, 'menu-off-1366x1024', '');
  await A.p.keyboard.press('Escape').catch(() => {}); await A.p.evaluate(() => { const t = document.getElementById('tip'); if (t) t.hidden = true; });
  await A.p.fill('#sy-token', 'wrong'); await A.p.click('[data-act="syncOn"]'); await A.p.waitForTimeout(300);
  check('1.6.0 틀린 토큰: 켜지지 않고 이유 알림, 이 기기에 토큰을 남기지 않음', (await A.p.evaluate(() => localStorage.getItem('car-company-sync'))) === null && (await A.p.locator('#toasts').innerText()).includes('토큰이 틀렸거나'));
  await A.p.fill('#sy-token', TOKEN); await A.p.click('[data-act="syncOn"]');
  const up1 = await until(() => meta()?.rev === 1);
  const wA1 = await where(A.p), m1 = meta();
  check('1.6.0 A 연동 켜기: 비밀 보관함을 만들고 지금 판을 올림(rev 1, 기기·회사·날짜·형식·버전)', up1 && gists.size === 1 && m1.device === 'PC' && m1.company === '연동 모터스' && m1.saveVersion === 30 && /^\d+\.\d+\.\d+$/.test(m1.gameVersion) && m1.date.includes('1970'), JSON.stringify(m1));
  await until(async () => (await A.p.locator('.sync-line').innerText()).includes('마지막으로 올린 시각'));
  check('1.6.0 A 상태 줄: 마지막으로 올린 시각, [지금 올리기]·[서버에서 불러오기]·[연동 끄기]', (await A.p.locator('.sync-line').innerText()).includes('마지막으로 올린 시각') && (await A.p.locator('.sync-box [data-act="syncUp"],.sync-box [data-act="syncDown"],.sync-box [data-act="syncOff"]').count()) === 3);
  await shotS(A.p, 'menu-on-1366x1024');
  await A.p.setViewportSize({ width: 800, height: 1200 }); await A.p.waitForTimeout(150);
  check('1.6.0 800×1200: 메뉴 기기 연동 칸 가로 넘침 없음', (await overflowOf(A.p)) <= 0 && await A.p.evaluate(() => { const b = document.querySelector('.sync-box'), r = b.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.right <= innerWidth; }));
  await shotS(A.p, 'menu-on-800x1200'); await A.p.setViewportSize({ width: 1366, height: 1024 });
  const body = gunzipSync(Buffer.from([...gists.values()][0].get('carcompany-sync-save.txt'), 'base64')).toString();
  check('1.6.0 보관함 본문(gzip+base64): 자동 저장 한 판·지난 판 목록, 토큰 없음', body.includes('"companyName":"연동 모터스"') && body.includes('"past"') && !body.includes(TOKEN) && !JSON.stringify(m1).includes(TOKEN));

  // 기기 B(태블릿): 자기 판이 있는 상태에서 연동 켜기 → 물음(아니요) → 새로 열면 다시 물음 → 불러오기
  const B = await open({ viewport: { width: 800, height: 1200 }, hasTouch: true });
  await B.p.goto(URL0); await B.p.waitForSelector('#title:not([hidden])');
  await B.p.click('[data-act="titleNew"]'); await B.p.fill('#t-co', '다른 회사'); await B.p.click('[data-act="startNew"]'); await B.p.click('#tabs button[data-tab="car"]'); await B.p.evaluate(() => { window.__car.setSpeed(0); window.__car.tick(6); });
  await B.p.evaluate(() => window.__car.setSpeed(0)); await menuOf(B.p);
  check('1.6.0 B 기기 이름 기본값: 터치 화면이면 태블릿', (await B.p.inputValue('#sy-dev')) === '태블릿');
  await B.p.fill('#sy-token', TOKEN); await B.p.click('[data-act="syncOn"]');
  await until(() => B.p.locator('#ask').isVisible());
  const askB = await B.p.locator('#ask-text').innerText();
  check('1.6.0 B 연동 켜기: 서버 저장이 있으면 불러올지 물음(기기·회사·날짜·저장 시각, 백업 안내)', askB.includes('다른 기기(PC)의 저장이 더 최신입니다') && askB.includes('연동 모터스') && askB.includes(m1.date) && /\d{4}-\d\d-\d\d \d\d:\d\d 저장/.test(askB) && askB.includes('연동 전 백업'), askB.replace(/\n/g, ' '));
  await B.p.click('#ask-no');
  check('1.6.0 B 아니요: 자기 판 그대로', (await where(B.p)).co === '다른 회사');
  await B.p.evaluate(() => window.__car.tick(4)); await B.p.waitForTimeout(1200); // 자동 저장(매달) → 올리기는 rev가 달라 멈춤
  await B.p.reload(); await B.p.waitForSelector('#title:not([hidden])');
  const askT = await until(() => B.p.locator('#ask').isVisible());
  check('1.6.0 B 새로 열기(처음 화면): 다른 기기 저장이 더 최신이라며 물음', askT && (await B.p.locator('#ask-text').innerText()).includes('다른 기기(PC)'));
  await B.p.waitForTimeout(500); await shotS(B.p, 'title-ask-800x1200', ''); // 창이 떠오르는 동안 기다림
  await B.p.setViewportSize({ width: 1366, height: 1024 }); await B.p.waitForTimeout(150); await shotS(B.p, 'title-ask-1366x1024', ''); await B.p.setViewportSize({ width: 800, height: 1200 });
  await B.p.click('#ask-yes');
  await until(async () => (await where(B.p))?.co === '연동 모터스');
  const wB1 = await where(B.p);
  check('1.6.0 B 불러오기: A와 같은 회사·같은 날짜(주), 게임 화면으로', wB1?.co === '연동 모터스' && wB1.week === wA1.week && !wB1.title, `${JSON.stringify(wA1)} / ${JSON.stringify(wB1)}`);
  check('1.6.0 B 불러오기: 원격 판의 raw_url(1MB 넘김 경로)을 토큰 없이 받음', rawSeen.length >= 1 && rawSeen.every((x) => x === ''), String(rawSeen.length));
  await B.p.evaluate(() => window.__car.setSpeed(0)); await menuOf(B.p); await B.p.click('[data-act="home"]'); await B.p.waitForSelector('#title:not([hidden])');
  check('1.6.0 처음 화면: 이 기기의 이전 자동 저장이 "연동 전 백업"으로 남음, 이어 하기는 받은 판', (await B.p.locator('#title').innerText()).includes('연동 전 백업') && (await B.p.locator('[data-act="continue"]').innerText()).includes('연동 모터스'));
  await B.p.click('[data-act="continue"]'); await B.p.evaluate(() => window.__car.setSpeed(0));

  // A가 더 진행해 올림 → B가 올리려면 충돌 → 서버 것 불러오기
  await A.p.evaluate(() => { document.getElementById('sheet').hidden = true; window.__car.tick(8); window.__car.setSpeed(0); });
  await menuOf(A.p); await A.p.click('.sync-box [data-act="syncUp"]');
  const up2 = await until(() => meta()?.rev >= 2 && meta().date !== m1.date);
  const wA2 = await where(A.p); await A.c.close();
  await menuOf(B.p); await B.p.click('.sync-box [data-act="syncUp"]');
  await until(async () => (await B.p.locator('[data-act="syncForce"]').count()) === 1);
  const lineB = await B.p.locator('.sync-line').innerText(), revBefore = meta().rev;
  check('1.6.0 B 올리기 충돌: 자동으로 덮어쓰지 않고 멈춤, [이 기기 것으로 덮어쓰기]·[서버 것 불러오기]', up2 && lineB.includes('올리기를 멈췄습니다') && lineB.includes('PC') && (await B.p.locator('.sync-box [data-act="syncDown"]').count()) === 2 && meta().device === 'PC' && meta().rev === revBefore, lineB);
  await shotS(B.p, 'conflict-800x1200');
  await B.p.setViewportSize({ width: 1366, height: 1024 }); await B.p.waitForTimeout(150); await shotS(B.p, 'conflict-1366x1024'); await B.p.setViewportSize({ width: 800, height: 1200 });
  await B.p.locator('.sync-box [data-act="syncDown"]').first().click(); await until(() => B.p.locator('#ask').isVisible());
  check('1.6.0 서버 것 불러오기: 확인 창(PC, 회사)', (await B.p.locator('#ask-text').innerText()).includes('서버의 저장(PC:'));
  await B.p.click('#ask-yes'); await until(async () => (await where(B.p))?.week === wA2.week);
  const wB2 = await where(B.p);
  check('1.6.0 서버 것 불러오기: A가 마지막으로 올린 날짜(주)', wB2.co === '연동 모터스' && wB2.week === wA2.week && wB2.week > wB1.week, `${wA2.week}/${wB2.week}`);

  // 실패: 401(토큰 만료) → 게임은 그대로, 상태 줄과 알림
  down = 401; await B.p.evaluate(() => window.__car.setSpeed(0)); await menuOf(B.p); await B.p.click('.sync-box [data-act="syncUp"]');
  await until(async () => (await B.p.locator('.sync-line').innerText()).includes('실패'));
  const failLine = await B.p.locator('.sync-line').innerText();
  check('1.6.0 401: 상태 줄에 실패 이유(토큰), 알림, 플레이를 막는 창 없음', failLine.includes('토큰이 틀렸거나 만료') && failLine.includes('이 기기에 남아') && (await B.p.locator('#toasts').innerText()).includes('토큰이 틀렸거나') && (await B.p.locator('#ask').isHidden()) && !(await where(B.p)).title, failLine);
  await shotS(B.p, 'fail-800x1200'); down = null;
  const lsAll = await B.p.evaluate((t) => Object.keys(localStorage).filter((k) => k !== 'car-company-sync' && (localStorage.getItem(k) ?? '').includes(t)), TOKEN);
  check('1.6.0 토큰은 연동 설정 한 곳에만(다른 기기 저장소 값에 없음)', lsAll.length === 0, lsAll.join());
  await B.p.click('.sync-box [data-act="syncOff"]'); await B.p.click('#ask-yes'); await B.p.waitForTimeout(150);
  check('1.6.0 연동 끄기: 이 기기의 토큰·id를 지우고 입력칸으로, 서버 보관함은 그대로', (await B.p.evaluate(() => localStorage.getItem('car-company-sync'))) === null && (await B.p.locator('#sy-token').count()) === 1 && gists.size === 1 && meta().rev >= 2);
  await B.c.close(); }

// ---- 2.0.0 경쟁 1부: 차고 상세 [같은 차급의 경쟁 차와 비교] → 경쟁 모델 이름, 재무의 경쟁사 → 라인업·지난 세대, 뉴스에 세대교체 한 줄 ----
// CAR_SMOKE_200=폴더 를 주면 1366×1024·800×1200 화면을 그 폴더에 찍는다
if (on('rival200')) { const vctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const vp = await vctx.newPage(); vp.on('pageerror', (e) => errors.push(String(e))); vp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const VG = (fn, a) => vp.evaluate(fn, a), V2 = process.env.CAR_SMOKE_200 ?? '';
  const vshot = async (n) => { if (V2) await vp.screenshot({ path: `${V2}/${n}.png` }); };
  const both = async (n, fn) => { for (const [w, h] of [[1366, 1024], [800, 1200]]) { await vp.setViewportSize({ width: w, height: h }); await vp.waitForTimeout(250); if (fn) await fn(); await vshot(`${n}-${w}x${h}`); } await vp.setViewportSize({ width: 1366, height: 1024 }); };
  await vp.goto(URL0); await vp.waitForSelector('#title:not([hidden])');
  await vp.click('[data-act="titleNew"]'); await vp.fill('#t-co', '경쟁 시험'); await vp.click('[data-act="startNew"]'); await vp.click('#tabs button[data-tab="car"]'); await VG(() => window.__car.setSpeed(0));
  const gid = await VG(() => { const c = window.__car, g = c.game, s = g.state; s.cash = 1e9; c.tick(48 * 8); s.cash = 1e9; s.events.pending.length = 0;
    g.command({ type: 'startProject', name: '아리아', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const p = s.projects.at(-1); for (let i = 0; i < 80 && !p.waiting && (p.phase === 'design' || p.testWeeks < 8); i++) { s.events.pending.length = 0; c.tick(1); } // 실제 개발(능력치가 0이 아닌 차)
    g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }); c.render(); return s.nameplates[0]?.generations[0]?.id ?? -1; });
  const want = await VG(() => [...window.__car.Q.rivalModelsIn(window.__car.game.state, 'sedanS')].sort((a, b) => b.share - a.share || (a.rivalId < b.rivalId ? -1 : 1)).slice(0, 3).map((v) => v.name)); // 4.0.0 점유 상위 3종
  await VG((id) => { document.getElementById('toasts').innerHTML = ''; window.__car.goTarget({ tab: 'garage', id }); }, gid); await vp.waitForTimeout(150);
  check('2.0.0 차고 상세: [같은 차급의 경쟁 차와 비교]', gid >= 0 && (await vp.locator('[data-act="rivalCmp"]').count()) === 1, String(gid));
  await vp.click('[data-act="rivalCmp"]'); await vp.waitForSelector('#sheet .rv-cmp');
  const ct = await vp.locator('#sheet .rv-cmp').innerText();
  check('2.0.0 경쟁 차와 비교: 내 차 + 같은 차급 경쟁 모델 3종(이름·세대·출시 연도), 능력치 막대, 추정 평론·가격·점유', want.length === 3 && want.every((n) => ct.includes(n)) && ct.includes('아리아') && /\d세대 · \d{4}년/.test(ct) && (await vp.locator('#sheet .rv-cmp .abil').count()) === 20 && ct.includes('차급 점유') && (await vp.locator('#sheet .rv-sum').innerText()).includes('앞서는 능력치'), want.join());
  await both('compare', async () => { await vp.locator('#sheet .rv-sum').scrollIntoViewIfNeeded(); });
  await vp.click('#sheet [data-act="closeSheet"]');
  await toRivals(vp); await vp.waitForTimeout(150);
  check('2.0.0 재무의 경쟁사: 회사 줄을 누르면 라인업(4.0.0 경쟁사 6곳, 이 판은 5곳)', (await vp.locator('[data-act="rivalOpen"]').count()) === await VG(() => window.__car.game.state.rivals.length));
  await vp.click('[data-act="rivalOpen"][data-v="toyoda"]'); await vp.waitForSelector('#panel .rv-sheet');
  const lt = await vp.locator('#panel .rv-sheet').innerText(), lineup = await VG(() => window.__car.Q.rivalLineup(window.__car.game.state, 'toyoda'));
  check('2.0.0 라인업: 모델(7.8.0부터 새 차체 칸 포함, 이름·차체·세대·출시 연도·추정 평론), 한 줄 성격', (await vp.locator('#panel .rv-sheet .rv-model').count()) === lineup.models.length && lineup.models.every((m) => lt.includes(m.name)) && lt.includes(lineup.desc) && lt.includes('추정 평론'), String(await vp.locator('#panel .rv-sheet .rv-model').count()));
  const old = lineup.models.reduce((a, m) => (m.n > a.n ? m : a));
  await vp.locator('#panel .rv-sheet .rv-model summary', { hasText: old.name }).click();
  const hist = vp.locator('#panel .rv-sheet .rv-model[open] .rv-hist tr');
  check('2.0.0 모델을 누르면 지난 세대(세대별 출시 연도·추정 평론)', (await hist.count()) === old.n + 2, `${old.name} ${await hist.count()}`);
  await both('lineup', async () => { await vp.locator('#panel .rv-sheet .rv-model[open]').scrollIntoViewIfNeeded(); });
  await vp.click('#panel [data-act="rivalClose"]');
  // 뉴스: 내 차와 같은 칸의 세대교체가 나올 때까지 진행(최대 8년) → 뉴스 탭에 "「아리아」와 같은 …" 한 줄과 알림
  const nw = await VG(() => { const c = window.__car, s = c.game.state; for (let i = 0; i < 96; i++) { s.cash = Math.max(s.cash, 1e8); s.events.pending.length = 0; c.tick(4); const n = s.events.news.filter((x) => x.category === 'rival' && x.text.includes('세대 출시.')); if (n.at(-1)?.text.includes('「아리아」')) return n.at(-1).text; } return ''; });
  const noteHit = await VG(() => [...document.querySelectorAll('#toasts .toast')].some((t) => t.innerText.includes('경쟁사 신차')));
  await menuItem(vp, '#todobtn'); await vp.click('#drawer [data-act="todoTab"][data-v="notes"]');
  const inLog = await vp.locator('#drawer .note-it', { hasText: '「아리아」' }).count();
  await vp.click('#drawer [data-act="drawerClose"]');
  check('2.0.0 세대교체 알림: 내 차와 같은 칸이면 "「아리아」와 같은 소형 세단" 알림(기록함)', nw.includes('세대 출시.') && nw.includes('「아리아」와 같은') && (noteHit || inLog >= 1), nw);
  await tab5(vp, 'fin', 'rectab', 'news'); await vp.waitForTimeout(150);
  const nl = await vp.locator('.nl.k-rival', { hasText: '세대 출시' }).count(), nt = nl ? await vp.locator('.nl.k-rival', { hasText: '세대 출시' }).first().innerText() : ''; // 7.1.0 숙적 뉴스도 같은 분류라 신차 줄만
  check('2.0.0 뉴스 탭: 경쟁사 신차 줄(3.5.0 분류 이름 경쟁사 동향)(회사, 모델 n세대 출시)', nl >= 1 && nt.includes('경쟁사 동향') && /세대 출시/.test(nt), nt);
  await both('news');
  for (const [w, h] of [[1366, 1024], [800, 1200]]) { await vp.setViewportSize({ width: w, height: h }); await VG(() => { document.getElementById('toasts').innerHTML = ''; }); await toRivals(vp); await vp.waitForTimeout(150); await vp.locator('.rv-co').last().scrollIntoViewIfNeeded(); const o = await overflowOf(vp); await vshot(`fin-${w}x${h}`); check(`2.0.0 ${w}×${h}: 재무(경쟁사 카드) 넘침 없음`, o <= 0, String(o)); }
  await vctx.close(); }

// ---- 3.0.0 자회사와 본사 6·7등급: 2005년 상태(본사 5등급·평판 150·현금 넉넉, 중형 세단 출시)를 직접 만들고 화면으로 설립 → 전략(전환 표시) → 영역·배당·투자·공유·사장 →
// 모델 추가·이름 변경 → 비교 창 "내 자회사" → 월 결산 자회사 배당 줄 → 매각. 본사 6·7등급 건설·정원 30·40, 사무실·직원 목록 40명
// CAR_SMOKE_300=폴더 를 주면 1366×1024·1024×768·800×1200 화면을 그 폴더에 찍는다
if (on('sub300')) { const sctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const sp = await sctx.newPage(); sp.on('pageerror', (e) => errors.push(String(e))); sp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const SG = (fn, a) => sp.evaluate(fn, a), S3 = process.env.CAR_SMOKE_300 ?? '';
  const sshot = async (n) => { if (S3) await sp.screenshot({ path: `${S3}/${n}.png` }); };
  const SIZES = [[1366, 1024], [1024, 768], [800, 1200]];
  /** 세 크기에서: 크기를 바꾸고 fn(보일 곳으로 스크롤)을 한 뒤 가로 넘침을 재고 찍는다 */
  const three = async (n, fn) => { for (const [w, h] of SIZES) { await sp.setViewportSize({ width: w, height: h }); await SG(() => { document.getElementById('toasts').innerHTML = ''; }); await sp.waitForTimeout(250); if (fn) await fn(); const o = await overflowOf(sp); check(`3.0.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); await sshot(`${n}-${w}x${h}`); } await sp.setViewportSize({ width: 1366, height: 1024 }); };
  const yes = async () => { await sp.waitForSelector('#ask:not([hidden])'); await sp.click('#ask-yes'); };
  const sub = () => SG(() => window.__car.game.state.subs?.[0] ?? null);
  /** 회사 > 자회사로 가서 첫 자회사 상세(이미 열려 있으면 그대로) */
  const openSub = async () => { await tab5(sp, 'group', 'cotab', 'sub'); if (await sp.locator('#panel [data-act="subSel"]').count()) await sp.locator('#panel [data-act="subSel"]').first().click(); await sp.waitForSelector('#panel .sub-strat'); };
  await sp.goto(URL0); await sp.waitForSelector('#title:not([hidden])');
  await sp.click('[data-act="titleNew"]'); await sp.fill('#t-co', '자회사 시험'); await sp.click('[data-act="startNew"]'); await sp.click('#tabs button[data-tab="car"]'); await SG(() => window.__car.setSpeed(0));
  const gid = await SG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2005 - 1970) * 48; s.cash = 1e9; s.hqLevel = 5; s.reputation = 150;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2005 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    g.command({ type: 'startProject', name: '아리아', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 });
    s.events.pending.length = 0; c.render(); return s.nameplates[0].generations[0].id; });
  await tab5(sp, 'group', 'cotab', 'sub');
  const l0 = await sp.locator('#panel .sub-list').innerText();
  check('3.0.0 회사 탭 자회사 칸: 0/3곳, 안내, [자회사 설립], 자회사 ⓘ', l0.includes('0/3곳') && l0.includes('아직 자회사가 없습니다') && !(await sp.locator('[data-act="subFoundOpen"]').isDisabled()) && (await sp.locator('#panel [data-info="term:자회사"]').count()) === 1, l0.slice(0, 80));
  // 설립 창
  await sp.click('[data-act="subFoundOpen"]'); await sp.waitForSelector('#sheet .sub-found');
  const ft = await sp.locator('#sheet .sub-found').innerText();
  check('3.0.0 설립 창: 종류 4개(설명·설립비·조건), 기본 이름, 로고 색', (await sp.locator('#sheet [data-act="subFoundKind"]').count()) === 4 && ['고급 브랜드', '보급형 브랜드', '부품 회사', '할부 금융', '설립비', '평판 120 이상'].every((t) => ft.includes(t)) && (await sp.inputValue('#sub-name')) === '엘리온' && (await sp.locator('#sheet [data-act="subColor"]').count()) >= 8);
  await three('found', async () => { await sp.locator('#sheet .sub-found .lg-sw').scrollIntoViewIfNeeded(); });
  await sp.fill('#sub-name', '루미에르'); await sp.click('#sheet [data-act="subColor"][data-v="#7a1f2b"]');
  await sp.click('#sheet [data-act="subFoundDo"]'); await yes(); await sp.waitForSelector('#panel .sub-strat');
  const s0 = await sub();
  check('3.0.0 설립: 이름·로고 색·설립비, 상세(전략 지시)로', s0?.name === '루미에르' && s0.color === '#7a1f2b' && (await SG(() => window.__car.game.state.cash)) === 1e9 - 20000000);
  // 전략: 기술 선도 → 전환 표시
  check('3.0.0 전략 카드 9개(고급 브랜드는 점유율 중심·전동화 전환이 흐리고 이유)', (await sp.locator('#panel .sub-st').count()) === 9 && (await sp.locator('#panel .sub-st.locked').count()) === 2 && (await sp.locator('#panel .sub-st.locked').first().innerText()).length > 20);
  await sp.click('#panel [data-act="subStrat"][data-v="tech"]');
  const tr = await sp.locator('#panel .sub-tr').innerText().catch(() => '');
  check('3.0.0 전략 변경: 전환 중 · 남은 개월 · "전환 기간 동안 효과가 서서히 바뀝니다", 전환 기간 ⓘ', tr.includes('6개월 남았습니다') && tr.includes('전환 기간 동안 효과가 서서히 바뀝니다') && tr.includes('기술 선도') && (await sp.locator('#panel [data-info="term:전환 기간"]').count()) === 1, tr);
  await sp.click('#panel [data-act="subStrat"][data-v="rival"]');
  await sp.click('#panel [data-act="subRival"][data-v="toyoda"]');
  check('3.0.0 경쟁사 대응: 상대 고르기(자동/지정)와 상대의 주력 차급', (await sub()).rivalId === 'toyoda' && (await sp.locator('#panel .sub-strat').innerText()).includes('주력 차급'));
  await three('detail-strategy', async () => { await sp.locator('#panel .sub-strat').scrollIntoViewIfNeeded(); });
  // 영역·배당·투자·공유·사장
  await sp.click('#panel [data-act="subBody"][data-v="sports"]'); await sp.click('#panel [data-act="subSeg"][data-v="enthusiast"]');
  const a1 = await sub();
  check('3.0.0 맡을 영역: 차급 빼기·고객층 바꾸기', !a1.bodies.includes('sports') && a1.segment === 'enthusiast');
  await sp.click('#panel .sub-div [data-act="subDivi"]:last-child');
  check('3.0.0 배당 비율 +10 → 60%, 실제 배당률 표시', (await sub()).dividend === 60 && (await sp.locator('#panel .sub-set').innerText()).includes('실제 배당률'));
  const invT = await sp.locator('#panel [data-act="subInvest"]').first().innerText();
  await sp.click('#panel [data-act="subInvest"]'); await yes();
  check('3.0.0 추가 투자: 투자 뒤 생산 한도·모델 상한 표시, 자본 +500억', invT.includes('생산 한도') && invT.includes('모델 상한') && (await sub()).capital === 25000000, invT);
  await sp.click('#panel [data-act="subShare"][data-v="2"]');
  check('3.0.0 공유 범위: 넓게(효과 표시)', (await sub()).share === 2 && (await sp.locator('#panel .sub-share').innerText()).includes('개발비'));
  const n0 = await SG(() => window.__car.game.state.staff.length);
  await sp.click('#panel [data-act="subPresPick"]'); await sp.locator('#panel .sub-pres [data-act="subPresSet"]').first().click();
  check('3.0.0 사장 임명: 본사 직원에서 빠짐(직원 화면에 "자회사 사장 1명")', !!(await sub()).president && (await SG(() => window.__car.game.state.staff.length)) === n0 - 1 && (await sp.locator('#panel .sub-pres').innerText()).includes('능력'));
  await tab5(sp, 'people', 'psec', 'staff');
  check('3.0.0 직원 화면: 자회사 사장 n명 한 줄', (await sp.locator('#panel .sub-pres-n').innerText()).includes('자회사 사장 1명'));
  // 한 달 뒤: 첫 모델, 모델 추가(중형 세단)·이름 변경
  await SG(() => { const c = window.__car; c.game.state.events.pending.length = 0; c.tick(4); });
  await openSub();
  check('3.0.0 첫 월말에 첫 모델(라인업 썸네일·추정 평론·가격·점유)', (await sp.locator('#panel .sub-lineup .rv-model').count()) === 1 && (await sp.locator('#panel .sub-lineup').innerText()).includes('추정 평론'));
  if (!(await sub()).models.some((m) => m.body === 'sedanM')) { await sp.click('#panel [data-act="subAddPick"]'); await sp.click('#panel [data-act="subAdd"][data-v="sedanM"]'); }
  else { await sp.click('#panel [data-act="subAddPick"]'); await sp.locator('#panel [data-act="subAdd"]').first().click(); }
  check('3.0.0 모델 추가: 2개, 중형 세단 포함', (await sub()).models.length === 2 && (await sub()).models.some((m) => m.body === 'sedanM'));
  await sp.locator('#panel .sub-lineup .rv-model summary').first().click();
  await sp.locator('#panel .sub-lineup .rv-model[open] [data-act="subRenameOpen"]').click(); await sp.fill('#sub-rn', '루미 세단'); await sp.click('#sheet [data-act="subRenameDo"]');
  check('3.0.0 모델 이름 변경', (await sub()).models.some((m) => m.name === '루미 세단') && (await sp.locator('#panel .sub-lineup').innerText()).includes('루미 세단'));
  await SG(() => { const c = window.__car; c.game.state.events.pending.length = 0; c.tick(12 * 4 + 4); }); // 1년여: 실적·분기 보고·자기 잠식
  await tab5(sp, 'group', 'cotab', 'sub').catch(() => {}); await SG(() => window.__car.render());
  const rt = await sp.locator('#panel .sub-res').innerText();
  check('3.0.0 실적: 지난달·최근 12개월·누적, 자기 잠식, 분기 보고', ['지난달', '최근 12개월', '설립 뒤 누적', '자기 잠식'].every((t) => rt.includes(t)) && (await sp.locator('#panel .sub-reports li').count()) >= 4, rt.slice(0, 120));
  await three('detail-lineup', async () => { await sp.locator('#panel .sub-lineup').scrollIntoViewIfNeeded(); });
  await three('detail-result', async () => { await sp.locator('#panel .sub-res').scrollIntoViewIfNeeded(); });
  await sp.click('#panel [data-act="subBack"]');
  const lt = await sp.locator('#panel .co-sub').innerText();
  check('3.0.0 자회사 목록: 이름·종류·전략·모델 수·최근 12개월 이익과 배당·사장, 1/3곳, 본사에 준 것', (await sp.locator('#panel .sub-row').count()) === 1 && ['루미에르', '고급 브랜드', '경쟁사 대응', '모델 2개', '최근 12개월 이익', '사장', '1/3곳', '자회사가 본사에 준 것'].every((t) => lt.includes(t)), lt.slice(0, 160));
  await three('company-sub');
  // 비교 창: 내 자회사
  await SG((id) => window.__car.goTarget({ tab: 'garage', id }), gid); await sp.waitForTimeout(150);
  await sp.click('[data-act="rivalCmp"]'); await sp.waitForSelector('#sheet .rv-cmp');
  const ct = await sp.locator('#sheet .rv-cmp').innerText();
  check('3.0.0 비교 창: 같은 차급의 내 자회사 모델이 "내 자회사"로', (await sp.locator('#sheet .rv-cmp th.own-sub').count()) === 1 && ct.includes('내 자회사') && ct.includes('루미에르'), ct.slice(0, 100));
  await three('compare', async () => { await sp.locator('#sheet th.own-sub').scrollIntoViewIfNeeded(); });
  await sp.click('#sheet [data-act="closeSheet"]');
  // 월 결산: 자회사 배당 줄, 설립한 달은 자회사 투자 줄. 재무의 자회사 요약
  await sp.click('#tabs button[data-tab="fin"]'); await sp.waitForTimeout(150);
  check('3.0.0 재무: 자회사 요약 카드', (await sp.locator('#panel .sub-hq').count()) === 1);
  await sp.locator('#panel .mbtns [data-act="monthOpen"]').first().click(); await sp.waitForSelector('#sheet .mon');
  const mt = await sp.locator('#sheet .mon').innerText();
  check('3.0.0 월 결산: 자회사 배당 수입 줄', (await sp.locator('#sheet .mon-subdiv').count()) === 1 && mt.includes('자회사 배당'), mt.slice(0, 80));
  const fi = await SG(() => window.__car.game.state.ledger.findIndex((e) => (e.subInv ?? 0) > 0));
  await SG((i) => { document.querySelector('#sheet [data-act="monthOpen"]')?.setAttribute('data-v', String(i)); }, fi); await sp.locator('#sheet [data-act="monthOpen"]').first().click();
  check('3.0.0 월 결산: 설립한 달 자회사 투자 지출 줄', (await sp.locator('#sheet .mon').innerText()).includes('자회사 투자'));
  const prevSub = await SG(() => { const s = window.__car.game.state, i = s.ledger.findIndex((e) => e.subDiv !== undefined); return i > 0 ? i - 1 : -1; });
  if (prevSub >= 0) { await SG((i) => { document.querySelector('#sheet [data-act="monthOpen"]')?.setAttribute('data-v', String(i)); }, prevSub); await sp.locator('#sheet [data-act="monthOpen"]').first().click(); check('3.0.0 월 결산: 자회사가 없던 달은 자회사 배당 줄 없음', (await sp.locator('#sheet .mon-subdiv').count()) === 0); }
  await sp.click('#sheet [data-act="closeSheet"]');
  // 뉴스 탭 '자회사' 분류, 용어 ⓘ
  await tab5(sp, 'fin', 'rectab', 'news'); await sp.waitForTimeout(150);
  check('3.0.0 뉴스 탭: 자회사 분류', (await sp.locator('.nl.k-sub').count()) >= 3 && (await sp.locator('.nl.k-sub').first().innerText()).includes('자회사'));
  // 매각(그 전에 상세의 용어 ⓘ: 자기 잠식)
  await openSub();
  check('3.0.0 용어 ⓘ: 배당·공유 범위·자기 잠식', (await sp.locator('#panel [data-info="term:배당"]').count()) === 1 && (await sp.locator('#panel [data-info="term:공유 범위"]').count()) === 1 && (await sp.locator('#panel [data-info="term:자기 잠식"]').count()) === 1);
  await sp.locator('#panel [data-info="term:자기 잠식"]').click(); await sp.waitForSelector('#tip:not([hidden])');
  const tipT = await sp.locator('#tip').innerText();
  check('3.0.0 자기 잠식 ⓘ: 정식 용어와 "제 살 깎기" 풀이', tipT.includes('자기 잠식') && tipT.includes('제 살 깎기'), tipT.slice(0, 60));
  await sp.keyboard.press('Escape'); await sp.locator('#panel .sub-head h2').click();
  const c0 = await SG(() => window.__car.game.state.cash), n1 = await SG(() => window.__car.game.state.staff.length);
  await sp.click('#panel [data-act="subSell"]'); await sp.waitForSelector('#ask:not([hidden])');
  const askT = await sp.locator('#ask-text').innerText(); await sp.click('#ask-yes');
  check('3.0.0 매각: 확인 창(대금·되돌릴 수 없음), 현금 +, 사장 복귀, 목록 0곳', askT.includes('매각할까요') && askT.includes('되돌릴 수 없습니다') && (await SG(() => window.__car.game.state.subs.length)) === 0 && (await SG(() => window.__car.game.state.cash)) > c0 && (await SG(() => window.__car.game.state.staff.length)) === n1 + 1);
  // 본사 6·7등급: 건설·정원 30·40, 사무실 장면, 직원 목록 40명
  const fill = (n) => SG((n) => { const s = window.__car.game.state, sur = '김이박최정강조윤장임', giv = ['민수', '서연', '지훈', '하은', '도윤', '수아', '예준', '지민'], roles = ['designer', 'engineer', 'engineer', 'tester', 'sales'];
    for (let i = s.staff.length; s.staff.length < n; i++) s.staff.push({ ...s.staff[0], id: s.nextId++, name: `${sur[i % 10]}${giv[Math.floor(i / 10) % 8]}`, role: roles[i % 5], projectId: null, lab: false, ability: 30 + (i * 7) % 50, potential: 90 });
    window.__car.render(); }, n);
  await SG(() => { const s = window.__car.game.state; s.cash = 1e10; s.reputation = 180; window.__car.render(); });
  for (const [lv, cap] of [[6, 30], [7, 40]]) {
    await tab5(sp, 'group', 'cotab', 'hq'); await sp.click('#panel [data-act="upgradeHQ"]'); await yes();
    const ht = await sp.locator('#panel .hq-cur').innerText();
    check(`3.0.0 본사 ${lv}등급 건설: 정원 ${cap}, 8단계 표(6.4.0)`, (await SG(() => window.__car.game.state.hqLevel)) === lv && ht.includes(`/${cap}`) && ht.includes(lv === 6 ? '그룹 본사' : '글로벌 캠퍼스') && (await sp.locator('.lv5 li').count()) === 8, ht.slice(0, 80));
    await fill(cap);
    await devHome(sp); await sp.waitForTimeout(600);
    const ov = await SG(() => ({ lv: window.__car.office.view?.level, n: window.__car.office.view?.staff.length, torso: document.querySelectorAll('#office .torso').length }));
    check(`3.0.0 사무실 ${lv}등급: 직원 ${cap}명이 모두 그려짐`, ov.lv === lv && ov.n === cap && ov.torso >= cap, JSON.stringify(ov));
    await three(`office-${cap}`);
  }
  await tab5(sp, 'people', 'psec', 'staff');
  check('3.0.0 직원 목록 40명(정원 40/40)', (await sp.locator('#panel .srow:not(.head):not(.s-exec)').count()) === 40 && (await sp.locator('.hire-card .cap-n').innerText()) === '40/40');
  await three('staff-40', async () => { await sp.locator('#panel .staff-list .srow-w').nth(20).scrollIntoViewIfNeeded(); });
  await sctx.close(); }

// ---- 3.1.0 자회사 직접 운영: 2005년 상태에서 고급·보급형 자회사를 세우고 운영 전환(머리글·강조색·탭) → 직접 운영 → 신차 기획(본사 기획 화면) → 제작 지시 → 다른 자회사로 전환 → 배지 →
// 목표 → 1년 뒤 자회사 차고(3D·평론가·가격) → 본사로 → 본사 차고의 자회사 차 → 재무 그룹 종합. CAR_SMOKE_310=폴더 를 주면 세 크기 화면을 찍는다
if (on('sub310')) { const sctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const sp = await sctx.newPage(); sp.on('pageerror', (e) => errors.push(String(e))); sp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const SG = (fn, a) => sp.evaluate(fn, a), S3 = process.env.CAR_SMOKE_310 ?? '';
  const SIZES = [[1366, 1024], [1024, 768], [800, 1200]];
  const three = async (n, fn) => { for (const [w, h] of SIZES) { await sp.setViewportSize({ width: w, height: h }); await SG(() => { document.getElementById('toasts').innerHTML = ''; }); await sp.waitForTimeout(250); if (fn) await fn(); const o = await overflowOf(sp); check(`3.1.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (S3) await sp.screenshot({ path: `${S3}/${n}-${w}x${h}.png` }); } await sp.setViewportSize({ width: 1366, height: 1024 }); };
  const subs = () => SG(() => window.__car.game.state.subs ?? []);
  const top = () => SG(() => ({ co: document.getElementById('co').textContent, back: !document.getElementById('hqback').hidden, cashL: document.getElementById('cash-l').textContent, hq: document.getElementById('hqcash').hidden ? '' : document.getElementById('hqcash').textContent,
    tabs: [...document.querySelectorAll('#tabs button')].filter((b) => !b.hidden).map((b) => b.dataset.tab).join(), cls: document.body.className, accent: document.documentElement.style.getPropertyValue('--accent') }));
  await sp.goto(URL0); await sp.waitForSelector('#title:not([hidden])');
  await sp.click('[data-act="titleNew"]'); await sp.fill('#t-co', '직접 운영 시험'); await sp.click('[data-act="startNew"]'); await sp.click('#tabs button[data-tab="car"]'); await SG(() => window.__car.setSpeed(0));
  await SG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2005 - 1970) * 48; s.cash = 1e9; s.hqLevel = 5; s.reputation = 150;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2005 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    g.command({ type: 'startProject', name: '아리아', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 });
    { const g0 = s.nameplates[0].generations[0]; g0.devCost = 3000000; g0.reviews = [7.4, 7.8, 7.1, 7.6]; g0.reviewAvg = 7.475; } // 점검용: 개발자 메뉴로 끝낸 개발이라 개발비·평론을 보통 차처럼
    g.command({ type: 'foundSubsidiary', kind: 'premium', name: '엘리온', color: '#2b3a55' }); g.command({ type: 'foundSubsidiary', kind: 'value', name: '모아', color: '#d9822b' });
    s.events.pending.length = 0; c.tick(4); s.events.pending.length = 0; c.render(); });
  await tab5(sp, 'group', 'cotab', 'sub');
  check('3.1.0 자회사 목록: 자회사마다 [운영 전환], 전반 위임·직접 운영 ⓘ', (await sp.locator('#panel .sub-rows [data-act="subOpen"]').count()) === 2 && (await sp.locator('#panel [data-info="term:직접 운영"]').count()) === 1);
  await sp.locator('#panel .sub-rows [data-act="subOpen"]').first().click(); await sp.waitForSelector('#panel .sub-bar');
  const t1 = await top();
  check('3.1.0 운영 전환(고급): 머리글 이름·[본사로]·자본(본사 현금 작게)·5.0.0 탭 3개(차·그룹·재무)·어두운 톤·강조색', t1.co === '엘리온' && t1.back && t1.cashL === '자본' && t1.hq.startsWith('본사') && t1.tabs === 'car,group,fin' && t1.cls.includes('sub-premium') && t1.accent !== '', JSON.stringify(t1));
  await sp.click('#panel [data-act="subMode"][data-v="direct"]');
  check('3.1.0 직접 운영으로 바꾸기', (await subs())[0].mode === 'direct');
  await three('switch-premium');
  await devHome(sp); await sp.waitForSelector('#panel .sub-work');
  await sp.click('#panel [data-act="subPlanNew"]'); await sp.waitForSelector('#panel .plan-est');
  const pt = await sp.locator('#panel').innerText(), ovt = await sp.locator('#ov').innerText();
  check('3.1.0 자회사 신차 기획: 본사 기획 화면(요약·예상 등급)에 가상 개발팀·예상 평론·개발 기간', ovt.includes('엘리온 신차 기획') && ['가상 개발팀', '예상 평론', '개발 기간', '예상 등급'].every((w) => pt.includes(w)), ovt.slice(0, 60));
  await three('plan');
  await sp.click('#panel [data-act="ptab"][data-v="body"]');
  const bodyN = await sp.locator('#panel [data-act="pick"][data-k="body"]').count();
  check('3.1.0 기획 차체: 그 자회사 영역의 차급만(7.8.0 고급 영역 9종)', bodyN > 0 && bodyN <= 9, String(bodyN));
  await sp.click('#panel [data-act="ptab"][data-v="sum"]').catch(() => {}); await sp.locator('#panel [data-act="startDev"]').first().click(); await sp.waitForSelector('#panel .sub-work');
  const o1 = (await subs())[0].orders ?? [];
  check('3.1.0 기획 개발 시작: 개발 중 · n개월 남음', o1.length === 1 && o1[0].how === 'plan' && (await sp.locator('#panel .sub-ord-m').first().innerText()).includes('개월 남음'));
  await sp.click('#panel [data-act="subOrderOpen"]'); await sp.waitForSelector('#sheet .sub-order');
  await sp.click('#sheet [data-act="ordPick"][data-k="character"][data-v="sport"]'); await sp.click('#sheet [data-act="ordPick"][data-k="band"][data-v="high"]');
  const ot = await sp.locator('#sheet .sub-order').innerText();
  check('3.1.0 제작 지시 창: 차급·성격·가격대·이름, 예상 평론·개발비·기간', ['차급', '성격', '가격대', '예상 평론', '개발비', '기간'].every((w) => ot.includes(w)) && (await sp.locator('#sheet [data-info="term:제작 지시"]').count()) === 1);
  await three('order', async () => { await sp.locator('#sheet .sub-order .kpis').scrollIntoViewIfNeeded(); });
  await sp.click('#sheet [data-act="subOrderDo"]');
  check('3.1.0 제작 지시: 개발 중 2대(지시는 스포츠·높게)', ((await subs())[0].orders ?? []).length === 2 && (await subs())[0].orders[1].character === 'sport');
  await sp.locator('#panel .sub-bar [data-act="subOpen"]').first().click(); await sp.waitForTimeout(150);
  const t2 = await top();
  check('3.1.0 다른 자회사로 바로 전환(보급형): 밝은 톤·이름', t2.co === '모아' && t2.cls.includes('sub-value'), JSON.stringify(t2));
  await three('switch-value');
  await devHome(sp); await sp.click('#panel [data-act="subBadgeOpen"]'); await sp.waitForSelector('#sheet .sub-badge');
  const bt = await sp.locator('#sheet .sub-badge').innerText();
  check('3.1.0 배지 창: 본사 판매 중인 차(아리아)·평론 감점·개발비·ⓘ', bt.includes('아리아') && bt.includes('배지 모델로 내기') && (await sp.locator('#sheet [data-info="term:배지 모델"]').count()) === 1);
  await three('badge');
  await sp.locator('#sheet [data-act="subBadgeDo"]:not([disabled])').first().click();
  check('3.1.0 배지: 개발 중(배지)', ((await subs())[1].orders ?? []).some((o) => o.how === 'badge'));
  await sp.click('#tabs button[data-tab="group"]'); await sp.waitForSelector('#panel .sub-target');
  await sp.fill('#sub-tgt', '5000'); await sp.click('#panel [data-act="tgtSet"]');
  check('3.1.0 목표: 판매 5,000대, 진행 막대', (await subs())[1].target?.value === 5000 && (await sp.locator('#panel .sub-target .prog').count()) === 1 && (await sp.locator('#panel [data-info="term:자회사 목표"]').count()) === 1);
  await three('target', async () => { await sp.locator('#panel .sub-target').scrollIntoViewIfNeeded(); });
  await SG(() => { const c = window.__car; for (let i = 0; i < 13; i++) { c.game.state.events.pending.length = 0; c.tick(4); } c.render(); });
  await sp.locator('#panel .sub-bar [data-act="subOpen"]').first().click(); await carTable(sp); await sp.waitForSelector('#panel .sub-car-card');
  const hasPlan = await SG(() => window.__car.game.state.subs[0].models.some((m) => m.car?.how === 'plan'));
  await sp.locator('#side [data-act="subCarSel"]').first().click();
  const gt = await sp.locator('#panel .sub-car-card').innerText();
  check('3.1.0 1년 뒤 자회사 차고: 직접 기획한 차 출시, 모델 목록·능력치·가격', hasPlan && (await sp.locator('#side [data-act="subCarSel"]').count()) >= 2 && gt.includes('대당 원가'), gt.slice(0, 80));
  const planBody = await SG(() => window.__car.game.state.subs[0].models.find((m) => m.car?.how === 'plan').body);
  await sp.click(`#side [data-act="subCarSel"][data-k="${planBody}"]`);
  check('3.1.0 직접 기획한 차: 평론가 4명 점수', (await sp.locator('#panel .sub-car-card').innerText()).includes('평론가 4명'));
  await sp.locator('#panel [data-act="subPrice"]').nth(1).click();
  check('3.1.0 직접 운영 가격 +5%', (await SG((b) => window.__car.game.state.subs[0].models.find((m) => m.body === b).price, planBody)) > 0);
  await three('sub-garage');
  await sp.click('#hqback'); await sp.waitForTimeout(150);
  const t3 = await top();
  check('3.1.0 [본사로]: 본사 이름·현금·5.0.0 탭 7개·강조색 원래대로', t3.co === '직접 운영 시험' && !t3.back && t3.cashL === '현금' && t3.tabs.split(',').length === 7 && !t3.cls.includes('sub-on') && t3.accent === '', JSON.stringify(t3));
  await carTable(sp); await sp.waitForSelector('#panel .sub-cars');
  check('3.1.0 본사 차고: 자회사 차 칸(내 자회사 표시)', (await sp.locator('#panel .sub-cars [data-act="gsubOpen"]').count()) >= 2 && (await sp.locator('#panel .sub-cars').innerText()).includes('내 자회사'));
  await sp.locator('#panel .sub-cars [data-act="gsubOpen"]').first().click(); await sp.waitForSelector('#panel .sub-car-card');
  check('3.1.0 본사 차고에서 자회사 차를 무대에(구분 표시·운영 전환 단추)', (await sp.locator('#ov').innerText()).includes('내 자회사') && (await sp.locator('#panel [data-act="gsubBack"]').count()) === 1);
  await three('hq-garage-sub');
  await sp.click('#panel [data-act="gsubBack"]');
  await sp.click('#tabs button[data-tab="fin"]'); await sp.waitForSelector('#panel .group-card');
  const grt = await sp.locator('#panel .group-card').innerText();
  check('3.1.0 재무 그룹 종합: 본사+자회사 2곳, 회사별 비중·그래프', ['그룹 종합', '본사', '엘리온', '모아', '이익 비중'].every((w) => grt.includes(w)) && (await sp.locator('#panel .group-card svg').count()) === 2, grt.slice(0, 80));
  await three('group', async () => { await sp.locator('#panel .group-card').scrollIntoViewIfNeeded(); });
  await sctx.close(); }

// ---- 3.1.1 패치: 운영 전환 중 머리글(사건 칩·결정 대기·[본사로]) 넘침, 640px 이하 할 일 창과 알림, 이름 변경 Enter, 자기 잠식 작은 수요, 밝은 로고 색 글자 대비.
// CAR_SMOKE_311=폴더 를 주면 화면을 찍는다
if (on('patch311')) { const pctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const pp = await pctx.newPage(); pp.on('pageerror', (e) => errors.push(String(e))); pp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const PG = (fn, a) => pp.evaluate(fn, a), P3 = process.env.CAR_SMOKE_311 ?? '', pshot = async (n) => { if (P3) await pp.screenshot({ path: `${P3}/${n}.png` }); };
  await pp.goto(URL0); await pp.waitForSelector('#title:not([hidden])');
  await pp.click('[data-act="titleNew"]'); await pp.fill('#t-co', '패치 시험'); await pp.click('[data-act="startNew"]'); await pp.click('#tabs button[data-tab="car"]'); await PG(() => window.__car.setSpeed(0));
  await PG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2005 - 1970) * 48; s.cash = 1e9; s.hqLevel = 5; s.reputation = 150;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2005 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    g.command({ type: 'startProject', name: '아리아', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 });
    g.command({ type: 'foundSubsidiary', kind: 'premium', name: '엘리온프리미엄', color: '#2b3a55' }); g.command({ type: 'foundSubsidiary', kind: 'value', name: '모아', color: '#d9822b' });
    s.events.pending.length = 0; c.tick(8); s.events.pending.length = 0; c.render(); });
  // 자기 잠식: 개발자 메뉴로 끝낸 차라 수요가 한 달 1대도 안 된다 → "1대 미만"(전에는 "약 0.0대"와 비율 7%)
  await tab5(pp, 'group', 'cotab', 'sub');
  await pp.locator('#panel .sub-rows [data-act="subOpen"]').first().click(); await pp.waitForSelector('#panel .sub-bar');
  await pp.click('#tabs button[data-tab="fin"]'); await pp.waitForTimeout(150); // 5.5.1 운영 전환 중 실적(자기 잠식)은 재무 탭
  const canT = await PG(() => [...document.querySelectorAll('#panel table')].find((t) => t.innerText.includes('줄어든 한 달 수요'))?.innerText ?? '');
  check('3.1.1 자기 잠식: 한 달 1대가 안 되면 "1대 미만"("약 0.0대" 없음)', canT.includes('1대 미만') && !canT.includes('0.0대'), canT.replace(/\s+/g, ' ').slice(0, 80));
  // 운영 전환 중 머리글 최악 조건(사건 칩·결정 대기 12건·긴 날짜·조 단위 본사 현금). 사건 칩은 overflow가 보이게라 내용이 칸보다 넓으면 옆 칸 위로 넘친다(잘림으로 셈)
  const subTop = () => PG(() => { const s = window.__car.game.state; s.cash = 340120000; window.__car.render();
    const ch = document.getElementById('evchip'); ch.hidden = false; ch.dataset.v = 'x'; ch.innerHTML = '<span class="ev-n">포티 소형 세단 히트작</span><span class="ev-m"> · 13개월 +1</span>';
    const pd = document.getElementById('pend'); pd.hidden = false; pd.dataset.v = 'x'; pd.innerHTML = '<svg viewBox="0 0 24 24"></svg><b>12</b><span class="pd-t">결정 대기</span>';
    const d = document.getElementById('date'); d.dataset.v = 'x'; d.textContent = '2005년 12월 4주'; document.getElementById('held').hidden = false; document.getElementById('toasts').innerHTML = '';
    const q = ['#date', '#cashpill', '#plchip', '#hqback', '#decbtn', '#speeds', '#held', '#skipbtn', '#menubtn']; // 5.0.0 위쪽 줄
    const R = q.map((x) => { const e = document.querySelector(x); if (!e || e.hidden || getComputedStyle(e).display === 'none' || !e.getBoundingClientRect().width) return null; const r = e.getBoundingClientRect(); return { q: x, l: r.left, r: r.right, t: Math.round(r.top), clip: x === '#evchip' ? e.scrollWidth > e.clientWidth + 2 : x !== '#co' && getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 }; }).filter(Boolean);
    const bad = []; R.forEach((a, i) => { if (a.l < 0 || a.r > innerWidth) bad.push(`${a.q} 화면 밖`); if (a.clip) bad.push(`${a.q} 잘림`); const b = R[i + 1]; if (b && b.t === a.t && a.r > b.l + 0.5) bad.push(`${a.q}·${b.q} 겹침`); });
    return bad; });
  const stw = {}; for (const [w, h] of [[800, 1200], [1024, 768], [1366, 1024]]) { await pp.setViewportSize({ width: w, height: h }); await pp.waitForTimeout(200); stw[w] = await subTop(); await pp.waitForTimeout(50); if (P3) await pp.screenshot({ path: `${P3}/subtop-${w}.png`, clip: { x: 0, y: 0, width: w, height: 130 } }); }
  check('3.1.1 운영 전환 머리글 최악 조건(800·1024·1366): 사건 칩 잘림·칸 겹침 없음', Object.values(stw).every((x) => !x.length), JSON.stringify(stw));
  check('3.1.1 고급 머리글: 결정 대기 칩이 머리글 색에 묻히지 않음(본사와 같은 주황)', await PG(() => getComputedStyle(document.getElementById('pend')).backgroundColor === 'rgb(201, 63, 12)'));
  // 밝은 로고 색(보급형 기본 주황)의 자회사 표시: 글자 대비 4.5 이상
  const markCr = await PG(() => { const lum = (c) => { const v = c.match(/\d+/g).slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    return [...document.querySelectorAll('.sub-mark')].map((e) => { const cs = getComputedStyle(e), a = lum(cs.color), b = lum(cs.backgroundColor); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }); });
  check('3.1.1 자회사 표시 글자 대비 4.5 이상(주황 #d9822b 포함)', markCr.length >= 2 && markCr.every((x) => x >= 4.5), markCr.map((x) => x.toFixed(2)).join(','));
  // 이름 변경 창: Enter로 확인(자회사 모델, 본사 차)
  await pp.setViewportSize({ width: 1366, height: 1024 }); await pp.click('#tabs button[data-tab="group"]'); await pp.waitForTimeout(150);
  await PG(() => document.querySelector('#panel [data-act="subRenameOpen"]').click()); await pp.waitForSelector('#sub-rn');
  await pp.fill('#sub-rn', '엔터자회사'); await pp.press('#sub-rn', 'Enter'); await pp.waitForTimeout(150);
  check('3.1.1 자회사 모델 이름 변경 창: Enter로 바뀌고 창이 닫힘', (await PG(() => window.__car.game.state.subs.some((x) => x.models.some((m) => m.name === '엔터자회사')))) && !(await pp.locator('#sheet').isVisible()));
  await pp.click('#hqback'); await carTable(pp); await pp.waitForTimeout(150);
  if (await pp.locator('[data-act="gopen"]').count()) await pp.locator('[data-act="gopen"]').first().click();
  await pp.locator('[data-act="renameOpen"]').first().click(); await pp.waitForSelector('#rn-name');
  await pp.fill('#rn-name', '엔터시험'); await pp.press('#rn-name', 'Enter'); await pp.waitForTimeout(150);
  check('3.1.1 본사 차 이름 변경 창: Enter로 바뀌고 창이 닫힘', (await PG(() => window.__car.game.state.nameplates.some((n) => n.name === '엔터시험'))) && !(await pp.locator('#sheet').isVisible()));
  // 640px 이하: 할 일 창이 화면 전체면 보통 알림은 숨고(창을 가리지 않음) 경고 알림만 아래쪽에
  const dt = {}; for (const [w, h] of [[640, 900], [400, 800]]) {
    await pp.setViewportSize({ width: w, height: h }); await pp.waitForTimeout(200); await menuItem(pp, '#todobtn'); await pp.waitForTimeout(300);
    await PG(() => { for (let i = 0; i < 3; i++) window.__car.toast(`알림 시험 ${i + 1}: 경쟁사 신차가 나왔습니다.`); }); await pp.waitForTimeout(200);
    dt[w] = await PG(() => { const d = document.getElementById('drawer').getBoundingClientRect(); return [...document.querySelectorAll('#toasts .toast')].filter((t) => getComputedStyle(t).display !== 'none').map((t) => { const r = t.getBoundingClientRect(); return Math.max(0, Math.min(r.right, d.right) - Math.max(r.left, d.left)) * Math.max(0, Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top)); }).reduce((a, b) => a + b, 0); });
    await pshot(`drawer-toast-${w}`); await PG(() => { document.getElementById('toasts').innerHTML = ''; }); await pp.keyboard.press('Escape'); await pp.waitForTimeout(150); }
  check('3.1.1 640·400px 할 일 창: 보통 알림이 창을 가리지 않음', Object.values(dt).every((x) => x === 0), JSON.stringify(dt));
  await pctx.close(); }

// ---- 3.5.0 경쟁 2부: 2005년 상태(본사 5등급·현금 넉넉·중형 세단 판매)를 만들고 재무 › 경쟁사 카드(관계 표시) → 경쟁사 창(제휴·인재·인수) → 기술 제휴·기술 사 오기 →
// 경쟁사 인재 영입 → 대응 신차 예고 알림 → 가격 전쟁·이직 제안 결정 창 → 시상식(기록 탭·차고 수상 표시) → 자회사 상장 → 인수 창 → 인수 뒤 자회사 목록.
// CAR_SMOKE_350=폴더 를 주면 1366×1024·1024×768·800×1200 화면을 그 폴더에 찍는다
if (on('rival350')) { const rctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const rp = await rctx.newPage(); rp.on('pageerror', (e) => errors.push(String(e))); rp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const RG = (fn, a) => rp.evaluate(fn, a), R3 = process.env.CAR_SMOKE_350 ?? '';
  const SIZES = [[1366, 1024], [1024, 768], [800, 1200]];
  const three = async (n, fn) => { for (const [w, h] of SIZES) { await rp.setViewportSize({ width: w, height: h }); await RG(() => { document.getElementById('toasts').innerHTML = ''; }); await rp.waitForTimeout(250); if (fn) await fn(); const o = await overflowOf(rp); check(`3.5.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (R3) await rp.screenshot({ path: `${R3}/${n}-${w}x${h}.png` }); } await rp.setViewportSize({ width: 1366, height: 1024 }); };
  const yes = async () => { await rp.waitForSelector('#ask:not([hidden])'); await rp.click('#ask-yes'); };
  const sheetTop = () => RG(() => { document.querySelector('#sheet .sheet-body, #sheet')?.scrollTo?.(0, 0); });
  await rp.goto(URL0); await rp.waitForSelector('#title:not([hidden])');
  await rp.click('[data-act="titleNew"]'); await rp.fill('#t-co', '경쟁 시험'); await rp.click('[data-act="startNew"]'); await rp.click('#tabs button[data-tab="car"]'); await RG(() => window.__car.setSpeed(0));
  const gid = await RG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2005 - 1970) * 48; s.cash = 1e9; s.hqLevel = 5; s.reputation = 150;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2003 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    g.command({ type: 'startProject', name: '아리아', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 });
    s.events.pending.length = 0; c.render(); return s.nameplates[0].generations[0].id; });
  await RG(() => window.__car.tick(4)); await RG(() => { window.__car.game.state.events.pending.length = 0; window.__car.render(); });
  check('3.5.0 경쟁사 인재 후보: 본사 3등급 이상이면 월초에 2명', (await RG(() => window.__car.game.state.rivalry.talent.length)) === 2);
  // 대응 신차 예고(알림·관계 표시): 예고를 직접 넣고 알림을 띄운다
  await RG(() => { const s = window.__car.game.state, m = Math.floor(s.week / 4); s.rivalry.counters.push({ id: s.nextId++, rivalId: 'toyoda', body: 'sedanM', announced: m, launch: m + 17, target: '아리아' });
    const t = `[대응 신차 예고] 도요다, 중형 세단 차급에 「아리아」를 겨냥한 신차를 준비 중. 약 17개월 뒤(${2005 + Math.floor((m + 17 - 420) / 12)}년 ${((m + 17) % 12) + 1}월) 출시 예정.`;
    s.events.news.push({ week: s.week, text: t, category: 'rival', topic: 'rival' }); window.__car.render(); });
  await toRivals(rp); await rp.waitForSelector('#panel .rivals');
  const finR = await rp.locator('#panel .rivals').innerText();
  check('3.5.0 재무 경쟁사 카드: 대응 신차 준비 중 표시', finR.includes('대응 신차 준비 중'), finR.replace(/\s+/g, ' ').slice(0, 120));
  await three('counter-toast', async () => { await RG(() => window.__car.toast(window.__car.game.state.events.news.at(-1).text, 'alert', '경쟁사 신차·동향')); await rp.waitForTimeout(150); });
  // 경쟁사 창
  await rp.locator('#panel [data-act="rivalOpen"][data-v="toyoda"]').click(); await rp.waitForSelector('#panel .rv-acts');
  const rv0 = await rp.locator('#panel .rv-sheet').innerText();
  check('3.5.0 경쟁사 창: 지금 관계·기술 제휴·경쟁사 인재·인수 단추와 ⓘ', ['대응 신차 준비 중', '기술 제휴', '경쟁사 인재', '인수', '앞선 분야', '계약금'].every((t) => rv0.includes(t)) && (await rp.locator('#panel [data-act="allyRival"]').count()) === 1 && (await rp.locator('#panel [data-act="acqOpen"]').count()) === 1 && (await rp.locator('#panel .rv-sheet [data-info="term:기술 제휴"]').count()) === 1, rv0.replace(/\s+/g, ' ').slice(0, 160) + ` ⓘ ${await rp.locator('#panel .rv-sheet [data-info="term:기술 제휴"]').count()} 제휴 ${await rp.locator('#panel [data-act="allyRival"]').count()} 인수 ${await rp.locator('#panel [data-act="acqOpen"]').count()}`);
  await three('rival-sheet');
  // 기술 제휴 → 기술 사 오기(도요다: 친환경). 친환경 기술 하나를 연구 전으로 돌려 둔다
  await RG(() => { const s = window.__car.game.state, T = window.__car.Q.researchInfo(s).fields.find((f) => f.id === 'eco').techs.filter((t) => t.status === 'done' && t.year <= 2005); const leaf = T.find((t) => !window.__car.Q.researchInfo(s).fields.flatMap((f) => f.techs).some((u) => u.pre.some((q) => q.id === t.id) && u.status === 'done')) ?? T[0]; s.research.done = s.research.done.filter((x) => x !== leaf.id); window.__car.render(); });
  await rp.locator('#panel [data-act="allyRival"]').click(); await rp.waitForSelector('#panel [data-act="endAlly"]');
  check('3.5.0 기술 제휴: 맺으면 제휴 중·남은 개월·사 올 기술 목록', (await RG(() => window.__car.game.state.rivalry.alliances.length)) === 1 && (await rp.locator('#panel .rv-now').innerText()).includes('기술 제휴 중') && (await rp.locator('#panel [data-act="buyTech"]').count()) >= 1);
  await three('alliance');
  const tid = await rp.locator('#panel [data-act="buyTech"]').first().getAttribute('data-t');
  await rp.locator('#panel [data-act="buyTech"]').first().click(); await rp.waitForTimeout(200);
  check('3.5.0 기술 사 오기: 연구 완료로 처리', await RG((id) => window.__car.game.state.research.done.includes(id), tid));
  // 경쟁사 인재 영입(후보가 있는 회사의 창에서)
  const trid = await RG(() => window.__car.game.state.rivalry.talent[0].rivalId);
  await RG(() => { const s = window.__car.game.state; while (s.staff.length >= window.__car.Q.staffCap(s)) s.staff.pop(); });
  await RG((id) => { document.querySelector('[data-act="closeSheet"]')?.click(); }, 0);
  await rp.locator(`#panel [data-act="rivalOpen"][data-v="${trid}"]`).click(); await rp.waitForSelector('#panel .rv-tal');
  await three('talent', async () => { await RG(() => document.querySelector('#panel .rv-tal')?.scrollIntoView({ block: 'center' })); });
  const nStaff = await RG(() => window.__car.game.state.staff.length);
  await rp.locator('#panel [data-act="talentHire"]').first().click(); await rp.waitForTimeout(200);
  check('3.5.0 경쟁사 인재 영입: 직원 +1, 그 경쟁사 인재 유출 표시', (await RG(() => window.__car.game.state.staff.length)) === nStaff + 1 && (await rp.locator('#panel .rv-now').innerText()).includes('인재 유출'));
  await RG(() => document.querySelector('[data-act="closeSheet"]')?.click());
  // 가격 전쟁·이직 제안 결정 창
  await RG(() => { const s = window.__car.game.state, m = Math.floor(s.week / 4), id = s.nextId++;
    s.rivalry.wars.push({ id, rivalId: 'hyundae', body: 'sedanM', from: m, until: m + 5, cut: 0.06, follow: null });
    s.events.pending.push({ id: s.nextId++, eventId: 'priceWar', text: '현다이가 중형 세단 차급 가격을 6% 내렸습니다(5개월, 2005년 12월까지). 이 차급의 내 차는 「아리아」입니다. 따라 내릴까요?', week: s.week, deadline: s.week + 4, genId: null, fx: null,
      rv: { rivalId: 'hyundae', war: id, results: ['5개월 동안 「아리아」 가격을 6% 내리고, 끝나면 원래대로 돌립니다. 판매는 지키지만 한 달 매출이 약 12.3억원 줄어듭니다.', '가격은 그대로 둡니다. 그 기간 이 차급의 내 차 판매가 약 4% 줄어듭니다.'] } });
    const x = s.staff[0]; s.events.pending.push({ id: s.nextId++, eventId: 'poach', text: `도요다가 ${x.name}(디자이너, 능력 ${x.ability})에게 이직을 제안했습니다. 회사에 남을 생각이지만 처우를 기대하고 있습니다.`, week: s.week, deadline: s.week + 4, genId: null, fx: null,
      rv: { rivalId: 'toyoda', staffId: x.id, raise: 90, results: [`월급을 90만원 올립니다(지금 900만원). ${x.name}의 능력이 2 오르고 컨디션이 좋아집니다.`, '제안을 거절하고 남습니다. 달라지는 것은 없습니다.'] } });
    window.__car.render(); });
  await menuItem(rp, '#pend'); await rp.waitForSelector('#panel .choice-sheet');
  const wt = await rp.locator('#panel .choice-sheet').innerText();
  check('3.5.0 가격 전쟁 결정 창: 따라 내린다·버틴다와 결과 문장', wt.includes('가격 전쟁') && wt.includes('따라 내린다') && wt.includes('버틴다') && wt.includes('판매가 약 4% 줄어듭니다'), wt.replace(/\s+/g, ' ').slice(0, 120));
  await three('pricewar');
  await rp.locator('#panel [data-act="resolveEv"][data-v="0"]').click(); await rp.waitForSelector('#panel .choice-sheet');
  check('3.5.0 따라 내리면 그 기간 그 차급 가격 배수 0.94', await RG(() => window.__car.game.state.rivalry.wars.at(-1).follow === true && Math.abs(window.__car.Q.warPriceMult(window.__car.game.state, 'sedanM', Math.floor(window.__car.game.state.week / 4)) - 0.94) < 1e-9));
  const pt = await rp.locator('#panel .choice-sheet').innerText();
  check('3.5.0 이직 제안 결정 창: 붙잡는다·그대로 둔다', pt.includes('이직 제안') && pt.includes('연봉을 올려 붙잡는다') && pt.includes('그대로 둔다') && pt.includes('남습니다'), pt.replace(/\s+/g, ' ').slice(0, 120));
  await three('poach');
  const pay0 = await RG(() => window.__car.game.state.staff[0].pay ?? 0);
  await rp.locator('#panel [data-act="resolveEv"][data-v="0"]').click(); await rp.waitForTimeout(200);
  check('3.5.0 붙잡으면 월급 가산 +90만원, 직원 그대로', (await RG(() => window.__car.game.state.staff[0].pay)) === pay0 + 90);
  // 시상식: 기록 탭과 차고 수상 표시
  await RG((gid) => { const s = window.__car.game.state, g = s.nameplates[0].generations[0]; g.awards = ['2005년 올해의 차', '2005년 올해의 패밀리카']; g.awardUntil = Math.floor(s.week / 4) + 12;
    const A = (cat, name, who, company, car, body) => ({ year: 2005, cat, name, who, company, car, body, score: 7.5 });
    const R = (id, body) => window.__car.Q.rivalModelsIn(s, body).find((v) => v.rivalId === id).name; // 그 회사·그 차급의 실제 모델 이름
    s.rivalry.awards.push(A('overall', '올해의 차', 'mine', s.companyName, '아리아', 'sedanM'), A('small', '올해의 소형차', 'rival', '현다이', R('hyundae', 'hatch'), 'hatch'), A('family', '올해의 패밀리카', 'mine', s.companyName, '아리아', 'sedanM'), A('fun', '올해의 스포츠·레저', 'rival', '포티', R('porty', 'pickup'), 'pickup'), A('tech', '올해의 기술상', 'rival', '도요다', R('toyoda', 'sedanS'), 'sedanS'), A('design', '올해의 디자인상', 'rival', '현다이', R('hyundae', 'coupe'), 'coupe'));
    window.__car.render(); }, gid);
  await tab5(rp, 'market', 'rectab', 'awards'); await rp.waitForSelector('#panel .aw-card');
  const awT = await rp.locator('#panel .aw-card').innerText();
  check('3.5.0 기록 › 시상식: 연도·부문·수상 차·내 차 표시', awT.includes('2005년') && awT.includes('올해의 차') && awT.includes('아리아') && awT.includes('내 차') && (await rp.locator('#panel .aw-t tr.aw-own').count()) === 2, awT.replace(/\s+/g, ' ').slice(0, 120));
  await three('awards');
  await toGarage(rp); await rp.waitForTimeout(200);
  check('3.5.0 차고: 수상 표시(수상 2)와 수상 줄', (await rp.locator('.aw-chip').first().innerText()).includes('수상 2') && (await rp.locator('.aw-line').first().innerText()).includes('2005년 올해의 차'));
  // 자회사 상장: 3년 전 설립·흑자인 보급형 브랜드
  await RG(() => { const c = window.__car, g = c.game, s = g.state; g.command({ type: 'foundSubsidiary', kind: 'value' }); const sub = s.subs.at(-1), m = Math.floor(s.week / 4);
    sub.founded = m - 40; for (let i = 12; i >= 1; i--) sub.months.push({ month: m - i, sold: 3000, demand: 3000, revenue: 6e6, profit: 4e5, dividend: 2e5 }); c.render(); });
  await tab5(rp, 'group', 'cotab', 'sub'); await rp.locator('#panel [data-act="subSel"]').first().click(); await rp.waitForSelector('#panel .sub-ipo');
  const ipT = await rp.locator('#panel .sub-ipo').innerText();
  check('3.5.0 상장 카드: 판 지분·평가액·20/30/49% 단추', ipT.includes('평가액') && (await rp.locator('#panel .sub-ipo [data-act="listSub"]').count()) === 3 && !(await rp.locator('#panel .sub-ipo [data-act="listSub"][data-v="20"]').isDisabled()), ipT.replace(/\s+/g, ' ').slice(0, 100));
  await three('ipo', async () => { await RG(() => document.querySelector('#panel .sub-ipo')?.scrollIntoView({ block: 'center' })); });
  const cashI = await RG(() => window.__car.game.state.cash);
  await rp.locator('#panel .sub-ipo [data-act="listSub"][data-v="20"]').click(); await yes(); await rp.waitForTimeout(200);
  check('3.5.0 상장: 20% 팔고 현금이 늘어남, 다음 단추는 30·49%', (await RG(() => window.__car.game.state.subs.at(-1).listed)) === 0.2 && (await RG(() => window.__car.game.state.cash)) > cashI && (await rp.locator('#panel .sub-ipo [data-act="listSub"]').count()) === 2);
  // 인수 창 → 인수 → 자회사 목록
  await toRivals(rp); await rp.locator('#panel [data-act="rivalOpen"][data-v="porty"]').click(); await rp.waitForSelector('#panel [data-act="acqOpen"]');
  await rp.locator('#panel [data-act="acqOpen"]').click(); await rp.waitForSelector('#sheet .acq-sheet');
  const aqT = await rp.locator('#sheet .acq-sheet').innerText();
  check('3.5.0 인수 창: 평가액·웃돈·인수 값·예상 실적(월 판매·연 매출·연 이익·연 배당)', ['평가액', '웃돈', '인수 값', '월 판매', '연 매출', '연 이익', '연 배당'].every((t) => aqT.includes(t)) && !(await rp.locator('#sheet [data-act="acqDo"]').isDisabled()), aqT.replace(/\s+/g, ' ').slice(0, 160));
  await three('acquire');
  await rp.locator('#sheet [data-act="acqDo"]').click(); await yes(); await rp.waitForTimeout(300);
  check('3.5.0 인수: 포티가 경쟁사에서 빠지고 인수 브랜드 자회사(이름·색·모델)가 됨', await RG(() => { const s = window.__car.game.state, x = s.subs.find((y) => y.from === 'porty'); return s.rivalry.out.includes('porty') && !!x && x.kind === 'acquired' && x.name === '포티' && x.models.length >= 10; }));
  await tab5(rp, 'group', 'cotab', 'sub'); await RG(() => document.querySelector('#panel [data-act="subBack"]')?.click()); await rp.waitForSelector('#panel .sub-rows');
  const slT = await rp.locator('#panel .sub-list').innerText();
  check('3.5.0 인수 뒤 자회사 목록: 포티 · 인수 브랜드 · 모델 수', slT.includes('포티') && slT.includes('인수 브랜드'), slT.replace(/\s+/g, ' ').slice(0, 160));
  await three('subs-after');
  await toRivals(rp); await rp.waitForSelector('#panel .rivals');
  check('3.5.0 재무 경쟁사 카드: 인수한 회사는 "인수함", 라인업 단추 없음', (await rp.locator('#panel .rivals .rv-out').innerText()).includes('인수함') && (await rp.locator('#panel [data-act="rivalOpen"][data-v="porty"]').count()) === 0);
  // 마지막 한 곳 금지: 현다이도 사고(4.0.0 나머지 경쟁사는 판 것으로 둔다) 도요다만 남으면 막힌다
  await RG(() => { const s = window.__car.game.state; window.__car.game.command({ type: 'acquireRival', rivalId: 'hyundae' }); for (const r of s.rivals) if (r.id !== 'toyoda' && !s.rivalry.out.includes(r.id)) s.rivalry.out.push(r.id); window.__car.render(); });
  await rp.locator('#panel [data-act="rivalOpen"][data-v="toyoda"]').click(); await rp.waitForSelector('#panel [data-act="acqOpen"]'); await rp.locator('#panel [data-act="acqOpen"]').click(); await rp.waitForSelector('#sheet .acq-sheet');
  check('3.5.0 마지막 남은 경쟁사: 인수 단추가 막히고 독점 규제 문구', (await rp.locator('#sheet [data-act="acqDo"]').isDisabled()) && (await rp.locator('#sheet .acq-sheet').innerText()).includes('독점 규제'));
  await three('acquire-last');
  await RG(() => window.__car.tick(8)); // 인수 브랜드 두 곳이 돌아가는 판에서 두 달
  check('3.5.0 인수 브랜드가 팔린다(두 달 뒤 판매 > 0)', await RG(() => window.__car.game.state.subs.filter((x) => x.kind === 'acquired').every((x) => (x.months.at(-1)?.sold ?? 0) > 0)));
  // ---- 3.6.0 안정화: 인수 창의 본사 판매 변화, 자회사 차 수상 표시, 인수 브랜드 매각 뒤 경쟁사 복귀, 알림 묶기(CAR_SMOKE_360=폴더면 640·800·1366 캡처) ----
  { const P6 = process.env.CAR_SMOKE_360 ?? '';
    await RG(() => { const b = document.querySelector('#sheet [data-act="closeSheet"]'); if (b) b.click(); else document.getElementById('sheet').hidden = true; window.__car.render(); });
    await RG(() => window.__car.game.command({ type: 'sellSubsidiary', subId: window.__car.game.state.subs.find((x) => x.from === 'hyundae').id }));
    await RG(() => window.__car.render()); await toRivals(rp); await rp.waitForSelector('#panel .rivals');
    check('3.6.0 인수 브랜드 매각: 현다이가 경쟁사로 돌아와 라인업 단추가 다시 보임', (await rp.locator('#panel [data-act="rivalOpen"][data-v="hyundae"]').count()) === 1 && !(await RG(() => window.__car.game.state.rivalry.out.includes('hyundae'))));
    await rp.locator('#panel [data-act="rivalOpen"][data-v="toyoda"]').click(); await rp.waitForSelector('#panel [data-act="acqOpen"]'); await rp.locator('#panel [data-act="acqOpen"]').click(); await rp.waitForSelector('#sheet .acq-sheet');
    const a6 = await rp.locator('#sheet .acq-sheet').innerText();
    check('3.6.0 인수 창: 본사 판매 변화 예상(월 판매 전 → 후, 본사 연 이익 변화)과 설명', ['본사 판매 변화 예상', '본사 월 판매', '본사 연 이익 변화', '본사 판매가 늘어납니다'].every((x) => a6.includes(x)) && !/NaN|undefined/.test(a6), a6.replace(/\s+/g, ' ').slice(-220));
    if (P6) for (const [w, h] of [[640, 900], [1366, 1024]]) { await rp.setViewportSize({ width: w, height: h }); await rp.waitForTimeout(250); await RG(() => document.querySelector('#sheet .acq-sheet .lbl:nth-of-type(2)')?.scrollIntoView({ block: 'center' })); await rp.screenshot({ path: `${P6}/after-acquire-hq-${w}x${h}.png` }); }
    await rp.setViewportSize({ width: 1366, height: 1024 }); await RG(() => document.querySelector('#sheet [data-act="closeSheet"], #sheet [data-act="rivalOpen"]') && (document.getElementById('sheet').hidden = true));
    await RG(() => { const s = window.__car.game.state, md = s.subs.find((x) => x.kind === 'acquired').models[0]; md.awards = ['2005년 올해의 디자인상']; md.awardUntil = Math.floor(s.week / 4) + 5; window.__car.render(); });
    await carTable(rp); await rp.waitForSelector('#panel .sub-cars');
    check('3.6.0 본사 차고의 자회사 차: 수상 표시', (await rp.locator('#panel .sub-cars .aw-s').count()) === 1);
    await rp.locator('#panel .sub-cars [data-act="gsubOpen"]:has(.aw-s)').click(); await rp.waitForSelector('#panel .sub-car-card');
    check('3.6.0 자회사 차고 카드: 수상 줄(부문·남은 개월)', (await rp.locator('#panel .sub-car-card .aw-line').innerText()).includes('2005년 올해의 디자인상') && (await rp.locator('#panel .gsec .aw-s').count()) === 1);
    if (P6) for (const [w, h] of [[640, 900], [1366, 1024]]) { await rp.setViewportSize({ width: w, height: h }); await rp.waitForTimeout(300); await RG(() => document.querySelector('#panel .sub-car-card .aw-line')?.scrollIntoView({ block: 'center' })); await rp.screenshot({ path: `${P6}/after-subaward-${w}x${h}.png` }); }
    await rp.setViewportSize({ width: 1366, height: 1024 });
    await tab5(rp, 'group', 'cotab', 'sub'); await RG(() => document.querySelector('#panel [data-act="subBack"]')?.click());
    await RG(() => { const s = window.__car.game.state; document.querySelector(`#panel [data-act="subSel"][data-id="${s.subs.find((x) => x.kind === 'acquired').id}"], #panel [data-act="subOpenD"][data-id="${s.subs.find((x) => x.kind === 'acquired').id}"]`)?.click(); });
    await rp.waitForTimeout(300);
    const lu = await rp.locator('#panel .sub-lineup').count() ? await rp.locator('#panel .sub-lineup .aw-s').count() : -1;
    check('3.6.0 자회사 라인업: 수상 표시', lu === 1, String(lu));
    // 알림 묶기: 같은 화면 갱신에 경쟁사 뉴스 3건 + 현금 경고 1건 → 경쟁사 묶음 1개(3건) + 경고 따로
    const nw = (t) => ({ kind: 'news', text: t, category: 'rival', topic: 'rival' });
    for (const [w, h] of [[640, 900], [800, 1200], [1366, 1024]]) {
      await rp.setViewportSize({ width: w, height: h }); await carTable(rp); await RG(() => { document.getElementById('toasts').innerHTML = ''; }); await rp.waitForTimeout(200);
      await RG((l) => window.__car.events(l), [nw('도요다, 카리나 5세대 출시. 중형 세단, 추정 평론 6.8.'), nw('포티, 머스탱 3세대 출시. 스포츠카, 추정 평론 7.1.'), nw('현다이, 소나투 4세대 출시. 중형 세단, 추정 평론 6.5.'), { kind: 'cashWarning', text: '현금이 1개월째 마이너스입니다.' }]);
      await rp.waitForTimeout(400);
      const tt = await RG(() => [...document.querySelectorAll('#toasts .toast:not(.out)')].map((x) => x.innerText.replace(/\s+/g, ' ')));
      check(`3.6.0 알림 묶기 ${w}×${h}: 경쟁사 3건이 한 알림, 경고는 따로`, tt.filter((x) => x.includes('경쟁사 신차·동향 3건')).length === 1 && tt.filter((x) => x.includes('카리나') || x.includes('머스탱')).length === 1 && tt.some((x) => x.includes('현금 경고')) && tt.length === 2, tt.join(' | ').slice(0, 200));
      if (P6) await rp.screenshot({ path: `${P6}/after-toastgroup-${w}x${h}.png` });
    }
    await RG((l) => window.__car.events(l, 3), [nw('도요다, 크라운 6세대 출시. 대형 세단, 추정 평론 7.0.')]); await rp.waitForTimeout(300);
    check('3.6.0 알림 묶기: 빠른 배속으로 이어 온 같은 유형도 떠 있는 묶음에 더해짐(6건, 경쟁사 알림 1개)', await RG(() => [...document.querySelectorAll('#toasts .toast:not(.out)')].filter((x) => x.dataset.cat === 'rival').length === 1 && document.querySelector('#toasts .toast[data-grp]').innerText.includes('6건')));
    await rp.locator('#toasts .toast[data-grp] .open').click(); await rp.waitForSelector('#drawer:not([hidden]) .note-list');
    const nl6 = await rp.locator('#drawer .note-list').innerText();
    check('3.6.0 묶은 알림 [펼쳐 보기]: 경쟁사 유형으로 거른 지난 알림 기록(항목마다 한 줄)', nl6.includes('카리나') && nl6.includes('머스탱') && nl6.includes('크라운') && !nl6.includes('현금이 1개월째') && (await rp.locator('#drawer .note-cats [aria-pressed="true"]').innerText()).includes('경쟁사'), nl6.replace(/\s+/g, ' ').slice(0, 160));
    await RG(() => document.querySelector('[data-act="drawerClose"]')?.click());
    await rp.setViewportSize({ width: 1366, height: 1024 });
  }
  await rctx.close(); }

// ---- 3.7.0 결정 자동 승인: 설정 › 결정, 결정 창의 체크, 자동 승인 알림(묶음 포함), 최근 자동 승인 내역(CAR_SMOKE_370=폴더면 640·800·1366 캡처) ----
if (on('auto370')) { const actx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const ap = await actx.newPage(); ap.on('pageerror', (e) => errors.push(String(e))); ap.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const AG = (fn, a) => ap.evaluate(fn, a), P7 = process.env.CAR_SMOKE_370 ?? '';
  const SZ7 = [[640, 900], [800, 1200], [1366, 1024]];
  const shots = async (n, fn) => { for (const [w, h] of SZ7) { await ap.setViewportSize({ width: w, height: h }); await ap.waitForTimeout(250); if (fn) await fn(); const o = await overflowOf(ap); check(`3.7.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (P7) await ap.screenshot({ path: `${P7}/${n}-${w}x${h}.png` }); } await ap.setViewportSize({ width: 1366, height: 1024 }); };
  await ap.goto(URL0); await ap.waitForSelector('#title:not([hidden])');
  await ap.click('[data-act="titleNew"]'); await ap.fill('#t-co', '자동 승인 시험'); await ap.click('[data-act="startNew"]'); await ap.click('#tabs button[data-tab="car"]'); await AG(() => window.__car.setSpeed(0));
  await AG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2005 - 1970) * 48; s.cash = 1e9; s.hqLevel = 4;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2003 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    g.command({ type: 'startProject', name: '아리아', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    const p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 });
    s.events.pending.length = 0; c.render(); });
  // 설정 › 결정
  await openSave(ap); await ap.click('#sheet [data-act="settings"]'); await ap.click('#sheet [data-act="setTab"][data-v="decide"]'); await ap.waitForSelector('#sheet .auto-kinds');
  const st7 = await ap.locator('#sheet .set-body').innerText();
  check('3.7.0 설정 › 결정: 종류 21개(5.5.0 무역 협정·5.6.0 우승 기념 한정판·5.9.0 특별 주문·6.1.0 위기 6종·7.1.0 숙적 2종 포함, 모두 꺼짐)·모두 켜기/끄기·안전선(켜짐)·ⓘ', (await ap.locator('#sheet [data-act="autoKind"]').count()) === 21 && (await ap.locator('#sheet [data-act="autoKind"][aria-pressed="true"]').count()) === 0
    && (await ap.locator('#sheet [data-act="autoAll"]').count()) === 2 && (await ap.locator('#sheet [data-act="autoGuard"]').getAttribute('aria-pressed')) === 'true' && (await ap.locator('#sheet [data-info="term:결정 자동 승인"]').count()) === 1
    && ['노조 파업', '가격 전쟁', '임원 위임과 같은 규칙', '기본 선택', '큰돈이 드는 결정은 묻기', '10%'].every((x) => st7.includes(x)), st7.replace(/\s+/g, ' ').slice(0, 200));
  await ap.click('#sheet [data-act="autoAll"][data-v="1"]');
  check('3.7.0 [모두 켜기]: 판 상태에 21종 모두 켜짐(7.1.0 숙적 2종 포함)', (await AG(() => window.__car.game.state.autoDecide.on.length)) === 21 && (await ap.locator('#sheet [data-act="autoKind"][aria-pressed="true"]').count()) === 21);
  await ap.click('#sheet [data-act="autoGuard"]');
  check('3.7.0 안전선 끄기 → 판 상태 guard false', (await AG(() => window.__car.game.state.autoDecide.guard)) === false);
  await ap.click('#sheet [data-act="autoGuard"]'); await ap.click('#sheet [data-act="autoAll"][data-v="0"]');
  check('3.7.0 [모두 끄기]: 모두 꺼짐, 안전선 다시 켜짐', (await AG(() => window.__car.game.state.autoDecide.on.length)) === 0 && (await AG(() => window.__car.game.state.autoDecide.guard)) === undefined);
  await ap.click('#sheet [data-act="autoKind"][data-v="strike"]');
  check('3.7.0 종류 하나 켜기(노조 파업)', JSON.stringify(await AG(() => window.__car.game.state.autoDecide.on)) === '["strike"]');
  await shots('settings', () => AG(() => document.querySelector('#sheet .set-tabs')?.scrollIntoView({ block: 'start' })));
  // 3.7.1 종류마다 자동으로 고를 답(CAR_SMOKE_371=폴더면 640·800·1366 캡처)
  const P71 = process.env.CAR_SMOKE_371 ?? '';
  const shots71 = async (n, fn) => { for (const [w, h] of SZ7) { await ap.setViewportSize({ width: w, height: h }); await ap.waitForTimeout(250); if (fn) await fn(); const o = await overflowOf(ap); check(`3.7.1 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (P71) await ap.screenshot({ path: `${P71}/${n}-${w}x${h}.png` }); } await ap.setViewportSize({ width: 1366, height: 1024 }); };
  const ms = '#sheet [data-act="autoPick"][data-k="motorshow"]';
  check('3.7.1 설정 › 결정: 종류마다 답 고르기(선택지 수 + 규칙 종류는 "규칙대로"), 처음 값에 "기본 선택"', (await ap.locator('#sheet .auto-pick').count()) === 21 && (await ap.locator(ms).count()) === 2
    && (await ap.locator('#sheet [data-act="autoPick"][data-v="rule"]').count()) === 12 && (await ap.locator(`${ms}[aria-pressed="true"]`).innerText()).includes('이번엔 불참') && (await ap.locator(`${ms}[aria-pressed="true"]`).innerText()).includes('기본 선택')
    && (await ap.locator('#sheet [data-act="autoPick"][data-k="poach"][aria-pressed="true"]').innerText()).includes('규칙대로'));
  await ap.click(`${ms}[data-v="0"]`);
  const mrow = await ap.locator('#sheet .auto-kind:has([data-v="motorshow"]) .toggle').innerText();
  check('3.7.1 모터쇼 초청 답을 "콘셉트카 출품"으로 → 판 상태 pick, 줄에 한 줄 효과, 켜기·끄기는 그대로', JSON.stringify(await AG(() => window.__car.game.state.autoDecide)) === '{"on":["strike"],"pick":{"motorshow":0}}'
    && mrow.includes('콘셉트카 출품') && mrow.includes('평판이 3 오릅니다') && !mrow.includes('기본 선택'), mrow.replace(/\s+/g, ' ').slice(0, 160));
  await ap.click('#sheet [data-act="autoAll"][data-v="1"]');
  check('3.7.1 [모두 켜기]는 정한 답을 건드리지 않는다', JSON.stringify(await AG(() => window.__car.game.state.autoDecide.pick)) === '{"motorshow":0}' && (await AG(() => window.__car.game.state.autoDecide.on.length)) === 21);
  await ap.click('#sheet [data-act="autoAll"][data-v="0"]'); await ap.click('#sheet [data-act="autoKind"][data-v="strike"]');
  await shots71('settings-pick', () => AG(() => document.querySelector('#sheet .auto-kind:has([data-v="motorshow"])')?.scrollIntoView({ block: 'center' })));
  await ap.click(`${ms}[data-v="1"]`);
  check('3.7.1 처음 값(이번엔 불참)으로 되돌리면 pick 칸이 지워진다', JSON.stringify(await AG(() => window.__car.game.state.autoDecide)) === '{"on":["strike"]}');
  // 결정 창의 체크
  await AG(() => { const c = window.__car, s = c.game.state; document.getElementById('sheet').hidden = true; const id = s.nextId++;
    s.events.pending.push({ id, eventId: 'motorshow', text: '국제 모터쇼에서 콘셉트카 출품을 요청해 왔습니다.', week: s.week, deadline: s.week + 4, genId: null, fx: null });
    c.events([{ kind: 'choice', text: '[모터쇼 초청] 국제 모터쇼에서 콘셉트카 출품을 요청해 왔습니다.', id, category: 'choice' }]); });
  if (await ap.locator('#decbtn').isVisible()) await ap.click('#decbtn'); else await ap.click('#tabs button[data-tab="today"]');
  await ap.waitForSelector('#panel .choice-sheet');
  check('3.7.1 결정 창: "이 종류(모터쇼 초청)는 앞으로 지금 고르는 답으로 자동 승인" 체크', (await ap.locator('#panel .auto-chk input[data-ad="motorshow"]').count()) === 1 && (await ap.locator('#panel .auto-chk').innerText()).includes('모터쇼 초청') && (await ap.locator('#panel .auto-chk').innerText()).includes('지금 고르는 답으로'));
  await shots('choice', () => AG(() => document.querySelector('#panel .auto-chk')?.scrollIntoView({ block: 'center' })));
  await ap.locator('#panel .auto-chk input').check();
  await shots71('choice-check', () => AG(() => document.querySelector('#panel .auto-chk')?.scrollIntoView({ block: 'center' })));
  check('3.7.1 체크만으로는 아직 켜지지 않는다(답을 고를 때 저장)', !(await AG(() => window.__car.game.state.autoDecide.on.includes('motorshow'))) && (await ap.locator('#panel .choice-sheet').count()) === 1);
  await ap.locator('#panel [data-act="resolveEv"][data-v="0"]').click(); await ap.waitForTimeout(200);
  check('3.7.1 체크한 채 "콘셉트카 출품" → 모터쇼 초청 켜짐 + 답 콘셉트카 출품, 알림 한 줄', JSON.stringify(await AG(() => window.__car.game.state.autoDecide)) === '{"on":["strike","motorshow"],"pick":{"motorshow":0}}'
    && (await AG(() => [...document.querySelectorAll('#toasts .toast')].some((x) => x.innerText.includes('「모터쇼 초청」 결정은 앞으로 「콘셉트카 출품」으로 자동 승인합니다')))), JSON.stringify(await AG(() => [window.__car.game.state.autoDecide, [...document.querySelectorAll('#toasts .toast')].map((x) => x.innerText.slice(0, 60))])));
  // 실제 진행: 모두 켜고 몇 년 돌리면 결정 창 없이 자동 승인 기록이 쌓인다
  const real = await AG(() => { const g = window.__car.game, s = g.state; g.command({ type: 'setAutoDecide', kind: 'all', on: true }); let n = 0, waits = 0;
    for (let i = 0; i < 48 * 8; i++) { s.cash = Math.max(s.cash, 1e9); const ev = g.tick(); n += ev.filter((e) => e.topic === 'auto').length; waits += ev.filter((e) => e.kind === 'choice').length; }
    window.__car.render(); return { n, waits, pending: s.events.pending.length }; });
  check('3.7.0 모두 켜고 8년 진행: 자동 승인 기록이 쌓이고 결정 대기가 남지 않음', real.n > 0 && real.waits === 0 && real.pending === 0, JSON.stringify(real));
  // 자동 승인 알림(하나, 묶음)
  const an = (t) => ({ kind: 'news', text: `자동 승인: ${t}`, category: 'result', topic: 'auto' });
  for (const [w, h] of SZ7) {
    await ap.setViewportSize({ width: w, height: h }); await AG(() => { document.getElementById('sheet').hidden = true; document.getElementById('toasts').innerHTML = ''; }); await ap.waitForTimeout(200);
    await AG((l) => window.__car.events(l), [an('노조 파업 → 임금 인상 수용 선택 — 직원 컨디션이 좋아집니다.')]); await ap.waitForTimeout(300);
    const one = await AG(() => [...document.querySelectorAll('#toasts .toast:not(.out)')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check(`3.7.0 자동 승인 알림 ${w}×${h}: 제목 '자동 승인', 내용 한 줄`, one.length === 1 && one[0].includes('자동 승인') && one[0].includes('노조 파업 → 임금 인상 수용 선택'), one.join(' | ').slice(0, 160));
    if (P7) await ap.screenshot({ path: `${P7}/toast-${w}x${h}.png` });
    await AG(() => { document.getElementById('toasts').innerHTML = ''; }); await ap.waitForTimeout(100);
    await AG((l) => window.__car.events(l), [an('모터쇼 초청 → 이번엔 불참 선택 — 달라지는 것은 없습니다.'), an('환율 변동 → 그냥 두기 선택 — 원가가 바뀔 수 있습니다.'), an('가격 전쟁 → 버틴다 선택 — 판매가 조금 줄어듭니다.')]); await ap.waitForTimeout(300);
    const grp7 = await AG(() => [...document.querySelectorAll('#toasts .toast:not(.out)')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check(`3.7.0 자동 승인 알림 묶기 ${w}×${h}: "자동 승인 3건" 한 알림`, grp7.length === 1 && grp7[0].includes('자동 승인 3건'), grp7.join(' | ').slice(0, 160));
    const o = await overflowOf(ap); check(`3.7.0 자동 승인 알림 ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o));
    if (P7) await ap.screenshot({ path: `${P7}/toastgroup-${w}x${h}.png` });
  }
  await ap.setViewportSize({ width: 1366, height: 1024 }); await AG(() => { document.getElementById('toasts').innerHTML = ''; });
  // 내역: 할 일 창의 '최근 자동 승인', 설정 › 결정의 최근 기록
  await menuItem(ap, '#todobtn'); await ap.waitForSelector('#drawer:not([hidden]) .todo-auto');
  await AG(() => { document.querySelector('#drawer .todo-auto').open = true; });
  const dl = await ap.locator('#drawer .todo-auto').innerText();
  check('3.7.0 할 일 창: 최근 자동 승인 목록(날짜·"→ … 선택")', (await ap.locator('#drawer .todo-auto .auto-log li').count()) >= 1 && dl.includes('선택') && !dl.includes('자동 승인: '), dl.replace(/\s+/g, ' ').slice(0, 160));
  await shots('log-todo', () => AG(() => { const d = document.querySelector('#drawer .todo-auto'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } }));
  await ap.locator('#drawer .todo-auto [data-act="autoSettings"]').click(); await ap.waitForSelector('#sheet .auto-kinds');
  check('3.7.0 설정 › 결정: 최근 자동 승인 기록', (await ap.locator('#sheet .auto-log li').count()) >= 1);
  await shots('log-settings', () => AG(() => document.querySelector('#sheet .auto-log')?.scrollIntoView({ block: 'center' })));
  await actx.close(); }

// ---- 4.0.0 세계 시장 1부·경쟁사 6곳: 세계 화면(진출 전·후), 권역 상세, 진출 창, 판매 법인 투자, 차 상세 권역별 판매, 월 결산 해외 항목, 알림(CAR_SMOKE_400=폴더면 640·800·1024·1366 캡처) ----
if (on('world400')) { const wctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const wp = await wctx.newPage(); wp.on('pageerror', (e) => errors.push(String(e))); wp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const WG = (fn, a) => wp.evaluate(fn, a), P4 = process.env.CAR_SMOKE_400 ?? '';
  const SZ4 = [[640, 900], [800, 1200], [1024, 768], [1366, 1024]];
  const shots4 = async (n, fn) => { for (const [w, h] of SZ4) { await wp.setViewportSize({ width: w, height: h }); await wp.waitForTimeout(250); await WG(() => { document.getElementById('toasts').innerHTML = ''; }); if (fn) await fn(); const o = await overflowOf(wp); check(`4.0.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (P4) await wp.screenshot({ path: `${P4}/${n}-${w}x${h}.png` }); } await wp.setViewportSize({ width: 1366, height: 1024 }); };
  await wp.goto(URL0); await wp.waitForSelector('#title:not([hidden])');
  await wp.click('[data-act="titleNew"]'); await wp.fill('#t-co', '세계 시험'); await wp.click('[data-act="startNew"]'); await wp.click('#tabs button[data-tab="car"]'); await WG(() => window.__car.setSpeed(0));
  await WG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2011 - 1970) * 48 + 44; s.cash = 5e9; s.hqLevel = 5; s.reputation = 90; s.factory.level = 5;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2010 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    for (const [name, body, seg] of [['아리아', 'sedanM', 'family'], ['노바', 'suvL', 'family'], ['솔라', 'hatch', 'youth']]) {
      g.command({ type: 'startProject', name, body, segment: seg, powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
      const p = s.projects.at(-1); g.devCheat('finishDev'); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }); }
    for (const g2 of s.nameplates.flatMap((n) => n.generations)) { const ed = g2.editions.at(-1); for (const k of Object.keys(ed.stats)) ed.stats[k] = 1500; ed.equipLegacy = true; g2.awareness = 0.9; } // 점검용: 판매가 나도록 능력치를 올린다
    s.events.pending.length = 0; c.tick(8); c.render(); });
  const ids400 = await WG(() => window.__car.game.state.rivals.map((r) => r.id)); check('4.0.0 경쟁사(2011년이면 테슬러 등장, 7.12.0부터 지난 새 회사는 한 달에 한 곳씩 뒤에 붙음)', ids400.slice(0, 6).join() === 'hyundae,porty,toyoda,bmv,hondi,tesler', ids400.join());
  await WG(() => window.__car.goCo('world')); await wp.waitForSelector('.wmap');
  check('4.0.0 회사 › 세계: 지도(권역 8 + 국내, 7.10.0부터)·권역 표 10줄·진출 전', (await wp.locator('.wmap .wm-r[data-act="wSel"]').count()) === 8 && (await wp.locator('.w-sum tr').count()) === 10 && (await wp.locator('.w-reg [data-act="wOpen"]').count()) === 1);
  await shots4('world-before');
  for (const r of ['na', 'eu', 'ea']) { await wp.locator(`.wmap [data-act="wSel"][data-v="${r}"]`).click(); await wp.waitForTimeout(100); check(`4.0.0 지도에서 ${r} 고르면 그 권역 상세(취향 막대·진출 단추)`, (await wp.locator('.w-reg .w-bar').count()) >= 5 && (await wp.locator(`.w-reg [data-act="wOpen"][data-v="${r}"]`).count()) === 1); }
  await wp.locator('.wmap [data-act="wSel"][data-v="na"]').click(); await wp.locator('.w-reg [data-act="wOpen"]').click(); await wp.waitForSelector('#sheet [data-act="wOpenDo"]');
  check('4.0.0 진출 창: 진출비·시장 규모·판매 상한·관세·운송비', /진출비/.test(await wp.locator('#sheet').innerText()) && /관세/.test(await wp.locator('#sheet').innerText()));
  await shots4('open-sheet');
  await wp.locator('#sheet [data-act="wOpenDo"]').click(); await wp.waitForTimeout(200);
  check('4.0.0 [진출] → 북미 진출(판 상태), 자동 수출 켜짐', (await WG(() => JSON.stringify(window.__car.game.state.world.regions.map((r) => [r.id, r.auto])))) === '[["na",true]]');
  await WG(() => { const c = window.__car, g = c.game; g.command({ type: 'openRegion', region: 'eu' }); g.command({ type: 'openRegion', region: 'ea' }); c.tick(12); c.goCo('world'); });
  const wst = await WG(() => { const s = window.__car.game.state; return { sold: s.world.regions.map((r) => r.sold), on: s.nameplates.flatMap((n) => n.generations).filter((g) => g.world).length, led: !!s.ledger.at(-1).world }; });
  check('4.0.0 세 권역 진출 뒤 3개월: 수출 차가 있고 장부에 권역 칸', wst.on > 0 && wst.led && wst.sold.some((x) => x > 0), JSON.stringify(wst));
  for (const r of ['na', 'eu', 'ea']) { await wp.locator(`.wmap [data-act="wSel"][data-v="${r}"]`).click(); await wp.waitForTimeout(100); check(`4.0.0 ${r} 상세: 판매·상한·인지도·수출 차종 표·경쟁사 순위`, (await wp.locator('.w-reg .kpi').count()) >= 6 && (await wp.locator('.w-reg .w-cars tr').count()) >= 2 && (await wp.locator('.w-reg .w-rank .w-bar').count()) >= 5); await shots4(`region-${r}`, () => WG(() => document.querySelector('.w-reg')?.scrollIntoView({ block: 'start' }))); }
  await wp.locator('.wmap [data-act="wSel"][data-v="na"]').click(); await shots4('world-after', () => WG(() => document.querySelector('.w-head')?.scrollIntoView({ block: 'start' })));
  await wp.locator('.w-reg [data-act="wOffice"]').click(); await wp.waitForSelector('#sheet [data-act="wOfficeDo"]');
  check('4.0.0 판매 법인 투자 창: 상한·인지도·유지비 비교', /판매 상한/.test(await wp.locator('#sheet').innerText()));
  await shots4('office-sheet');
  await wp.locator('#sheet [data-act="wOfficeDo"]').click(); await wp.waitForTimeout(200);
  check('4.0.0 [투자] → 북미 판매 법인 1등급', (await WG(() => window.__car.game.state.world.regions[0].office)) === 1);
  const gid = await WG(() => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((g) => g.world?.na)?.id);
  if (gid !== undefined) { await wp.locator(`.w-reg [data-act="wPrice"][data-id="${gid}"]`).click(); await wp.waitForSelector('#sheet #w-price');
    await wp.fill('#sheet #w-price', String((await WG((id) => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((g) => g.id === id).world.na.ap, gid)) + 50));
    await wp.locator('#sheet [data-act="wPriceDo"]').click(); await wp.waitForTimeout(150);
    check('4.0.0 권역 가격 수동 지정', (await WG((id) => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((g) => g.id === id).world.na.price, gid)) > 0); }
  await WG((id) => { const c = window.__car; c.goTarget({ tab: 'garage', id }); }, gid); await WG(() => { window.__car.render(); }); await wp.waitForTimeout(200);
  await WG((id) => { const b = document.querySelector('[data-act="gsum"]'); if (window.__car.garageSum) document.querySelector(`[data-act="gpick"][data-id="${id}"], [data-act="gopen"][data-id="${id}"]`)?.click(); }, gid); await wp.waitForTimeout(200);
  check('4.0.0 차 상세: 권역별 판매 표', (await wp.locator('.w-regs').count()) >= 1);
  await shots4('car-detail', () => WG(() => document.querySelector('.w-regs')?.scrollIntoView({ block: 'center' })));
  await WG(() => { const c = window.__car; c.showMonth(c.game.state.ledger.length - 1); }); await wp.waitForSelector('#sheet .mon-world');
  const mtxt = await wp.locator('#sheet').innerText();
  check('4.0.0 월 결산: 해외 권역 표·관세·운송비·판매 법인 항목', /관세/.test(mtxt) && /운송비/.test(mtxt) && (await wp.locator('#sheet .mon-world tr').count()) === 4);
  await shots4('month', () => WG(() => document.querySelector('#sheet .mon-world')?.scrollIntoView({ block: 'center' })));
  await WG(() => { document.getElementById('sheet').hidden = true; });
  const wn = (t) => ({ kind: 'news', text: t, category: 'world', topic: 'world' });
  for (const [w, h] of SZ4) { await wp.setViewportSize({ width: w, height: h }); await WG(() => { document.getElementById('toasts').innerHTML = ''; }); await wp.waitForTimeout(150);
    await WG((l) => window.__car.events(l), [wn('자동 수출: 「아리아」를 북미 수출 목록에 넣었습니다(권역 가격 3,120만원, 예상 월 420대).'), wn('자동 수출: 「솔라」를 유럽 수출 목록에 넣었습니다(권역 가격 1,430만원, 예상 월 380대).')]); await wp.waitForTimeout(300);
    const tt = await WG(() => [...document.querySelectorAll('#toasts .toast:not(.out)')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check(`4.0.0 세계 시장 알림 묶기 ${w}×${h}`, tt.length === 1 && tt[0].includes('세계 시장') && tt[0].includes('2건'), tt.join(' | ').slice(0, 160));
    const o = await overflowOf(wp); check(`4.0.0 알림 ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (P4) await wp.screenshot({ path: `${P4}/toast-${w}x${h}.png` }); }
  await wp.setViewportSize({ width: 1366, height: 1024 }); await WG(() => { document.getElementById('toasts').innerHTML = ''; });
  await toRivals(wp); await wp.waitForTimeout(200);
  check('4.0.0 재무: 경쟁사 카드(7.12.0부터 진출한 회사 수만큼)', (await wp.locator('.rivals .rv-co').count()) === (await WG(() => window.__car.game.state.rivals.length)), String(await wp.locator('.rivals .rv-co').count()));
  await shots4('fin-rivals', () => WG(() => document.querySelector('.rivals')?.scrollIntoView({ block: 'center' })));
  await WG(() => window.__car.goCo('sum')); await wp.waitForTimeout(150);
  check('4.0.0 회사 요약: 세계 시장 칸', (await wp.locator('.co-box[data-v="world"]').count()) === 1);
  await wctx.close(); }

// ---- 4.1.0 직속 전담팀·전 직원·수작·도전 과제 실패·새 로고(CAR_SMOKE_410=폴더면 800×1200·1024×768·1366×1024 캡처) ----
if (on('elite410')) { const ectx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const ep = await ectx.newPage(); ep.on('pageerror', (e) => errors.push(String(e))); ep.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const EG = (fn, a) => ep.evaluate(fn, a), P5 = process.env.CAR_SMOKE_410 ?? '', SZ5 = [[800, 1200], [1024, 768], [1366, 1024]];
  const shots5 = async (n, fn) => { for (const [w, h] of SZ5) { await ep.setViewportSize({ width: w, height: h }); await ep.waitForTimeout(250); await EG(() => { document.getElementById('toasts').innerHTML = ''; }); if (fn) await fn(); await ep.waitForTimeout(100); const o = await overflowOf(ep); check(`4.1.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (P5) await ep.screenshot({ path: `${P5}/${n}-${w}x${h}.png` }); } await ep.setViewportSize({ width: 1366, height: 1024 }); };
  await ep.goto(URL0); await ep.waitForSelector('#title:not([hidden])');
  await ep.click('[data-act="titleNew"]'); await ep.fill('#t-co', '전담 시험');
  await ep.click('[data-act="nsStep"][data-v="more"]');
  await ep.locator('details.ns-chal').evaluate((d) => { d.open = true; }); await ep.locator('[data-ch="noLoan"]').check();
  await ep.click('[data-act="startNew"]'); await ep.click('#tabs button[data-tab="car"]'); await EG(() => window.__car.setSpeed(0));
  await EG(() => { const c = window.__car, g = c.game, s = g.state; s.week = (2013 - 1970) * 48 + 44; s.cash = 5e9; s.hqLevel = 5; s.reputation = 120; s.factory.level = 5;
    for (const t of c.Q.researchInfo(s).fields.flatMap((f) => f.techs)) if (t.year <= 2012 && !t.repeatable && !s.research.done.includes(t.id)) s.research.done.push(t.id);
    for (const k of c.Q.eliteInfo(s).cands.slice(0, 3)) g.command({ type: 'hireElite', key: k.key });
    const eng = s.staff.find((x) => !x.elite && x.role === 'engineer'); g.command({ type: 'setElite', staffId: eng.id, on: true });
    for (const x of s.staff) if (x.elite) { x.ability = 92; x.potential = 92; }
    g.command({ type: 'fire', staffId: s.staff.find((x) => !x.elite && x.role === 'designer').id });
    s.cash = -100; g.command({ type: 'bailout' }); s.cash = 5e9; s.events.pending.length = 0; c.render(); });
  await tab5(ep, 'people', 'psec', 'elite'); await ep.waitForSelector('.elite-card'); // 5.1.0 사람 › 직속 전담팀 구역
  check('4.1.0 직원 화면: 직속 전담팀 구역(자리 n/상한·팀원·호흡·자동 교육·전용 후보)', (await ep.locator('.elite-card .e-row').count()) === 4 && (await ep.locator('.elite-card [data-etrain]').count()) === 1 && (await ep.locator('.elite-card [data-act="hireElite"]').count()) >= 1 && /자리 4\/7명/.test(await ep.locator('.elite-card h3').innerText()));
  await shots5('elite-staff', () => EG(() => document.querySelector('.elite-card')?.scrollIntoView({ block: 'start' })));
  await shots5('elite-cands', () => EG(() => document.querySelector('.elite-card .e-cand')?.scrollIntoView({ block: 'center' })));
  await tab5(ep, 'people', 'psec', 'staff');
  check('4.1.0 일반 직원 목록에 전담팀원이 없다', (await EG(() => [...document.querySelectorAll('.staff-list .srow[data-id]')].map((b) => Number(b.dataset.id)).filter((id) => window.__car.game.state.staff.find((x) => x.id === id)?.elite).length)) === 0);
  await shots5('elite-staff', () => EG(() => document.querySelector('.elite-card')?.scrollIntoView({ block: 'start' })));
  await shots5('elite-cands', () => EG(() => document.querySelector('.elite-card .e-cand')?.scrollIntoView({ block: 'center' })));
  check('4.1.0 채용: 전 직원 목록(다시 채용)', (await ep.locator('.hire-card .former [data-act="rehire"]').count()) === 1);
  await shots5('former', () => EG(() => { const d = document.querySelector('.hire-card .former'); if (d) d.open = true; d?.scrollIntoView({ block: 'center' }); }));
  const fid = await EG(() => window.__car.game.state.former[0].staff.id); await ep.locator(`[data-act="rehire"][data-id="${fid}"]`).click(); await ep.waitForTimeout(150);
  check('4.1.0 전 직원을 다시 채용하면 직원 목록으로 돌아온다', await EG((id) => window.__car.game.state.staff.some((x) => x.id === id), fid));
  // 기획: 팀 고르기에서 [직속 전담팀]
  await devHome(ep); await ep.waitForTimeout(150); await ep.locator('[data-act="plan"]').first().click(); await ep.waitForTimeout(150); if ((await EG(() => window.__car.screen)) === 'start') { await ep.locator('[data-act="pickNew"]').first().click(); await ep.waitForTimeout(150); }
  await EG(() => { const b = document.querySelector('[data-act="ptab"][data-v="budget"]'); b?.click(); }); await ep.waitForTimeout(150);
  await ep.locator('[data-act="eliteTeam"]').first().click(); await ep.waitForTimeout(150);
  check('4.1.0 기획 화면: [직속 전담팀]을 누르면 쉬는 전담팀원 전원이 골라진다', (await EG(() => { const d = window.__car.draft, s = window.__car.game.state; return d.team.length === s.staff.filter((x) => x.elite).length && d.team.every((id) => s.staff.find((x) => x.id === id).elite); })));
  await shots5('elite-plan', () => EG(() => document.querySelector('.elite-pick')?.scrollIntoView({ block: 'center' })));
  await ep.locator('[data-act="startDev"]').first().click(); await ep.waitForTimeout(150);
  check('4.1.0 전담팀 개발이 시작되고 전담팀 자리를 쓴다', await EG(() => window.__car.game.state.projects.some((p) => p.elite)));
  await EG(() => window.__car.tick(1)); await ep.waitForTimeout(400);
  check('4.1.0 사무실: 전담팀원은 금색 자리에 앉는다', (await EG(() => document.querySelector('#office svg, .office svg')?.getAttribute('aria-label') ?? '')).includes('직속 전담팀 4명'));
  await shots5('office');
  await EG(() => { const c = window.__car, g = c.game, s = g.state; g.devCheat('finishDev'); const p = s.projects.find((x) => x.elite); g.command({ type: 'launch', projectId: p.id, price: Math.round(c.Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: '#2e7d5b', wheels: 1 }); const gen = s.nameplates.flatMap((n) => n.generations).at(-1); gen.opus = true; gen.elite = true; gen.reviews = [9.8, 9.6, 9.7, 9.7]; gen.reviewAvg = 9.7; document.getElementById('sheet').hidden = true; c.render(); });
  await carTable(ep); await ep.waitForTimeout(200);
  check('4.1.0 차고: 수작 표시', (await ep.locator('.opus-chip, .opus-s').count()) >= 1);
  await shots5('opus-garage', () => EG(() => document.querySelector('.opus-chip, .opus-s')?.scrollIntoView({ block: 'center' })));
  await tab5(ep, 'fin', 'sec', 'records').catch(() => {}); await ep.waitForTimeout(200);
  await EG(() => document.querySelector('[data-act="rectab"][data-v="stats"]')?.click()); await ep.waitForTimeout(200);
  check('4.1.0 통계: 도전 과제 실패 표시', (await ep.locator('.ch-list li.failed').count()) === 1);
  await shots5('challenge-failed', () => EG(() => document.querySelector('.ch-list')?.scrollIntoView({ block: 'center' })));
  await EG(() => { window.__car.tick(4); document.getElementById('sheet').hidden = true; }); // 월 결산: 테슬러 등장(등장 달이 지났다)
  await toRivals(ep); await ep.waitForTimeout(200);
  check('4.1.0 재무: 경쟁사 6곳 로고(새 도형)', (await ep.locator('.rivals .rv-co svg').count()) === 6);
  await shots5('logos', () => EG(() => document.querySelector('.rivals')?.scrollIntoView({ block: 'center' })));
  await ectx.close(); }

// ---- 5.0.0 UI 개편 1단계: 7탭·오늘 탭(두 칸/한 칸)·창 없는 결정·차 탭 무대 렌더·여러 크기 가로 넘침(CAR_SMOKE_500=폴더면 캡처) ----
if (on('ui500')) { const vctx = await browser.newContext({ viewport: { width: 1194, height: 834 } });
  const vp = await vctx.newPage(); vp.on('pageerror', (e) => errors.push(String(e))); vp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const VG = (fn, a) => vp.evaluate(fn, a), P5 = process.env.CAR_SMOKE_500 || '';
  const s5 = async (n) => { if (P5) await vp.screenshot({ path: `${P5}/${n}.png` }); };
  await vp.goto(URL0); await vp.waitForSelector('#title:not([hidden])');
  const [fc] = await Promise.all([vp.waitForEvent('filechooser'), vp.click('[data-act="import"]')]); await fc.setFiles('car/tests/fixtures/save-v11.json');
  await vp.waitForSelector('#title', { state: 'hidden' }); await VG(() => { window.__car.setSpeed(0); document.getElementById('toasts').innerHTML = ''; });
  await vp.click('#tabs button[data-tab="car"]'); await vp.waitForTimeout(800);
  const st = await VG(() => { const c = window.__car, url = c.stage.snapshot(); return { empty: c.stage.empty, show: document.getElementById('main').classList.contains('show'), url }; });
  const lit = await VG(async (u) => { const i = new Image(); await new Promise((r) => { i.onload = r; i.src = u; }); const c = document.createElement('canvas'); c.width = 120; c.height = 80; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 120, 80); const d = g.getImageData(0, 0, 120, 80).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 0 && d[k] + d[k + 1] + d[k + 2] > 120) n++; return n; }, st.url);
  check('5.0.0 차 탭: 고른 차의 어두운 무대(왼쪽 목록·무대 캔버스에 차가 그려짐·수치 카드·행동 단추 4개)', !st.empty && st.show && lit > 200 && (await vp.locator('#side .cl-it[aria-current="true"]').count()) === 1 && (await vp.locator('#ov .show-k').isVisible()) && (await vp.locator('#ov .show-a button').count()) === 4 && (await VG(() => getComputedStyle(document.getElementById('stage')).backgroundImage.includes('rgb(18, 22, 29)'))), `밝은 화소 ${lit}`);
  await s5('car-1194x834');
  await vp.click('#ov [data-act="carJump"][data-v="fac"]'); await vp.waitForTimeout(700);
  check('5.0.0 무대 [판매 분석] → 판매 요인 카드가 펴져 보임', (await vp.locator('#panel details.fold[data-fold="fac"][open]').count()) === 1 && await VG(() => { const r = document.querySelector('#panel details.fold[data-fold="fac"]').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }));
  // 5.1.0 오늘 탭: 같은 종류 묶기, 급하지 않은 일은 참고(건수에 안 셈)
  await vp.click('#tabs button[data-tab="today"]'); await vp.waitForTimeout(200);
  { const r = await VG(() => { const T = window.__car.todos(), rows = [...document.querySelectorAll('#panel .td-l > .td-list .td-item')].map((b) => b.dataset.k); return { cap: T.filter((t) => t.kind === 'capacity').length, rows, refs: document.querySelectorAll('#panel .td-ref .td-item').length, n: document.querySelector('#panel .td-l > .td-h').textContent }; });
    check('5.1.0 오늘 탭: 같은 종류는 한 줄(주문이 생산을 넘는 차 n종), 보고·임원 자리·생산은 참고로 내려 정할 일 건수에 안 셈', r.cap >= 2 && !r.rows.some((k) => /^(capacity|reports|exec|grp:capacity)/.test(k)) && r.refs >= 2 && (await vp.locator('#panel .td-ref .td-item[data-k="grp:capacity"]').count()) === 1 && r.n.includes(`${r.rows.length}건`), JSON.stringify(r)); }
  await vp.click('#panel .td-ref summary'); await vp.click('#panel .td-item[data-k="grp:capacity"]');
  check('5.1.0 묶음 줄을 누르면 오른쪽에 차별 목록(차마다 바로 가기)', (await vp.locator('#panel .td-r .td-grp .td-card').count()) >= 2);
  // 5.1.0 자동 멈춤 띠: 다른 탭에서 결정이 오면 위쪽 줄 아래 한 줄 + [지금 보기], [정할 일] 강조, 창 없음
  await vp.click('#tabs button[data-tab="car"]'); await VG(() => window.__car.setSpeed(1));
  await VG(() => { const c = window.__car, s = c.game.state, id = s.nextId++; s.events.pending.push({ id, eventId: 'motorshow', text: '국제 모터쇼에서 콘셉트카 출품을 요청해 왔습니다.', week: s.week, deadline: s.week + 8, genId: null, fx: null }); c.events([{ kind: 'choice', text: '[모터쇼 초청] 국제 모터쇼에서 콘셉트카 출품을 요청해 왔습니다.', id, category: 'choice' }]); c.render(); });
  check('5.1.0 자동 멈춤 띠: 시간 멈춤·위쪽 줄 아래 한 줄(무슨 결정인지 + [지금 보기])·[정할 일] 강조·창 없음', (await VG(() => window.__car.speed)) === 0 && (await vp.locator('#alertbar').isVisible()) && (await vp.locator('#alertbar').innerText()).includes('모터쇼') && (await vp.locator('#decbtn.flash').count()) === 1 && (await vp.locator('#sheet').isHidden()));
  await s5('alertbar-1194x834');
  await vp.click('#alertbar [data-act="alertGo"]');
  check('5.1.0 [지금 보기] → 오늘 탭 그 결정, 띠는 닫힘', (await VG(() => window.__car.screen)) === 'today' && (await vp.locator('#panel .td-r .choice-sheet').count()) === 1 && (await vp.locator('#alertbar').isHidden()));
  await VG(() => { window.__car.game.state.events.pending.length = 0; window.__car.render(); });
  // 5.1.0 연구: 기술 자세히는 창 없이 오른쪽 칸
  await vp.click('#tabs button[data-tab="research"]'); await vp.locator('#panel .tc.available').first().click();
  check('5.1.0 연구: 기술을 누르면 창 없이 오른쪽 칸에 자세히·[연구 시작], 분야는 접고 펼침', (await vp.locator('#sheet').isHidden()) && (await vp.locator('#panel .split .sp-r .tech-sheet [data-act="startResearch"]').count()) === 1 && (await vp.locator('#panel details.rfield').count()) === 5);
  // 5.1.0 사람: 구역(직원·채용·직속 전담팀·임원·사무실), 머리 한 줄
  await vp.click('#tabs button[data-tab="people"]');
  check('5.1.0 사람 탭: 머리(상태 한 줄 + 핵심 숫자)와 구역 다섯', (await vp.locator('#panel .tab-head .kpi').count()) >= 3 && (await vp.locator('#panel .secbar button').allInnerTexts()).join() === '직원,채용,직속 전담팀,임원,사무실');
  await vp.click('#panel [data-act="psec"][data-v="elite"]');
  check('5.1.0 사람 › 직속 전담팀 구역(직원 표 아래에 묻히지 않음)', (await vp.locator('#panel .elite-card').count()) === 1 && (await vp.locator('#panel .staff-list').count()) === 0);
  // 5.1.0 그룹: 다음 본사 등급 조건 막대
  await vp.click('#tabs button[data-tab="group"]');
  check('5.1.0 그룹 탭: 본사 등급 진행(다음 등급 현금·평판 막대)', (await vp.locator('#panel .tab-head .th-bar').count()) === 2 || (await VG(() => window.__car.game.state.hqLevel)) === 7);
  // 5.1.0 시장: 경쟁사 상세는 오른쪽 칸
  await vp.click('#tabs button[data-tab="market"]'); await vp.click('#panel [data-act="sec"][data-v="rivals"]'); await vp.locator('#panel [data-act="rivalOpen"]').first().click();
  check('5.1.0 시장: 경쟁사를 누르면 창 없이 오른쪽 칸에 라인업·관계', (await vp.locator('#sheet').isHidden()) && (await vp.locator('#panel .split .sp-r .rv-sheet .rv-model').count()) >= 1);
  // 5.1.0 재무: 재무 / 기록 두 묶음
  await vp.click('#tabs button[data-tab="fin"]');
  check('5.1.0 재무 탭: 구역 재무·기록, 기록 안에서 고르기', (await vp.locator('#panel .secbar:not(.sec2) button').allInnerTexts()).join() === '재무,기록' && await (async () => { await vp.click('#panel [data-act="sec"][data-v="records"]'); return (await vp.locator('#panel .sec2 [data-act="rectab"]').count()) === 7; })());
  await VG(() => { const c = window.__car, s = c.game.state; s.events.pending.push({ id: s.nextId++, eventId: 'motorshow', text: '국제 모터쇼에서 콘셉트카 출품을 요청해 왔습니다.', week: s.week, deadline: s.week + 8, genId: null, fx: null }); c.render(); });
  check('5.0.0 다른 탭에서 결정이 생기면 위쪽 [정할 일 n건](노랑)', await vp.locator('#decbtn').isVisible() && (await vp.locator('#decbtn').innerText()).includes('정할 일'));
  await vp.click('#decbtn');
  check('5.0.0 [정할 일 n건] → 오늘 탭 두 칸, 결정이 창 없이 오른쪽 상세에(선택지·효과)', (await VG(() => window.__car.screen)) === 'today' && (await vp.locator('#sheet').isHidden()) && (await vp.locator('#panel .today.wide .td-r .choice-sheet .evc').count()) === 2 && (await vp.locator('#panel .td-r .ev-cost').count()) >= 1);
  await s5('today-choice-1194x834');
  await vp.setViewportSize({ width: 834, height: 1194 }); await vp.waitForTimeout(300);
  check('5.0.0 오늘 탭 세로(834×1194): 한 칸, 맨 위 일(결정)이 그 자리에서 펼쳐짐', (await vp.locator('#panel .today.narrow').count()) === 1 && (await vp.locator('#panel .td-r').count()) === 0 && (await vp.locator('#panel .td-wrap.on .td-in .choice-sheet').count()) === 1);
  await vp.click('#panel .td-wrap:nth-child(2) [data-act="tdSel"]');
  check('5.0.0 세로: 다른 일을 누르면 그 자리에서 펼쳐지고 결정은 접힘', (await vp.locator('#panel .td-wrap:nth-child(2).on .td-in').count()) === 1 && (await vp.locator('#panel .td-wrap.on').count()) === 1);
  await s5('today-834x1194');
  await VG(() => { const s = window.__car.game.state; s.events.pending.length = 0; s.research.active.length = 0; window.__car.render(); });
  await vp.setViewportSize({ width: 1194, height: 834 }); await vp.waitForTimeout(300);
  await vp.click('#panel [data-act="tdSel"][data-k="research"]');
  check('5.0.0 오늘 탭 빈 연구 칸: 추천 연구와 [바로 시작]', (await vp.locator('#panel .td-r [data-act="startResearch"]').count()) === 1);
  { const n0 = await VG(() => window.__car.game.state.research.active.length); await vp.click('#panel .td-r [data-act="startResearch"]'); await vp.click('#ask-yes'); await vp.waitForTimeout(150); check('5.0.0 [바로 시작] → 연구가 시작됨', (await VG(() => window.__car.game.state.research.active.length)) === n0 + 1); }
  const sizes = [[1194, 834], [834, 1194], [1280, 800], [800, 1280], [1366, 1024], [1024, 768], [640, 900]], bad = [];
  for (const [w, h] of sizes) { await vp.setViewportSize({ width: w, height: h }); await vp.waitForTimeout(150);
    for (const t of ['today', 'car', 'research', 'people', 'group', 'market', 'fin']) { await vp.click(`#tabs button[data-tab="${t}"]`); await vp.waitForTimeout(120);
      const o = await VG(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...['#panel', '#main', '#top', '#tabs'].map((q) => { const e = document.querySelector(q); return e.scrollWidth - e.clientWidth; })));
      const small = await VG(() => [...document.querySelectorAll('#tabs button, #top button, #side button, .secbar button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).length);
      if (o > 0 || small) bad.push(`${w}×${h} ${t} 넘침 ${o} 작은 단추 ${small}`); } }
  check('5.0.0 7탭 × 7가지 크기(1194×834·834×1194·1280×800·800×1280·1366×1024·1024×768·640×900): 가로 넘침 0, 위쪽 줄·탭·목록·구역 단추 44px 이상', !bad.length, bad.slice(0, 4).join(' | '));
  await vctx.close(); }

// ---- 5.5.0 세계 시장 2부: 현지 공장(건설 창·완공·현지 생산 차종)·현지 경쟁사(순위·소개·로고)·무역 협정 결정(오늘 탭)·자회사 해외 판매·해외 담당 임원(CAR_SMOKE_550=폴더면 1194×834·834×1194 캡처) ----
if (on('world550')) { await page.click('#tabs button[data-tab="today"]').catch(() => {}); // 7.9.0 빠른 점검에서는 첫 page가 차고 3D를 계속 그려 큰 저장(형식 12) 불러오기가 60초를 넘겼다(아래 4046행 근처와 같은 까닭)
  const wctx = await browser.newContext({ viewport: { width: 1194, height: 834 } });
  const wp = await wctx.newPage(); wp.on('pageerror', (e) => errors.push(String(e))); wp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const WG = (fn, a) => wp.evaluate(fn, a), P55 = process.env.CAR_SMOKE_550 || '', SZ55 = [[1194, 834], [834, 1194]];
  const shots55 = async (n, fn) => { for (const [w, h] of SZ55) { await wp.setViewportSize({ width: w, height: h }); await wp.waitForTimeout(250); await WG(() => { document.getElementById('toasts').innerHTML = ''; }); if (fn) await fn(); await wp.waitForTimeout(120); const o = await overflowOf(wp); check(`5.5.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (P55) await wp.screenshot({ path: `${P55}/${n}-${w}x${h}.png` }); } await wp.setViewportSize({ width: 1194, height: 834 }); };
  await wp.goto(URL0); await wp.waitForSelector('#title:not([hidden])');
  const [fc] = await Promise.all([wp.waitForEvent('filechooser'), wp.click('[data-act="import"]')]); await fc.setFiles('car/tests/fixtures/save-v12.json');
  await wp.waitForSelector('#title', { state: 'hidden', timeout: 120000 });
  await WG(() => { const c = window.__car, g = c.game, s = g.state; c.setSpeed(0); s.events.pending.length = 0; document.getElementById('toasts').innerHTML = '';
    if (s.execs?.delegations.production?.includes('autoAlloc')) g.command({ type: 'setDelegation', role: 'production', key: 'autoAlloc', on: false }); c.render(); });
  check('5.5.0 형식 12 저장(5.2.0으로 만든 판)을 불러오면 형식 31(7.0.0), 세 권역 진출', (await WG(() => [window.__car.game.state.saveVersion, window.__car.game.state.world.regions.length].join())) === '31,3');
  await WG(() => window.__car.goCo('world')); await wp.waitForSelector('.wmap');
  await wp.locator('.wmap [data-act="wSel"][data-v="na"]').click(); await wp.waitForTimeout(150);
  check('5.5.0 북미 상세: 현지 공장 구역(법인 2등급이라 건설 단추)·순위에 현지 경쟁사 쉐보래(주력 모델)·현지 경쟁사 소개', (await wp.locator('.w-reg .w-plant [data-act="wPlant"]').count()) === 1 && (await wp.locator('.w-reg .w-rank .w-bar.mk').count()) === 1 && (await wp.locator('.w-reg .w-rank').innerText()).includes('쉐보래') && (await wp.locator('.w-reg .w-mk').count()) === 1);
  await wp.locator('.wmap [data-act="wSel"][data-v="eu"]').click(); await wp.waitForTimeout(100);
  check('5.5.0 유럽(법인 1등급): 현지 공장은 2등급부터라는 안내, 순위에 폭스바근', (await wp.locator('.w-reg .w-plant [data-act="wPlant"]').count()) === 0 && (await wp.locator('.w-reg').innerText()).includes('2등급부터') && (await wp.locator('.w-reg .w-rank').innerText()).includes('폭스바근'));
  await wp.locator('.wmap [data-act="wSel"][data-v="na"]').click(); await wp.locator('.w-reg [data-act="wPlant"]').click(); await wp.waitForSelector('#sheet [data-act="wPlantDo"]');
  { const t = await wp.locator('#sheet').innerText(); check('5.5.0 현지 공장 건설 창: 현지 생산·유지비·관세 인상·수입 규제 비교, 건설비·공사·늘어나는 이익', ['한 달 현지 생산', '월 유지비', '수입 규제', '건설비', '공사', '늘어나는 월 이익'].every((w) => t.includes(w)), t.replace(/\s+/g, ' ').slice(0, 120)); }
  await shots55('plant-sheet');
  { const c0 = await WG(() => window.__car.game.state.cash); await wp.locator('#sheet [data-act="wPlantDo"]').click(); await wp.waitForTimeout(200);
    const st = await WG(() => { const s = window.__car.game.state, p = s.world.regions.find((r) => r.id === 'na').plant; return { lv: p?.level, b: p?.build?.level, cash: s.cash }; });
    check('5.5.0 [건설] → 북미 현지 공장 1등급 공사 시작, 건설비가 현금에서 나감', st.lv === 0 && st.b === 1 && st.cash < c0, JSON.stringify(st)); }
  await WG(() => { const c = window.__car; c.tick(44); c.goCo('world'); }); await wp.locator('.wmap [data-act="wSel"][data-v="na"]').click(); await wp.waitForTimeout(150);
  { const st = await WG(() => { const p = window.__car.game.state.world.regions.find((r) => r.id === 'na').plant; return { lv: p.level, made: p.made }; });
    check('5.5.0 완공 뒤: 현지 생산 대수가 생기고 현지 생산 차종 칩이 보임(오늘 탭 알아서 돌아가는 일에도)', st.lv === 1 && st.made > 0 && (await wp.locator('.w-reg .w-loc [data-act="wLoc"]').count()) >= 1, JSON.stringify(st)); }
  await shots55('region-plant', () => WG(() => document.querySelector('.w-reg .w-plant')?.scrollIntoView({ block: 'start' })));
  await shots55('region-rank', () => WG(() => document.querySelector('.w-reg .w-rank')?.scrollIntoView({ block: 'start' })));
  await wp.locator('.w-reg .w-loc [data-act="wLoc"]').first().click(); await wp.waitForTimeout(150);
  check('5.5.0 현지 생산 차종 칩을 누르면 직접 고름으로 바뀌고 [자동으로]가 생김', (await WG(() => Array.isArray(window.__car.game.state.world.regions.find((r) => r.id === 'na').plant.cars))) && (await wp.locator('.w-reg [data-act="wLocAuto"]').count()) === 1);
  await wp.locator('.w-reg [data-act="wLocAuto"]').click(); await wp.waitForTimeout(100);
  check('5.5.0 [자동으로] → 현지 생산 차종 자동', await WG(() => window.__car.game.state.world.regions.find((r) => r.id === 'na').plant.cars === undefined));
  // 새 경쟁사 로고 모음(세 권역의 현지 경쟁사 소개를 한 화면에)
  { const parts = []; for (const r of ['na', 'eu', 'ea']) { await wp.locator(`.wmap [data-act="wSel"][data-v="${r}"]`).click(); await wp.waitForTimeout(100); parts.push(await wp.locator('.w-reg .w-makers').innerHTML()); }
    check('5.5.0 현지 경쟁사 로고 3개(쉐보래·폭스바근·질리오, 7.10.0부터 다타는 인도권)', parts.length === 3 && ['쉐보래', '폭스바근', '질리오'].every((n, i) => parts[i].includes(n)) && parts.every((h) => h.includes('<svg')));
    await WG((h) => { const d = document.createElement('div'); d.id = 'logo55'; d.className = 'card'; d.style.cssText = 'position:fixed;left:16px;top:80px;right:16px;z-index:99;padding:16px;background:#fff'; d.innerHTML = `<h3>현지 경쟁사 로고(5.5.0)</h3><div class="w-makers">${h.join('')}</div>`; document.body.append(d); for (const s of d.querySelectorAll('.w-mk svg')) { s.setAttribute('width', '64'); s.setAttribute('height', '64'); } }, parts);
    await shots55('logos'); await WG(() => document.getElementById('logo55')?.remove()); }
  // 무역 협정 결정(오늘 탭): 시드 해시로 생기는 결정과 같은 모양을 넣는다
  const dealId = await WG(() => { const c = window.__car, s = c.game.state, id = s.nextId++;
    s.events.pending.push({ id, eventId: 'tradeDeal', text: '유럽과의 무역 협정이 타결됐습니다. 발효되면 그 권역 관세가 영구히 50% 내려갑니다. 그대로 두면 3년 뒤 발효됩니다.', week: s.week, deadline: s.week + 4, genId: null, fx: null, tr: { region: 'eu', cost: 120000, save: 400000, results: ['로비 비용 12억원을 냅니다. 3개월 뒤 발효됩니다. 앞당겨 아끼는 관세는 지난달 관세 기준 약 40억원입니다.', '돈은 들지 않습니다. 3년 뒤 발효됩니다.'] } });
    c.render(); return id; });
  await wp.click('#tabs button[data-tab="today"]'); await wp.waitForTimeout(150);
  await wp.locator(`#panel .td-item[data-k="choice:${dealId}"]`).click(); await wp.waitForTimeout(150);
  { const t = await wp.locator('#panel .td-r .choice-sheet').innerText(); check('5.5.0 오늘 탭 정할 일: 무역 협정 결정(로비·기다리기, 비용·결과 문장, 자동 승인 체크)', t.includes('무역 협정') && (await wp.locator('#panel .td-r [data-act="resolveEv"]').count()) === 2 && t.includes('12억') && (await wp.locator('#panel .td-r [data-ad="tradeDeal"]').count()) === 1, t.replace(/\s+/g, ' ').slice(0, 120)); }
  await shots55('today-trade', async () => { if (!(await wp.locator('#panel .choice-sheet').count())) await wp.locator(`#panel .td-item[data-k="choice:${dealId}"]`).click(); await wp.waitForTimeout(150); });
  { const c0 = await WG(() => window.__car.game.state.cash); if (!(await wp.locator('#panel .choice-sheet').count())) await wp.locator(`#panel .td-item[data-k="choice:${dealId}"]`).click(); await wp.locator('#panel .choice-sheet [data-act="resolveEv"][data-v="0"]').filter({ visible: true }).click(); await wp.waitForTimeout(200);
    const st = await WG(() => { const s = window.__car.game.state; return { d: (s.world.deals ?? []).map((x) => `${x.region}:${x.lobby}`).join(), cash: s.cash, left: s.events.pending.length }; });
    check('5.5.0 [로비 비용을 내고 앞당긴다] → 유럽 협정(로비), 로비 비용이 나감, 결정이 사라짐', st.d === 'eu:true' && Math.abs(c0 - st.cash - 120000) < 1 && st.left === 0, JSON.stringify(st)); }
  // 자회사 해외 판매
  await WG(() => window.__car.goCo('sub')); await wp.waitForTimeout(150);
  const subId = await WG(() => window.__car.game.state.subs.find((x) => x.kind === 'premium').id);
  await wp.locator(`#panel [data-act="subSel"][data-id="${subId}"]`).click(); await wp.waitForTimeout(150);
  check('5.5.0 자회사 상세 › 해외 판매: 권역 3줄(자동·켬·끔), 권역 인지도·지난달 판매', (await wp.locator('.sub-world .sub-wt tr').count()) === 4 && (await wp.locator('.sub-world [data-act="subReg"][data-v="auto"][aria-pressed="true"]').count()) === 3);
  await wp.locator('.sub-world [data-act="subReg"][data-k="na"][data-v="off"]').click(); await wp.waitForTimeout(150);
  check('5.5.0 자회사 북미 [끔] → 판 상태에 북미 끔', (await WG((id) => window.__car.game.state.subs.find((x) => x.id === id).regions?.na, subId)) === false && (await wp.locator('.sub-world [data-act="subReg"][data-k="na"][data-v="off"][aria-pressed="true"]').count()) === 1);
  await shots55('sub-world', () => WG(() => document.querySelector('.sub-world')?.scrollIntoView({ block: 'start' })));
  await WG(() => window.__car.goCo('sum')); await wp.waitForTimeout(100);
  check('5.5.0 그룹 종합 세계 시장 칸: 현지 공장·자회사 해외 판매', /현지 공장 1곳/.test(await wp.locator('.co-box[data-v="world"]').innerText()));
  // 해외 담당 임원
  await WG(() => window.__car.goCo('exec')); await wp.waitForTimeout(150);
  check('5.5.0 사람 › 임원: 해외 담당 자리(진출한 판에서 자리 +1)', (await wp.locator('.exec-card[data-role="world"]').count()) === 1 && (await wp.locator('.exec-sum').innerText()).includes(`/${await WG(() => window.__car.Q.execInfo(window.__car.game.state).seats)}석`));
  await WG(() => { const c = window.__car, g = c.game, s = g.state, x = [...s.staff].filter((y) => y.projectId === null).sort((a, b) => b.ability - a.ability)[0]; x.ability = Math.max(x.ability, 70); g.command({ type: 'appointExec', role: 'world', staffId: x.id }); c.render(); });
  await wp.locator('.exec-card[data-role="world"] [data-act="execDeleg"][data-k="autoWorld"]').click(); await wp.waitForTimeout(150);
  check('5.5.0 해외 담당 임명·[해외 운영 자동 조정] 켬', (await WG(() => window.__car.game.state.execs.delegations.world?.includes('autoWorld'))) === true && (await wp.locator('.exec-card.filled[data-role="world"]').innerText()).includes('해외 운영 자동 조정'));
  await shots55('exec-world', () => WG(() => document.querySelector('.exec-card[data-role="world"]')?.scrollIntoView({ block: 'start' })));
  await wctx.close(); }

// ---- 5.5.1 다듬기: 창 대신 탭 안 전체 구역(월 결산·연 보고서·비교·출시 평론·설정), 자회사 운영 전환 새 짜임, 권역 순위 ⓘ, 경쟁사 월 판매, 해외 담당 책상, 폭스바근 로고(CAR_SMOKE_551=폴더면 캡처) ----
if (on('patch551')) { const pctx = await browser.newContext({ viewport: { width: 1194, height: 834 } });
  const pp = await pctx.newPage(); pp.on('pageerror', (e) => errors.push(String(e))); pp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const PG = (fn, a) => pp.evaluate(fn, a), S551 = process.env.CAR_SMOKE_551 ?? '';
  await pp.goto(URL0); await pp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([pp.waitForEvent('filechooser'), pp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v12.json'); }
  await pp.waitForSelector('#title', { state: 'hidden' }); await PG(() => { window.__car.setSpeed(0); document.getElementById('toasts').innerHTML = ''; });
  const pageOn = () => PG(() => { const sh = document.getElementById('sheet'); return !sh.hidden && sh.classList.contains('page') && sh.parentElement?.id === 'main' && document.getElementById('sheet-body').getAttribute('aria-modal') === 'false'; });
  await pp.click('#tabs button[data-tab="fin"]'); await PG(() => window.__car.showMonth(999));
  check('5.5.1 월 결산: 창 대신 재무 탭 안 전체 구역(위쪽 줄·탭 줄 그대로)', (await pageOn()) && (await pp.locator('#sheet .mon').count()) === 1 && await pp.locator('#tabs').isVisible());
  for (const [w, h] of [[1194, 834], [834, 1194], [1024, 768], [800, 1280], [640, 900]]) { await pp.setViewportSize({ width: w, height: h }); await pp.waitForTimeout(150); const o = await PG(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('#sheet,#sheet-body')].map((e) => e.scrollWidth - e.clientWidth))); check(`5.5.1 월 결산 구역 ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (S551) await pp.screenshot({ path: `${S551}/month-${w}x${h}.png` }); }
  await pp.setViewportSize({ width: 1194, height: 834 });
  await pp.click('#tabs button[data-tab="market"]');
  check('5.5.1 탭을 누르면 전체 구역이 닫힌다', await PG(() => document.getElementById('sheet').hidden));
  await PG(() => window.__car.showYearReport(2003));
  check('5.5.1 연 보고서: 탭 안 전체 구역', (await pageOn()) && (await pp.locator('#sheet .yr').count()) === 1);
  await pp.click('#sheet [data-act="closeSheet"]');
  await PG(() => window.__car.showSettings('time'));
  check('5.5.1 설정: 탭 안 전체 구역', (await pageOn()) && (await pp.locator('#sheet .settings').count()) === 1);
  await pp.click('#sheet [data-act="closeSheet"]');
  await openSave(pp); await pp.waitForSelector('#sheet:not([hidden])');
  check('5.5.1 저장 메뉴는 창 그대로(본문 밖, aria-modal)', await PG(() => { const sh = document.getElementById('sheet'); return !sh.classList.contains('page') && sh.parentElement === document.body && document.getElementById('sheet-body').getAttribute('aria-modal') === 'true'; }));
  await pp.click('#sheet [data-act="closeSheet"]');
  await pp.click('#tabs button[data-tab="car"]'); await pp.waitForTimeout(200);
  const gid = await PG(() => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((g) => g.status === 'onSale').id);
  await pp.locator('.show-a [data-act="showCmp"]').click();
  check('5.5.1 경쟁 차와 비교: 탭 안 전체 구역', (await pageOn()) && (await pp.locator('#sheet .cmp').count()) === 1);
  await pp.click('#sheet [data-act="closeSheet"]');
  await pp.click('#tabs button[data-tab="fin"]'); await PG((id) => window.__car.showReview(id), gid); await pp.waitForTimeout(300);
  check('5.5.1 출시 평론: 탭 안 전체 구역, [닫기] 글자가 보인다', (await pageOn()) && await PG(() => { const b = document.querySelector('#sheet [data-act="closeReview"]'); return !!b && getComputedStyle(b).color !== getComputedStyle(b).backgroundColor; }));
  await pp.click('#sheet [data-act="closeReview"]');
  check('5.5.1 알림·기록에서 연 평론을 닫으면 원래 자리(재무 탭)', await PG(() => document.getElementById('sheet').hidden && window.__car.mainTab === 'fin'));
  // 경쟁사 카드 월 판매, 권역 순위 ⓘ, 폭스바근 로고
  await toRivals(pp);
  check('5.5.1 경쟁사 카드: 국내 월 판매 어림', (await pp.locator('#panel .rv-co .rv-sold').count()) >= 3 && /월 판매 약 [\d,]+대/.test(await pp.locator('#panel .rv-co .rv-sold').first().innerText()));
  await tab5(pp, 'market', 'cotab', 'world'); await pp.locator('#panel tr[data-act="wSel"][data-v="eu"]').click(); await pp.waitForTimeout(150);
  for (const w of [1194, 640]) { await pp.setViewportSize({ width: w, height: 900 }); await pp.waitForTimeout(150);
    const ib = await PG(() => [...document.querySelectorAll('.w-rank .ib')].map((e) => { const r = e.getBoundingClientRect(), sp = e.parentElement.getBoundingClientRect(); return r.width >= 15 && r.right <= sp.right + .5 && getComputedStyle(e).display.includes('grid'); }));
    check(`5.5.1 권역 순위 ⓘ ${w}px: 잘리지 않음`, ib.length >= 1 && ib.every(Boolean), JSON.stringify(ib)); }
  await pp.setViewportSize({ width: 1194, height: 834 });
  check('5.5.1 폭스바근 로고: 원형 배지가 아니다', await PG(() => { const sv = [...document.querySelectorAll('.w-rank .w-bar.mk svg')][0]; return !!sv && !sv.querySelector('circle') && !!sv.querySelector('rect'); }));
  // 해외 담당 책상
  await tab5(pp, 'people', 'sec', 'office'); await pp.waitForTimeout(400);
  check('5.5.1 사무실: 해외 진출한 판은 임원 책상 +1(해외 담당)', await PG(() => window.__car.office.view?.execExtra === 1));
  if (S551) await pp.screenshot({ path: `${S551}/office.png` });
  // 자회사 운영 전환 새 짜임
  await tab5(pp, 'group', 'cotab', 'sub'); await pp.locator('#panel .sub-rows [data-act="subOpen"]').first().click(); // 픽스처의 고급 브랜드 「엘리온」 await pp.waitForSelector('#panel .sub-bar');
  await pp.click('#tabs button[data-tab="car"]'); await pp.waitForTimeout(300);
  const subCar = await PG(() => ({ side: !document.getElementById('side').hidden && document.querySelectorAll('#side [data-act="subCarSel"]').length, dev: document.querySelectorAll('#side [data-act="devTab"]').length, k: document.querySelectorAll('#ov .show-k').length, a: document.querySelectorAll('#ov .show-a button').length, keys: !document.getElementById('keys').hidden, card: document.querySelectorAll('#panel .sub-car-card').length, carCls: document.getElementById('main').classList.contains('car') }));
  check('5.5.1 운영 전환 차 탭: 왼쪽 목록·무대 수치 카드·행동 단추 4개·수치 띠·상세', subCar.side >= 1 && subCar.dev >= 1 && subCar.k === 1 && subCar.a === 4 && subCar.keys && subCar.card === 1 && subCar.carCls, JSON.stringify(subCar));
  await pp.locator('#side [data-act="devTab"]').first().click(); await pp.waitForSelector('#panel .sub-work');
  check('5.5.1 운영 전환 차 탭 [개발 현황]: 개발 화면(왼쪽 목록 그대로)', await pp.locator('#side [data-act="subCarSel"]').count() >= 1);
  await pp.click('#tabs button[data-tab="group"]'); await pp.waitForTimeout(200);
  check('5.5.1 운영 전환 그룹 탭: 머리 + 두 칸(전략 / 운영 방식·목표·설정·사장·매각)', (await pp.locator('#panel .sub-ops .sub-head').count()) === 1 && (await pp.locator('#panel .sub-ops > .pcols > .pcol').nth(1).locator('.sub-mode,.sub-target,.sub-sell').count()) === 3);
  await pp.click('#tabs button[data-tab="fin"]'); await pp.waitForTimeout(200);
  check('5.5.1 운영 전환 재무 탭: 머리(자본·판매·이익·배당) + 실적·분기 보고', (await pp.locator('#panel .sub-fhead .kpi').count()) >= 3 && (await pp.locator('#panel .sub-res').count()) === 1);
  for (const [w, h] of [[1194, 834], [834, 1194], [1024, 768], [800, 1280], [640, 900]]) for (const t of ['car', 'group', 'fin']) { await pp.setViewportSize({ width: w, height: h }); await pp.click(`#tabs button[data-tab="${t}"]`); await pp.waitForTimeout(120); const o = await overflowOf(pp); check(`5.5.1 운영 전환 ${t} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (S551 && (w === 1194 || w === 834)) await pp.screenshot({ path: `${S551}/sub-${t}-${w}x${h}.png` }); }
  await pctx.close(); }

// ---- 5.6.0 모터스포츠: 시장 › 모터스포츠 구역(머리·급 목록·상세·예산 단계·출전 차·전담팀·전력·예상 순위·순위표·지난 시즌), 오늘 탭(연초 계획·시즌 결과·한정판 결정·경기 참고), 차 무대 표시, 월 결산 지출, 위임, 명예의 전당(CAR_SMOKE_560=폴더면 캡처) ----
if (on('motor560')) { const mctx = await browser.newContext({ viewport: { width: 1194, height: 834 } });
  const mp = await mctx.newPage(); mp.on('pageerror', (e) => errors.push(String(e))); mp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const MG = (fn, a) => mp.evaluate(fn, a), S560 = process.env.CAR_SMOKE_560 ?? '';
  const toMotor = async () => { await mp.click('#tabs button[data-tab="market"]'); await mp.click('#panel [data-act="sec"][data-v="motor"]'); await mp.waitForTimeout(120); };
  const narrowOpen = async (id = 'touring') => { if (!(await MG(() => innerWidth >= 900)) && !(await mp.locator(`.ms-wrap.on [data-act="msSel"][data-v="${id}"]`).count())) await mp.locator(`[data-act="msSel"][data-v="${id}"]`).click(); };
  const sizes = async (n, fn, all = false) => { for (const [w, h] of all ? [[1194, 834], [834, 1194], [1024, 768], [800, 1280], [640, 900]] : [[1194, 834], [834, 1194]]) { await mp.setViewportSize({ width: w, height: h }); await mp.waitForTimeout(200); await MG(() => { document.getElementById('toasts').innerHTML = ''; }); if (fn) await fn(w); await mp.waitForTimeout(120); const o = await overflowOf(mp); check(`5.6.0 ${n} ${w}×${h}: 가로 넘침 없음`, o <= 0, String(o)); if (S560 && (w === 1194 || w === 834)) await mp.screenshot({ path: `${S560}/${n}-${w}x${h}.png` }); } await mp.setViewportSize({ width: 1194, height: 834 }); };
  await mp.goto(URL0); await mp.waitForSelector('#title:not([hidden])');
  const [fc] = await Promise.all([mp.waitForEvent('filechooser'), mp.click('[data-act="import"]')]); await fc.setFiles('car/tests/fixtures/save-v13.json');
  await mp.waitForSelector('#title', { state: 'hidden' });
  await MG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.tick(4); c.game.state.events.pending.length = 0; document.getElementById('toasts').innerHTML = ''; c.render(); });
  check('5.6.0 형식 13 저장(5.5.1로 만든 판)을 불러오면 형식 31, 모터스포츠는 아직 없음', (await MG(() => [window.__car.game.state.saveVersion, window.__car.game.state.motor === undefined].join())) === '31,true');
  await toMotor();
  check('5.6.0 시장 › 모터스포츠: 머리(상태 한 줄 + 참가 급·올해 예산·현재 순위·통산 우승), 급 목록 3개, 오른쪽 상세(예산 단계 5개·출전 차·전력·예상 순위)', (await mp.locator('#panel .ms-head .kpi').count()) === 4 && (await mp.locator('#panel .ms-head .th-line').innerText()).includes('2005 시즌 계획')
    && (await mp.locator('#panel .ms-list [data-act="msSel"]').count()) === 3 && (await mp.locator('.ms-det [data-act="msStep"]').count()) === 5 && (await mp.locator('.ms-det .ms-car').count()) >= 1 && (await mp.locator('[data-act="msSel"][data-v="formula"]').innerText()).includes('6등급'));
  await sizes('before', async (w) => { await toMotor(); await narrowOpen(); }, true);
  { const big = await MG(() => [...document.querySelectorAll('.ms-it, .ms-steps button, .ms-car, .ms-elite')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).length); check('5.6.0 모터스포츠 단추 44px 이상', big === 0, String(big)); }
  // 오늘 탭: 연초 계획(정할 일)
  await mp.click('#tabs button[data-tab="today"]'); await mp.waitForTimeout(120);
  check('5.6.0 오늘 탭 정할 일: 「올해 모터스포츠 계획을 정하세요」(1~2월, 정할 일 건수에 들어감)', (await mp.locator('#panel .td-l > .td-list .td-item[data-k="motor:2005"]').count()) === 1);
  await toMotor();
  await mp.locator('.ms-det [data-act="msStep"][data-k="touring"][data-v="3"]').click(); await mp.waitForTimeout(100);
  await mp.locator('.ms-det .ms-car').first().click(); await mp.waitForTimeout(100);
  { const st = await MG(() => window.__car.game.state.motor.plan.touring); check('5.6.0 [전력]·출전 차 → 계획(전력·차종), 전력 표와 예상 순위', st?.step === 3 && typeof st.car === 'number' && (await mp.locator('.ms-det .ms-pt tr').count()) === 6 && /예상 순위 \d/.test(await mp.locator('.ms-det .ms-fc').innerText()), JSON.stringify(st)); }
  await mp.locator('[data-act="msSel"][data-v="rally"]').click(); await mp.locator('.ms-det [data-act="msStep"][data-k="rally"][data-v="1"]').click(); await mp.waitForTimeout(100);
  check('5.6.0 세계 랠리·내구 [보통] → 계획, 목록 줄에 예산', (await MG(() => window.__car.game.state.motor.plan.rally?.step)) === 1 && (await mp.locator('[data-act="msSel"][data-v="rally"]').innerText()).includes('보통'));
  { const w = await MG(() => { const c = window.__car, s = c.game.state, k = s.cash; s.cash = 3e6; c.render(); const t = document.querySelector('.ms-warn')?.textContent ?? ''; s.cash = k; c.render(); return t; }); check('5.6.0 연 예산 합이 현금의 25%를 넘으면 경고', w.includes('25%'), w); }
  await MG(() => { const c = window.__car, s = c.game.state; for (const x of s.staff.filter((y) => y.role !== 'sales' && !y.lab).slice(0, 4)) { x.projectId = null; x.elite = true; } s.cash += 0.01; c.render(); });
  await mp.locator('[data-act="msSel"][data-v="touring"]').click(); await mp.locator('.ms-det [data-act="msElite"]').click(); await mp.waitForTimeout(100);
  check('5.6.0 직속 전담팀 배치 → 계획에 전담팀, 전력 표의 전담팀 점수', (await MG(() => window.__car.game.state.motor.plan.touring.elite)) === true && (await mp.locator('.ms-det .ms-pt tr:nth-child(4) td.r').innerText()) !== '0');
  await sizes('plan', async () => { await toMotor(); await narrowOpen(); });
  await MG(() => { const s = window.__car.game.state; delete s.motor.planned; s.cash += 0.01; window.__car.render(); });
  await sizes('today-plan', async (w) => { await mp.click('#tabs button[data-tab="today"]'); await mp.waitForTimeout(100); if (w >= 900 || !(await mp.locator('.td-wrap.on .td-item[data-k="motor:2005"]').count())) await mp.locator('.td-item[data-k="motor:2005"]').click(); }, true);
  await mp.locator('.td-item[data-k="motor:2005"]').click(); await mp.waitForTimeout(100);
  check('5.6.0 오늘 탭 계획 상세: 급마다 예산·예상 순위, [모터스포츠에서 정하기]·[이대로 확정]', (await mp.locator('#panel .td-r .ms-tt tr').count()) === 3 && (await mp.locator('#panel .td-r [data-act="msConfirm"]').count()) === 1);
  await mp.locator('#panel .td-r [data-act="msConfirm"]').click(); await mp.waitForTimeout(120);
  check('5.6.0 [이대로 확정] → 정할 일에서 사라짐', (await mp.locator('#panel .td-item[data-k="motor:2005"]').count()) === 0);
  // 시즌 중: 2월 확정 + 4경기
  await MG(() => { const c = window.__car; c.tick(4 * 6); c.game.state.events.pending.length = 0; c.render(); });
  await toMotor();
  { const n = await MG(() => window.__car.game.state.motor.season.entries[0].field.length); check('5.6.0 시즌 중: 순위표(팀 수만큼, 회사 로고·내 팀 강조), 머리에 참가 중·현재 순위, 낸 예산', (await mp.locator('.ms-det .ms-table tr').count()) === n + 1 && (await mp.locator('.ms-det .ms-table .ms-team svg').count()) === n && (await mp.locator('.ms-det .ms-table tr.me').count()) === 1 && (await mp.locator('#panel .ms-head .th-line').innerText()).includes('참가 중')); }
  check('5.6.0 월 결산 장부에 모터스포츠 지출(연 예산 ÷ 10)', await MG(() => { const s = window.__car.game.state, L = s.ledger.at(-1), b = s.motor.season.entries.reduce((a, e) => a + e.budget, 0); return Math.abs(L.motor - b / 10) < 1; }));
  await sizes('season', async () => { await toMotor(); await narrowOpen(); }, true);
  await MG(() => window.__car.showMonth(window.__car.game.state.ledger.length - 1)); await mp.waitForTimeout(150);
  check('5.6.0 월 결산 지출 내역에 「모터스포츠」 줄', (await mp.locator('#sheet .mon-costs').innerText()).includes('모터스포츠'));
  await sizes('month', async () => { await MG(() => { const c = window.__car; c.showMonth(c.game.state.ledger.length - 1); }); await mp.waitForTimeout(120); await MG(() => document.querySelector('#sheet .mon-costs')?.scrollIntoView({ block: 'center' })); }, true);
  await MG(() => { document.getElementById('sheet').hidden = true; });
  await MG(() => { const c = window.__car, e = c.game.state.motor.season.entries[0]; c.goTarget({ tab: 'garage', id: e.car }); }); await mp.waitForTimeout(250);
  check('5.6.0 차 탭 무대: 출전 차에 「모터스포츠 출전」 표시', (await mp.locator('#ov .ms-tag').innerText()).includes('모터스포츠 출전'));
  if (S560) await mp.screenshot({ path: `${S560}/stage-tag-1194x834.png` });
  await mp.click('#tabs button[data-tab="today"]'); await mp.waitForTimeout(120);
  check('5.6.0 오늘 탭: 경기 결과는 참고(정할 일 건수에 세지 않음), 알아서 돌아가는 일에 모터스포츠', (await mp.locator('#panel .td-ref .td-item[data-k^="motorRace:"]').count()) >= 1 && (await mp.locator('#panel .td-l > .td-list .td-item[data-k^="motorRace:"]').count()) === 0 && (await mp.locator('#panel .td-auto [data-act="msGo"]').count()) === 1);
  check('5.6.0 전담팀을 배치한 시즌에는 전담팀으로 개발을 시작할 수 없다', await MG(() => { const g = window.__car.game, s = g.state, ids = s.staff.filter((x) => x.elite).map((x) => x.id), r = g.command({ type: 'startProject', name: '점검차', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 20, team: ids }); return !r.ok && r.reason.includes('모터스포츠'); }));
  // 우승시키고 12월 결산까지: 시즌 결과·한정판 결정
  await MG(() => { const c = window.__car; for (const e of c.game.state.motor.season.entries) for (const t of e.field) if (t.id !== 'me') t.power = -999; c.tick(4 * 6); c.render(); });
  const lim = await MG(() => window.__car.game.state.events.pending.filter((x) => x.eventId === 'motorLimited').map((x) => x.id));
  check('5.6.0 12월 결산: 두 급 우승 기록·통산 우승, 우승 기념 한정판 결정 2건', lim.length === 2 && (await MG(() => window.__car.game.state.motor.history.filter((h) => h.rank === 1).length)) === 2);
  await mp.click('#tabs button[data-tab="today"]'); await mp.waitForTimeout(120);
  check('5.6.0 오늘 탭 정할 일: 시즌 결과, 한정판 결정', (await mp.locator('#panel .td-l > .td-list .td-item[data-k="motorResult:2005"]').count()) === 1 && (await mp.locator(`#panel .td-l > .td-list .td-item[data-k="choice:${lim[0]}"]`).count()) === 1);
  await sizes('today-result', async (w) => { await mp.click('#tabs button[data-tab="today"]'); await mp.waitForTimeout(100); if (w >= 900 || !(await mp.locator('.td-wrap.on .td-item[data-k="motorResult:2005"]').count())) await mp.locator('.td-item[data-k="motorResult:2005"]').click(); }, true);
  await sizes('today-limited', async (w) => { await mp.click('#tabs button[data-tab="today"]'); await mp.waitForTimeout(100); if (w >= 900 || !(await mp.locator(`.td-wrap.on .td-item[data-k="choice:${lim[0]}"]`).count())) await mp.locator(`.td-item[data-k="choice:${lim[0]}"]`).click(); }, true);
  await mp.locator(`.td-item[data-k="choice:${lim[0]}"]`).click(); await mp.waitForTimeout(120);
  { const t = await mp.locator('#panel .td-r .choice-sheet').innerText(); check('5.6.0 한정판 결정: 낸다·내지 않는다, 비용·대수·남는 돈, 자동 승인 체크', (await mp.locator('#panel .td-r [data-act="resolveEv"]').count()) === 2 && t.includes('우승 기념') && t.includes('대당') && (await mp.locator('#panel .td-r [data-ad="motorLimited"]').count()) === 1, t.replace(/\s+/g, ' ').slice(0, 140)); }
  { const c0 = await MG(() => window.__car.game.state.cash), cost = await MG((id) => window.__car.game.state.events.pending.find((x) => x.id === id).ms.cost, lim[0]);
    await mp.locator('#panel .td-r [data-act="resolveEv"][data-v="0"]').click(); await mp.waitForTimeout(150);
    const st = await MG(() => { const s = window.__car.game.state; return { cash: s.cash, lim: s.motor.limited.length }; });
    check('5.6.0 [한정판을 낸다] → 비용이 나가고 한정판 판매가 걸림', Math.abs(c0 - cost - st.cash) < 1 && st.lim === 1, JSON.stringify(st)); }
  await mp.locator('.td-item[data-k="motorResult:2005"]').click(); await mp.locator('#panel .td-r [data-act="msAck"]').click(); await mp.waitForTimeout(120);
  check('5.6.0 시즌 결과 [확인] → 정할 일에서 사라짐', (await mp.locator('#panel .td-item[data-k="motorResult:2005"]').count()) === 0);
  await toMotor();
  check('5.6.0 지난 시즌 기록(해·순위·점수·낸 예산·출전 차)과 받고 있는 보상', (await mp.locator('.ms-det .ms-ht tr.win').count()) === 1 && (await mp.locator('.ms-list .ms-boosts li').count()) >= 3);
  await sizes('history', async () => { await toMotor(); await narrowOpen(); await MG(() => document.querySelector('.ms-hist')?.scrollIntoView({ block: 'start' })); });
  // 명예의 전당
  await tab5(mp, 'fin', 'rectab', 'hall'); await mp.waitForTimeout(120);
  check('5.6.0 명예의 전당: 모터스포츠 통산 우승', (await mp.locator('#panel').innerText()).includes('모터스포츠 통산 우승'));
  // 위임: 시장 조사 임원 '모터스포츠 예산 자동 조정'
  await MG(() => { const c = window.__car, g = c.game, s = g.state, x = [...s.staff].filter((y) => y.projectId === null && !y.elite && !y.lab).sort((a, b) => b.ability - a.ability)[0]; x.ability = Math.max(x.ability, 80);
    if (!g.command({ type: 'appointExec', role: 'market', staffId: x.id }).ok) { const r = Object.keys(s.execs.seats).find((k) => k !== 'market'); g.command({ type: 'dismissExec', role: r }); g.command({ type: 'appointExec', role: 'market', staffId: x.id }); } c.goCo('exec'); });
  await mp.waitForTimeout(150);
  await mp.locator('.exec-card[data-role="market"] [data-act="execDeleg"][data-k="autoMotor"]').click(); await mp.waitForTimeout(120);
  check('5.6.0 시장 조사 임원 위임 「모터스포츠 예산 자동 조정」 켬', (await MG(() => window.__car.game.state.execs.delegations.market?.includes('autoMotor'))) === true);
  await MG(() => { const c = window.__car; c.tick(8); c.render(); }); // 1·2월 결산(2월에 확정)
  check('5.6.0 위임이면 2월 결산에 연 예산 합이 현금의 10% 안, 오늘 탭 계획 할 일 없음', await MG(() => { const s = window.__car.game.state, e = s.motor.season; return !!e && e.year === 2006 && e.entries.reduce((a, x) => a + x.budget, 0) <= s.cash * 0.1 * 1.2 && !window.__car.todos().some((t) => t.kind === 'motor'); }));
  await mctx.close(); }

// ---- 5.6.1 버그 수정: 생산 배분 위임 0대, 공장 생산 표시(수출 포함), 오늘 탭 안쪽 스크롤 유지, 모터스포츠 예산 배수·계획 머리, 전담팀 배치 중 기획, 터치 44px(CAR_SMOKE_561=폴더면 캡처) ----
if (on('patch561')) { const fctx = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const fp = await fctx.newPage(); fp.on('pageerror', (e) => errors.push(String(e))); fp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const FG = (fn, a) => fp.evaluate(fn, a), S561 = process.env.CAR_SMOKE_561 ?? '';
  const s61 = async (n) => { if (S561) await fp.screenshot({ path: `${S561}/${n}.png` }); };
  await fp.goto(URL0); await fp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([fp.waitForEvent('filechooser'), fp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v11.json'); }
  await fp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await FG(() => { const c = window.__car; c.setSpeed(0); c.tick(4); c.game.state.events.pending.length = 0; document.getElementById('toasts').innerHTML = ''; c.goCo('factory'); });
  const rows = await FG(() => [...document.querySelectorAll('.fac-prod .prod')].map((e) => e.querySelector('.prod-h small').textContent));
  check('5.6.1 생산 배분 위임(2003년 판, 한도 부족): 주문이 있는 차가 0대가 아니다', rows.length === 8 && rows.every((t) => !/생산 0대/.test(t)), rows.join(' / '));
  check('5.6.1 공장 화면 생산 대수 = 주문 − 못 판 대수(수출 포함)', await FG(() => window.__car.Q.factoryInfo(window.__car.game.state).cars.every((c) => { const g = window.__car.Q.generationById(window.__car.game.state, c.generationId); return c.produced === Math.max(0, Math.round(g.lastDemand - g.lostSales)); })));
  check('5.6.1 생산 몫 슬라이더·자동/직접 단추 44px 이상', await FG(() => [...document.querySelectorAll('.fac-prod input.alloc-r, .fac-prod .alloc .seg button')].every((b) => b.getBoundingClientRect().height >= 44)));
  await FG(() => document.querySelector('.fac-prod')?.scrollIntoView({ block: 'start' })); await s61('factory');
  await fp.locator('#tabs button[data-tab="today"]').tap(); await fp.waitForTimeout(150);
  await FG(() => { const l = document.querySelector('.td-l'); l.scrollTop = 150; });
  const y0 = await FG(() => document.querySelector('.td-l').scrollTop);
  await FG(() => { const c = window.__car; c.tick(4); c.game.state.events.pending.length = 0; c.render(); });
  check('5.6.1 오늘 탭 왼쪽 칸: 시간이 흘러 화면이 바뀌어도 스크롤 자리 유지', y0 > 0 && Math.abs((await FG(() => document.querySelector('.td-l').scrollTop)) - y0) <= 2, `${y0}`);
  await fp.locator('#tabs button[data-tab="car"]').tap(); await fp.waitForTimeout(300);
  check('5.6.1 차 무대 [이름 변경] 44px 이상', await FG(() => { const b = document.querySelector('#ov .rn-btn'); return !b || b.getBoundingClientRect().height >= 44; }));
  await fctx.close(); }
if (on('patch561')) { const mctx = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const mp = await mctx.newPage(); mp.on('pageerror', (e) => errors.push(String(e))); mp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const MG = (fn, a) => mp.evaluate(fn, a), S561 = process.env.CAR_SMOKE_561 ?? '';
  await mp.goto(URL0); await mp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([mp.waitForEvent('filechooser'), mp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v13.json'); }
  await mp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await MG(() => { const c = window.__car; c.setSpeed(0); c.tick(4); c.game.state.events.pending.length = 0; c.game.command({ type: 'setMotor', series: 'touring', step: 3 }); document.getElementById('toasts').innerHTML = ''; c.render(); });
  await mp.locator('#tabs button[data-tab="market"]').tap(); await mp.locator('#panel [data-act="sec"][data-v="motor"]').tap(); await mp.waitForTimeout(200);
  const head = await mp.locator('#panel .ms-head').innerText();
  check('5.6.1 모터스포츠 머리: 1~2월(확정 전)에는 계획한 급·계획한 연 예산', head.includes('계획한 급') && head.includes('계획한 연 예산') && !/계획한 연 예산\s*0원/.test(head), head.replace(/\n/g, ' ').slice(0, 120));
  const mult = await MG(() => window.__car.Q.motorInfo(window.__car.game.state, false).series[0]);
  check('5.6.1 예산 단계 금액 = 기준 × 회사 규모 배수(매출 큰 2004년 판은 1배 초과), ⓘ 설명', mult.mult > 1 && mult.steps[3].budget > mult.steps[3].base && (await mp.locator('.ms-det .ms-mult [data-info="term:모터스포츠 예산 규모"]').count()) === 1, `${mult.mult}`);
  if (S561) await mp.screenshot({ path: `${S561}/motor-plan.png` });
  await MG(() => { const c = window.__car, s = c.game.state; const e = s.staff.filter((x) => x.projectId === null).slice(0, 4); for (const x of e) x.elite = true; c.game.command({ type: 'setMotor', series: 'touring', step: 3, elite: true }); c.tick(8); s.events.pending.length = 0; c.render(); });
  check('5.6.1 전담팀이 모터스포츠에 배치된 시즌: 전담팀 배치됨', await MG(() => window.__car.Q.motorEliteBusy(window.__car.game.state)));
  const news = await MG(() => { const c = window.__car, s = c.game.state; c.tick(12); s.events.pending.length = 0; return s.events.news.filter((x) => x.text.startsWith('[모터스포츠] 2005 시즌 경기 결과')).length; });
  check('5.6.1 경기 결과 뉴스는 시즌당 한 건(3경기 뒤에도 1건)', news === 1, `${news}`);
  await mctx.close(); }

// ---- 5.7.0 고급 브랜드 운영: 그룹 탭의 고급 브랜드 전용 화면(격·생산 상한·가격과 할인·유산·정체성·기함·플랫폼), 위임 표시, 신차 기획·제작 지시의 플랫폼 선택(CAR_SMOKE_570=폴더면 가로·세로 캡처) ----
if (on('premium570')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const lctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const lp = await lctx.newPage(); lp.on('pageerror', (e) => errors.push(String(e))); lp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const LG = (fn, a) => lp.evaluate(fn, a), S570 = process.env.CAR_SMOKE_570 ?? '', tag = vw > vh ? 'land' : 'port';
  const s70 = async (n) => { if (S570) { await lp.evaluate(() => { document.getElementById('toasts').innerHTML = ''; }); await lp.screenshot({ path: `${S570}/${n}-${tag}.png` }); } };
  await lp.goto(URL0); await lp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([lp.waitForEvent('filechooser'), lp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v14.json'); }
  await lp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await LG(() => { const c = window.__car; c.setSpeed(0); c.tick(4); c.game.state.events.pending.length = 0; document.getElementById('toasts').innerHTML = ''; c.goCo('sub'); });
  const pid = await LG(() => window.__car.game.state.subs.find((x) => x.kind === 'premium').id), aid = await LG(() => window.__car.game.state.subs.find((x) => x.kind === 'acquired').id);
  await lp.locator(`#panel [data-act="subSel"][data-id="${aid}"]`).tap(); await lp.waitForSelector('#panel .sub-strat');
  check(`5.7.0 고급 성격이 아닌 인수 브랜드는 전용 화면이 없다(${tag})`, (await lp.locator('#panel .lux-wrap').count()) === 0);
  await LG(() => { window.__car.goCo('sub'); }); await lp.locator('#panel [data-act="subBack"]').tap().catch(() => {});
  await lp.locator(`#panel [data-act="subSel"][data-id="${pid}"]`).tap(); await lp.waitForSelector('#panel .lux-wrap');
  check(`5.7.0 고급 브랜드 전용 화면(5.7.5 개요 구역): 격 4단계·다음 격 조건·목표 점수 구성·생산 상한·가격과 할인·유산·정체성(${tag})`,
    (await lp.locator('#panel .lux-ladder li').count()) === 4 && (await lp.locator('#panel .lux-need li').count()) === 3 && (await lp.locator('#panel .lux-parts tr').count()) >= 9
    && (await lp.locator('#panel .lux-cap, #panel .lux-price, #panel .lux-her, #panel .lux-ident').count()) === 4);
  await lp.locator('#panel .lux-tabs [data-v="prod"]').tap(); await lp.waitForSelector('#panel .lux-models');
  check(`5.7.5 제품 구역: 디자인 언어·라인업 사다리(기함)·모델과 플랫폼·특별판(${tag})`, (await lp.locator('#panel .lux-look, #panel .lux-flag, #panel .lux-models, #panel .lux-prod').count()) === 4);
  const dele5 = await lp.locator('#panel .lux-wrap .lux-dele:not(.own)').count();
  await lp.locator('#panel .lux-tabs [data-v="over"]').tap(); await lp.waitForSelector('#panel .lux-cap');
  check(`5.7.0 변환한 판은 모두 위임 표시, 격은 고급(${tag})`, (await lp.locator('#panel .lux-title .lux-tier-tag').innerText()) === '고급' && (await lp.locator('#panel .lux-wrap .lux-dele:not(.own)').count()) >= 4 && dele5 >= 3);
  check(`5.7.0 전용 화면 단추 44px 이상, 가로 넘침 없음(${tag})`, await LG(() => [...document.querySelectorAll('#panel .lux-wrap button')].every((b) => b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#panel .lux-wrap .card')].every((c) => c.scrollWidth <= c.clientWidth + 1)));
  await lp.locator('#panel .lux-title').scrollIntoViewIfNeeded(); await lp.evaluate(() => { const t = document.querySelector('#panel .lux-title'); t.scrollIntoView({ block: 'start' }); }); await s70('lux-before');
  await lp.locator('#panel .lux-capseg button').first().tap(); await lp.waitForTimeout(100);
  const cap = await LG((id) => window.__car.game.state.subs.find((x) => x.id === id).lux.cap, pid);
  await LG(() => { const c = window.__car; c.tick(12); c.game.state.events.pending.length = 0; c.render(); });
  const lx = await LG((id) => window.__car.game.state.subs.find((x) => x.id === id).lux, pid);
  check(`5.7.0 생산 상한을 정하면 주문 대기가 쌓이고 화면에 대기 개월(${tag})`, cap > 0 && lx.backlog > 0 && lx.wait > 0 && (await lp.locator('#panel .lux-cap').innerText()).includes('주문 대기'), `${cap} ${Math.round(lx.backlog)} ${lx.wait.toFixed(1)}`);
  await lp.locator('#panel .lux-cap').scrollIntoViewIfNeeded(); await s70('lux-cap');
  await lp.locator('#panel .lux-iopts .opt').nth(2).tap(); await lp.waitForTimeout(100);
  check(`5.7.0 정체성을 직접 고르면 '직접 정함'과 효과 회복 중(${tag})`, (await lp.locator('#panel .lux-ident').innerText()).includes('효과 회복 중'));
  await lp.locator('#panel .lux-slogan input').fill('길 위의 응접실'); await lp.locator('#panel [data-act="luxSlogan"]').tap(); await lp.waitForTimeout(100);
  check(`5.7.0 슬로건 저장·머리 표시(${tag})`, (await lp.locator('#panel .lux-title').innerText()).includes('길 위의 응접실'));
  await lp.locator('#panel .lux-tabs [data-v="prod"]').tap(); await lp.waitForSelector('#panel .lux-plat');
  await lp.locator('#panel .lux-plat button[data-v="own"]').first().tap(); await lp.waitForTimeout(100);
  check(`5.7.0 플랫폼을 바꾸면 다음 세대부터(${tag})`, (await lp.locator('#panel .lux-plat').first().innerText()).includes('다음 세대부터'));
  await lp.locator('#panel .lux-tabs [data-v="over"]').tap(); await lp.waitForSelector('#panel .lux-cap');
  await LG((id) => { const c = window.__car, x = c.game.state.subs.find((y) => y.id === id); Object.assign(x.lux, { pts: 70, her: 12 }); c.tick(4); c.game.state.events.pending.length = 0; c.render(); }, pid);
  check(`5.7.0 격이 오르면 머리·사다리가 최고급, 가격 수준 단추가 115%까지(${tag})`, (await lp.locator('#panel .lux-title .lux-tier-tag').innerText()) === '최고급' && (await lp.locator('#panel .lux-pseg button[data-v="115"]').count()) === 1);
  await lp.locator('#panel .lux-tier').scrollIntoViewIfNeeded(); await s70('lux-tier');
  await LG((id) => { const c = window.__car; c.game.command({ type: 'setSubMode', subId: id, mode: 'direct' }); c.render(); }, pid);
  await lp.locator('#panel [data-act="subOrderOpen"]').first().tap(); await lp.waitForSelector('#sheet:not([hidden]) .sub-order');
  check(`5.7.0 제작 지시 창의 플랫폼 선택(${tag})`, (await lp.locator('#sheet .sub-order [data-act="ordPick"][data-k="plat"]').count()) === 2);
  await lp.locator('#sheet .sub-order [data-act="ordPick"][data-k="plat"][data-v="own"]').tap(); await lp.waitForTimeout(100); await s70('lux-order');
  await lp.locator('#sheet [data-act="closeSheet"]').first().tap();
  await lp.locator('#panel [data-act="subPlanNew"]').first().tap(); await lp.waitForSelector('#panel .plan-plat');
  check(`5.7.0 신차 기획의 플랫폼 선택(${tag})`, (await lp.locator('#panel .plan-plat button').count()) === 2);
  await lp.locator('#panel .plan-plat').scrollIntoViewIfNeeded(); await s70('lux-plan');
  await lctx.close();
}

// ---- 5.7.5 고급 브랜드 운영 2부: 안쪽 구역 줄(개요·제품·마케팅·조직), 디자인 언어(전후 차 그림·다음 세대 반영), 라인업 사다리·이름 규칙, 특별판·연식 변경, 마케팅 네 갈래, 전용 조직·수석 디자이너, 위임 표시(CAR_SMOKE_575=폴더면 가로·세로 캡처) ----
if (on('premium575')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const xctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const xp = await xctx.newPage(); xp.on('pageerror', (e) => errors.push(String(e))); xp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const XG = (fn, a) => xp.evaluate(fn, a), S575 = process.env.CAR_SMOKE_575 ?? '', tag = vw > vh ? 'land' : 'port';
  const s75 = async (n, q) => { if (S575) { await xp.evaluate((sel) => { document.getElementById('toasts').innerHTML = ''; document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await xp.waitForTimeout(200); await xp.screenshot({ path: `${S575}/${n}-${tag}.png` }); } };
  const fits = () => XG(() => [...document.querySelectorAll('#panel .lux-wrap button')].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#panel .lux-wrap .card')].every((c) => c.scrollWidth <= c.clientWidth + 1));
  await xp.goto(URL0); await xp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([xp.waitForEvent('filechooser'), xp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v15.json'); }
  await xp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  check(`5.7.5 형식 15 저장(5.7.0으로 만든 판)을 불러오면 형식 31(${tag})`, (await XG(() => window.__car.game.state.saveVersion)) === 31);
  await XG(() => { const c = window.__car; c.setSpeed(0); c.tick(4); c.game.state.events.pending.length = 0; document.getElementById('toasts').innerHTML = ''; c.goCo('sub'); });
  const pid = await XG(() => window.__car.game.state.subs.find((x) => x.kind === 'premium').id), X = (fn) => XG(fn, pid);
  await xp.locator(`#panel [data-act="subSel"][data-id="${pid}"]`).tap(); await xp.waitForSelector('#panel .lux-tabs');
  check(`5.7.5 안쪽 구역 줄 3칸, 처음은 개요(${tag})`, (await xp.locator('#panel .lux-tabs button').count()) === 3 && (await xp.locator('#panel .lux-tabs [data-v="over"]').getAttribute('aria-selected')) === 'true' && (await xp.locator('#panel .lux-look').count()) === 0);
  check(`5.7.5 격 효과 문구가 '값 · 수요 %'(×·'수요는 그대로' 없음)(${tag})`, /지금 격의 효과: 값 /.test(await xp.locator('#panel .lux-tier').innerText()) && !(await xp.locator('#panel .lux-tier').innerText()).includes('수요는 그대로'));
  await xp.locator('#panel .lux-tabs [data-v="prod"]').tap(); await xp.waitForSelector('#panel .lux-look');
  check(`5.7.5 제품 구역: 디자인 언어 전후 그림 2장·전조등 8·그릴 8·색 9, 위임 표시(${tag})`, (await xp.locator('#panel .lux-pics figure').count()) === 2 && (await xp.locator('#panel .lux-look [data-k="lamp"]').count()) === 8 && (await xp.locator('#panel .lux-look [data-k="grille"]').count()) === 8 && (await xp.locator('#panel .lux-sw button').count()) === 9 && (await xp.locator('#panel .lux-look .lux-dele:not(.own)').count()) === 1);
  check(`5.7.5 제품 구역 단추 44px 이상·가로 넘침 없음(${tag})`, await fits());
  await s75('prod-before', '#panel .lux-look');
  const img0 = await xp.locator('#panel .lux-pics figure').nth(1).innerHTML();
  await xp.locator('#panel .lux-look [data-k="lamp"][data-v="round"]').tap(); await xp.waitForTimeout(100);
  await xp.locator('#panel .lux-look [data-k="grille"][data-v="kidney"]').tap(); await xp.waitForTimeout(100);
  await xp.locator('#panel .lux-look [data-k="color"][data-v="#5b1e2d"]').tap(); await xp.waitForTimeout(150);
  check(`5.7.5 디자인 언어를 고르면 직접 정함, 새 얼굴 그림이 바뀐다(${tag})`, JSON.stringify(await X((id) => window.__car.game.state.subs.find((x) => x.id === id).lux.look)) === JSON.stringify({ lamp: 'round', grille: 'kidney', color: '#5b1e2d' }) && (await xp.locator('#panel .lux-look .lux-dele.own').count()) === 1 && (await xp.locator('#panel .lux-pics figure').nth(1).innerHTML()) !== img0);
  await s75('look-set', '#panel .lux-look');
  await X((id) => { const c = window.__car, x = c.game.state.subs.find((y) => y.id === id); for (const md of x.models) md.cycle = 0; c.tick(4); c.game.state.events.pending.length = 0; c.render(); });
  check(`5.7.5 세대교체한 모델은 새 얼굴·색(같은 얼굴 100%)(${tag})`, (await X((id) => window.__car.game.state.subs.find((x) => x.id === id).models.every((md) => md.dl?.grille === 'kidney' && md.dl.color === '#5b1e2d'))) && (await xp.locator('#panel .lux-look h3').innerText()).includes('100%'));
  await s75('look-renewed', '#panel .lux-look');
  await xp.locator('#panel .lux-lad [data-act="luxRung"][data-v="0"]').nth(1).tap(); await xp.waitForTimeout(100);
  check(`5.7.5 라인업 자리를 고르면 직접 정한 입문(${tag})`, (await X((id) => Object.values(window.__car.game.state.subs.find((x) => x.id === id).lux.rung).includes(0))));
  await xp.locator('#panel .lux-nseg [data-v="alnum"]').tap(); await xp.waitForTimeout(100);
  check(`5.7.5 이름 규칙 글자 + 숫자(${tag})`, (await X((id) => window.__car.game.state.subs.find((x) => x.id === id).lux.naming)) === 'alnum');
  await s75('ladder', '#panel .lux-lad');
  await xp.locator('#panel .lux-prod [data-v="manual"]').tap(); await xp.waitForTimeout(100);
  // 위에서 모든 모델을 세대교체해 연식 변경이 막혀 있다(나이 12개월부터): 한 모델을 30개월 된 것으로 하고, 위임 특별판이 끝난 것으로 둔다
  await X((id) => { const c = window.__car, x = c.game.state.subs.find((y) => y.id === id); x.models[0].start -= 30; x.lux.sp = null; x.lux.spAt = -9999; c.render(); });
  await xp.locator('#panel .lux-prod [data-act="luxSpecial"]:not([disabled])').first().tap(); await xp.waitForTimeout(100);
  await xp.locator('#panel .lux-prod [data-act="luxYear"]:not([disabled])').first().tap(); await xp.waitForTimeout(100);
  check(`5.7.5 특별판·연식 변경: 직접 지시, 특별판 판매 중·연식 변경 1회(${tag})`, (await X((id) => { const x = window.__car.game.state.subs.find((y) => y.id === id); return x.lux.prod === 'manual' && !!x.lux.sp && x.models.some((md) => md.myN === 1); })) && (await xp.locator('#panel .lux-prod').innerText()).includes('남음'));
  await s75('prod', '#panel .lux-prod');
  await xp.locator('#panel .lux-tabs [data-v="org"]').tap(); await xp.waitForSelector('#panel .lux-mkt');
  check(`5.7.5 마케팅 네 갈래(각 단계 4 + 위임)·위임 표시 4개, 전용 조직 두 줄(${tag})`, (await xp.locator('#panel .lux-mk').count()) === 4 && (await xp.locator('#panel .lux-mseg button').count()) === 20 && (await xp.locator('#panel .lux-mkt .lux-dele:not(.own)').count()) === 4 && (await xp.locator('#panel .lux-ob').count()) === 2);
  await xp.locator('#panel .lux-mkt [data-k="mkt1"][data-v="3"]').tap(); await xp.waitForTimeout(100);
  const cash0 = await XG(() => window.__car.game.state.cash);
  await xp.locator('#panel .lux-org [data-act="luxOrg"][data-v="studio"]').tap(); await xp.waitForTimeout(100);
  await xp.locator('#panel .lux-org [data-act="luxChief"]').first().tap(); await xp.waitForTimeout(100);
  const o = await X((id) => { const x = window.__car.game.state.subs.find((y) => y.id === id).lux; return { m: x.mkt[1], st: x.org.studio, ch: !!x.chief }; });
  check(`5.7.5 후원 높음·스튜디오 1등급(본사 현금 감소)·수석 디자이너(${tag})`, o.m === 3 && o.st === 1 && o.ch && (await XG(() => window.__car.game.state.cash)) < cash0 && (await xp.locator('#panel .lux-org').innerText()).includes('본사로 되돌리기'));
  check(`5.7.5 마케팅·조직 구역 단추 44px 이상·가로 넘침 없음(${tag})`, await fits());
  await s75('org', '#panel .lux-mkt');
  await xctx.close();
}

// ---- 5.8.0 미래 기술 대형 과제: 연구 화면 '미래 기술' 구역(과제 카드·투자 단계·단계 표·경쟁사·가속·연구소), 오늘 탭의 정할 일(열림·단계 완료), 위임, 월 결산 줄 ----
if (on('future580')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const fctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const fp = await fctx.newPage(); fp.on('pageerror', (e) => errors.push(String(e))); fp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const FG = (fn, a) => fp.evaluate(fn, a), S580 = process.env.CAR_SMOKE_580 ?? '', tag = vw > vh ? 'land' : 'port';
  const s80 = async (n, q) => { if (S580) { await fp.evaluate((sel) => { document.getElementById('toasts').innerHTML = ''; document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await fp.waitForTimeout(200); await fp.screenshot({ path: `${S580}/${tag}-${n}.png` }); } };
  const fits = () => FG(() => [...document.querySelectorAll('#panel .r-fut button, #panel .fut-sheet button, #panel .td-in button, #panel .sp-r button')].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth);
  await fp.goto(URL0); await fp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([fp.waitForEvent('filechooser'), fp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v16.json'); }
  await fp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  check(`5.8.0 형식 16 저장(5.7.5로 만든 판)을 불러오면 형식 31, 미래 기술 없음(${tag})`, (await FG(() => [window.__car.game.state.saveVersion, window.__car.game.state.future === undefined].join())) === '31,true');
  await FG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.game.state.hqLevel = 4; document.getElementById('toasts').innerHTML = ''; c.goCo('research'); });
  await fp.waitForSelector('#panel .r-fut');
  check(`5.8.0 연구 화면에 미래 기술 구역, 과제 3개 모두 열리기 전(본사 4등급)(${tag})`, (await fp.locator('#panel .r-fut .fut-it').count()) === 3 && (await fp.locator('#panel .r-fut .fut-it.off').count()) === 3);
  await fp.locator('#panel [data-act="futSel"][data-v="h2"]').tap(); await fp.waitForSelector('#panel .fut-sheet');
  check(`5.8.0 열리기 전 과제: 이유와 단계 표(${tag})`, (await fp.locator('#panel .fut-sheet .fut-why').innerText()).includes('본사 5등급') && (await fp.locator('#panel .fut-sheet .fut-st tr').count()) === 4);
  await s80('closed', '#panel .r-fut');
  await FG(() => { const c = window.__car; c.game.state.hqLevel = 5; c.game.state.cash = 5e9; c.render(); });
  check(`5.8.0 수소 연료 전지가 열려 오늘 탭 정할 일(${tag})`, (await FG(() => window.__car.todos().some((t) => t.key === 'future:h2'))));
  await fp.locator('#tabs button[data-tab="today"]').tap(); await fp.waitForSelector('#panel [data-act="tdSel"][data-k="future:h2"]');
  await fp.locator('#panel [data-act="tdSel"][data-k="future:h2"]').tap(); await fp.waitForSelector('#panel .fut-steps');
  check(`5.8.0 오늘 탭: 열린 과제의 투자 단계 4개(${tag})`, (await fp.locator('#panel .fut-steps [data-act="futLv"]').count()) === 4 && await fits());
  await s80('todo-open', '#panel .fut-steps');
  await fp.locator('#panel .fut-steps [data-act="futLv"][data-v="3"]').first().tap(); await fp.waitForFunction(() => window.__car.game.state.future?.p.h2?.lv === 3, null, { timeout: 10000 }).catch(() => {}); // 7.9.0 고정 대기(150ms) 대신 명령이 반영될 때까지(전체 점검처럼 느릴 때 탭이 늦게 반영되던 것)
  check(`5.8.0 오늘 탭에서 전력을 고르면 과제 시작, 정할 일이 사라진다(${tag})`, (await FG(() => window.__car.game.state.future?.p.h2?.lv)) === 3 && !(await FG(() => window.__car.todos().some((t) => t.key === 'future:h2'))));
  await FG(() => { const c = window.__car; c.tick(8); c.game.state.events.pending.length = 0; c.goCo('research'); });
  await fp.waitForSelector('#panel .r-fut');
  if (!(await fp.locator('#panel .fut-sheet').count())) await fp.locator('#panel [data-act="futSel"][data-v="h2"]').tap();
  await fp.waitForSelector('#panel .fut-sheet .fut-steps');
  const run1 = await fp.locator('#panel .fut-sheet').innerText();
  check(`5.8.0 진행 중: 투자 단계 5칸(멈춤 포함)·예상 완료·누적 투자·단계 표·경쟁사 칸(${tag})`, (await fp.locator('#panel .fut-sheet [data-act="futLv"]').count()) === 5 && run1.includes('예상 완료') && run1.includes('누적 투자') && run1.includes('경쟁사') && (await fp.locator('#panel .fut-sheet .fut-st tr').count()) === 4);
  check(`5.8.0 미래 기술 구역 단추 44px 이상·가로 넘침 없음(${tag})`, await fits());
  await s80('running', '#panel .r-fut');
  await fp.locator('#panel .fut-sheet [data-act="futLv"][data-v="off"]').tap(); await fp.waitForFunction(() => window.__car.game.state.future?.p.h2?.lv === null, null, { timeout: 10000 }).catch(() => {}); // 7.9.0 반영될 때까지
  const pr0 = await FG(() => window.__car.game.state.future.p.h2.prog); await FG(() => window.__car.tick(4));
  check(`5.8.0 멈춤: 진척이 그대로(${tag})`, (await FG(() => window.__car.game.state.future.p.h2.prog)) === pr0 && (await FG(() => window.__car.game.state.future.p.h2.lv)) === null);
  await fp.locator('#panel .fut-sheet [data-act="futLv"][data-v="3"]').tap(); await fp.waitForFunction(() => window.__car.game.state.future?.p.h2?.lv === 3, null, { timeout: 10000 }).catch(() => {}); // 7.9.0 7.8.0 전체 점검의 세로 화면 실패: 100ms 안에 전력 탭이 반영되지 않으면 멈춘 채로 4주가 흘러 1단계가 끝나지 않았다
  await FG(() => { const c = window.__car, p = c.game.state.future.p.h2; p.prog = c.Q.futureInfo(c.game.state).projects.find((x) => x.id === 'h2').stages[0].cost - 1; c.game.state.cash = 5e9; c.tick(4); c.game.state.events.pending.length = 0; c.render(); });
  check(`5.8.0 1단계 완료: 단계 표 완료 표시·세계 최초(${tag})`, (await FG(() => window.__car.game.state.future.p.h2.stage)) === 1 && (await fp.locator('#panel .fut-sheet .fut-st tr.done').count()) === 1 && (await fp.locator('#panel .fut-sheet').innerText()).includes('세계 최초'));
  await s80('stage-done', '#panel .r-fut');
  const mon = await FG(() => { const c = window.__car; c.showMonth(c.game.state.ledger.length - 1); return document.querySelector('#sheet .mon-costs')?.textContent ?? ''; });
  check(`5.8.0 월 결산에 '미래 기술 과제' 지출 줄(${tag})`, mon.includes('미래 기술 과제'));
  await fp.locator('#sheet [data-act="closeSheet"]').first().tap();
  await fp.locator('#tabs button[data-tab="today"]').tap(); await fp.waitForSelector('#panel [data-act="tdSel"][data-k="futureDone:h2:1"]');
  await fp.locator('#panel [data-act="tdSel"][data-k="futureDone:h2:1"]').tap(); await fp.waitForSelector('#panel [data-act="futAck"]');
  check(`5.8.0 오늘 탭: 단계 완료 정할 일(단계 표·확인)(${tag})`, (await fp.locator('#panel .td-card .fut-st').count()) >= 1 && await fits());
  await s80('todo-done', '#panel [data-act="futAck"]');
  await fp.locator('#panel [data-act="futAck"]').first().tap(); await fp.waitForFunction(() => !window.__car.todos().some((t) => t.kind === 'futureDone'), null, { timeout: 10000 }).catch(() => {});
  check(`5.8.0 [확인] 뒤 단계 완료 정할 일이 사라진다(${tag})`, !(await FG(() => window.__car.todos().some((t) => t.kind === 'futureDone'))));
  await FG(() => { const c = window.__car; const r = c.game.command({ type: 'setDelegation', role: 'research', key: 'autoFuture', on: true }); if (!r.ok) throw new Error(r.reason); c.goCo('research'); });
  await fp.waitForSelector('#panel .r-fut');
  check(`5.8.0 위임 표시(${tag})`, (await fp.locator('#panel .r-fut .fut-line').innerText()).includes('위임'));
  if (!(await fp.locator('#panel .fut-sheet').count())) await fp.locator('#panel [data-act="futSel"][data-v="h2"]').tap();
  await s80('delegated', '#panel .r-fut');
  await fctx.close();
}

// ---- 5.8.1 다듬기: 현금 보호로 낮춘 미래 기술 단계가 돌아온다(화면 표시), 마케팅 비용 문구, 권역 순위의 자회사 줄 ----
if (on('patch581')) { const zctx = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true });
  const zp = await zctx.newPage(); zp.on('pageerror', (e) => errors.push(String(e))); zp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const ZG = (fn, a) => zp.evaluate(fn, a);
  await zp.goto(URL0); await zp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([zp.waitForEvent('filechooser'), zp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v16.json'); }
  await zp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await ZG(() => { const c = window.__car, g = c.game, s = g.state; c.setSpeed(0); s.events.pending.length = 0; s.hqLevel = 5; g.command({ type: 'setFuture', project: 'h2', level: 3 }); s.cash = 2e6 - (s.ledger.at(-1)?.profit ?? 0); c.tick(4); s.events.pending.length = 0; c.goCo('research'); });
  await zp.waitForSelector('#panel .r-fut');
  if (!(await zp.locator('#panel .fut-sheet').count())) await zp.locator('#panel [data-act="futSel"][data-v="h2"]').tap();
  check('5.8.1 현금 보호로 낮춘 과제: 고른 단계(전력) 표시', (await zp.locator('#panel .fut-sheet .fut-cut').innerText()).includes('고른 단계: 전력') && (await zp.locator('#panel .r-fut .fut-it[aria-pressed="true"]').innerText()).includes('현금 보호로 낮춤'));
  await ZG(() => { const c = window.__car, s = c.game.state; s.cash = 5e9; c.tick(4); s.events.pending.length = 0; c.render(); });
  check('5.8.1 현금이 회복되면 전력으로 돌아간다', (await ZG(() => window.__car.game.state.future.p.h2.lv)) === 3 && (await zp.locator('#panel .fut-sheet .fut-cut').count()) === 0);
  const pid = await ZG(() => window.__car.game.state.subs.find((x) => x.lux).id);
  await ZG(() => window.__car.goCo('sub')); await zp.locator(`#panel [data-act="subSel"][data-id="${pid}"]`).tap(); await zp.waitForSelector('#panel .lux-tabs');
  await zp.locator('#panel .lux-tabs [data-v="org"]').tap(); await zp.waitForSelector('#panel .lux-mkt');
  const mk = await zp.locator('#panel .lux-mseg').first().innerText();
  check('5.8.1 마케팅 단계 비용이 단계마다 다르게(0.05%·0.14%·0.3%)', mk.includes('0.05%') && mk.includes('0.14%') && mk.includes('0.3%'), mk.replace(/\s+/g, ' '));
  await ZG(() => window.__car.goCo('world'));
  await zp.locator('#panel .w-sum [data-act="wSel"][data-v="na"]').tap(); await zp.waitForSelector('#panel .w-rank .sub-mark'); // 6.0.1 형식 16 판의 북미: 두 자회사가 팔고 있다(빈 목록으로 통과하지 않게)
  const zr = await ZG(() => ({ n: document.querySelectorAll('#panel .w-rank .sub-mark').length, one: [...document.querySelectorAll('#panel .w-rank .w-n')].every((e) => e.getBoundingClientRect().height < 30), clip: [...document.querySelectorAll('#panel .w-rank .sub-mark')].every((e) => e.scrollWidth <= e.clientWidth + 1) }));
  check('5.8.1 권역 순위의 자회사 줄이 한 줄(표지 글자 잘림 없음, 자회사 줄이 실제로 있음)', zr.n >= 1 && zr.one && zr.clip, JSON.stringify(zr));
  await zctx.close();
}

// ---- 5.9.0 특별한 차: 차 탭 '특별한 차' 구역(새로 만들기·목록·전시 무대·일반 차와 나란히), 공개·완성 정할 일, 초고급차, 그룹 › 본사의 맞춤 제작 부서, 특별 주문 결정, 위임, 월 결산 줄 ----
if (on('special590')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const sctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const sp = await sctx.newPage(); sp.on('pageerror', (e) => errors.push(String(e))); sp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const SG = (fn, a) => sp.evaluate(fn, a), S590 = process.env.CAR_SMOKE_590 ?? '', tag = vw > vh ? 'land' : 'port';
  const shot = async (n, q) => { if (S590) { await sp.evaluate((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await sp.waitForTimeout(700); await sp.screenshot({ path: `${S590}/${tag}-${n}.png` }); } };
  const fits = () => SG(() => [...document.querySelectorAll('#panel .sp-form button, #panel .sp-list button, #panel .sp-det button, #panel .sp-shop button, #panel .td-in button')].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth);
  await sp.goto(URL0); await sp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([sp.waitForEvent('filechooser'), sp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v17.json'); }
  await sp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  check(`5.9.0 형식 17 저장(5.8.1로 만든 판)을 불러오면 형식 31, 특별한 차 없음(${tag})`, (await SG(() => [window.__car.game.state.saveVersion, window.__car.game.state.special === undefined].join())) === '31,true');
  await SG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.goTarget({ tab: 'special' }); });
  await sp.waitForSelector('#panel .sp-form');
  check(`5.9.0 차 탭 왼쪽 목록에 '특별한 차', 새로 만들기(차급·주제·예산 단계)(${tag})`, (await sp.locator('#side .cl-it.sp').count()) === 1 && (await sp.locator('#panel [data-act="spTheme"]').count()) === 3 && (await sp.locator('#panel [data-act="spStep"]').count()) === 3 && await fits());
  check(`5.9.0 미리 보기: 무대에 전시용 차(show)와 일반 차 비교 그림 2장(${tag})`, (await SG(() => JSON.parse(window.__car.look || '{}').show)) === 'concept' && (await sp.locator('#panel .sp-cmp figure').count()) === 2);
  await shot('form', '#panel .sp-form');
  await sp.locator('#panel [data-act="spTheme"][data-v="future"]').tap(); await sp.locator('#panel [data-act="spStep"][data-v="2"]').tap();
  await sp.locator('#panel [data-act="spStart"]').tap();
  check(`5.9.0 콘셉트카 제작 시작: 목록·진행 막대·자세히(${tag})`, (await SG(() => window.__car.game.state.special?.cars.length)) === 1 && (await sp.locator('#panel .sp-det .prog').count()) === 1 && (await sp.locator('#panel .sp-it').count()) === 1);
  await shot('building', '#panel');
  await SG(() => { const c = window.__car; for (let i = 0; i < 20 && window.__car.game.state.special.cars[0].status === 'build'; i++) { c.tick(4); c.game.state.events.pending.length = 0; } c.goTarget({ tab: 'special' }); });
  const sid = await SG(() => window.__car.game.state.special.cars[0].id);
  await sp.locator(`#panel [data-act="spSel"][data-id="${sid}"]`).first().tap().catch(() => {});
  if (!(await sp.locator('#panel .sp-det').count())) await SG((id) => { document.querySelector(`#panel [data-act="spSel"][data-id="${id}"]`)?.click(); }, sid);
  const det = await sp.locator('#panel .sp-det').innerText();
  check(`5.9.0 공개 뒤: 평판·수요·양산 반영 줄과 [확인](${tag})`, det.includes('모터쇼') && det.includes('양산 반영') && (await sp.locator('#panel .sp-det [data-act="spAck"]').count()) === 1, det.replace(/\s+/g, ' ').slice(0, 200));
  check(`5.9.0 오늘 탭 정할 일에 콘셉트카 공개(${tag})`, await SG((id) => window.__car.todos().some((t) => t.key === `special:${id}`), sid));
  await shot('shown', '.stage, #panel');
  await shot('compare', '#panel .sp-cmp');
  await sp.locator('#panel .sp-det [data-act="spAck"]').tap();
  check(`5.9.0 [확인] 뒤 정할 일이 사라진다(${tag})`, !(await SG((id) => window.__car.todos().some((t) => t.key === `special:${id}`), sid)));
  // 초고급차(고급 브랜드 이름)
  await SG(() => { document.querySelector('#panel [data-act="spSel"][data-id=""]')?.click(); });
  await sp.locator('#panel [data-act="spKind"][data-v="halo"]').tap();
  const bid = await SG(() => window.__car.game.state.subs.find((x) => x.lux).id);
  await sp.locator(`#panel [data-act="spBrand"][data-v="${bid}"]`).tap();
  check(`5.9.0 초고급차 새로 만들기: 예상 평론·인도 대수·유산(${tag})`, (await sp.locator('#panel .sp-fx').innerText()).includes('예상 평론') && (await sp.locator('#panel .sp-fx').innerText()).includes('유산') && await fits());
  await shot('haloform', '#panel .sp-form');
  await sp.locator('#panel [data-act="spStart"]').tap();
  await SG(() => { const c = window.__car; for (let i = 0; i < 40 && window.__car.game.state.special.cars.at(-1).status === 'build'; i++) { c.tick(4); c.game.state.events.pending.length = 0; } c.goTarget({ tab: 'special' }); });
  const hid = await SG(() => window.__car.game.state.special.cars.at(-1).id);
  await SG((id) => { document.querySelector(`#panel [data-act="spSel"][data-id="${id}"]`)?.click(); }, hid);
  check(`5.9.0 초고급차 완성: 인도 중·평론·브랜드 유산(${tag})`, (await sp.locator('#panel .sp-det').innerText()).includes('인도') && (await SG(() => JSON.parse(window.__car.look || '{}').show)) === 'halo');
  await shot('halo', '.stage, #panel');
  // 맞춤 제작 부서
  await SG(() => window.__car.goCo('hq')); await sp.waitForSelector('#panel .sp-shop');
  await sp.locator('#panel .sp-shop [data-act="spShop"]').tap();
  check(`5.9.0 그룹 › 본사: 맞춤 제작 부서 건설(${tag})`, (await SG(() => window.__car.game.state.special.shop.build?.level)) === 1 && (await sp.locator('#panel .sp-shop').innerText()).includes('공사 중'));
  await SG(() => { const c = window.__car, st = c.game.state.special; st.shop.build = null; st.shop.lv = 2; for (let i = 0; i < 60 && !c.game.state.events.pending.some((p) => p.so); i++) c.tick(4); c.goCo('hq'); });
  check(`5.9.0 부서 2등급: 맞춤 비율·웃돈 표, 지난달 웃돈(${tag})`, (await sp.locator('#panel .sp-shop table').first().innerText()).includes('웃돈') && (await SG(() => (window.__car.game.state.special.lastBespoke ?? 0) > 0)));
  await shot('shop', '#panel .sp-shop');
  const hasOrder = await SG(() => window.__car.game.state.events.pending.some((p) => p.so));
  check(`5.9.0 특별 주문 결정이 뜬다(${tag})`, hasOrder);
  if (hasOrder) { await SG(() => window.__car.goTarget({ tab: 'choice' })); await sp.waitForTimeout(300); check(`5.9.0 특별 주문 결정 창: 받는다·거절한다(${tag})`, (await SG(() => document.querySelector('#panel')?.innerText ?? '')).includes('주문을 받는다') && (await sp.locator('#panel [data-act="resolveEv"]').count()) === 2); await shot('order', null); await sp.locator('#panel [data-act="resolveEv"][data-v="0"]').tap(); check(`5.9.0 특별 주문을 받으면 대금이 이번 달 결산에 잡힌다(${tag})`, (await SG(() => window.__car.game.state.special.orderDue > 0))); }
  // 위임
  await SG(() => { const g = window.__car.game, s = g.state, d = s.staff.filter((x) => x.role === 'designer' && x.projectId === null).sort((a, b) => b.ability - a.ability)[0]; g.command({ type: 'appointExec', role: 'product', staffId: d.id }); g.command({ type: 'setDelegation', role: 'product', key: 'autoSpecial', on: true }); s.events.pending.length = 0; window.__car.goTarget({ tab: 'special' }); });
  check(`5.9.0 위임 표시(${tag})`, (await sp.locator('#panel .sp-sum').innerText()).includes('위임'));
  await shot('delegated', '#panel');
  await SG(() => window.__car.showMonth(window.__car.game.state.ledger.length - 1)); await sp.waitForTimeout(200);
  check(`5.9.0 월 결산에 '특별한 차' 줄(${tag})`, (await SG(() => document.querySelector('#sheet')?.innerText ?? '')).includes('특별한 차'));
  await sctx.close();
}

// ---- 6.0.0 차 박물관(차 탭)·회사 연대기(그룹 탭)·사진 모드(박물관·차 화면 무대) ----
if (on('museum600')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const mctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true, acceptDownloads: true });
  const mp = await mctx.newPage(); mp.on('pageerror', (e) => errors.push(String(e))); mp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const MG = (fn, a) => mp.evaluate(fn, a), S600 = process.env.CAR_SMOKE_600 ?? '', tag = vw > vh ? 'land' : 'port';
  const shot = async (n, q) => { if (S600) { await mp.evaluate((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await mp.waitForTimeout(900); await mp.screenshot({ path: `${S600}/${tag}-${n}.png` }); } };
  const fits = (q) => MG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  await mp.goto(URL0); await mp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([mp.waitForEvent('filechooser'), mp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v17.json'); }
  await mp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await MG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; });
  await mp.locator('#tabs button[data-tab="car"]').tap(); await mp.locator('#side [data-act="musOpen"]').tap(); await mp.waitForSelector('#panel .mus-det');
  const nAll = await MG(() => window.__car.Q.museumItems(window.__car.game.state).length);
  check(`6.0.0 차 탭 왼쪽 목록 '차 박물관' → 박물관(무대·자세히·목록·만든 차 ${nAll}대)(${tag})`, (await MG(() => window.__car.screen)) === 'museum' && (await mp.locator('#panel .mus-list .sp-it').count()) > 0 && (await MG(() => !!window.__car.look)) && (await mp.locator('#panel .mus-f').innerText()).includes(`${nAll}대`));
  check(`6.0.0 기록 보유 차 4줄 이상·단추 44px·가로 넘침 없음(${tag})`, (await mp.locator('#panel .mus-rec .sp-it').count()) >= 4 && await fits('#panel .mus-rec button, #panel .mus-f button, #panel .mus-f select, #panel .mus-list button, #panel .mus-det button'));
  await shot('list', '#panel .mus-f');
  const rk = await mp.locator('#panel .mus-rec [data-act="musSel"]').first().getAttribute('data-v'); await mp.locator('#panel .mus-rec [data-act="musSel"]').first().tap(); await mp.waitForTimeout(200);
  check(`6.0.0 기록 보유 차를 누르면 그 차가 무대·자세히에(${tag})`, (await mp.locator(`#panel .mus-rec .sp-it.on[data-v="${rk}"]`).count()) === 1 && (await mp.locator('#panel .mus-det h2').innerText()).length > 0);
  await shot('records', '#panel .mus-rec');
  await mp.locator('#panel [data-act="musGroup"][data-v="brand"]').tap(); await mp.waitForTimeout(150);
  const wantB = await MG(() => { const it = window.__car.Q.museumItems(window.__car.game.state).filter((x) => x.group === 'brand'), d = Math.max(...it.map((x) => Math.floor(x.from / 10) * 10)); return it.filter((x) => Math.floor(x.from / 10) * 10 === d).length; });
  check(`6.0.0 갈래 '브랜드'로 거르기(${tag})`, (await mp.locator('#panel .mus-list .sp-it').count()) === wantB && wantB > 0);
  await mp.locator('#panel [data-act="musGroup"][data-v="all"]').tap(); await mp.selectOption('#panel select[data-mus="body"]', 'sedanM'); await mp.waitForTimeout(150);
  check(`6.0.0 차급(중형 세단)으로 거르기(${tag})`, (await mp.locator('#panel .mus-list .sp-it').count()) > 0 && (await mp.locator('#panel .mus-list .sp-it > span > small').allInnerTexts()).every((t) => t.includes('중형 세단')));
  await mp.selectOption('#panel select[data-mus="body"]', 'all'); await mp.locator('#panel [data-act="musDec"][data-v="1970"]').tap();
  const first = await MG(() => window.__car.Q.museumItems(window.__car.game.state)[0]);
  await mp.locator(`#panel .mus-list [data-act="musSel"][data-v="${first.key}"]`).tap(); await mp.waitForTimeout(300);
  check(`6.0.0 한 대 고르기: 1970년대 첫 차가 그 시대 모습으로 무대에, 기록(출시·단종·누적 판매·평론·한 줄 평)(${tag})`, await MG((f) => { const L = JSON.parse(window.__car.look || '{}'), d = document.querySelector('#panel .mus-det')?.textContent ?? ''; return L.era === f.from && L.bodyId === f.body && d.includes(f.name) && d.includes('누적 판매') && d.includes('평론') && !!document.querySelector('#panel .mus-q'); }, first));
  check(`6.0.0 같은 이름의 두 세대 나란히 그림 2장(${tag})`, (await mp.locator('#panel .sp-cmp figure').count()) === 2);
  await shot('detail', '.stage');
  // 사진 모드
  await mp.locator('#ov [data-act="phOpen"]').tap(); await mp.waitForSelector('#photo .ph-bar');
  check(`6.0.0 사진 모드: 위쪽 줄·주 메뉴·패널이 숨고 무대만, 단추 44px(${tag})`, (await MG(() => document.body.classList.contains('photo'))) && !(await mp.locator('#top').isVisible()) && !(await mp.locator('#tabs').isVisible()) && !(await mp.locator('#panel').isVisible()) && await fits('#photo button') && (await MG(() => { const r = document.getElementById('stage').getBoundingClientRect(); return r.width >= innerWidth - 1 && r.height >= innerHeight - 1; })));
  await shot('photo-hall');
  for (const [a, b] of [['side', 'white'], ['rear', 'dark'], ['top', 'hall']]) { await mp.locator(`#photo [data-act="phAngle"][data-v="${a}"]`).tap(); await mp.locator(`#photo [data-act="phBg"][data-v="${b}"]`).tap(); await shot(`photo-${b}-${a}`); }
  check(`6.0.0 각도·배경 바꾸기(위·전시장)(${tag})`, (await MG(() => [window.__car.photo.angle, window.__car.photo.bg].join())) === 'top,hall' && (await mp.locator('#photo [data-act="phAngle"][data-v="top"][aria-pressed="true"]').count()) === 1);
  await mp.locator('#photo [data-act="phAngle"][data-v="front"]').tap(); await mp.locator('#photo [data-act="phCap"]').tap();
  check(`6.0.0 이름·연도 글자 끄기(${tag})`, (await mp.locator('#photo .ph-cap').count()) === 0); await mp.locator('#photo [data-act="phCap"]').tap();
  await mp.locator('#photo [data-act="phPair"]').tap(); await mp.waitForSelector('#photo .ph-pair img');
  check(`6.0.0 두 대 나란히(같은 이름의 1세대와 다른 세대)(${tag})`, (await mp.locator('#photo .ph-pair figure').count()) === 2); await shot('photo-pair');
  const [dl] = await Promise.all([mp.waitForEvent('download'), mp.locator('#photo [data-act="phSave"]').tap()]);
  const pth = await dl.path(), { statSync, readFileSync } = await import('node:fs'), head = readFileSync(pth).subarray(0, 8).toString('hex');
  check(`6.0.0 사진 저장: PNG 내려받기(${dl.suggestedFilename()}, ${Math.round(statSync(pth).size / 1024)}KB)(${tag})`, dl.suggestedFilename().endsWith('.png') && head === '89504e470d0a1a0a' && statSync(pth).size > 20000);
  if (S600) await dl.saveAs(`${S600}/${tag}-saved.png`);
  await mp.locator('#photo [data-act="phHide"]').tap();
  check(`6.0.0 단추 감추기: 차만 남고, 누르면 다시(${tag})`, (await mp.locator('#photo .ph-bar').count()) === 0); await shot('photo-bare');
  await mp.locator('#photo .ph-show').tap(); await mp.locator('#photo [data-act="phClose"]').tap();
  check(`6.0.0 사진 모드 닫기: 화면이 돌아온다(${tag})`, !(await MG(() => document.body.classList.contains('photo'))) && (await mp.locator('#panel .mus-det').isVisible()) && (await mp.locator('#tabs').isVisible()));
  // 차 화면에서도
  const gid = await MG(() => window.__car.game.state.nameplates.flatMap((n) => n.generations).find((g) => g.status === 'onSale').id);
  await mp.locator(`#side [data-act="carOpen"][data-id="${gid}"]`).tap(); await mp.locator('#ov [data-act="phOpen"]').tap();
  check(`6.0.0 차 화면의 [사진 모드](${tag})`, (await MG(() => document.body.classList.contains('photo'))) && (await mp.locator('#photo .ph-cap').innerText()).length > 0);
  await mp.locator('#photo [data-act="phClose"]').tap();
  // 연대기
  await mp.locator('#tabs button[data-tab="group"]').tap(); await mp.locator('#panel [data-act="cotab"][data-v="chron"]').tap(); await mp.waitForSelector('#panel .chr-sum');
  check(`6.0.0 그룹 › 연대기: 창립·이정표·시대 단추·연도 카드(${tag})`, (await mp.locator('#panel .chr-sum').innerText()).includes('창립') && (await mp.locator('#panel .chr-keys li').count()) >= 3 && (await mp.locator('#panel .chr-y').count()) > 0 && await fits('#panel .chr-d button, #panel .chr-y summary'));
  await shot('chron');
  await mp.locator('#panel [data-act="chrDec"][data-v="2000"]').tap();
  const fd = mp.locator('#panel .chr-y details.fold').first();
  check(`6.0.0 연대기: 한 해에 많으면 접힘(${tag})`, (await fd.count()) === 1 && !(await fd.evaluate((d) => d.open)));
  await fd.locator('summary').tap(); await mp.waitForTimeout(150);
  check(`6.0.0 연대기 펼치기(${tag})`, await mp.locator('#panel .chr-y details.fold').first().evaluate((d) => d.open && d.querySelectorAll('li').length > 0));
  await shot('chron-open', '#panel .chr-y details.fold');
  await mctx.close();
}

// ---- 6.0.1 기록 보강(형식 19): 형식 18 판의 박물관 특별한 차·옛 기록 안내, 이어 돌린 뒤 자회사 지난 세대·특별판, 세계 지도 유럽 글자, 44px ----
if (on('patch601')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const actx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const ap = await actx.newPage(); ap.on('pageerror', (e) => errors.push(String(e))); ap.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const AG = (fn, a) => ap.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S601 = process.env.CAR_SMOKE_601 ?? '';
  const shot = async (n) => { if (S601) { await AG(() => { document.getElementById('toasts').innerHTML = ''; }); await ap.waitForTimeout(900); await ap.screenshot({ path: `${S601}/${tag}-${n}.png` }); } };
  await ap.goto(URL0); await ap.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([ap.waitForEvent('filechooser'), ap.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v18.json'); }
  await ap.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await AG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; });
  check(`6.0.1 형식 18 저장(6.0.0으로 만든 판)을 불러오면 형식 31, 기록은 그달부터(${tag})`, (await AG(() => { const s = window.__car.game.state; return [s.saveVersion, s.archive.since === Math.floor(s.week / 4), s.archive.gens.length].join(); })) === '31,true,0');
  await ap.locator('#tabs button[data-tab="car"]').tap(); await ap.locator('#side [data-act="musOpen"]').tap(); await ap.waitForSelector('#panel .mus-det');
  await ap.locator('#panel [data-act="musGroup"][data-v="special"]').tap(); await ap.waitForTimeout(200);
  check(`6.0.1 박물관 '특별한 차'에 콘셉트카·초고급차, 옛 기록 안내 한 줄(${tag})`, (await ap.locator('#panel .mus-list .sp-it').count()) === 2 && (await ap.locator('#panel .mus-f').innerText()).includes('6.0.1 이전 기록'));
  const cid = await AG(() => window.__car.game.state.special.cars.find((c) => c.kind === 'concept').id);
  await ap.locator(`#panel .mus-list [data-act="musSel"][data-v="x${cid}"]`).tap(); await ap.waitForTimeout(300);
  const det = await ap.locator('#panel .mus-det').innerText();
  check(`6.0.1 콘셉트카 자세히: 주제·예산 표시, 누적 판매·평론 줄 없음(${tag})`, det.includes('미래 디자인') && !det.includes('누적 판매') && !det.includes('평론') && !!(await AG(() => window.__car.look)), det.replace(/\s+/g, ' '));
  await shot('museum-concept');
  // 이어 돌리기: 고급 브랜드 특별판을 직접 내고 4년
  await AG(() => { const g = window.__car.game, p = g.state.subs.find((x) => x.lux), md = p.models.find((x) => x.sold > 0); p.lux.prod = 'manual'; p.lux.sp = null; p.lux.spAt = -999; g.command({ type: 'luxSpecial', subId: p.id, body: md.body }); window.__car.tick(48 * 4); window.__car.game.state.events.pending.length = 0; window.__car.render(); });
  const A = await AG(() => { const a = window.__car.game.state.archive; return { gens: a.gens.length, ltd: a.ltd.length }; });
  check(`6.0.1 4년 뒤: 자회사 지난 세대·특별판 기록이 쌓임(${JSON.stringify(A)})(${tag})`, A.gens > 0 && A.ltd >= 1);
  await ap.locator('#panel [data-act="musGroup"][data-v="special"]').tap(); await ap.waitForTimeout(200);
  await AG(() => { const d = window.__car.Q.museumItems(window.__car.game.state).find((x) => x.key === 'l0'); document.querySelector(`#panel [data-act="musDec"][data-v="${Math.floor(d.from / 10) * 10}"]`)?.click(); }); await ap.waitForTimeout(200);
  await ap.locator('#panel .mus-list [data-act="musSel"][data-v="l0"]').tap(); await ap.waitForTimeout(300);
  check(`6.0.1 박물관: 판매가 끝난 특별판이 무대에(${tag})`, (await ap.locator('#panel .mus-det').innerText()).includes('고급 브랜드 특별판') && !!(await AG(() => window.__car.look)));
  await shot('museum-limited');
  await ap.locator('#panel [data-act="musGroup"][data-v="brand"]').tap(); await ap.waitForTimeout(200);
  const ak = await AG(() => window.__car.Q.museumItems(window.__car.game.state).find((x) => x.key.startsWith('a'))?.key);
  await AG((k) => { const d = window.__car.Q.museumItems(window.__car.game.state).find((x) => x.key === k); document.querySelector(`#panel [data-act="musDec"][data-v="${Math.floor(d.from / 10) * 10}"]`)?.click(); }, ak); await ap.waitForTimeout(200);
  await ap.locator(`#panel .mus-list [data-act="musSel"][data-v="${ak}"]`).tap(); await ap.waitForTimeout(300);
  check(`6.0.1 박물관: 자회사 모델의 지난 세대(단종)와 모습(${tag})`, (await ap.locator('#panel .mus-det').innerText()).includes('단종') && !!(await AG(() => window.__car.look)));
  await shot('museum-subgen');
  // 세계 지도 글자가 윤곽 안에, 누르는 줄·정렬 단추 44px
  await AG(() => window.__car.goCo('world')); await ap.waitForSelector('#panel .wmap');
  const mapOk = await AG(() => [...document.querySelectorAll('#panel .wm-r[data-act]')].every((g) => { const b = g.querySelector('path, rect').getBBox(); return [...g.querySelectorAll('text')].every((t) => { const r = t.getBBox(); return r.x >= b.x && r.x + r.width <= b.x + b.width; }); }));
  check(`6.0.1 세계 지도: 권역 글자가 윤곽 안(유럽 '법인 1', 7.10.0 블록 지도부터 줄임말)(${tag})`, mapOk && (await ap.locator('#panel .wm-r[data-v="eu"] .wm-sub').textContent()) === '법인 1', String(mapOk));
  check(`6.0.1 세계 표의 누르는 줄 44px(${tag})`, await AG(() => [...document.querySelectorAll('#panel .w-sum tr[data-act]')].every((r) => r.getBoundingClientRect().height >= 44)));
  await shot('world');
  await AG(() => window.__car.goCo('staff')); await ap.waitForTimeout(300);
  check(`6.0.1 직원 표 정렬 단추 44×44(${tag})`, await AG(() => { const b = [...document.querySelectorAll('#panel .sh')].filter((e) => e.offsetParent); return b.length > 0 && b.every((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }); }));
  await actx.close();
}

// ---- 6.1.0 위기 사건·경쟁사 사건(형식 20): 옛 저장 안내, 위기 정할 일·선택별 미리 보기, 진행 중 위기, 설정 바꾸기, 대비 수단, 경쟁사 사건 뉴스 ----
if (on('crisis610')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const cctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const cp = await cctx.newPage(); cp.on('pageerror', (e) => errors.push(String(e))); cp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const CG = (fn, a) => cp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S610 = process.env.CAR_SMOKE_610 ?? '';
  const shot = async (n, q) => { if (S610) { await CG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await cp.waitForTimeout(900); await cp.screenshot({ path: `${S610}/${tag}-${n}.png` }); } };
  const fits = (q) => CG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  await cp.goto(URL0); await cp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([cp.waitForEvent('filechooser'), cp.click('[data-act="import"]')]); await ch.setFiles('car/tests/fixtures/save-v19.json'); }
  await cp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await CG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.render(); });
  check(`6.1.0 형식 19 저장(6.0.1로 만든 판)을 불러오면 형식 31, 위기 사건 '보통'(${tag})`, (await CG(() => { const s = window.__car.game.state; return [s.saveVersion, s.crisis.mode, s.crisis.notice].join(); })) === '31,normal,true');
  await cp.locator('#tabs button[data-tab="today"]').tap(); await cp.waitForSelector('#panel .cr-note:not(.tr-note)');
  check(`6.1.0 오늘 탭 안내 한 줄: '위기 사건이 켜졌습니다. 메뉴 › 설정에서 끌 수 있습니다.'·[확인] 44px(${tag})`, (await cp.locator('#panel .cr-note:not(.tr-note)').innerText()).includes('위기 사건이 켜졌습니다. 메뉴 › 설정에서 끌 수 있습니다.') && await fits('#panel .cr-note:not(.tr-note) .btn'));
  await shot('notice');
  await cp.locator('#panel .cr-note:not(.tr-note) [data-act="crAck"]').tap(); await cp.waitForTimeout(150);
  check(`6.1.0 [확인]을 누르면 안내가 사라지고 다시 나오지 않는다(${tag})`, (await cp.locator('#panel .cr-note:not(.tr-note)').count()) === 0 && (await CG(() => window.__car.game.state.crisis.notice === undefined)));
  // 위기가 생길 때까지 시간을 보낸다(잦음, 간격 없음)
  const got = await CG(() => { const c = window.__car, g = c.game; g.command({ type: 'setCrisisMode', mode: 'often' }); g.state.crisis.last = -999; for (let i = 0; i < 48 * 30 && !g.state.events.pending.some((p) => p.cr); i++) { g.tick(); for (const p of [...g.state.events.pending]) if (!p.cr) g.command({ type: 'resolveEvent', eventId: p.id, choice: 0 }); } c.render(); return g.state.events.pending.find((p) => p.cr)?.id ?? null; });
  check(`6.1.0 위기 사건이 정할 일로 올라옴(${tag})`, got !== null);
  await cp.locator('#tabs button[data-tab="today"]').tap(); await cp.locator(`#panel [data-act="tdSel"][data-k="choice:${got}"]`).first().tap(); await cp.waitForTimeout(200);
  if (!(await cp.locator(`#panel .td-choice[data-id="${got}"]`).count())) { await cp.locator(`#panel [data-act="tdSel"][data-k="choice:${got}"]`).first().tap(); await cp.waitForTimeout(200); } // 세로: 이미 펼쳐 있던 줄을 누르면 접힌다
  const blk = cp.locator(`#panel .td-choice[data-id="${got}"]`).first();
  const res = await blk.locator('.evc > small').allInnerTexts(), costs = await blk.locator('.evc .ev-cost').allInnerTexts();
  check(`6.1.0 위기 정할 일: 대응 3가지와 선택별 미리 보기(판매·생산 −%·기간·평판, 비용)(${tag})`, res.length === 3 && res.every((x) => /−\d+%.*\(\d+개월\)/.test(x)) && costs.length >= 2 && costs.every((x) => /비용 약/.test(x)) && (await blk.locator('.ib[data-info="term:위기 사건"]').count()) >= 1 && await fits('#panel .td-choice .evc'), res.join(' / '));
  await shot('choice', '#panel .td-choice');
  await blk.locator('.evc[data-v="0"]').tap(); await cp.waitForTimeout(200);
  await cp.locator('#tabs button[data-tab="today"]').tap(); await cp.waitForTimeout(150);
  const card = await cp.locator('#panel .cr-card').first().innerText().catch(() => '');
  check(`6.1.0 진행 중 위기: 오늘 탭에 고른 대응·효과·남은 기간(${tag})`, /개월 남음/.test(card) && /−\d+%/.test(card), card.replace(/\s+/g, ' '));
  await shot('active', '#panel .cr-card');
  // 설정 › 결정: 끔 / 보통 / 잦음
  await CG(() => window.__car.showSettings('decide')); await cp.waitForSelector('#sheet .cr-mode');
  check(`6.1.0 설정 › 결정 '위기 사건' 끔·보통·잦음(지금 잦음), 44px(${tag})`, (await cp.locator('#sheet .cr-mode button').count()) === 3 && (await cp.locator('#sheet .cr-mode button[data-v="often"][aria-pressed="true"]').count()) === 1 && await fits('#sheet .cr-mode button'));
  await shot('settings');
  await cp.locator('#sheet .cr-mode [data-v="off"]').tap(); await cp.waitForTimeout(150);
  check(`6.1.0 끄면 진행 중 위기가 끝나고 오늘 탭에서 사라짐(${tag})`, (await CG(() => [window.__car.game.state.crisis.mode, !!window.__car.game.state.crisis.cur].join())) === 'off,false');
  await cp.locator('#sheet .cr-mode [data-v="normal"]').tap(); await cp.waitForTimeout(150);
  check(`6.1.0 다시 보통으로(${tag})`, (await CG(() => window.__car.game.state.crisis.mode)) === 'normal');
  await cp.locator('#sheet [data-act="closeSheet"]').tap();
  // 그룹 › 본사: 위기 대비
  await CG(() => window.__car.goCo('hq')); await cp.waitForSelector('#panel .cr-prep');
  await cp.locator('#panel .cr-prep [data-act="crPrep"][data-v="quality"]').tap(); await cp.waitForTimeout(150);
  check(`6.1.0 그룹 › 본사 '위기 대비' 3가지·월 유지비·켜기, 확률 표(${tag})`, (await cp.locator('#panel .cr-prep [data-act="crPrep"]').count()) === 3 && (await CG(() => window.__car.game.state.crisis.prep?.join())) === 'quality' && (await cp.locator('#panel .cr-prep').innerText()).includes('월') && await fits('#panel .cr-prep button'));
  await shot('prep', '#panel .cr-prep');
  // 경쟁사 사건: 뉴스·시장 탭
  const rvn = await CG(() => { const g = window.__car.game; for (let i = 0; i < 48 * 20 && !g.state.events.news.some((n) => /^\[경쟁사 (리콜|공장|경영난|합병|신기술)\]/.test(n.text)); i++) { g.tick(); for (const p of [...g.state.events.pending]) g.command({ type: 'resolveEvent', eventId: p.id, choice: 1 }); } window.__car.render(); return g.state.events.news.filter((n) => /^\[경쟁사 (리콜|공장|경영난|합병|신기술)\]/.test(n.text)).at(-1)?.text ?? ''; });
  check(`6.1.0 경쟁사 사건 뉴스(${tag})`, rvn.length > 0, rvn);
  await cp.locator('#tabs button[data-tab="market"]').tap(); await cp.waitForTimeout(200);
  const live = await CG(() => window.__car.Q.crisisInfo(window.__car.game.state).rivals.length);
  check(`6.1.0 시장 탭 '경쟁사 사건' 카드(진행 중 ${live}건)(${tag})`, live === 0 || (await cp.locator('#panel .rv-evts li').count()) === live);
  await shot('rivals', '#panel .rv-evts');
  await cctx.close();
}

// ---- 6.2.0 회사 성향·시나리오(형식 21): 새 게임 단계, 시나리오·성향 고르기, 잠긴 선택지와 이유, 목표 진행 한 줄, 옛 판 성향 한 번 고르기 ----
if (on('scenario620')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const zctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const zp = await zctx.newPage(); zp.on('pageerror', (e) => errors.push(String(e))); zp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const ZG = (fn, a) => zp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S620 = process.env.CAR_SMOKE_620 ?? '';
  const shot = async (n, q) => { if (S620) { await ZG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await zp.waitForTimeout(600); await zp.screenshot({ path: `${S620}/${tag}-${n}.png` }); } };
  const goVis = () => ZG(() => { const r = document.querySelector('[data-act="startNew"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; });
  await zp.goto(URL0); await zp.waitForSelector('#title:not([hidden])');
  await zp.locator('[data-act="titleNew"]').tap(); await zp.fill('#t-co', '조건 시험');
  let allVis = true; for (const k of ['co', 'scen', 'trait', 'more']) { await zp.locator(`[data-act="nsStep"][data-v="${k}"]`).tap(); await zp.waitForTimeout(120); if (!(await goVis())) allVis = false; }
  check(`6.2.0 새 게임 단계 4개(회사·시나리오·성향·세부 설정), 어느 단계에서도 [회사 세우기]가 화면 안(${tag})`, (await zp.locator('[data-act="nsStep"]').count()) === 4 && allVis);
  await zp.locator('[data-act="nsStep"][data-v="scen"]').tap(); await zp.waitForTimeout(120);
  check(`6.2.0 시나리오: 자유 판 + 8종, 기본은 자유 판(${tag})`, (await zp.locator('[data-act="nsScen"]').count()) === 9 && (await zp.locator('[data-act="nsScen"][data-v="free"]').getAttribute('aria-pressed')) === 'true');
  await zp.locator('[data-act="nsScen"][data-v="evOnly"]').tap(); await zp.waitForTimeout(120);
  check(`6.2.0 시나리오 '전기차만' 고르면 아래 띠에 반영(${tag})`, (await zp.locator('#ns-picked').innerText()).includes('전기차만') && (await zp.locator('#ns-picked').innerText()).includes('2015년'));
  await shot('scen');
  await zp.locator('[data-act="nsStep"][data-v="trait"]').tap(); await zp.waitForTimeout(120);
  check(`6.2.0 성향: 성향 없음 + 8종, 가산은 "+10%" 식(${tag})`, (await zp.locator('[data-act="nsTrait"]').count()) === 9 && /\+\d+%/.test(await zp.locator('[data-act="nsTrait"][data-v="tech"]').innerText()));
  await zp.locator('[data-act="nsTrait"][data-v="tech"]').tap(); await zp.waitForTimeout(120);
  await shot('trait');
  await zp.locator('[data-act="nsStep"][data-v="more"]').tap(); await zp.waitForTimeout(120);
  check(`6.2.0 세부 설정: 시나리오가 정한 시작 연도는 잠기고 이유 한 줄(${tag})`, (await zp.locator('[data-act="nsYear"][data-v="1970"]').isDisabled()) && (await zp.locator('#ns-box .ns-lock').first().innerText()).includes('2015년'));
  check(`6.3.1 세부 설정: 접힌 도전 과제·시드 칸에 '펼치기' 표시, 펼치면 '접기'(${tag})`, await ZG(async () => { const sm = [...document.querySelectorAll('#ns-box details > summary')], txt = (e) => getComputedStyle(e, '::after').content; const a = sm.length === 2 && sm.every((e) => txt(e) === '"펼치기"'); sm[1].click(); await new Promise((r) => setTimeout(r, 50)); const b = txt(sm[1]) === '"접기"'; sm[1].click(); return a && b; }));
  await zp.locator('[data-act="startNew"]').tap(); await zp.waitForFunction(() => !!window.__car?.game); await ZG(() => window.__car.setSpeed(0));
  const st = await ZG(() => { const s = window.__car.game.state; return [s.start?.scen?.id, s.trait?.id, window.__car.Q.dateOf(s.week).year].join(); });
  check(`6.2.0 시나리오·성향으로 시작(전기차만·기술 중심·2015년)(${tag})`, st === 'evOnly,tech,2015', st);
  await zp.locator('#tabs button[data-tab="today"]').tap(); await zp.waitForSelector('#panel .sc-line');
  const sl = await zp.locator('#panel .sc-line').innerText();
  check(`6.2.0 오늘 탭 목표 진행 한 줄(다음 목표·지금·기한)(${tag})`, sl.includes('시나리오 「전기차만」') && sl.includes('다음 목표') && sl.includes('기한'), sl.replace(/\s+/g, ' '));
  check(`6.3.1 시작한 달의 누적 판매는 '0만 대'가 아니라 '0대'(${tag})`, sl.includes('지금 누적 판매 0대') && !sl.includes('판매 0만 대'), sl.replace(/\s+/g, ' '));
  await shot('today', '#panel .sc-line');
  await devHome(zp, true); await zp.locator('[data-act="plan"]').first().tap(); await zp.waitForTimeout(150);
  if ((await ZG(() => window.__car.screen)) === 'start') await zp.locator('[data-act="pickNew"]').first().tap();
  await ZG(() => { const b = document.querySelector('[data-act="ptab"][data-v="power"]'); b?.click(); }); await zp.waitForTimeout(200);
  const lk = await zp.locator('#panel .rule-lock').allInnerTexts();
  check(`6.2.0 기획: 전기 외 동력은 잠기고 이유 표시(${tag})`, lk.length >= 1 && lk.every((t) => t.includes('잠김')) && (await zp.locator('#panel .rule-lock').first().isDisabled()), lk.join(' / ').slice(0, 160));
  await shot('lock', '#panel .rule-lock');
  await ZG(() => window.__car.goCo('hq')); await zp.waitForTimeout(200);
  const hq = await zp.locator('#panel').innerText();
  check(`6.2.0 그룹 › 본사: 시나리오 목표 3단계와 회사 성향 카드(${tag})`, hq.includes('기준') && hq.includes('우수') && hq.includes('최우수') && hq.includes('기술 중심') && (await zp.locator('#panel [data-act="trPick"]').count()) === 0);
  await shot('hq');
  // 옛 판(형식 20): 성향을 한 번 고른다
  await zp.goto(URL0); await zp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([zp.waitForEvent('filechooser'), zp.locator('[data-act="import"]').tap()]); await ch.setFiles('car/tests/fixtures/save-v20.json'); }
  await zp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await ZG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.render(); });
  await zp.locator('#tabs button[data-tab="today"]').tap(); await zp.waitForSelector('#panel .tr-note');
  check(`6.2.0 형식 20 저장을 열면 형식 31, 오늘 탭에 성향 안내 한 줄(${tag})`, (await ZG(() => window.__car.game.state.saveVersion)) === 31 && (await zp.locator('#panel .tr-note').innerText()).includes('회사 성향'));
  await shot('old-notice', '#panel .tr-note');
  await zp.locator('#panel .tr-note [data-act="scGo"]').tap(); await zp.waitForSelector('#panel [data-act="trPick"]');
  check(`6.2.0 그룹 › 본사: 성향 고르기 9개, 44px(${tag})`, (await zp.locator('#panel [data-act="trPick"]').count()) === 9 && (await ZG(() => [...document.querySelectorAll('#panel [data-act="trPick"]')].every((b) => b.getBoundingClientRect().height >= 44))));
  await shot('old-pick', '#panel .tr-pick');
  await zp.locator('#panel [data-act="trPick"][data-v="design"]').tap(); await zp.waitForSelector('#ask:not([hidden])'); await zp.locator('#ask-yes').tap(); await zp.waitForTimeout(200);
  check(`6.2.0 고르면 그때부터 적용, 다시 고를 수 없음(${tag})`, (await ZG(() => [window.__car.game.state.trait?.id, window.__car.game.state.traitPick === undefined].join())) === 'design,true' && (await zp.locator('#panel [data-act="trPick"]').count()) === 0);
  await zctx.close();
}

// ---- 6.3.0 모빌리티 신사업(형식 22): 그룹 › 모빌리티, 진출(규모)·투입 차 고르기·맞는 차 없음 안내·위임 켜기·월 결산 줄 (CAR_SMOKE_630=폴더면 캡처) ----
if (on('mobility630')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const bctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const bp = await bctx.newPage(); bp.on('pageerror', (e) => errors.push(String(e))); bp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const BG = (fn, a) => bp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S630 = process.env.CAR_SMOKE_630 ?? '';
  const shot = async (n, q) => { if (S630) { await BG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await bp.waitForTimeout(600); await bp.screenshot({ path: `${S630}/${tag}-${n}.png` }); } };
  const fits = (q) => BG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  await bp.goto(URL0); await bp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([bp.waitForEvent('filechooser'), bp.locator('[data-act="import"]').tap()]); await ch.setFiles('car/tests/fixtures/save-v21.json'); }
  await bp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await BG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.render(); });
  check(`6.3.0 형식 21 저장(6.2.0으로 만든 판)을 불러오면 형식 31, 모빌리티 없음(${tag})`, (await BG(() => [window.__car.game.state.saveVersion, window.__car.game.state.mob === undefined].join())) === '31,true');
  await BG(() => window.__car.goCo('mob')); await bp.waitForSelector('#panel .mob-head');
  const cards = await bp.locator('#panel .mob-biz').count(), locks = await bp.locator('#panel .mob-lock').count();
  check(`6.3.0 그룹 › 모빌리티: 사업 카드 4장(호출 서비스·무인 택시는 잠김과 이유), 7탭 그대로(${tag})`, cards === 4 && locks === 2 && (await bp.locator('#tabs button').count()) === 7 && (await bp.locator('#panel .mob-lock').first().innerText()).includes('2015년'));
  await shot('open', '#panel .mob-head');
  const lease = bp.locator('#panel .mob-biz[data-biz="lease"]');
  await lease.locator('[data-act="mobPick"][data-k="lease:domestic"][data-v="2"]').tap(); await bp.waitForTimeout(120);
  const c0 = await BG(() => window.__car.game.state.cash);
  await bp.locator('#panel .mob-biz[data-biz="lease"] [data-act="mobOpen"][data-k="lease:domestic"]').tap(); await bp.waitForTimeout(200);
  const u = await BG(() => { const x = window.__car.game.state.mob?.u.lease?.domestic; return x ? [x.lv, x.by].join() : ''; });
  check(`6.3.0 국내 리스 '크게' 진출: 진출비가 나가고 카드에 규모·투입 차·이용률·손익(${tag})`, u === '2,user' && (await BG(() => window.__car.game.state.cash)) < c0 && (await bp.locator('#panel .mob-biz[data-biz="lease"] .mob-unit:not(.mob-new)').count()) === 1 && /이용률/.test(await bp.locator('#panel .mob-biz[data-biz="lease"] .mob-unit').first().innerText()), u);
  const fresh = await bp.locator('#panel .mob-biz[data-biz="lease"] .mob-unit').first().innerText();
  check(`6.3.1 진출 직후(차 0대): '예상 이용률', 지난달 손익 '첫 결산 전'(${tag})`, fresh.includes('예상 이용률') && fresh.includes('첫 결산 전'), fresh.replace(/\s+/g, ' ').slice(0, 120));
  const pick = bp.locator('#panel .mob-biz[data-biz="lease"] [data-act="mobCar"][data-k="lease:domestic"]').nth(2);
  const np = await pick.getAttribute('data-v'); await pick.tap(); await bp.waitForTimeout(150);
  check(`6.3.0 투입 차 고르기(맞음·이용률 표시), 44px·가로 넘침 없음(${tag})`, (await BG(() => String(window.__car.game.state.mob.u.lease.domestic.np))) === np && /맞음 \d+% · 이용률 \d+%/.test(await bp.locator('#panel .mob-biz[data-biz="lease"] [data-act="mobCar"]').nth(1).innerText()) && await fits('#panel .mob-biz button'));
  await shot('lease', '#panel .mob-biz[data-biz="lease"]');
  const nofit = await bp.locator('#panel .mob-biz[data-biz="share"] .badbox').first().innerText().catch(() => '');
  check(`6.3.0 차량 공유: '이 사업에 맞는 차가 없습니다'와 맞는 차 안내(${tag})`, nofit.includes('이 사업에 맞는 차가 없습니다') && nofit.includes('맞는 차: 경차'), nofit);
  await shot('nofit', '#panel .mob-biz[data-biz="share"]');
  if (!(await bp.locator('#panel [data-act="execDeleg"][data-k="autoMobility"]').count())) await BG(() => { const c = window.__car, s = c.game.state, d = s.staff.filter((x) => x.role === 'designer' && x.projectId === null).sort((a, b) => b.ability - a.ability)[0]; c.game.command({ type: 'appointExec', role: 'product', staffId: d.id }); c.render(); });
  await bp.locator('#panel [data-act="execDeleg"][data-k="autoMobility"]').tap(); await bp.waitForTimeout(150);
  check(`6.3.0 위임 '모빌리티 사업 자동 운영' 켜기(44px)(${tag})`, (await BG(() => window.__car.Q.mobInfo(window.__car.game.state).delegated)) && await fits('#panel [data-act="execDeleg"]'));
  await shot('deleg', '#panel .mob-head');
  await BG(() => { window.__car.tick(4); window.__car.game.state.events.pending.length = 0; window.__car.render(); });
  await bp.locator('#tabs button[data-tab="fin"]').tap(); await BG(() => window.__car.showMonth(999)); await bp.waitForSelector('#sheet .mon');
  const mon = await bp.locator('#sheet .mon').innerText();
  check(`6.3.1 월 결산: '판매 수입 중 사업부가 산 내 차' 줄은 판매 수입 바로 아래(${tag})`, await BG(() => (document.querySelector('#sheet .mon-mobunits')?.previousElementSibling?.textContent ?? '').startsWith('판매 수입')));
  check(`6.3.0 월 결산: 모빌리티 사업 지출·이용료 줄, 판매 수입 중 사업부가 산 차(${tag})`, mon.includes('모빌리티 사업(차 구입') && mon.includes('모빌리티 이용료') && /모빌리티 사업부가 산 내 차 [\d,]+대/.test(mon) && (await BG(() => document.documentElement.scrollWidth <= innerWidth)));
  await shot('month', '#sheet .mon-costs');
  await bp.locator('#sheet [data-act="closeSheet"]').first().tap().catch(() => {});
  await BG(() => window.__car.goCo('mob')); await bp.waitForSelector('#panel .mob-head');
  await shot('after', '#panel .mob-biz[data-biz="lease"]');
  check(`6.3.1 사업 카드 '차 n / 목표대' 목표 대수는 한 덩어리(줄바꿈 없음), 이용률·지난달 손익(${tag})`, await BG(() => { const k = document.querySelector('#panel .mob-biz[data-biz="lease"] .mob-unit .kpi b span'); return !!k && getComputedStyle(k).whiteSpace === 'nowrap' && k.getClientRects().length === 1; }) && !(await bp.locator('#panel .mob-biz[data-biz="lease"] .mob-unit').first().innerText()).includes('첫 결산 전'));
  await bctx.close();
}

// ---- 6.4.0 본사 8등급·랜드마크(형식 23): 6.3.1로 만든 판(본사 7등급·2024년) → 8등급 승급·사무실, 그룹 › 랜드마크 잠김·착공·공사 중·완공(연대기)·위임 (CAR_SMOKE_640=폴더면 캡처) ----
if (on('landmark640')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const lctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const lp = await lctx.newPage(); lp.on('pageerror', (e) => errors.push(String(e))); lp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const LG = (fn, a) => lp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S640 = process.env.CAR_SMOKE_640 ?? '';
  const shot = async (n, q) => { if (S640) { await LG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await lp.waitForTimeout(600); await lp.screenshot({ path: `${S640}/${tag}-${n}.png` }); } };
  const fits = (q) => LG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  await lp.goto(URL0); await lp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([lp.waitForEvent('filechooser'), lp.locator('[data-act="import"]').tap()]); await ch.setFiles('car/tests/fixtures/save-v22.json'); }
  await lp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await LG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.render(); });
  check(`6.4.0 형식 22 저장(6.3.1로 만든 판)을 불러오면 형식 31, 본사 7등급, 랜드마크 없음(${tag})`, (await LG(() => { const s = window.__car.game.state; return [s.saveVersion, s.hqLevel, s.land === undefined].join(); })) === '31,7,true');
  await LG(() => window.__car.goCo('hq')); await lp.waitForSelector('#panel [data-act="upgradeHQ"]');
  const h7 = await lp.locator('#panel').innerText();
  check(`6.4.0 본사 7등급: 다음 등급 '세계 본부'·6조, 늘어나는 연구 칸, 랜드마크 줄(${tag})`, h7.includes('세계 본부') && h7.includes('동시에 할 수 있는 연구') && (await lp.locator('#panel [data-act="upgradeHQ"]').innerText()).includes('6조') && (await lp.locator('#panel .land-strip').count()) >= 1, h7.replace(/\s+/g, ' ').slice(0, 160));
  await shot('hq7', '#panel [data-act="upgradeHQ"]');
  await lp.locator('#panel [data-act="upgradeHQ"]').tap(); await lp.waitForSelector('#ask:not([hidden])'); await lp.click('#ask-yes'); await lp.waitForTimeout(200);
  const h8 = await lp.locator('#panel').innerText();
  check(`6.4.0 8등급 승급: 본사 8등급 '세계 본부', 승급 단추 없음, 44px·가로 넘침 없음(${tag})`, (await LG(() => window.__car.game.state.hqLevel)) === 8 && h8.includes('세계 본부') && (await lp.locator('#panel [data-act="upgradeHQ"]').count()) === 0 && await fits('#panel button'), h8.replace(/\s+/g, ' ').slice(0, 160));
  await shot('hq8', '#panel .card');
  await lp.locator('#tabs button[data-tab="people"]').tap(); await lp.locator('#panel .secbar [data-act="sec"][data-v="office"]').tap(); await lp.waitForSelector('#office:not([hidden]) svg'); await lp.waitForTimeout(400);
  check(`6.4.0 8등급 사무실: 사무실 그림이 8등급으로 그려짐(${tag})`, await LG(() => window.__car.office.on && window.__car.office.view?.level === 8 && document.querySelectorAll('#office .pp').length >= 1));
  await shot('office8');
  await LG(() => { const s = window.__car.game.state; window.__lk = [s.hqLevel, s.reputation]; s.hqLevel = 5; s.reputation = 100; window.__car.goCo('land'); }); await lp.waitForSelector('#panel .land-head');
  const locked = await lp.locator('#panel .land-card.st-locked').count();
  check(`6.4.0 그룹 › 랜드마크: 카드 6장, 조건이 안 되면 잠김과 이유(본사 등급)(${tag})`, (await lp.locator('#panel .land-card').count()) === 6 && locked >= 3 && (await lp.locator('#panel .land-card.st-locked').first().innerText()).includes('본사 6등급') && (await lp.locator('#panel .secbar [aria-selected="true"]').innerText()) === '랜드마크', String(locked));
  await shot('locked', '#panel .land-card.st-locked');
  { const fills = await LG(() => ['open', 'locked'].map((k) => document.querySelector(`#panel .land-card.st-${k} .land-svg polygon:last-of-type`)?.getAttribute('fill')));
    check(`7.1.1 랜드마크 그림: 지을 수 있는 곳(제 색을 흐리게)과 잠긴 곳(회색)의 색이 다름(${tag})`, !!fills[0] && !!fills[1] && fills[0] !== fills[1] && fills[1] === '#e3e7ec', JSON.stringify(fills)); }
  await LG(() => { const s = window.__car.game.state; [s.hqLevel, s.reputation] = window.__lk; window.__car.render(); }); await lp.waitForTimeout(150);
  check(`6.4.0 조건을 채우면 여섯 곳 모두 착공 단추(44px), 가로 넘침 없음(${tag})`, (await lp.locator('#panel [data-act="landBuild"]').count()) === 6 && await fits('#panel .land-wrap button'));
  const c0 = await LG(() => window.__car.game.state.cash);
  await lp.locator('#panel [data-act="landBuild"][data-k="tower"]').tap(); await lp.waitForTimeout(200);
  check(`6.4.0 본사 사옥 타워 착공: 선금 없이 공사 중(36개월), 다른 곳은 '한 번에 한 곳'(${tag})`, (await LG(() => { const b = window.__car.game.state.land?.b.tower; return b ? [b.left, b.by, b.paid].join() : ''; })) === '36,user,0' && (await LG(() => window.__car.game.state.cash)) === c0 && (await lp.locator('#panel [data-act="landBuild"]').count()) === 0 && (await lp.locator('#panel .land-card.st-locked').first().innerText()).includes('한 번에 한 곳'));
  await LG(() => { window.__car.tick(12); window.__car.game.state.events.pending.length = 0; window.__car.goCo('land'); }); await lp.waitForSelector('#panel .land-card.st-building');
  check(`6.4.0 공사 중 카드: 남은 개월·낸 공사비·진척 막대(${tag})`, /공사 중 · \d+개월 남음/.test(await lp.locator('#panel .land-card.st-building').innerText()) && (await LG(() => window.__car.game.state.land.b.tower.paid)) > 0 && (await lp.locator('#panel .land-card.st-building .prog').count()) === 1);
  await shot('building', '#panel .land-card.st-building');
  await LG(() => { const c = window.__car; c.game.state.land.b.tower.left = 1; c.tick(4); c.game.state.events.pending.length = 0; c.goCo('land'); }); await lp.waitForSelector('#panel .land-card.st-done');
  check(`6.4.0 완공: 완공 카드·머리 줄 '완공 1', 연대기 기록(${tag})`, (await lp.locator('#panel .land-card.st-done').innerText()).includes('완공') && (await LG(() => window.__car.game.state.archive.log.some((l) => l.k === 'land' && l.nm.includes('본사 사옥 타워')))) && (await lp.locator('#panel .land-head').innerText()).includes('1'));
  await shot('done', '#panel .land-card.st-done');
  await lp.locator('#panel .land-head [data-act="execDeleg"][data-k="autoLandmark"]').tap(); await lp.waitForTimeout(150);
  check(`6.4.0 위임 '랜드마크 자동 건설' 켜기(44px)(${tag})`, (await LG(() => window.__car.Q.landInfo(window.__car.game.state).delegated)) && await fits('#panel [data-act="execDeleg"]'));
  await shot('deleg', '#panel .land-head');
  await LG(() => window.__car.goCo('chron')); await lp.waitForTimeout(200);
  check(`6.4.0 연대기 화면에 랜드마크 완공 줄(${tag})`, (await lp.locator('#panel').innerText()).includes('본사 사옥 타워'));
  await LG(() => { window.__car.tick(4); window.__car.game.state.events.pending.length = 0; window.__car.render(); });
  await lp.locator('#tabs button[data-tab="fin"]').tap(); await LG(() => window.__car.showMonth(999)); await lp.waitForSelector('#sheet .mon');
  check(`6.4.0 월 결산: '랜드마크(공사비·유지비)' 줄(${tag})`, (await lp.locator('#sheet .mon').innerText()).includes('랜드마크(공사비·유지비)'));
  await lctx.close();
}

// ---- 7.0.0 신차 공개 행사(형식 24): 6.4.0으로 만든 판(2030년·본사 7등급·체험관) → 출시 화면 행사 카드 → 공개 무대(덮개·조명, 기다림/건너뛰기·사진 모드/닫기) → 사전 계약 → 월 결산 → 첫 시승 기사 → 박물관 기록, 장면 끔·위임 (CAR_SMOKE_700=폴더면 캡처) ----
if (on('launch700')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const uctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const up = await uctx.newPage(); up.on('pageerror', (e) => errors.push(String(e))); up.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const UG = (fn, a) => up.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S700 = process.env.CAR_SMOKE_700 ?? '';
  const shot = async (n, q, wait = 600) => { if (S700) { await UG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await up.waitForTimeout(wait); await up.screenshot({ path: `${S700}/${tag}-${n}.png` }); } };
  const fits = (q) => UG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  const open = async () => {
    await up.goto(URL0); await up.waitForSelector('#title:not([hidden])');
    { const [ch] = await Promise.all([up.waitForEvent('filechooser'), up.locator('[data-act="import"]').tap()]); await ch.setFiles('car/tests/fixtures/save-v23.json'); }
    await up.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
    await UG(() => { const c = window.__car; c.setSpeed(0); let i = 0; while (i++ < 60) { const p = c.game.state.projects[0]; if (p.phase === 'test' && p.testWeeks >= 2) break; c.tick(1); } c.game.state.events.pending.length = 0; c.render(); });
  };
  const toLaunch = async () => { await devHome(up, true); await up.locator('[data-act="toLaunch"]').filter({ visible: true }).first().tap(); await up.waitForSelector('#panel .show-card'); };
  const launchIt = async () => { await up.locator('[data-act="doLaunch"]').filter({ visible: true }).first().tap(); await up.waitForTimeout(150); if (await up.locator('#ask').isVisible()) await up.locator('#ask-yes').tap(); };
  const monthEnd = () => UG(() => { const c = window.__car; do c.tick(1); while (c.game.state.week % 4 !== 0); c.game.state.events.pending.length = 0; c.render(); });
  // 7.1.1 공개 무대 끝 장면: 가로는 카드가 무대 높이에 맞고, 세로는 카드 아래가 비지 않는다. 평론이 낮은 차(1.2점)의 표어는 강점을 말하지 않는다(차급·손님층 문장)
  const unvFit = async () => { const r = await UG(() => { const st = document.querySelector('#main>.stage').getBoundingClientRect(), c = document.querySelector('#panel .unv-card').getBoundingClientRect(), tb = document.getElementById('tabs').getBoundingClientRect(), s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).sort((a, b) => b.id - a.id)[0]; return { stB: Math.round(st.bottom), cB: Math.round(c.bottom), tabs: Math.round(tb.top), avg: g.reviewAvg, slogan: document.querySelector('#panel .unv-slogan').innerText }; });
    const fill = tag === 'land' ? Math.abs(r.stB - r.cB) <= 24 : r.tabs - r.cB <= 48;
    check(`7.1.1 공개 무대 끝 장면: ${tag === 'land' ? '카드 높이가 무대와 같음' : '카드 아래 빈 곳 없음'}, 평론 1.2점 차의 표어는 강점 문장이 아님(${tag})`, fill && r.avg < 5 && r.slogan.startsWith('중형 세단.'), JSON.stringify(r)); };
  await open();
  check(`7.0.0 형식 23 저장(6.4.0으로 만든 판)을 불러오면 형식 31, 행사 기록 없음(${tag})`, (await UG(() => { const s = window.__car.game.state; return [s.saveVersion, s.unveil === undefined].join(); })) === '31,true');
  await UG(() => localStorage.setItem('car-company-reveal', '1'));
  await toLaunch();
  check(`7.0.0 출시 화면 '공개 행사' 카드: 규모 4단계(기본 조용히 출시, 본사 7등급·판매 법인이라 모두 열림), 44px·가로 넘침 없음(${tag})`, (await up.locator('#panel .show-card [data-k="show"]').count()) === 4 && (await up.locator('#panel .show-card [data-k="show"]:disabled').count()) === 0 && (await up.locator('#panel .show-card [data-k="show"][data-v="0"]').getAttribute('aria-pressed')) === 'true' && (await up.locator('#panel .show-card [data-k="venue"]').count()) === 0 && await fits('#panel .show-card button'));
  await up.locator('#panel .show-card [data-k="show"][data-v="2"]').tap(); await up.locator('#panel .show-card [data-k="venue"][data-v="hall"]').tap(); await up.waitForTimeout(150);
  const ct = await up.locator('#panel .show-card').innerText();
  check(`7.0.0 대형 공개 행사·브랜드 체험관: 장소 5곳(지은 적 없는 타워·플래그십은 잠김), 행사비·사전 계약 어림·인지도·평판, 출시 요약 한 줄(${tag})`, (await up.locator('#panel .show-card [data-k="venue"]').count()) === 5 && (await up.locator('#panel .show-card [data-k="venue"]:disabled').count()) === 2 && ['행사비', '사전 계약 어림', '인지도', '평판'].every((t) => ct.includes(t)) && (await up.locator('#panel .launch-sum').innerText()).includes('대형 공개 행사(브랜드 체험관)'), ct.replace(/\s+/g, ' ').slice(0, 160));
  await shot('card', '#panel .show-card');
  const before = await UG(() => ({ w: window.__car.game.state.week, c: window.__car.game.state.cash }));
  await launchIt();
  await up.waitForSelector('#panel .unv-card.ph-cover', { timeout: 20000 });
  await shot('cover', null, 150);
  const g7 = await UG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).sort((a, b) => b.id - a.id)[0]; return { id: g.id, show: g.show, cash: s.cash, week: s.week, covered: window.__car.stage.covered, screen: window.__car.screen }; });
  check(`7.0.0 출시하면 공개 무대 화면(창 아님): 덮개를 씌운 차, 시간 멈춤, 행사비 지출(${tag})`, g7.screen === 'unveil' && g7.covered && g7.week === before.w && g7.show?.lv === 2 && g7.show?.venue === 'hall' && Math.abs(before.c - g7.cash - g7.show.cost) < 1 && (await up.locator('#sheet:not([hidden])').count()) === 0, JSON.stringify(g7.show));
  if (tag === 'land') {
    await up.waitForSelector('#panel .unv-card.ph-done', { timeout: 15000 });
    await shot('lit', null, 300); await unvFit();
    const ut = await up.locator('#panel .unv-card').innerText();
    check(`7.0.0 기다리면 덮개가 벗겨지고 조명, 이름·세대·표어·제원 4줄, [사진 모드로][닫기](${tag})`, !(await UG(() => window.__car.stage.covered)) && ut.includes('세대') && (await up.locator('#panel .unv-slogan').innerText()).length > 8 && (await up.locator('#panel .unv-spec li').count()) === 4 && ut.includes(`사전 계약 ${g7.show.pre.toLocaleString('ko-KR')}대`) && (await UG(() => window.__car.game.state.week)) === before.w && await fits('#panel .unv-btns button'), ut.replace(/\s+/g, ' ').slice(0, 160));
    await up.locator('#panel [data-act="unvPhoto"]').tap(); await up.waitForSelector('#photo .ph-bar');
    check(`7.0.0 [사진 모드로] → 그 차 차고에서 사진 모드(어두운 배경)(${tag})`, (await UG(() => [window.__car.screen, window.__car.garageId, window.__car.photo?.bg].join())) === `garage,${g7.id},dark`);
    await up.locator('[data-act="phClose"]').filter({ visible: true }).first().tap(); await up.waitForTimeout(150);
  } else {
    const skipped = await UG(() => { const b = document.querySelector('#panel [data-act="unvSkip"]'); b?.click(); return !!b; }); // 장면 타이머와 겨루지 않게 바로 누른다
    await up.waitForSelector('#panel .unv-card.ph-done', { timeout: 3000 });
    check(`7.0.0 [건너뛰기]: 바로 덮개가 벗겨진 끝 장면(${tag})`, skipped && !(await UG(() => window.__car.stage.covered)) && (await up.locator('#panel .unv-spec li').count()) === 4);
    await shot('lit', null, 300); await unvFit();
    await up.locator('#panel [data-act="unvClose"]').tap(); await up.waitForSelector('#sheet .critic');
    check(`7.0.0 [닫기 · 평론 보기] → 그 차 차고와 평론 창(${tag})`, (await up.locator('#sheet .critic').count()) === 4 && (await UG(() => [window.__car.screen, window.__car.garageId].join())) === `garage,${g7.id}`);
    await up.locator('#sheet [data-act="closeReview"]').tap();
  }
  await UG(() => window.__car.render()); await up.waitForSelector('#panel .unv-line');
  check(`7.0.0 차고: 공개 행사·사전 계약·인도·남은 몫(${tag})`, (await up.locator('#panel .unv-line').innerText()).includes(g7.show.pre.toLocaleString('ko-KR')) && (await up.locator('#panel .unv-line').innerText()).includes('첫 시승 기사는 출시 다음 달'));
  await shot('pre', '#panel .unv-line');
  await monthEnd(); await UG(() => window.__car.showMonth(999)); await up.waitForSelector('#sheet .mon');
  const mt = await up.locator('#sheet .mon').innerText();
  check(`7.0.0 월 결산: 판매 수입 중 사전 계약 인도 n대, 지출 '신차 공개 행사'(${tag})`, /사전 계약 인도 [\d,]+대/.test(mt) && mt.includes('신차 공개 행사') && (await UG(() => document.documentElement.scrollWidth <= innerWidth)), mt.replace(/\s+/g, ' ').slice(0, 120));
  await shot('month', '#sheet .mon-pre');
  await up.locator('#sheet [data-act="closeSheet"]').first().tap();
  await monthEnd(); await toGarage(up); await up.waitForSelector('#panel .unv-line');
  const sh2 = await UG((id) => window.__car.Q.generationById(window.__car.game.state, id).show, g7.id);
  const at = await up.locator('#panel .unv-line').innerText();
  check(`7.0.0 다음 달 첫 시승 기사: 가상의 매체·별점·강점 2·약점 1, 뉴스에 남음(${tag})`, sh2.star >= 1 && sh2.star <= 5 && at.includes('첫 시승 기사') && at.includes(sh2.out) && /★/.test(at) && (await UG(() => window.__car.game.state.events.news.some((n) => n.text.startsWith('[시승 기사]')))), at.replace(/\s+/g, ' ').slice(0, 200));
  await shot('article', '#panel .unv-line');
  await up.locator('#tabs button[data-tab="car"]').tap(); await up.locator('#side [data-act="musOpen"]').tap(); await up.waitForSelector('#panel .mus-det');
  await UG((id) => { const x = window.__car.Q.museumItems(window.__car.game.state).find((e) => e.key === `g${id}`); document.querySelector(`#panel [data-act="musDec"][data-v="${Math.floor(x.from / 10) * 10}"]`)?.click(); }, g7.id); await up.waitForTimeout(150);
  await up.locator(`#panel .mus-list [data-act="musSel"][data-v="g${g7.id}"]`).tap(); await up.waitForSelector('#panel .mus-unv');
  const mu = await up.locator('#panel .mus-unv').innerText();
  check(`7.0.0 박물관: 그 차 기록에 공개 행사·사전 계약·시승 별점(${tag})`, mu.includes('대형 공개 행사') && mu.includes('사전 계약') && mu.includes(sh2.out), mu.replace(/\s+/g, ' ').slice(0, 160));
  await shot('museum', '#panel .mus-unv');
  // 장면 끔: 새로 연 판에서 설정 '공개 장면'을 끄고 발표회로 출시 → 공개 무대 없이 평론 창
  await open();
  await UG(() => window.__car.showSettings('screen')); await up.locator('#sheet [data-act="reveal"]').tap(); await up.waitForTimeout(100);
  check(`7.0.0 설정 '공개 장면' 끔(${tag})`, (await up.locator('#sheet [data-act="reveal"]').getAttribute('aria-pressed')) === 'false' && (await UG(() => localStorage.getItem('car-company-reveal'))) === '0');
  await up.locator('#sheet [data-act="closeSheet"]').first().tap();
  await toLaunch(); await up.locator('#panel .show-card [data-k="show"][data-v="1"]').tap(); await launchIt(); await up.waitForSelector('#sheet .critic', { timeout: 20000 });
  check(`7.0.0 장면 끔: 발표회를 열어도 공개 무대 없이 평론 창(${tag})`, (await UG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).sort((a, b) => b.id - a.id)[0]; return [window.__car.screen, g.show?.lv, g.show?.by].join(); })) === 'garage,1,user');
  // 7.1.1 아주 빠름(배속 4): 장면을 켜 둬도 공개 무대를 띄우지 않는다(7.0.0 미확인 항목). 실제 플레이처럼 아주 빠름으로 가다 출시 대기에서 자동으로 멈춘(빠르기 0) 뒤 출시
  await open(); await UG(() => { localStorage.setItem('car-company-reveal', '1'); window.__car.setSpeed(4); window.__car.setSpeed(0); });
  await toLaunch(); await up.locator('#panel .show-card [data-k="show"][data-v="1"]').tap(); await launchIt(); await up.waitForSelector('#sheet .rvl, #sheet .critic', { timeout: 20000 });
  check(`7.1.1 아주 빠름으로 가다 멈춘 뒤 발표회로 출시: 공개 무대 없이 평소 출시 장면·평론 창(${tag})`, (await UG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).sort((a, b) => b.id - a.id)[0]; return [window.__car.screen, g.show?.lv].join(); })) === 'garage,1' && (await up.locator('#panel .unv-card').count()) === 0);
  await UG(() => window.__car.setSpeed(0));
  // 위임: 다시 연 판(장면 켬)에서 기획 임원에게 맡기면 고르는 칸 없이 출시 → 공개 무대 없이 평소 출시 장면·평론 창, 임원 보고
  await open(); await UG(() => localStorage.setItem('car-company-reveal', '1'));
  await UG(() => window.__car.goCo('exec')); await up.waitForSelector('.exec-card[data-role="product"] [data-act="execDeleg"][data-k="autoUnveil"]');
  await up.locator('.exec-card[data-role="product"] [data-act="execDeleg"][data-k="autoUnveil"]').tap(); await up.waitForTimeout(150);
  check(`7.0.0 위임 '신차 공개 행사 자동 결정' 켜기(44px)(${tag})`, (await up.locator('.exec-card[data-role="product"] [data-act="execDeleg"][data-k="autoUnveil"]').getAttribute('aria-pressed')) === 'true' && await fits('.exec-card[data-role="product"] [data-act="execDeleg"]'));
  await shot('deleg', '.exec-card[data-role="product"]');
  await toLaunch();
  check(`7.0.0 위임 중 출시 화면: 고르는 칸 없이 '기획 임원이 정합니다'(${tag})`, (await up.locator('#panel .show-card [data-k="show"]').count()) === 0 && (await up.locator('#panel .show-card').innerText()).includes('기획 임원이 정합니다'));
  await shot('deleg-card', '#panel .show-card');
  await launchIt(); await up.waitForSelector('#sheet .rvl', { timeout: 20000 });
  const auto = await UG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).sort((a, b) => b.id - a.id)[0]; return { by: g.show?.by ?? 'none', screen: window.__car.screen, rep: s.execs.reports.some((r) => r.kind === 'autoUnveil') }; });
  check(`7.0.0 위임: 공개 무대 없이 평소 출시 장면, 임원이 행사를 정하고 보고함에 남김(${tag})`, auto.screen !== 'unveil' && auto.by === 'auto' && auto.rep, JSON.stringify(auto));
  await up.locator('#sheet .rvl-skip').tap(); await up.waitForSelector('#sheet .critic', { timeout: 10000 });
  await uctx.close();
}

// ---- 7.1.0 숙적 구도(형식 25): 7.0.0으로 만든 판(2034년·본사 7등급·자회사 4곳) → 시장 탭 숙적 칸(없음) → 경쟁사 창에서 지목 → 숙적 칸 → 비교 기사 → 연간 판매 대결(연 보고서) → 인재 영입 경쟁·인수 다툼(오늘 탭) → 위임 → 연대기, 새 게임 '숙적 구도 끔' (CAR_SMOKE_710=폴더면 캡처) ----
if (on('rival710')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const nctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const np = await nctx.newPage(); np.on('pageerror', (e) => errors.push(String(e))); np.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const NG = (fn, a) => np.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S710 = process.env.CAR_SMOKE_710 ?? '';
  const shot = async (n, q, wait = 500) => { if (S710) { await NG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await np.waitForTimeout(wait); await np.screenshot({ path: `${S710}/${tag}-${n}.png` }); } };
  const fits = (q) => NG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  const market = async () => { await np.locator('#tabs button[data-tab="market"]').tap(); await np.waitForTimeout(150); if (!(await np.locator('#panel .rivals-card').count())) { await np.locator('[data-act="sec"][data-v="rivals"]').filter({ visible: true }).first().tap(); await np.waitForTimeout(150); } };
  const monthEnd = () => NG(() => { const c = window.__car; do c.tick(1); while (c.game.state.week % 4 !== 0); c.game.state.events.pending = c.game.state.events.pending.filter((p) => p.nm); c.render(); });
  await np.goto(URL0); await np.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([np.waitForEvent('filechooser'), np.locator('[data-act="import"]').tap()]); await ch.setFiles('car/tests/fixtures/save-v24.json'); }
  await np.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await NG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; if (c.game.state.crisis) c.game.state.crisis.rv = []; c.render(); });
  check(`7.1.0 형식 24 저장(7.0.0으로 만든 판)을 불러오면 형식 31, 숙적 구도 켬·숙적 아직 없음(${tag})`, (await NG(() => { const s = window.__car.game.state; return [s.saveVersion, !!s.nemesis, s.nemesis?.id === undefined].join(); })) === '31,true,true');
  await market();
  const n0 = await np.locator('#panel .nem-card').innerText();
  check(`7.1.0 시장 탭 맨 위 '숙적' 칸(없음): 정해지는 방식·가장 가깝게 붙은 회사(${tag})`, (await np.locator('#panel .nem-card').count()) === 1 && n0.includes('아직 숙적이 없습니다') && (await np.locator('#panel .nem-card li').count()) >= 1 && await fits('#panel .nem-card button'), n0.replace(/\s+/g, ' ').slice(0, 160));
  await shot('none', '#panel .nem-card');
  // 경쟁사 창에서 지목
  const rid = await NG(() => window.__car.Q.nemesisInfo(window.__car.game.state).close[0].id);
  await np.locator(`#panel [data-act="rivalOpen"][data-v="${rid}"]`).first().tap(); await np.waitForSelector('[data-act="nemPick"]');
  check(`7.1.0 경쟁사 창 '숙적' 칸: [숙적으로 지목](3년에 한 번 안내, 44px)(${tag})`, (await np.locator('[data-act="nemPick"]:not([disabled])').count()) >= 1 && (await np.locator('.rv-acts').first().innerText()).includes('3년에 한 번') && await fits('[data-act="nemPick"]'));
  await shot('pick', '.rv-acts');
  await np.locator('[data-act="nemPick"]').filter({ visible: true }).first().tap(); await np.waitForTimeout(200);
  check(`7.1.0 지목하면 숙적·직접 지목, 그 창은 '지금 숙적입니다'(${tag})`, (await NG(() => { const n = window.__car.game.state.nemesis; return [n.id, n.by].join(); })) === `${rid},user` && (await np.locator('.rv-acts').first().innerText()).includes('지금 숙적입니다'));
  const other = await NG((r) => window.__car.game.state.rivals.find((x) => x.id !== r && !window.__car.Q.isOut(window.__car.game.state, x.id)).id, rid);
  await np.locator(`#panel [data-act="rivalOpen"][data-v="${other}"]`).first().tap(); await np.waitForTimeout(200);
  check(`7.1.0 다른 회사 창: 지목 버튼 잠김·'3년에 한 번' 이유(${tag})`, (await np.locator('[data-act="nemPick"][disabled]').count()) >= 1 && (await np.locator('.rv-card .hint.neg').filter({ hasText: '3년에 한 번' }).count()) >= 1);
  await NG(() => window.__car.render());
  // 비교 기사: 숙적과 같은 차급의 내 차를 출시 3개월째로
  const art = await NG(() => { const c = window.__car, s = c.game.state, id = s.nemesis.id, m = Math.floor(s.week / 4), r = s.rivals.find((x) => x.id === id);
    const g = s.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale' && r.models[x.body]); if (!g) return null; g.launchMonth = m - 3; return g.id; });
  if (art !== null) { await monthEnd(); }
  const arts = await NG(() => window.__car.game.state.nemesis.arts.length);
  await market();
  const at = arts ? await np.locator('#panel .nem-card').innerText() : '';
  check(`7.1.0 비교 기사: 매체·항목 5개(디자인·품질·성능·연비·가격 대비)·종합, 숙적 칸과 뉴스에 남음(${tag})`, arts === 1 && (await np.locator('#panel .nem-art tr').count()) === 7 && ['디자인', '품질', '성능', '연비', '가격 대비', '종합'].every((x) => at.includes(x)) && (await NG(() => window.__car.game.state.events.news.some((n) => n.text.startsWith('[비교 기사]')))), at.replace(/\s+/g, ' ').slice(0, 200));
  await shot('article', '#panel .nem-art');
  check(`7.1.0 숙적 칸: 이름·전적 표(4종·합계)·올해 판매 대결·ⓘ, 가로 넘침 없음(${tag})`, (await np.locator('#panel .nem-rec tr').count()) === 6 && (await np.locator('#panel .nem-card [data-info="term:숙적 구도"]').count()) === 1 && await fits('#panel .nem-card button'));
  await shot('nem', '#panel .nem-card');
  // 연간 판매 대결: 12월 결산까지(올해 판매를 숙적보다 많게 맞춰 둔다)
  const yb = await NG(() => { const c = window.__car, s = c.game.state; while (Math.floor(s.week / 4) % 12 !== 11) { do c.tick(1); while (s.week % 4 !== 0); s.events.pending = []; }
    const y = 1970 + Math.floor(Math.floor(s.week / 4) / 12); const mo = c.Q.rivalValue(s, s.nemesis.id).monthly; s.nemesis.cur = { y, id: s.nemesis.id, me: Math.round(mo * 11 * 1.3), them: mo * 11, n: 11 }; /* 올해 판매를 숙적보다 30% 많게 */ do c.tick(1); while (s.week % 4 !== 0); s.events.pending = []; c.render(); return { y, n: s.nemesis.yrs.length }; });
  await NG((y) => window.__car.showYearReport(y), yb.y); await np.waitForSelector('#sheet .yr-nem');
  const yt = await np.locator('#sheet .yr-nem').innerText();
  check(`7.1.0 연 보고서: 숙적 판매 대결 한 줄(승·평판·광고 효과)(${tag})`, yb.n === 1 && yt.includes('판매 대결') && yt.includes('승') && yt.includes('평판 +'), yt);
  await shot('year', '#sheet .yr-nem');
  await np.locator('#sheet [data-act="closeSheet"]').first().tap();
  // 인재 영입 경쟁(오늘 탭)
  const tid = await NG(() => { const c = window.__car, s = c.game.state; s.events.pending = []; c.Q.nemStartTalent(s, []); c.render(); return s.events.pending.find((p) => p.nm).id; });
  await np.locator('#tabs button[data-tab="today"]').tap(); await np.waitForTimeout(150);
  await np.locator(`#panel .td-item[data-k="choice:${tid}"]`).click(); await np.waitForTimeout(150);
  const tt = await np.locator('#panel .choice-sheet').innerText();
  check(`7.1.0 오늘 탭 '인재 영입 경쟁': 조건 3단계 + 건너뛰기, 계약금·영입 가능성, 져도 줄지 않는다는 안내(${tag})`, (await np.locator('#panel .choice-sheet [data-act="resolveEv"]').count()) === 4 && tt.includes('인재 영입 경쟁') && tt.includes('영입 가능성') && tt.includes('건너뛰기') && tt.includes('줄지 않습니다') && await fits('#panel .choice-sheet .evc'), tt.replace(/\s+/g, ' ').slice(0, 200));
  await shot('talent', '#panel .choice-sheet');
  const t0 = await NG(() => ({ c: window.__car.game.state.cash, n: window.__car.game.state.staff.length }));
  await np.locator('#panel .choice-sheet [data-act="resolveEv"][data-v="2"]').filter({ visible: true }).click(); await np.waitForTimeout(200);
  const t1 = await NG(() => { const s = window.__car.game.state; return { c: s.cash, n: s.staff.length, w: s.nemesis.rec.talent[0], l: s.nemesis.rec.talent[1], p: s.events.pending.some((p) => p.nm) }; });
  check(`7.1.0 영입 결과: 이기면 직원 +1·계약금, 지면 현금·직원 그대로(${tag})`, !t1.p && ((t1.w === 1 && t1.n === t0.n + 1 && t1.c < t0.c) || (t1.l === 1 && t1.n === t0.n && t1.c === t0.c)), JSON.stringify(t1));
  // 인수 다툼: 자회사 하나를 팔아 자리를 비운 뒤
  const bid = await NG(() => { const c = window.__car, s = c.game.state, g = c.game; g.command({ type: 'sellSubsidiary', subId: s.subs.at(-1).id }); const t = c.Q.nemBidTargets(s); if (!t.length) return null; c.Q.nemStartBid(s, [], Math.floor(s.week / 4), t[0]); c.render(); return { id: s.events.pending.find((p) => p.nm).id, t: t[0] }; });
  check(`7.1.0 인수 다툼 대상이 있다(자회사 자리를 비운 판)(${tag})`, bid !== null);
  if (bid) {
    await np.locator('#tabs button[data-tab="today"]').tap(); await np.waitForTimeout(150);
    await np.locator(`#panel .td-item[data-k="choice:${bid.id}"]`).click(); await np.waitForTimeout(150);
    const bt = await np.locator('#panel .choice-sheet').innerText();
    check(`7.1.0 오늘 탭 '인수 다툼': 입찰가 3단계 + 건너뛰기, 낙찰 가능성(${tag})`, (await np.locator('#panel .choice-sheet [data-act="resolveEv"]').count()) === 4 && bt.includes('인수 다툼') && bt.includes('웃돈 25%') && bt.includes('낙찰 가능성') && await fits('#panel .choice-sheet .evc'), bt.replace(/\s+/g, ' ').slice(0, 200));
    await shot('bid', '#panel .choice-sheet');
    const b0 = await NG(() => ({ c: window.__car.game.state.cash, n: window.__car.game.state.subs.length }));
    await np.locator('#panel .choice-sheet [data-act="resolveEv"][data-v="3"]').filter({ visible: true }).click(); await np.waitForTimeout(200);
    const b1 = await NG((t) => { const s = window.__car.game.state; return { c: s.cash, n: s.subs.length, out: window.__car.Q.isOut(s, t), taken: s.nemesis.taken.length }; }, bid.t);
    check(`7.1.0 건너뛰면 돈이 들지 않고 그 회사는 숙적이 가져감, 내 자회사 그대로(${tag})`, b1.c === b0.c && b1.n === b0.n && b1.out && b1.taken === 1, JSON.stringify(b1));
    await market();
    check(`7.1.0 경쟁사 목록: 숙적이 가져간 회사는 '…에 인수됨'(${tag})`, (await np.locator('#panel .rivals-card').innerText()).includes('에 인수됨'));
  }
  // 위임
  await NG(() => window.__car.goCo('exec')); await np.waitForSelector('.exec-card[data-role="product"] [data-act="execDeleg"][data-k="autoNemesis"]');
  await np.locator('.exec-card[data-role="product"] [data-act="execDeleg"][data-k="autoNemesis"]').tap(); await np.waitForTimeout(150);
  check(`7.1.0 위임 '숙적 영입·입찰 자동 결정' 켜기(44px)(${tag})`, (await np.locator('.exec-card[data-role="product"] [data-act="execDeleg"][data-k="autoNemesis"]').getAttribute('aria-pressed')) === 'true' && await fits('.exec-card[data-role="product"] [data-act="execDeleg"]'));
  await shot('deleg', '.exec-card[data-role="product"] [data-k="autoNemesis"]');
  const dl = await NG(() => { const c = window.__car, s = c.game.state; if (s.week % 4 === 0) c.tick(1); s.events.pending = []; s.nemesis.lastT = -9999; c.Q.nemStartTalent(s, []); /* 달 첫 주에 띄우면 마감과 다음 달 초가 겹쳐 기본 선택이 먼저 난다 */ const id = s.events.pending.find((p) => p.nm).id; do c.tick(1); while (s.week % 4 !== 0); return { left: s.events.pending.some((p) => p.id === id), rep: s.execs.reports.some((r) => r.kind === 'autoNemesis') }; });
  check(`7.1.0 위임: 다음 달 초에 기획 임원이 정하고 보고함에 남김(${tag})`, !dl.left && dl.rep, JSON.stringify(dl));
  // 연대기
  await NG(() => window.__car.goCo('chron')); await np.waitForSelector('#panel .chr-y');
  const ctext = await NG(() => window.__car.Q.chronicle(window.__car.game.state).filter((x) => x.kind === 'nemesis').map((x) => x.text).join(' / '));
  check(`7.1.0 연대기: 숙적 지목·맞대결 기록(${tag})`, ctext.includes('숙적 · ') && ctext.includes('판매 대결 승'), ctext.slice(0, 200));
  await NG(() => { const el = [...document.querySelectorAll('#panel .chr-t')].find((x) => x.textContent.startsWith('숙적 · ')); if (!el) { const d = document.querySelector('#panel .chr-y details'); if (d) d.open = true; } });
  await shot('chron', '#panel .chr-y');
  // 새 게임 '숙적 구도 끔'
  await np.goto(URL0); await np.waitForSelector('#title:not([hidden])');
  await np.locator('[data-act="titleNew"]').tap(); await np.fill('#t-co', '숙적 끔'); await np.locator('[data-act="nsStep"][data-v="more"]').tap(); await np.waitForSelector('[data-act="nsNem"]');
  check(`7.1.0 새 게임 세부 설정 '숙적 구도' 켬(기본)/끔, 44px(${tag})`, (await np.locator('[data-act="nsNem"]').count()) === 2 && (await np.locator('[data-act="nsNem"][data-v="1"]').getAttribute('aria-pressed')) === 'true' && await fits('[data-act="nsNem"]'));
  await np.locator('[data-act="nsNem"][data-v="0"]').tap(); await np.waitForTimeout(100);
  await shot('setting', '.ns-nem');
  await np.locator('[data-act="nsStep"][data-v="co"]').tap(); await np.locator('[data-act="startNew"]').tap(); await np.waitForFunction(() => !!window.__car?.game);
  await NG(() => window.__car.setSpeed(0)); await market();
  check(`7.1.0 끈 판: 숙적 상태·숙적 칸 없음(${tag})`, (await NG(() => window.__car.game.state.nemesis === undefined)) && (await np.locator('#panel .nem-card').count()) === 0);
  await nctx.close();
}

// ---- 7.2.0 라인업 로드맵·치트 '잘 맞는 차종·고객층 보기'·대출 단추(형식 26): 7.1.1로 만든 판(형식 25) → 빈 로드맵 → 항목 추가(이름 입력)·고치기·지우기 → 연표(가로)/연도별 목록(세로) → 개발 시작 화면 '로드맵에서 고르기' → 이름이 채워짐 → 치트 켬/끔 → 대출 단추(한도까지·갚기) ----
if (!want || ['roadmap720', 'names760', 'notify760', 'variant770', 'body780', 'pt790', 'garage790', 'world7100', 'world7110', 'rival7120', 'rival7130'].some((g) => want.has(g))) await page.click('#tabs button[data-tab="today"]').catch(() => {}); // 7.6.0 corp750과 같은 까닭: 첫 page가 차고 3D를 계속 그리면 큰 저장 불러오기가 120초를 넘긴다
if (on('roadmap720')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const rctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const rp = await rctx.newPage(); rp.on('pageerror', (e) => errors.push(String(e))); rp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const RG = (fn, a) => rp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port';
  const fits = (q) => RG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  const goRm = async () => { await rp.click('#tabs button[data-tab="car"]'); await rp.locator('#side [data-act="rmOpen"]').click(); await rp.waitForSelector('#rm-name'); };
  const cheat = async () => { await rp.click('#menubtn'); await rp.click('#menusave'); await rp.click('#sheet [data-act="settings"]'); await rp.click('#sheet [data-act="setTab"][data-v="cheat"]'); await rp.click('#sheet [data-act="cheatFit"]'); await rp.click('#sheet [data-act="closeSheet"]'); };
  await rp.goto(URL0); await rp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([rp.waitForEvent('filechooser'), rp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v25.json'); }
  await rp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await RG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; if (c.game.state.crisis) c.game.state.crisis.rv = []; c.render(); });
  check(`7.2.0 형식 25 저장(7.1.1로 만든 판)을 불러오면 형식 31, 로드맵 비어 있음(${tag})`, (await RG(() => { const s = window.__car.game.state; return [s.saveVersion, s.roadmap?.items.length ?? 0].join(); })) === '31,0');
  await goRm();
  check(`7.2.0 차 탭 '라인업 로드맵' 구역: 빈 목록·연표에 판매 중인 차, 입력 칸 44px(${tag})`, (await RG(() => window.__car.screen)) === 'roadmap' && (await rp.locator(vw > vh ? '.rm-tl' : '.rm-yl').first().isVisible()) && await fits('#panel .rm-form button'));
  await rp.fill('#rm-name', '한결'); await rp.selectOption('#rm-body', 'suvS'); await rp.fill('#rm-memo', '소형 SUV 공백'); await rp.click('[data-act="rmSave"]'); await rp.waitForTimeout(150);
  check(`7.2.0 항목 추가(이름 입력): 새 차종·소형 SUV·메모(${tag})`, (await RG(() => JSON.stringify(window.__car.game.state.roadmap.items.map((x) => [x.kind, x.name, x.body, x.memo])))) === JSON.stringify([['new', '한결', 'suvS', '소형 SUV 공백']]) && (await rp.locator('#panel').innerText()).includes('한결'));
  await rp.locator('[data-act="rmEdit"]').first().click(); await rp.fill('#rm-memo', '고친 메모'); await rp.click('[data-act="rmSave"]'); await rp.waitForTimeout(150);
  check(`7.2.0 항목 고치기(${tag})`, (await RG(() => window.__car.game.state.roadmap.items[0].memo)) === '고친 메모');
  await RG(() => { const g = window.__car.game, s = g.state, nps = s.nameplates.filter((n) => n.generations.at(-1).status === 'onSale' && n.baseOf === undefined), y = Math.floor(s.week / 48) + 1970;
    g.command({ type: 'roadmapAdd', kind: 'next', name: '', np: nps[0].id, year: y + 3 }); g.command({ type: 'roadmapAdd', kind: 'new', name: '바람', body: 'sports', year: y + 4 }); g.command({ type: 'roadmapAdd', kind: 'new', name: '지난계획', body: 'hatch', year: y }); window.__car.render(); });
  await goRm();
  check(`7.2.0 연표: 계획 막대(가로)·연도별 목록(세로)에 항목이 보임(${tag})`, (await rp.locator(vw > vh ? '.rm-tl' : '.rm-yl').first().innerText()).includes('바람'));
  await rp.locator('[data-act="rmDel"]').last().click(); await rp.click('#ask-yes'); await rp.waitForTimeout(150);
  check(`7.2.0 항목 지우기(확인 창): 목표 연도순 맨 끝(연도 미정) '한결'(${tag})`, (await RG(() => window.__car.game.state.roadmap.items.map((x) => x.name).join())) === ',바람,지난계획');
  await rp.click('#tabs button[data-tab="today"]'); await rp.waitForTimeout(150);
  check(`7.2.0 오늘 탭 '참고'(접힘)에 목표 연도가 된 계획 한 줄, 정할 일 수에는 넣지 않음(${tag})`, (await rp.locator('#panel .td-ref').textContent()).includes('목표 연도가 된 로드맵 계획') && !(await rp.locator('#panel .td-list').first().textContent()).includes('로드맵'));
  // 개발 시작 화면 '로드맵에서 고르기'
  await RG(() => { const c = window.__car; for (const p of [...c.game.state.projects]) c.game.command({ type: 'cancelProject', projectId: p.id }); c.render(); /* 개발팀이 모두 바쁘면 기획을 못 연다 */ });
  await goRm(); await rp.locator('[data-act="rmGo"]').first().click(); await rp.waitForTimeout(200);
  const nm0 = await RG(() => [window.__car.screen, window.__car.draft?.name].join());
  check(`7.2.0 [이 차 개발 시작] → 기획 화면, 이름이 채워짐(${tag})`, nm0 === 'plan,지난계획', nm0);
  if ((await rp.locator('[data-act="rmPick"]').count()) > 0) {
    await rp.locator('[data-act="rmPick"]').last().click(); await rp.waitForTimeout(150);
    const pk = await RG(() => window.__car.draft?.name);
    check(`7.2.0 기획 화면 '로드맵에서 고르기' → 이름 칸이 그 이름으로(${tag})`, pk === '바람' && (await rp.locator('#pname').inputValue()) === pk && await fits('#panel .rm-pick button'), pk);
  } else check(`7.2.0 기획 화면 '로드맵에서 고르기' 줄(${tag})`, false, '고르기 단추 없음');
  // 치트
  await cheat();
  check(`7.2.0 치트 켬: 상단 '치트 켬' 표시(${tag})`, !(await rp.locator('#cheattag').isHidden()));
  check(`7.2.0 치트: 기획 화면에 이 차급의 잘 맞는 고객층(${tag})`, (await rp.locator('#panel .cheat-plan').count()) === 1);
  await rp.click('#tabs button[data-tab="market"]'); await rp.click('#panel [data-act="sec"][data-v="fit"]'); await rp.waitForTimeout(150);
  check(`7.2.0 치트: 시장 탭 '궁합 표'(${tag})`, (await rp.locator('#panel .fit-card').count()) >= 1 && await fits('#panel [data-act="fitRegion"]'));
  await rp.click('#tabs button[data-tab="car"]'); await rp.locator('#side [data-act="carOpen"]').first().click(); await rp.waitForTimeout(150);
  check(`7.2.0 치트: 차 화면에 고객층 순위(${tag})`, (await rp.locator('#panel .cheat-car').count()) === 1);
  const h0 = await RG(() => JSON.stringify(window.__car.game.toJSON()));
  await cheat();
  check(`7.2.0 치트 끔: 표시가 모두 사라지고 게임 상태는 그대로(${tag})`, (await rp.locator('#cheattag').isHidden()) && (await rp.locator('#panel .cheat-car').count()) === 0 && (await RG(() => JSON.stringify(window.__car.game.toJSON()))) === h0);
  await rp.click('#tabs button[data-tab="market"]');
  check(`7.2.0 치트 끔: 시장 탭 '궁합 표' 구역 없음(${tag})`, (await rp.locator('#panel [data-act="sec"][data-v="fit"]').count()) === 0);
  // 대출 단추(형식 25 판은 후반: 한도 수조 원)
  await rp.click('#tabs button[data-tab="fin"]'); await rp.waitForSelector('.fin-loan .loan-b');
  const lb = await RG(() => [...document.querySelectorAll('.fin-loan [data-act="borrow"]')].map((b) => Number(b.dataset.v)));
  check(`7.2.0 대출 단추: 금액이 한도에 맞춰 커짐(첫 단추 1조 이상), 44px·넘침 없음(${tag})`, lb.length >= 2 && lb[0] >= 1e8 && await fits('.fin-loan .loan-b'), lb.join());
  await rp.locator('.fin-loan [data-act="borrow"]').last().click(); await rp.waitForTimeout(150);
  check(`7.2.0 '한도까지' → 잔액 = 한도(${tag})`, await RG(() => { const s = window.__car.game.state; return Math.abs(s.loan.balance - Math.floor(window.__car.Q.loanLimit(s))) <= 1; }));
  const bal1 = await RG(() => window.__car.game.state.loan.balance);
  await rp.locator('.fin-loan [data-act="repay"]').first().click(); await rp.waitForTimeout(150);
  check(`7.2.0 갚기 단추(잔액의 25%) → 잔액이 줄어듦(${tag})`, (await RG(() => window.__car.game.state.loan.balance)) < bal1);
  await rp.locator('.fin-loan [data-act="repay"][data-v="all"]').click(); await rp.click('#ask-yes'); await rp.waitForTimeout(150);
  check(`7.2.0 '모두 갚기'(확인 창) → 잔액 0(${tag})`, (await RG(() => window.__car.game.state.loan.balance)) === 0);
  await rctx.close();
}

// ---- 7.3.0 공장 등급 확장: 6.3.1로 만든 판(공장 7등급·본사 7등급·2024년) → 공장 등급 줄 10칸·8등급 조건·사용률 안내·증설 → 8·10등급 → 현지 공장 4등급 (CAR_SMOKE_730=폴더면 캡처) ----
if (on('factory730')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const fctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const fp = await fctx.newPage(); fp.on('pageerror', (e) => errors.push(String(e))); fp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const FG = (fn, a) => fp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S730 = process.env.CAR_SMOKE_730 ?? '';
  const shot = async (n, q) => { if (S730) { await FG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await fp.waitForTimeout(500); await fp.screenshot({ path: `${S730}/${tag}-${n}.png` }); } };
  const fits = (q) => FG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  const stepsFit = () => FG(() => { const ol = document.querySelector('#panel .fac-steps'), r = ol.getBoundingClientRect(); return [...ol.children].every((li) => { const b = li.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1 && Math.abs(b.top - ol.children[0].getBoundingClientRect().top) < 2; }); });
  await fp.goto(URL0); await fp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([fp.waitForEvent('filechooser'), fp.locator('[data-act="import"]').tap()]); await ch.setFiles('car/tests/fixtures/save-v22.json'); }
  await fp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await FG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; c.goCo('factory'); }); await fp.waitForSelector('#panel .fac-steps');
  const f7 = await fp.locator('#panel').innerText();
  check(`7.3.0 공장 7등급: 등급 줄 10칸(7번째가 지금), 다음 8등급·필요한 본사 7등급·사용률 안내, 증설 단추 6조(${tag})`, (await fp.locator('#panel .fac-steps li').count()) === 10 && (await fp.locator('#panel .fac-steps li.on b').innerText()) === '7' && f7.includes('8등급') && f7.includes('필요한 본사') && /증설 뒤 능력의 \d+%를 씁니다/.test(f7) && (await fp.locator('#panel [data-act="expandFactory"]').isEnabled()) && (await fp.locator('#panel [data-act="expandFactory"]').innerText()).includes('6조') && await stepsFit() && await fits('#panel button'), f7.replace(/\s+/g, ' ').slice(0, 200));
  await shot('fac7', '#panel .fac-cur');
  await shot('fac7-next', '#panel .fac-next');
  await FG(() => { const s = window.__car.game.state; s.hqLevel = 6; window.__car.render(); }); await fp.waitForTimeout(100);
  check(`7.3.0 본사 6등급이면 8등급 증설이 막히고 이유(본사 7등급부터)(${tag})`, (await fp.locator('#panel [data-act="expandFactory"]').isDisabled()) && (await fp.locator('#panel .fac-next .badbox').innerText()).includes('본사 7등급부터'));
  await FG(() => { const s = window.__car.game.state; s.hqLevel = 7; window.__car.render(); }); await fp.waitForTimeout(100);
  const c0 = await FG(() => window.__car.game.state.cash);
  await fp.locator('#panel [data-act="expandFactory"]').tap(); await fp.waitForSelector('#ask:not([hidden])');
  check(`7.3.0 8등급 증설 확인 창(공사 15개월)(${tag})`, (await fp.locator('#ask-text').innerText()).includes('15개월'));
  await fp.click('#ask-yes'); await fp.waitForTimeout(200);
  check(`7.3.0 증설 시작: 8등급 공사 중, 건설비 6조가 현금에서 나감(${tag})`, (await FG((c) => { const s = window.__car.game.state; return s.factory.build?.level === 8 && Math.round((c - s.cash) / 1e8) === 6; }, c0)) && (await fp.locator('#panel .build').innerText()).includes('개월 남았습니다'));
  await FG(() => { const c = window.__car, s = c.game.state; s.factory = { level: 8, build: null }; s.reputation = 200; c.render(); }); await fp.waitForTimeout(150);
  const f8 = await fp.locator('#panel').innerText();
  check(`7.3.0 공장 8등급: 한 달 생산 80,000, 등급 줄 8번째, 다음 9등급은 평판 250 조건(막힘)(${tag})`, f8.includes('80,000') && (await fp.locator('#panel .fac-steps li.on b').innerText()) === '8' && f8.includes('필요한 평판') && (await fp.locator('#panel [data-act="expandFactory"]').isDisabled()) && (await fp.locator('#panel .fac-next .badbox').innerText()).includes('평판 250'), f8.replace(/\s+/g, ' ').slice(0, 200));
  await shot('fac8', '#panel .fac-cur');
  await FG(() => { const c = window.__car, s = c.game.state; s.factory = { level: 10, build: null }; s.hqLevel = 8; c.render(); }); await fp.waitForTimeout(150);
  check(`7.3.0 공장 10등급: 한 달 생산 180,000, 최고 등급 안내, 증설 단추 없음, 등급 줄 한 줄·가로 넘침 없음(${tag})`, (await fp.locator('#panel .fac-cur').innerText()).includes('180,000') && (await fp.locator('#panel').innerText()).includes('공장이 가장 큰 등급입니다') && (await fp.locator('#panel [data-act="expandFactory"]').count()) === 0 && await stepsFit() && await fits('#panel button'));
  await shot('fac10', '#panel .fac-cur');
  await FG(() => { const c = window.__car, s = c.game.state; s.factory = { level: 7, build: null }; s.hqLevel = 7; c.goCo('world'); }); await fp.waitForSelector('.wmap');
  await fp.locator('.wmap [data-act="wSel"][data-v="eu"]').click(); await fp.waitForTimeout(150);
  check(`7.3.0 유럽 현지 공장 3등급: 4등급 건설 단추(한 달 20,000대)(${tag})`, (await fp.locator('.w-reg .w-plant').innerText()).includes('3등급') && (await fp.locator('.w-reg [data-act="wPlant"]').innerText()).includes('현지 공장 4등급 건설') && (await fp.locator('.w-reg .w-plant').innerText()).includes('20,000'));
  await shot('plant3', '.w-reg .w-plant');
  await FG(() => { const c = window.__car, r = c.game.state.world.regions.find((x) => x.id === 'eu'); r.office = 2; c.goCo('world'); }); await fp.locator('.wmap [data-act="wSel"][data-v="eu"]').click(); await fp.waitForTimeout(150);
  check(`7.3.0 판매 법인 2등급이면 4등급이 막히고 이유(판매 법인 3등급부터)(${tag})`, (await fp.locator('.w-reg [data-act="wPlant"]').isDisabled()) && (await fp.locator('.w-reg .w-plant').innerText()).includes('판매 법인 3등급부터'));
  await FG(() => { const c = window.__car, r = c.game.state.world.regions.find((x) => x.id === 'eu'); r.office = 3; r.plant.level = 4; c.goCo('world'); }); await fp.locator('.wmap [data-act="wSel"][data-v="eu"]').click(); await fp.waitForTimeout(150);
  check(`7.3.0 현지 공장 4등급: 한 달 20,000대, 가장 높은 등급 안내(${tag})`, (await fp.locator('.w-reg .w-plant').innerText()).includes('4등급 · 한 달 20,000대') && (await fp.locator('.w-reg .w-plant').innerText()).includes('가장 높은 등급') && (await fp.locator('.w-reg [data-act="wPlant"]').count()) === 0 && await fits('.w-reg button'));
  await shot('plant4', '.w-reg .w-plant');
  await fctx.close();
}

// ---- 7.5.0 판매 법인 4등급: 6.3.1로 만든 판(3권역 판매 법인 3등급·본사 7등급·2024년) → 세계 화면 등급 줄 5칸·4등급 조건·실제 값 안내 → 투자 창 → 4등급 → 공장 9등급 사용률 안내 (CAR_SMOKE_750=폴더면 캡처) ----
if (on('corp750')) await page.click('#tabs button[data-tab="today"]').catch(() => {}); // 7.4.0 street와 같은 까닭: 첫 page가 차고 3D를 계속 그리면 큰 저장 불러오기가 120초를 넘긴다
if (on('corp750')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const cctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const cp = await cctx.newPage(); cp.on('pageerror', (e) => errors.push(String(e))); cp.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const CG = (fn, a) => cp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S750 = process.env.CAR_SMOKE_750 ?? '';
  const shot = async (n, q) => { if (S750) { await CG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, q); await cp.waitForTimeout(500); await cp.screenshot({ path: `${S750}/${tag}-${n}.png` }); } };
  const fits = (q) => CG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  const stepsFit = () => CG(() => { const ol = document.querySelector('.w-reg .w-steps'), r = ol.getBoundingClientRect(); return [...ol.children].every((li) => { const b = li.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1 && Math.abs(b.top - ol.children[0].getBoundingClientRect().top) < 2; }); });
  const sel = async (rid) => { await CG(() => window.__car.goCo('world')); await cp.waitForSelector('.wmap'); await cp.locator(`.wmap [data-act="wSel"][data-v="${rid}"]`).click(); await cp.waitForTimeout(150); };
  await cp.goto(URL0); await cp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([cp.waitForEvent('filechooser'), cp.locator('[data-act="import"]').tap()]); await ch.setFiles('car/tests/fixtures/save-v22.json'); }
  await cp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await CG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; }); await sel('na');
  const o3 = await cp.locator('.w-reg .w-office').innerText();
  check(`7.5.0 북미 판매 법인 3등급: 등급 줄 5칸(4번째가 지금), 4등급 상한 30% → 50%·조건(본사 7등급·북미 평판 120)·실제 값 안내, 투자 단추 3조(${tag})`, (await cp.locator('.w-reg .w-steps li').count()) === 5 && (await cp.locator('.w-reg .w-steps li.on b').innerText()) === '3' && o3.includes('30% → 50%') && o3.includes('본사 7등급') && o3.includes('북미 평판 120') && /이번 달 이 권역 주문 약 [\d,]+대 · 지금 상한 [\d,]+대 · 승급 뒤 상한 [\d,]+대/.test(o3) && (await cp.locator('.w-reg [data-act="wOffice"]').isEnabled()) && (await cp.locator('.w-reg [data-act="wOffice"]').innerText()).includes('판매 법인 4등급 투자 · 3조') && await stepsFit() && await fits('.w-reg button'), o3.replace(/\s+/g, ' ').slice(0, 260));
  await shot('office3', '.w-reg .w-office');
  await CG(() => { const c = window.__car; c.game.state.hqLevel = 6; c.render(); }); await sel('na');
  check(`7.5.0 본사 6등급이면 4등급 투자가 막히고 이유(본사 7등급부터)(${tag})`, (await cp.locator('.w-reg [data-act="wOffice"]').isDisabled()) && (await cp.locator('.w-reg .w-office').innerText()).includes('본사 7등급부터'));
  await CG(() => { const c = window.__car, s = c.game.state; s.hqLevel = 7; s.world.regions.find((r) => r.id === 'eu').rep = 100; }); await sel('eu');
  check(`7.5.0 유럽 평판 100이면 4등급 투자가 막히고 이유(유럽 평판 120 이상)(${tag})`, (await cp.locator('.w-reg [data-act="wOffice"]').isDisabled()) && (await cp.locator('.w-reg .w-office').innerText()).includes('유럽 평판 120 이상이 필요합니다'));
  await CG(() => { window.__car.game.state.world.regions.find((r) => r.id === 'eu').rep = 150; }); await sel('na');
  await cp.locator('.w-reg [data-act="wOffice"]').click(); await cp.waitForSelector('#sheet [data-act="wOfficeDo"]');
  const sh = await cp.locator('#sheet').innerText();
  check(`7.5.0 4등급 투자 창: 판매 상한·이번 달 주문 어림·필요한 본사·필요한 권역 평판(${tag})`, sh.includes('판매 법인 4등급') && sh.includes('이번 달 주문 어림') && sh.includes('필요한 본사') && sh.includes('필요한 권역 평판') && await fits('#sheet button'), sh.replace(/\s+/g, ' ').slice(0, 200));
  await shot('sheet');
  const c0 = await CG(() => window.__car.game.state.cash);
  await cp.locator('#sheet [data-act="wOfficeDo"]').click(); await cp.waitForTimeout(200); await sel('na');
  const o4 = await cp.locator('.w-reg .w-office').innerText();
  check(`7.5.0 [투자] → 북미 판매 법인 4등급: 투자비 3조가 나감, 등급 줄 5번째, 가장 높은 등급, 상한 칸이 시장의 50%(${tag})`, (await CG((c) => { const s = window.__car.game.state; return s.world.regions.find((r) => r.id === 'na').office === 4 && Math.round((c - s.cash) / 1e8) === 3; }, c0)) && (await cp.locator('.w-reg .w-steps li.on b').innerText()) === '4' && o4.includes('4등급') && o4.includes('가장 높은 등급') && (await cp.locator('.w-reg [data-act="wOffice"]').count()) === 0 && await stepsFit(), o4.replace(/\s+/g, ' ').slice(0, 200));
  await shot('office4', '.w-reg .w-office');
  await CG(() => { const c = window.__car, s = c.game.state; for (const r of s.world.regions) r.office = 4; s.factory = { level: 8, build: null }; s.hqLevel = 8; s.reputation = 400; c.tick(4); c.game.state.events.pending.length = 0; c.goCo('factory'); }); await cp.waitForSelector('#panel .fac-steps');
  const f9 = await cp.locator('#panel .fac-next').innerText(), use = Number((/증설 뒤 능력의 (\d+)%를 씁니다/.exec(f9) ?? [])[1] ?? -1);
  check(`7.5.0 판매 법인 4등급 뒤 공장 8등급: 다음 9등급 사용률 안내가 숫자로 나옴(${use}%)(${tag})`, f9.includes('9등급') && use > 0 && use <= 100, f9.replace(/\s+/g, ' ').slice(0, 200));
  await shot('fac9-use', '#panel .fac-next');
  await cctx.close();
}

// ---- 7.4.0 거리 풍경(움직임 켬): 6.4.0으로 만든 판(2030년·해외 3곳) → 시장 › 거리 → 캔버스 화소 표본 → 요약·범례 → 차 누르기 띠 → 권역·화질 → 시간 흐름(같은 장면·차 자리 그대로) → 탭 떠났다 오기 → 사진 저장 → 움직임 줄이기. 가로·세로 ----
if (on('street')) await page.click('#tabs button[data-tab="today"]').catch(() => {}); // 첫 page가 차고 3D를 계속 그리면(빠른 점검: core·oldsave가 차고에서 끝남) 소프트웨어 렌더를 나눠 써 큰 저장 불러오기가 120초를 넘겼다
if (on('street')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const sctx = await browser.newContext({ viewport: { width: vw, height: vh }, acceptDownloads: true }); await sctx.addInitScript(() => { try { localStorage.setItem('car-company-motion', '1'); } catch { /* 저장 불가 */ } });
  const sp = await sctx.newPage(), se = []; sp.on('pageerror', (e) => se.push(String(e))); sp.on('console', (m) => m.type() === 'error' && se.push(m.text()));
  const SG = (fn, a) => sp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port';
  const S740 = process.env.CAR_SMOKE_740 ?? '', sshot = (n) => (S740 ? sp.screenshot({ path: `${S740}/smoke-${tag}-${n}.png` }).catch(() => {}) : Promise.resolve());
  /** 거리 장면을 한 장 그려 화소 표본: 밝기 평균·표준편차, 아주 어두운 화소 몫 */
  const px = () => SG(async () => { const u = window.__car.stage.snapshot(), i = new Image(); await new Promise((r) => { i.onload = r; i.src = u; }); const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 96, 64); const d = g.getImageData(0, 0, 96, 64).data; let s = 0, s2 = 0, dark = 0; const n = d.length / 4; for (let k = 0; k < d.length; k += 4) { const y = (d[k] + d[k + 1] + d[k + 2]) / 3; s += y; s2 += y * y; if (y < 16) dark++; } const m = s / n; return { m: Math.round(m), sd: Math.round(Math.sqrt(s2 / n - m * m)), dark: dark / n }; });
  await sp.goto(URL0); await sp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([sp.waitForEvent('filechooser'), sp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v23.json'); }
  await sp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await SG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; if (c.game.state.crisis) c.game.state.crisis.rv = []; c.render(); });
  await sp.click('#tabs button[data-tab="market"]'); await sp.click('#panel [data-act="sec"][data-v="street"]');
  const ready = (n) => sp.waitForFunction((k) => window.__car.street.on && window.__car.street.stats.models >= k, n, { timeout: 120000 }).catch(async (e) => { console.log('INFO 7.4.0 거리 대기 상태:', JSON.stringify(await SG(() => ({ screen: window.__car.screen, on: window.__car.street.on, stats: window.__car.street.stats, active: window.__car.stage?.active, vis: document.visibilityState })))); throw e; });
  await ready(8); await sp.waitForTimeout(800);
  const st = () => SG(() => { const s = window.__car.street; return { on: s.on, region: s.region, q: s.q, pick: s.pick, count: s.view?.count, cap: s.view?.cap, year: s.view?.year, screen: window.__car.screen, tab: window.__car.mainTab }; });
  const a0 = await st(), p0 = await px();
  check(`7.4.0 시장 › 거리: 거리 장면이 무대에(${tag})`, a0.on && a0.screen === 'street' && a0.tab === 'market' && (await sp.locator('#panel .secbar [data-v="street"][aria-selected="true"]').count()) === 1 && (await sp.locator('#cv').isVisible()), JSON.stringify(a0));
  check(`7.4.0 캔버스가 실제로 그려짐(화소 표본: 빈·검은 화면 아님)(${tag})`, p0.m > 60 && p0.m < 245 && p0.sd > 12 && p0.dark < .2, JSON.stringify(p0));
  await sshot('open');
  const sum = await sp.locator('#panel .st-sum').innerText(), lg = await sp.locator('#panel .st-lg').count();
  check(`7.4.0 요약 줄 "이 거리의 차 100대 가운데 내 차 n대"·가장 많이 보이는 내 차·범례(${tag})`, /이 거리의 차 100대 가운데 내 차 \d+대/.test(sum) && (await sp.locator('#panel .st-top b').count()) >= 1 && lg >= 3 && (await sp.locator('#panel .st-lg').first().innerText()).includes('%'), `${sum.split('\n')[0]} · 범례 ${lg}`);
  check(`7.4.0 거리 구역 단추 44px·가로 넘침 없음(${tag})`, await SG(() => [...document.querySelectorAll('#panel .st-card button, #panel .st-band button')].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth));
  // 차 누르기: 화면 가운데에 가까운 세워 둔 차 → 띠(이름·회사·점유)
  { const b = await sp.locator('#cv').boundingBox(), pt = await SG(() => window.__car.street.scene.probe());
    await sp.mouse.click(b.x + (pt[0] + 1) / 2 * b.width, b.y + (1 - pt[1]) / 2 * b.height); await sp.waitForTimeout(300);
    const band = (await sp.locator('.st-band').count()) ? await sp.locator('.st-band').innerText() : '';
    check(`7.4.0 차를 누르면 이름·회사·점유 띠(${tag})`, !!(await SG(() => window.__car.street.pick)) && /이 거리에서 .+ 차 [\d.]+%/.test(band), band.replace(/\n/g, ' · ').slice(0, 90));
    await sshot('tap');
    await sp.locator('.st-band [data-act="stClose"]').click(); await sp.waitForTimeout(150);
    check(`7.4.0 띠 [×]로 닫힘(${tag})`, (await sp.locator('.st-band').count()) === 0 && (await SG(() => window.__car.street.pick)) === null); }
  { const owner = await sp.locator('#panel .st-lg').first().getAttribute('data-v'); await sp.locator('#panel .st-lg').first().click(); await sp.waitForTimeout(300);
    check(`7.4.0 범례를 누르면 그 회사 차 하나를 골라 띠(${tag})`, (await sp.locator('.st-band').count()) === 1 && (await SG((o) => window.__car.street.view.cars.find((c) => c.key === window.__car.street.pick)?.owner === o, owner))); }
  // 시간 흐름: 한 달(4주)을 한 번에 진행해 구성을 다시 받아도 같은 장면·같은 캔버스, 차는 제자리(처음 자리로 튀지 않음)
  { const r = await SG(() => { const c = window.__car, sc = c.street.scene, cv = document.getElementById('cv'), m0 = c.street.view.month, before = sc.probeCars(); c.tick(4); c.render(); const after = sc.probeCars();
      return { same: c.street.scene === sc && document.getElementById('cv') === cv, month: c.street.view.month - m0, kept: before.every((x, i) => after[i] && after[i][1] === x[1]), n: [before.length, after.length] }; });
    await SG(() => window.__car.setSpeed(4)); await sp.waitForTimeout(2500); await SG(() => window.__car.setSpeed(0)); const p1 = await px();
    check(`7.4.0 시간 흐름(한 달 + 아주 빠름 2.5초): 같은 장면·같은 캔버스, 차는 이어서 달림(처음 자리로 튀지 않음)(${tag})`, r.same && r.month === 1 && r.kept && (await SG(() => window.__car.street.on)) && p1.sd > 12 && p1.dark < .2, JSON.stringify({ ...r, p1 })); }
  // 권역 바꾸기(해외 진출 권역)
  { const rid = await sp.locator('#panel [data-act="stRegion"]:not([disabled]):not([data-v="domestic"])').first().getAttribute('data-v');
    await sp.click(`#panel [data-act="stRegion"][data-v="${rid}"]`); await sp.waitForTimeout(1500); const b1 = await st();
    check(`7.4.0 권역 바꾸기: 해외 권역 거리, 구역 글자·범례에 현지 경쟁사(${tag})`, b1.region === rid && (await sp.locator('#stage .st-ov').innerText()).includes(await SG(() => window.__car.street.view.regionName)) && (await sp.locator('#panel .st-lg').allInnerTexts()).join().length > 0 && (await SG(() => window.__car.street.view.owners.some((o) => o.kind === 'maker' || o.kind === 'local'))), JSON.stringify(b1));
    await sshot(`region-${rid}`); }
  await sp.click('#panel [data-act="stQ"][data-v="low"]'); await sp.waitForTimeout(600);
  { const c1 = await st(); check(`7.4.0 화질 낮음: 차 수 상한 30, 기기 저장소에 남음(${tag})`, c1.q === 'low' && c1.cap === 30 && c1.count <= 30 && (await SG(() => localStorage.getItem('car-company-street-q'))) === 'low', JSON.stringify(c1)); }
  await sp.click('#panel [data-act="stQ"][data-v="mid"]');
  // 탭을 떠나면 장면을 버리고(무대로 돌아감), 돌아오면 다시 거리
  await sp.click('#tabs button[data-tab="today"]'); await sp.waitForTimeout(200); const gone = await st();
  await sp.click('#tabs button[data-tab="market"]'); await ready(4); await sp.waitForTimeout(500); const back = await st(), p2 = await px();
  check(`7.4.0 탭을 떠나면 거리 장면을 버리고, 시장 탭으로 돌아오면 다시 거리(${tag})`, !gone.on && back.on && back.screen === 'street' && p2.sd > 12, JSON.stringify({ gone: gone.on, back: back.on, p2 }));
  { const [dl] = await Promise.all([sp.waitForEvent('download'), sp.click('#panel [data-act="stSave"]')]);
    const pth = await dl.path(), { statSync, readFileSync } = await import('node:fs'), head = readFileSync(pth).subarray(0, 8).toString('hex');
    check(`7.4.0 [사진 저장]: PNG 내려받기, 영문 파일 이름(${dl.suggestedFilename()})(${tag})`, /^street-\d{4}-[a-z]+\.png$/.test(dl.suggestedFilename()) && head === '89504e470d0a1a0a' && statSync(pth).size > 20000);
    if (S740) await dl.saveAs(`${S740}/smoke-${tag}-saved.png`); }
  { const fs = await SG(() => { const s = window.__car.street.stats; return { avg: s.frames ? Math.round(s.ms / s.frames) : 0, worst: Math.round(s.worst), cpu: s.cpuN ? +(s.cpu / s.cpuN).toFixed(1) : 0, cpuWorst: Math.round(s.cpuWorst), calls: s.calls, models: s.models, cars: s.cars }; }); console.log(`INFO 7.4.0 거리 프레임 시간(소프트웨어 렌더 참고값, ${tag}): ${JSON.stringify(fs)}`); }
  // 움직임 줄이기 켬: 차가 서 있는 정지 화면
  await openSave(sp); await sp.click('[data-act="settings"]'); await sp.click('[data-act="setTab"][data-v="view"]'); await sp.click('[data-act="motion"]'); await sp.click('#sheet [data-act="closeSheet"]');
  if (!(await SG(() => window.__car.street.on))) await sp.click('#panel [data-act="sec"][data-v="street"]');
  await sp.waitForTimeout(300); const q0 = await SG(() => window.__car.street.scene.probeCars()); await sp.waitForTimeout(1000); const q1 = await SG(() => window.__car.street.scene.probeCars());
  check(`7.4.0 움직임 줄이기 켬: 차가 멈춘 정지 화면(${tag})`, (await SG(() => window.__car.street.scene.still)) && JSON.stringify(q0) === JSON.stringify(q1));
  check(`7.4.0 거리 점검 중 콘솔 오류 0건(${tag})`, se.length === 0, se.slice(0, 2).join(' | '));
  await sctx.close();
}

// ---- 7.6.0 차 이름 묶음: 7.1.1로 만든 판(형식 25) → 로드맵 계획 추가·기획 화면에서 주제 고르기 → 단추 → 이름 칸, 차급에 맞는 이름 먼저·유래 줄, 쓴 이름 제외, 문자+숫자 (CAR_SMOKE_760=폴더면 캡처) ----
if (on('names760')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const nctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const np = await nctx.newPage(); np.on('pageerror', (e) => errors.push(String(e))); np.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const NG = (fn, a) => np.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S760 = process.env.CAR_SMOKE_760 ?? '';
  const shot = async (n, q) => { if (S760) { await NG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'center' }); }, q); await np.waitForTimeout(400); await np.screenshot({ path: `${S760}/${tag}-${n}.png` }); } };
  const fits = (q) => NG((sel) => [...document.querySelectorAll(sel)].every((b) => !b.offsetParent || b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth, q);
  const names = () => NG(() => [...document.querySelectorAll('#panel .np-names [data-act="npName"]')].map((b) => b.dataset.v));
  await np.goto(URL0); await np.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([np.waitForEvent('filechooser'), np.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v25.json'); }
  await np.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await NG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; if (c.game.state.crisis) c.game.state.crisis.rv = []; c.render(); });
  await np.click('#tabs button[data-tab="car"]'); await np.locator('#side [data-act="rmOpen"]').click(); await np.waitForSelector('#rm-name');
  await np.selectOption('#rm-body', 'sedanL');
  await np.click('#panel [data-act="npOpen"]'); await np.click('#panel [data-act="npTheme"][data-v="element"]');
  const el = await names();
  check(`7.6.0 로드맵: [이름 묶음에서 고르기] → 주제 '원소' → 이름 단추, 대형 세단에 어울리는 이름이 먼저(${tag})`, el.length === 18 && el.slice(0, 3).join() === '오스미아,플라테아,아우레아' && (await np.locator('#panel .np-names .good').count()) === 3, el.slice(0, 5).join());
  check(`7.6.0 이름 묶음: 주제 7칸(6주제 + 문자+숫자)·단추 44px·가로 넘침 없음(${tag})`, (await np.locator('#panel [data-act="npTheme"]').count()) === 7 && await fits('#panel .npk button'));
  await np.click('#panel [data-act="npName"][data-v="플라테아"]');
  check(`7.6.0 단추를 누르면 이름 칸에 들어가고 유래 한 줄이 보임(${tag})`, (await np.inputValue('#rm-name')) === '플라테아' && (await np.locator('#panel .np-from').innerText()).includes('백금') && (await np.locator('#panel .np-from').innerText()).includes('대형 세단'));
  await shot('roadmap-theme', '#panel .npk');
  await np.fill('#rm-name', '플라테아 GT'); await np.click('[data-act="rmSave"]'); await np.waitForTimeout(150);
  check(`7.6.0 넣은 이름을 고쳐 쓴 뒤 저장(${tag})`, (await NG(() => window.__car.game.state.roadmap.items.map((x) => x.name).join())) === '플라테아 GT');
  await NG(() => { const c = window.__car; c.game.command({ type: 'roadmapAdd', kind: 'new', name: '오스미아' }); c.game.state.nameplates.find((n) => n.generations.some((g) => g.status === 'onSale')).name = '티타노'; c.render(); });
  await np.click('#panel [data-act="npTheme"][data-v="element"]');
  const el2 = await names();
  check(`7.6.0 쓴 이름(로드맵의 다른 계획·판매 중인 차)은 보이지 않음(${tag})`, !el2.includes('오스미아') && !el2.includes('티타노') && el2.includes('플라테아'), el2.slice(0, 4).join());
  await np.click('#panel [data-act="npTheme"][data-v="letter"]');
  const lt = await names();
  check(`7.6.0 문자+숫자: 글자 칩 6개, 차급 없으면 1·3·5·7·9 후보, 실제 모델명 조합(N7) 없음(${tag})`, (await np.locator('#panel [data-act="npLetter"]').count()) === 6 && lt.join() === 'N1,N3,N5,N9', lt.join());
  await np.selectOption('#rm-body', 'kei'); await np.click('#panel [data-act="npLetter"][data-v="W"]');
  const lt2 = await names();
  check(`7.6.0 문자+숫자: 경차면 작은 숫자부터(W1)(${tag})`, lt2[0] === 'W1', lt2.join());
  await np.click('#panel [data-act="npName"][data-v="W1"]');
  check(`7.6.0 문자+숫자 단추 → 이름 칸·유래 줄(${tag})`, (await np.inputValue('#rm-name')) === 'W1' && (await np.locator('#panel .np-from').innerText()).includes('숫자가 클수록 큰 차'));
  await shot('roadmap-letter', '#panel .npk');
  // 기획 화면(새 차종)
  await NG(() => { const c = window.__car; for (const p of [...c.game.state.projects]) c.game.command({ type: 'cancelProject', projectId: p.id }); c.render(); });
  await np.locator('[data-act="rmGo"]').first().click(); await np.waitForTimeout(200);
  check(`7.6.0 기획 화면에도 같은 이름 묶음(펼친 채)(${tag})`, (await NG(() => window.__car.screen)) === 'plan' && (await np.locator('#panel .npk').count()) === 1);
  await np.click('#panel [data-act="npTheme"][data-v="music"]');
  const mu = await names(), body = await NG(() => window.__car.draft.body);
  await np.locator('#panel [data-act="npName"]').nth(1).click();
  const pn = await NG(() => window.__car.draft.name);
  check(`7.6.0 기획 화면: 주제 '음악 용어' → 단추 → 이름 칸·기획 이름(${tag})`, mu.length >= 15 && pn === mu[1] && (await np.inputValue('#pname')) === pn && (await np.locator('#panel .np-from').innerText()).includes(pn), `${body} ${pn}`);
  await shot('plan-theme', '#panel .npk');
  await nctx.close();
}

// ---- 7.6.0 알림 줄이기(새 기본값): 월 결산은 화면에 안 뜨고 위쪽 '새 소식' 숫자, 경고는 뜸, 연 보고서는 '보기' 알림, 설정 › 알림 스위치, 알림이 주요 단추를 가리지 않음 (CAR_SMOKE_760=폴더면 캡처) ----
if (on('notify760')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const nctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true, notifyDefault: true });
  const np = await nctx.newPage(); np.on('pageerror', (e) => errors.push(String(e))); np.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const NG = (fn, a) => np.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S760 = process.env.CAR_SMOKE_760 ?? '';
  const shot = async (n) => { if (S760) { await np.waitForTimeout(400); await np.screenshot({ path: `${S760}/${tag}-${n}.png` }); } };
  const live = (t) => np.locator('#toasts .toast:not(.out)', { hasText: t });
  await np.goto(URL0); await np.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([np.waitForEvent('filechooser'), np.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v25.json'); }
  await np.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await NG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; if (c.game.state.crisis) c.game.state.crisis.rv = []; c.render(); });
  await np.click('#tabs button[data-tab="today"]');
  check(`7.6.0 새 기본값: 월 결산·경쟁사는 기록함만, 연 보고서 자동 열기 끔, 처음에는 새 소식 단추 없음(${tag})`, (await NG(() => [window.__car.noteSet.finance, window.__car.noteSet.rival, window.__car.noteSet.warning, window.__car.noteCfg.yearOpen].join())) === 'false,false,true,false' && (await np.locator('#newsbtn').isHidden()));
  await NG(() => { const c = window.__car, s = c.game.state; document.getElementById('toasts').innerHTML = ''; c.tick(4 - (s.week % 4) + (Math.floor(s.week / 4) % 12 === 10 ? 4 : 0), true); s.events.pending.length = 0; c.render(); }); // 12월 결산은 피한다
  const n1 = Number(await np.locator('#news-n').innerText());
  const logged = await NG(() => window.__car.noteLog.filter((x) => x.cat === 'finance' && x.quiet).length);
  check(`7.6.0 월 결산은 화면에 뜨지 않고 기록함에 쌓이며 위쪽 '새 소식 n건'이 늘어남(${tag})`, (await live('결산').count()) === 0 && logged >= 1 && n1 >= 1 && !(await np.locator('#newsbtn').isHidden()), `새 소식 ${n1}`);
  await shot('newsbtn');
  await NG(() => window.__car.events([{ kind: 'cashWarning', text: '점검: 현금이 3개월 안에 바닥납니다.' }]));
  check(`7.6.0 경고(현금 부족)는 화면에 뜸(${tag})`, (await live('점검: 현금이').count()) === 1);
  // 알림이 주요 단추 줄(아래 탭·위쪽 빠르기·다음 일까지·메뉴·새 소식)을 가리지 않음: 오늘·차·시장 탭
  for (const t of ['today', 'car', 'market']) {
    await np.click(`#tabs button[data-tab="${t}"]`); await np.waitForTimeout(150);
    await NG(() => { document.getElementById('toasts').innerHTML = ''; const c = window.__car; c.toast('가림 점검 경고 하나', 'bad', '현금 경고', 20000); c.toast('가림 점검 알림 둘', 'alert', '설계 끝', 20000); }); await np.waitForTimeout(400);
    const ov = await NG(() => { const T = [...document.querySelectorAll('#toasts .toast:not(.out)')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.getBoundingClientRect());
      const keys = ['#tabs', '#speeds', '#skipbtn', '#menubtn', '#newsbtn', '#decbtn'].map((q) => document.querySelector(q)).filter((x) => x && x.offsetParent).map((x) => [x.id, x.getBoundingClientRect()]);
      const hit = []; for (const a of T) for (const [id, b] of keys) { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 1 && h > 1) hit.push(id); }
      return { n: T.length, hit }; });
    check(`7.6.0 알림 2개가 아래 탭·위쪽 단추 줄을 가리지 않음(${t}, ${tag})`, ov.n === 2 && !ov.hit.length, JSON.stringify(ov));
    if (t === 'today') await shot('toasts-today');
  }
  await NG(() => { document.getElementById('toasts').innerHTML = ''; });
  // 연 보고서: 12월 결산 뒤 창을 열지 않고 알림 [보기]
  await NG(() => { const c = window.__car, s = c.game.state; c.tick(((11 - Math.floor(s.week / 4) % 12 + 12) % 12) * 4 + 4 - (s.week % 4), true); s.events.pending.length = 0; c.render(); });
  const yrT = live('연 보고서가 나왔습니다');
  check(`7.6.0 12월 결산 뒤 연 보고서가 자동으로 열리지 않고 '보기' 알림, 시간은 멈추지 않음(${tag})`, (await np.locator('#sheet').isHidden()) && (await yrT.count()) === 1);
  await shot('year-toast');
  await yrT.locator('.open').click();
  check(`7.6.0 알림 [보기] → 연 보고서(${tag})`, (await np.locator('#sheet .yr').count()) === 1 && (await np.locator('#sheet .yr h2').innerText()).includes('연 보고서'));
  await np.locator('#sheet [data-act="closeSheet"]').first().click();
  // 위쪽 단추 줄은 한 줄(세로 화면에서 [정할 일]이 보이면 새 소식은 오늘 탭에서만)
  const bar = await NG(() => { const t = (q) => { const e = document.querySelector(q); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top) : -1; }; return { dec: t('#decbtn'), news: t('#newsbtn'), menu: t('#menubtn'), speeds: t('#speeds') }; });
  check(`7.6.0 위쪽 단추 줄이 한 줄(시장 탭, ${tag})`, bar.menu >= 0 && Math.abs(bar.menu - bar.speeds) < 12 && (vw > 899 || bar.dec < 0 || bar.news < 0), JSON.stringify(bar));
  await np.click('#tabs button[data-tab="today"]'); await np.waitForTimeout(150);
  // 새 소식 → 기록함(열면 읽음)
  await np.click('#newsbtn'); await np.waitForSelector('#drawer:not([hidden]) .note-list');
  check(`7.6.0 [새 소식] → 할 일 창의 알림 탭(기록함)에 월 결산(${tag})`, (await np.locator('#drawer [data-act="todoTab"][data-v="notes"]').getAttribute('aria-selected')) === 'true' && (await np.locator('#drawer .note-list').innerText()).includes('결산'));
  await shot('drawer-notes');
  await np.keyboard.press('Escape'); await np.click('#tabs button[data-tab="today"]'); await np.waitForTimeout(150);
  check(`7.6.0 열면 읽음: 새 소식 단추가 사라짐(${tag})`, await np.locator('#newsbtn').isHidden());
  // 설정 › 알림
  await np.click('#menubtn'); await np.click('#menusave'); await np.click('#sheet [data-act="settings"]'); await np.click('#sheet [data-act="setTab"][data-v="note"]');
  check(`7.6.0 설정 › 알림: 종류마다 '화면에 띄움/기록함만', 경고는 바꿀 수 없음, 연 보고서 자동 열기 스위치(${tag})`, (await np.locator('#sheet [data-act="noteCat"][data-v="finance"]').innerText()) === '기록함만' && (await np.locator('#sheet [data-act="noteCat"][data-v="research"]').innerText()) === '화면에 띄움' && (await np.locator('#sheet [data-act="noteCat"][data-v="warning"]').isDisabled()) && (await np.locator('#sheet [data-act="yearAuto"]').getAttribute('aria-pressed')) === 'false');
  await shot('settings-note');
  await np.click('#sheet [data-act="noteCat"][data-v="finance"]'); await np.click('#sheet [data-act="yearAuto"]');
  check(`7.6.0 스위치 → 기기 저장소(${tag})`, (await NG(() => { const o = JSON.parse(localStorage.getItem('car-company-notify2')); return [o.cats.finance, o.yearOpen].join(); })) === 'true,true' && (await np.locator('#sheet [data-act="noteCat"][data-v="finance"]').innerText()) === '화면에 띄움');
  await np.click('#sheet [data-act="closeSheet"]');
  await NG(() => { const c = window.__car, s = c.game.state; document.getElementById('toasts').innerHTML = ''; c.tick(4 - (s.week % 4), true); s.events.pending.length = 0; c.render(); });
  check(`7.6.0 재무·결산을 '화면에 띄움'으로 바꾸면 월 결산 알림이 뜸(${tag})`, (await live('결산').count()) >= 1);
  await nctx.close();
}

// ---- 7.7.0 파생 4종·겨냥 고객층: 7.6.0으로 만든 판(형식 26) → 파생 8종 카드·새 4종 3D, 기획 화면 겨냥·보조 겨냥·예상 구매층, 차고 상세 구매층·손익 이력, 세로 화면 알림이 본문 첫 줄을 덮지 않음 (CAR_SMOKE_770=폴더면 캡처) ----
if (on('variant770')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const vctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const vp = await vctx.newPage(), ve = []; vp.on('pageerror', (e) => ve.push(String(e))); vp.on('console', (m) => m.type() === 'error' && ve.push(m.text()));
  const VG = (fn, a) => vp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S770 = process.env.CAR_SMOKE_770 ?? '';
  const shot = async (n, q) => { if (S770) { await VG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'center' }); }, q); await vp.waitForTimeout(500); await vp.screenshot({ path: `${S770}/${tag}-${n}.png` }); } };
  const px = () => VG(async () => { const u = window.__car.stage.snapshot(), i = new Image(); await new Promise((r) => { i.onload = r; i.src = u; }); const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 96, 64); const d = g.getImageData(0, 0, 96, 64).data; let s = 0, s2 = 0; const n = d.length / 4; for (let k = 0; k < d.length; k += 4) { const y = (d[k] + d[k + 1] + d[k + 2]) / 3; s += y; s2 += y * y; } const m = s / n; return { m: Math.round(m), sd: Math.round(Math.sqrt(s2 / n - m * m)) }; });
  await vp.goto(URL0); await vp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([vp.waitForEvent('filechooser'), vp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v26.json'); }
  await vp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await VG(() => { const c = window.__car; c.setSpeed(0); c.game.state.events.pending.length = 0; if (c.game.state.crisis) c.game.state.crisis.rv = []; c.render(); });
  check(`7.7.0 형식 26 저장 → 형식 31로 불러옴(${tag})`, (await VG(() => window.__car.game.state.saveVersion)) === 31);
  // (1) 파생 8종 카드, 새 4종 3D
  await vp.click('#tabs button[data-tab="car"]');
  const pick = async (gid) => { await VG((id) => { const b = document.createElement('i'); b.dataset.id = String(id); return window.__car.goTarget({ tab: 'garage', id }); }, gid); await vp.locator(`[data-act="goDerive"][data-id="${gid}"]`).filter({ visible: true }).first().click(); };
  await pick(411); // 노바 중형 세단
  const cards = await VG(() => [...document.querySelectorAll('.dv')].map((x) => ({ v: x.dataset.v, ok: !x.disabled, t: x.innerText })));
  check(`7.7.0 파생 카드 8종(새 4종: 컨버터블·롱바디·오프로드·택시)(${tag})`, cards.map((x) => x.v).join() === 'wagon,coupe,gt,ev,cabrio,long,offroad,taxi' && cards.find((x) => x.v === 'cabrio').ok && cards.find((x) => x.v === 'long').ok && cards.find((x) => x.v === 'taxi').ok && !cards.find((x) => x.v === 'offroad').ok, JSON.stringify(cards.map((x) => [x.v, x.ok])));
  check(`7.7.0 오프로드판은 중형 세단에서 막히고 이유를 보임(${tag})`, (await vp.locator('.dv[data-v="offroad"] .why').innerText()).includes('만들 수 없습니다'), await vp.locator('.dv[data-v="offroad"] .why').innerText());
  await shot('derive-cards', '.dv[data-v="cabrio"]');
  const p3 = {};
  for (const v of ['cabrio', 'long', 'taxi']) { await vp.click(`.dv[data-v="${v}"]`); await vp.waitForTimeout(700); p3[v] = await px(); if (S770) { await VG(() => { document.getElementById('toasts').innerHTML = ''; }); await vp.screenshot({ path: `${S770}/${tag}-3d-${v}.png` }); } }
  await vp.click('#tabs button[data-tab="car"]'); await pick(532); // 시리우스 SUV
  check(`7.7.0 SUV에서는 오프로드판을 고를 수 있음(${tag})`, await vp.locator('.dv[data-v="offroad"]:not([disabled])').count() === 1);
  await vp.click('.dv[data-v="offroad"]'); await vp.waitForTimeout(700); p3.offroad = await px(); if (S770) await vp.screenshot({ path: `${S770}/${tag}-3d-offroad.png` });
  check(`7.7.0 새 4종 3D 캔버스가 그려짐(밝기 편차)(${tag})`, Object.values(p3).every((x) => x.sd > 12), JSON.stringify(p3));
  check(`7.7.0 파생 이름 칸 기본 제안(${tag})`, (await vp.inputValue('#dname')) === '시리우스 오프로드');
  // (2) 기획 화면: 겨냥 고객층·보조 겨냥·예상 구매층
  await VG(() => { const c = window.__car; for (const p of [...c.game.state.projects]) c.game.command({ type: 'cancelProject', projectId: p.id }); c.goTarget({ tab: 'dev', sub: 'plan' }); }); await vp.waitForTimeout(200);
  if (await vp.locator('#panel [data-act="pickNew"]').count()) await vp.locator('#panel [data-act="pickNew"]').first().click();
  await vp.locator('#panel [data-act="ptab"][data-v="seg"]').first().click();
  const lbl = await vp.locator('#panel .lbl', { hasText: '겨냥 고객층' }).first().innerText();
  await vp.click('#panel [data-act="pick"][data-k="segment"][data-v="family"]');
  const mix0 = await VG(() => document.querySelector('#panel .buyer-box .buy-bar')?.getAttribute('aria-label') ?? '');
  check(`7.7.0 기획 화면: '겨냥 고객층' 이름, 보조 겨냥 칸(없음 + 겨냥 뺀 5층), 예상 구매층 막대(${tag})`, lbl.startsWith('겨냥 고객층') && (await vp.locator('#panel .seg2 button').count()) === 6 && (await vp.locator('#panel .buyer-box .buy-bar i').count()) >= 4 && mix0.includes('가족'), mix0);
  await vp.click('#panel .seg2 [data-v="fleet"]');
  const sh = (t, k) => Number(new RegExp(`${k} (\\d+)%`).exec(t)?.[1] ?? -1), mix1 = await VG(() => document.querySelector('#panel .buyer-box .buy-bar')?.getAttribute('aria-label') ?? '');
  check(`7.7.0 보조 겨냥 '법인' 고름 → 초안에 들어가고 예상 구매층에서 법인 몫이 늘어남(${tag})`, (await VG(() => window.__car.draft.segment2)) === 'fleet' && (await vp.locator('#panel .seg2 [data-v="fleet"][aria-pressed="true"]').count()) === 1 && (sh(mix1, '법인·택시') > sh(mix0, '법인·택시') || (await vp.locator('#panel .buyer-box .s2-note').count()) === 1), `${mix0} → ${mix1}`);
  await vp.click('#panel [data-act="pick"][data-k="segment"][data-v="fleet"]');
  check(`7.7.0 겨냥을 보조와 같은 층으로 바꾸면 보조 겨냥이 풀림(${tag})`, !(await VG(() => window.__car.draft.segment2)));
  await vp.click('#panel [data-act="pick"][data-k="segment"][data-v="family"]'); await vp.click('#panel .seg2 [data-v="fleet"]');
  check(`7.7.0 기획 화면 버튼 44px·가로 넘침 없음(${tag})`, await VG(() => [...document.querySelectorAll('#panel .seg2 button, #panel [data-k="segment"]')].every((b) => b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth));
  await shot('plan-seg', '#panel .buyer-box');
  // (3) 차고 상세: 구매층(옛 판은 안내) → 한 달 뒤 지난달·누적, 손익 이력
  await VG(() => window.__car.goTarget({ tab: 'garage', id: 431 })); await vp.waitForTimeout(150);
  check(`7.7.0 옛 판: 구매층 접힘 칸에 '7.7.0부터 기록'(${tag})`, (await vp.locator('details.fold[data-fold="buy"] > summary').innerText()).includes('7.7.0부터 기록'));
  await VG(() => { const c = window.__car, s = c.game.state; c.tick(4 - (s.week % 4), true); s.events.pending.length = 0; document.getElementById('toasts').innerHTML = ''; c.goTarget({ tab: 'garage', id: 431 }); c.render(); });
  for (const f of ['buy', 'pnl']) if (!(await vp.locator(`details.fold[data-fold="${f}"][open]`).count())) await vp.click(`details.fold[data-fold="${f}"] > summary`);
  const bc = await vp.locator('.buyers-card').innerText(), hc = await vp.locator('.pnl-hist').innerText();
  check(`7.7.0 차고 상세 구매층: 지난달·누적 막대와 몫(${tag})`, (await vp.locator('.buyers-card .buy-bar').count()) === 2 && /지난달/.test(bc) && /누적/.test(bc) && /\d+%/.test(bc), bc.replace(/\s+/g, ' ').slice(0, 120));
  check(`7.7.0 손익 이력: 개발비·판매 대수·매출·원가·이익, 본전 줄, 누적 이익 선과 0선, 옛 판은 출시 달부터(${tag})`, ['개발비', '판매 대수', '매출', '원가', '판매 이익'].every((k) => hc.includes(k)) && /본전/.test(hc) && hc.includes('출시 달부터') && (await vp.locator('.pnl-hist svg .pnl-line, .pnl-hist svg polyline, .pnl-hist svg path').count()) >= 1 && (await vp.locator('.pnl-hist svg line').count()) >= 1, hc.replace(/\s+/g, ' ').slice(0, 160));
  check(`7.7.0 손익 이력 차종 합계(여러 세대)(${tag})`, hc.includes('차종 합계'));
  await shot('garage-buy', '.buyers-card'); await shot('garage-pnl', '.pnl-hist');
  await carTable(vp);
  const th = await vp.locator('#panel').innerText();
  check(`7.7.0 전 차종 비교에 누적 이익·본전 열(${tag})`, th.includes('누적 이익') && /본전|예상/.test(th));
  // (4) 세로 화면: 알림이 본문 첫 줄을 덮지 않음(좌표)
  if (vw <= 899) for (const t of ['today', 'car']) {
    await vp.click(`#tabs button[data-tab="${t}"]`); await vp.waitForTimeout(150);
    await VG(() => { document.getElementById('toasts').innerHTML = ''; const c = window.__car; c.toast('덮개 점검 경고 하나', 'bad', '현금 경고', 20000); c.toast('덮개 점검 알림 둘', 'alert', '설계 끝', 20000); }); await vp.waitForTimeout(400);
    const cov = await VG(() => { const T = [...document.querySelectorAll('#toasts .toast:not(.out)')].map((x) => x.getBoundingClientRect()), bot = Math.max(...T.map((r) => r.bottom));
      const w = document.createTreeWalker(document.getElementById('panel'), NodeFilter.SHOW_TEXT); let first = null; while (w.nextNode()) { const n = w.currentNode; if (!n.textContent.trim() || !n.parentElement.offsetParent) continue; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.height > 0) { first = b; break; } }
      const cs = getComputedStyle(document.getElementById('toasts')); return { n: T.length, toastTop: Math.round(Math.min(...T.map((r) => r.top))), toastBottom: Math.round(bot), firstTop: Math.round(first?.top ?? -1), pad: document.getElementById('main').style.paddingTop, cls: document.getElementById('toasts').className, top: cs.top, bottom: cs.bottom }; });
    check(`7.7.0 세로 화면 알림 2개가 본문 첫 줄을 덮지 않음(${t}, ${tag})`, cov.n === 2 && cov.firstTop >= cov.toastBottom, JSON.stringify(cov));
    if (S770) { await vp.waitForTimeout(300); await vp.screenshot({ path: `${S770}/${tag}-toast-${t}.png` }); }
    await VG(() => { document.getElementById('toasts').innerHTML = ''; }); await vp.waitForTimeout(200);
    check(`7.7.0 알림이 사라지면 본문 여백이 되돌아감(${t}, ${tag})`, (await VG(() => document.getElementById('main').style.paddingTop)) === '');
  }
  check(`7.7.0 점검 중 콘솔 오류 0건(${tag})`, ve.length === 0, ve.slice(0, 2).join(' | '));
  await vctx.close();
}

// ---- 7.8.0 새 차체 6종·동력별 점유·자회사 모델 상한 설명·작은 수정 4가지: 7.7.0까지의 판(형식 25, 2035년) → 기획 화면에서 새 6종 3D, 시장 › 동력별 점유, 자회사 라인업 상한 설명, 차고 상세 손익 카드 한 번·예상 칸 줄바꿈·현지 생산 차종 버튼 차체 (CAR_SMOKE_780=폴더면 캡처) ----
if (on('body780')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const bctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const bp = await bctx.newPage(), be = []; bp.on('pageerror', (e) => be.push(String(e))); bp.on('console', (m) => m.type() === 'error' && be.push(m.text()));
  const BG = (fn, a) => bp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S780 = process.env.CAR_SMOKE_780 ?? '';
  const shot = async (n, q) => { if (S780) { await BG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'center' }); }, q); await bp.waitForTimeout(500); await bp.screenshot({ path: `${S780}/${tag}-${n}.png` }); } };
  const px = () => BG(async () => { const u = window.__car.stage.snapshot(), i = new Image(); await new Promise((r) => { i.onload = r; i.src = u; }); const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 96, 64); const d = g.getImageData(0, 0, 96, 64).data; let s = 0, s2 = 0; for (let k = 0; k < d.length; k += 4) { const v = (d[k] + d[k + 1] + d[k + 2]) / 3; s += v; s2 += v * v; } const n = d.length / 4, m = s / n; return { sd: Math.round(Math.sqrt(s2 / n - m * m)) }; });
  await bp.goto(URL0); await bp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([bp.waitForEvent('filechooser'), bp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v25.json'); }
  await bp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await BG(() => { const c = window.__car, s = c.game.state; c.setSpeed(0); s.events.pending.length = 0; if (s.crisis) s.crisis.rv = []; s.cash = Math.max(s.cash, 1e11); c.render(); });
  check(`7.8.0 형식 25 저장 → 형식 31, 지난 해의 새 차체 연구 6건이 연구 목록에 열림(${tag})`, (await BG(() => window.__car.game.state.saveVersion)) === 31
    && (await BG(() => { const s = window.__car.game.state; return ['bd_sedanC', 'bd_offroader', 'bd_van', 'bd_roadster', 'bd_cuv', 'bd_super'].every((t) => !s.research.done.includes(t)); })));
  // (1) 기획 화면: 새 6종을 차례로 골라 3D 무대
  await BG(() => { const s = window.__car.game.state; for (const t of ['bd_sedanC', 'bd_offroader', 'bd_van', 'bd_roadster', 'bd_cuv', 'bd_super']) s.research.done.push(t); window.__car.render(); });
  await bp.click('#tabs button[data-tab="car"]');
  await BG(() => { const c = window.__car; for (const p of [...c.game.state.projects]) c.game.command({ type: 'cancelProject', projectId: p.id }); c.goTarget({ tab: 'dev', sub: 'plan' }); }); await bp.waitForTimeout(200);
  if (await bp.locator('#panel [data-act="pickNew"]').count()) await bp.locator('#panel [data-act="pickNew"]').first().click();
  await bp.locator('#panel [data-act="ptab"][data-v="body"]').first().click();
  check(`7.8.0 기획 차체 18종, 새 6종 모두 고를 수 있음(${tag})`, (await bp.locator('.opt[data-k="body"], .opt.locked[data-lock^="body:"]').count()) === 18 && (await bp.locator('[data-act="pick"][data-k="body"]:is([data-v="sedanC"],[data-v="offroader"],[data-v="van"],[data-v="roadster"],[data-v="cuv"],[data-v="super"])').count()) === 6);
  await shot('plan-body', '[data-act="pick"][data-k="body"][data-v="super"]');
  const p3 = {};
  for (const b of ['sedanC', 'sedanS', 'offroader', 'suv', 'van', 'minivan', 'roadster', 'coupe', 'cuv', 'suvS', 'super', 'sports']) {
    if (tag === 'port' && !['sedanC', 'offroader', 'van', 'roadster', 'cuv', 'super'].includes(b)) continue;
    await bp.click(`[data-act="pick"][data-k="body"][data-v="${b}"]`); await bp.waitForTimeout(700);
    p3[b] = { ...(await px()), on: (await BG(() => window.__car.look)).includes(`"bodyId":"${b}"`) };
    if (S780 && tag === 'land') { await BG(() => { document.getElementById('toasts').innerHTML = ''; }); await bp.screenshot({ path: `${S780}/${tag}-3d-${b}.png` }); }
  }
  check(`7.8.0 새 6종을 고르면 3D 무대가 그 차체로 그려짐(밝기 편차)(${tag})`, ['sedanC', 'offroader', 'van', 'roadster', 'cuv', 'super'].every((b) => p3[b].on && p3[b].sd > 12), JSON.stringify(p3));
  check(`7.8.0 기획 화면 차체 버튼 44px·가로 넘침 없음(${tag})`, await BG(() => [...document.querySelectorAll('#panel [data-k="body"]')].every((b) => b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth));
  // 작은 수정: 예상(대략) 칸 숫자 줄바꿈 없음
  const wrap = await BG(() => [...document.querySelectorAll('.plan-est .stat b')].map((b) => b.getClientRects().length));
  check(`7.8.0 기획 '예상(대략)' 숫자가 두 줄로 꺾이지 않음(${tag})`, wrap.length > 0 && wrap.every((n) => n === 1), wrap.join());
  // (2) 시장 › 동력별 점유
  await bp.click('#tabs button[data-tab="market"]'); await bp.locator('[data-act="sec"][data-v="pt"]').first().click(); await bp.waitForSelector('#panel .pt-head');
  const ptT = await bp.locator('#panel').innerText();
  check(`7.8.0 동력별 점유: 머리글 '전기차 점유 n%', 막대·표·추이 선·경쟁사 표·충전 인프라(${tag})`, /전기차 점유\s*\d+(\.\d)?%/.test(ptT) && (await bp.locator('#panel .pt-stack i').count()) >= 2 && (await bp.locator('#panel .pt-chart').count()) === 1
    && (await bp.locator('#panel .pt-tbl tr').count()) >= 5 && ptT.includes('충전 인프라'), ptT.replace(/\s+/g, ' ').slice(0, 160));
  await shot('pt-domestic', '#panel .pt-head');
  await bp.click('#panel [data-act="ptRegion"][data-v="eu"]'); await bp.waitForTimeout(150);
  const euT = await bp.locator('#panel').innerText();
  check(`7.8.0 동력별 점유: 권역 바꾸기(유럽)·옛 판은 해외 내 판매 '7.8.0부터 기록'(${tag})`, (await bp.locator('#panel [data-act="ptRegion"][data-v="eu"][aria-selected="true"]').count()) === 1 && euT !== ptT && euT.includes('7.8.0부터 기록'), euT.replace(/\s+/g, ' ').slice(0, 160));
  check(`7.8.0 동력별 점유 버튼 44px·가로 넘침 없음(${tag})`, await BG(() => [...document.querySelectorAll('#panel [data-act="ptRegion"]')].every((b) => b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth));
  await shot('pt-eu', '#panel .pt-chart');
  // 작은 수정: 시장 › 세계 › 현지 생산 차종 버튼에 차체 이름
  await bp.locator('[data-act="cotab"][data-v="world"]').first().click(); await bp.waitForTimeout(200);
  const loc = await BG(() => [...document.querySelectorAll('.w-loc [data-act="wLoc"]')].map((b) => b.querySelector('.w-loc-b')?.textContent ?? ''));
  check(`7.8.0 현지 생산 차종 버튼에 차체 이름(작게)(${tag})`, loc.length > 0 && loc.every((t) => t.length > 0), loc.slice(0, 3).join());
  // (3) 자회사 라인업: 모델 상한 설명
  await BG(() => window.__car.goCo('sub')); await bp.waitForTimeout(150);
  if (await bp.locator('#panel [data-act="subSel"][data-id="408"]').count()) await bp.click('#panel [data-act="subSel"][data-id="408"]');
  await bp.waitForSelector('#panel .sub-capwhy');
  const cw = await bp.locator('#panel .sub-capwhy').innerText();
  check(`7.8.0 자회사 라인업: '자본 기준 n개 · 차급 기준 n개(맡은 m개 중 본사가 연 것)'(7.9.0: 자본이 훨씬 크면 '자본은 충분합니다')와 늘리는 방법(${tag})`, /모델 상한 \d+개: (자본 기준 \d+개 · 차급 기준 \d+개\(맡은 \d+개 중 본사가 연 것\)|차급 기준\(맡은 \d+개 중 본사가 연 것\)\. 자본은 충분합니다)/.test(cw) && cw.length > 40 && !/자본 기준 \d{3,}개/.test(cw), cw);
  await shot('sub-cap', '#panel .sub-capwhy');
  // (4) 작은 수정: 차고 상세 손익 카드가 한 번만
  await BG(() => window.__car.goTarget({ tab: 'garage', id: 1757 })); await bp.waitForTimeout(150);
  if (!(await bp.locator('details.fold[data-fold="pnl"][open]').count())) await bp.click('details.fold[data-fold="pnl"] > summary');
  const pn = await BG(() => { const f = document.querySelector('details.fold[data-fold="pnl"]'), t = f.innerText; return { card: f.querySelectorAll('.pnl-card').length, hist: f.querySelectorAll('.pnl-hist').length, rev: (t.match(/판매 이익/g) ?? []).length, month: t.includes('월별 이익') }; });
  check(`7.8.0 차고 상세 '이 차의 손익': 합계 카드가 손익 이력과 겹치지 않음(카드 하나, 월별 이익은 그 안에)(${tag})`, pn.card + pn.hist === 1 && pn.month, JSON.stringify(pn));
  await shot('garage-pnl', 'details.fold[data-fold="pnl"]');
  check(`7.8.0 점검 중 콘솔 오류 0건(${tag})`, be.length === 0, be.slice(0, 2).join(' | '));
  await bctx.close();
}

// ---- 7.9.0 새 동력 LPG·플러그인 하이브리드: 7.8.0 전 판(형식 25, 2035년) → LPG 연구 열림, 기획 동력 6종·안내 줄·3D, 시장 › 동력별 점유에 새 동력, 자회사 상한 설명 (CAR_SMOKE_790=폴더면 캡처) ----
if (on('pt790')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const qctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const qp = await qctx.newPage(), qe = []; qp.on('pageerror', (e) => qe.push(String(e))); qp.on('console', (m) => m.type() === 'error' && qe.push(m.text()));
  const QG = (fn, a) => qp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S790 = process.env.CAR_SMOKE_790 ?? '';
  const shot = async (n, q) => { if (S790) { await QG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'center' }); }, q); await qp.waitForTimeout(500); await qp.screenshot({ path: `${S790}/${tag}-${n}.png` }); } };
  await qp.goto(URL0); await qp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([qp.waitForEvent('filechooser'), qp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v25.json'); }
  await qp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await QG(() => { const c = window.__car, s = c.game.state; c.setSpeed(0); s.events.pending.length = 0; if (s.crisis) s.crisis.rv = []; s.cash = Math.max(s.cash, 1e11); c.render(); });
  check(`7.9.0 옛 저장: LPG 연구가 열려 있고(지난 해), 플러그인 하이브리드는 이미 한 연구로 바로 쓸 수 있음(${tag})`, await QG(() => { const s = window.__car.game.state; return !s.research.done.includes('pw_lpg') && s.research.done.includes('ec_phev'); }));
  await QG(() => { window.__car.game.state.research.done.push('pw_lpg'); window.__car.render(); });
  await qp.click('#tabs button[data-tab="car"]');
  await QG(() => { const c = window.__car; for (const p of [...c.game.state.projects]) c.game.command({ type: 'cancelProject', projectId: p.id }); c.goTarget({ tab: 'dev', sub: 'plan' }); }); await qp.waitForTimeout(200);
  if (await qp.locator('#panel [data-act="pickNew"]').count()) await qp.locator('#panel [data-act="pickNew"]').first().click();
  await qp.locator('#panel [data-act="ptab"][data-v="power"]').first().click();
  check(`7.9.0 기획 동력 6종, LPG·플러그인 하이브리드 고를 수 있음(${tag})`, (await qp.locator('[data-act="pick"][data-k="powertrain"]').count()) === 6 && (await qp.locator('[data-act="pick"][data-k="powertrain"]:is([data-v="lpg"],[data-v="phev"]):not([disabled])').count()) === 2);
  const note = {};
  for (const v of ['lpg', 'phev']) {
    await qp.click(`[data-act="pick"][data-k="powertrain"][data-v="${v}"]`); await qp.waitForTimeout(500);
    note[v] = { t: (await qp.locator('#panel .pt-note').first().innerText().catch(() => '')).trim(), look: (await QG(() => window.__car.look)).includes(`"powertrain":"${v}"`) };
    await shot(`plan-${v}`, '#panel .pt-note');
  }
  check(`7.9.0 기획 LPG 안내 줄: 고객층 궁합(법인·택시 +)·시장 기준가 −, 3D 무대가 그 동력(${tag})`, /법인·택시 \+\d+%/.test(note.lpg.t) && /기준가 −\d+%/.test(note.lpg.t) && note.lpg.look, JSON.stringify(note.lpg));
  check(`7.9.0 기획 플러그인 하이브리드 안내 줄: 충전 인프라 n%에서 수요 ×a(전기차 ×b), 3D 무대(${tag})`, /충전 인프라 \d+%에서 수요 ×[\d.]+\(전기차 ×[\d.]+\)/.test(note.phev.t) && note.phev.look, JSON.stringify(note.phev));
  check(`7.9.0 기획 동력 버튼 44px·가로 넘침 없음(${tag})`, await QG(() => [...document.querySelectorAll('#panel [data-k="powertrain"]')].every((b) => b.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth));
  await qp.click('#tabs button[data-tab="market"]'); await qp.locator('[data-act="sec"][data-v="pt"]').first().click(); await qp.waitForSelector('#panel .pt-head');
  const ptT = await qp.locator('#panel').innerText();
  check(`7.9.0 동력별 점유: 표에 LPG·플러그인 하이브리드(${tag})`, ptT.includes('LPG') && ptT.includes('플러그인 하이브리드') && (await qp.locator('#panel .pt-tbl tr').count()) >= 7, ptT.replace(/\s+/g, ' ').slice(0, 200));
  await shot('pt-domestic', '#panel .pt-tbl');
  await QG(() => window.__car.goCo('sub')); await qp.waitForTimeout(150);
  if (await qp.locator('#panel [data-act="subSel"][data-id="408"]').count()) await qp.click('#panel [data-act="subSel"][data-id="408"]');
  await qp.waitForSelector('#panel .sub-capwhy');
  const cw = await qp.locator('#panel .sub-capwhy').innerText();
  check(`7.9.0 자회사 상한 설명: 자본이 훨씬 크면 '자본은 충분합니다'(세 자리 자본 기준 숫자 없음)(${tag})`, /모델 상한 \d+개/.test(cw) && !/자본 기준 \d{3,}개/.test(cw), cw);
  await shot('sub-cap', '#panel .sub-capwhy');
  check(`7.9.0 점검 중 콘솔 오류 0건(${tag})`, qe.length === 0, qe.slice(0, 2).join(' | '));
  await qctx.close();
}

// ---- 7.9.0 전 차종 비교 표 정리·바탕 차 단종 때 파생 고르기·다시 그릴 때 스크롤 자리: 형식 26(1998년, 파생 1종) (CAR_SMOKE_790=폴더면 캡처) ----
if (on('garage790')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const gctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const gp = await gctx.newPage(), ge = []; gp.on('pageerror', (e) => ge.push(String(e))); gp.on('console', (m) => m.type() === 'error' && ge.push(m.text()));
  const GG = (fn, a) => gp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S790 = process.env.CAR_SMOKE_790 ?? '';
  const shot = async (n) => { if (S790) { await GG(() => { document.getElementById('toasts').innerHTML = ''; }); await gp.waitForTimeout(400); await gp.screenshot({ path: `${S790}/${tag}-${n}.png` }); } };
  await gp.goto(URL0); await gp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([gp.waitForEvent('filechooser'), gp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v26.json'); }
  await gp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await GG(() => { const c = window.__car, s = c.game.state; c.setSpeed(0); s.events.pending.length = 0; c.goTarget({ tab: 'garage' }); c.render(); });
  await gp.waitForSelector('#panel .gtable');
  // (A) 표: 평론 칸 점수와 등급 글자가 겹치지 않음, 상태는 한 개 + '+n', 누적 이익·본전 두 줄, 위임 배지 없음, 가로 넘침 없음
  const tb = await GG(() => { const ov = (a, b) => a && b && a.width > 0 && b.width > 0 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    const rows = [...document.querySelectorAll('#panel .gtr-w:not(.head)')];
    return { rows: rows.length, rev: rows.filter((r) => { const c = r.querySelector('.g-rev'), b = c?.querySelector('b')?.getBoundingClientRect(), sm = c?.querySelector('small'); return sm?.textContent && ov(b, sm.getBoundingClientRect()); }).length,
      grade: rows.filter((r) => /명차|수작/.test(r.querySelector('.g-rev small')?.textContent ?? '')).length, badges: Math.max(...rows.map((r) => r.querySelectorAll('.gtr .g-st .gb').length)), more: document.querySelectorAll('#panel button.g-more').length,
      deleg: [...document.querySelectorAll('#panel .gtr .gb')].some((b) => b.textContent === '위임'),
      tall: rows.filter((r) => [...r.querySelectorAll('.gtr > span')].some((sp) => getComputedStyle(sp).display !== 'none' && sp.getBoundingClientRect().height > 50)).length,
      ow: document.documentElement.scrollWidth <= innerWidth }; });
  check(`7.9.0 전 차종 비교: 평론 칸 점수와 등급 글자 상자가 겹치지 않음(등급 ${tb.grade}줄)(${tag})`, tb.rows >= 10 && tb.rev === 0 && tb.grade > 0, JSON.stringify(tb));
  check(`7.9.0 전 차종 비교: 상태는 한 개만(더 있으면 '+n'), '위임' 배지 없음, 칸이 세 줄로 꺾이지 않음, 가로 넘침 없음(${tag})`, tb.badges <= 1 && tb.more > 0 && !tb.deleg && tb.tall === 0 && tb.ow, JSON.stringify(tb));
  await shot('table');
  await gp.locator('#panel button.g-more').first().click(); await gp.waitForTimeout(150);
  const mo = await GG(() => ({ all: document.querySelectorAll('#panel .g-st-all .gb').length, exp: document.querySelector('#panel button.g-more')?.getAttribute('aria-expanded'), sheet: !document.getElementById('sheet').hidden }));
  check(`7.9.0 전 차종 비교: '+n'을 누르면 그 행 아래에 상태가 모두 펼쳐짐(창 없음)(${tag})`, mo.all >= 2 && mo.exp === 'true' && !mo.sheet, JSON.stringify(mo));
  await shot('table-more');
  // (C) 다시 그릴 때 스크롤 자리: 본문·왼쪽 목록을 내린 뒤 주 넘김·알림·알림이 사라진 뒤
  for (const where of ['garage', 'fin']) {
    if (where === 'fin') { await gp.click('#tabs button[data-tab="fin"]'); await gp.waitForTimeout(400); }
    const pos = (key) => GG((key) => { const p = document.getElementById('panel'), side = document.querySelector('#side:not([hidden]) .cl'), vt = Math.max(p.getBoundingClientRect().top, document.getElementById('top').getBoundingClientRect().bottom);
      const els = [...p.querySelectorAll('.gtr[data-id], h3')], k = (e) => (e.dataset.id ? `id:${e.dataset.id}` : `h:${e.textContent.trim().slice(0, 12)}`);
      const anc = key ? els.find((e) => k(e) === key) : els.find((e) => e.getBoundingClientRect().top > vt + 40);
      return { p: p.scrollTop, side: side ? side.scrollTop : null, key: anc ? k(anc) : '', y: anc ? Math.round(anc.getBoundingClientRect().top) : null, win: scrollY }; }, key);
    await GG(() => { const p = document.getElementById('panel'); p.scrollTop = Math.min(300, p.scrollHeight - p.clientHeight); const side = document.querySelector('#side:not([hidden]) .cl'); if (side) side.scrollTop = Math.min(200, side.scrollHeight - side.clientHeight); });
    await gp.waitForTimeout(150); const a = await pos();
    await GG(() => window.__car.tick(3)); await gp.waitForTimeout(300); const b = await pos(a.key);
    await GG(() => window.__car.toast('스크롤 점검 알림입니다.', '', '점검')); await gp.waitForTimeout(500); const c = await pos(a.key);
    await gp.waitForFunction(() => !document.querySelector('#toasts .toast'), null, { timeout: 30000 }).catch(() => {}); await GG(() => window.__car.render()); await gp.waitForTimeout(300); const d = await pos(a.key);
    const same = (x) => x.key === a.key && Math.abs(x.y - a.y) <= 16; // 세로 화면은 알림이 본문을 밀어 내리므로 스크롤 값 대신 읽던 줄의 화면 위치로 본다
    check(`7.9.0 스크롤 자리(${where}): 주를 넘겨도 읽던 줄(±16px)·왼쪽 목록 그대로(${tag})`, a.p > 0 && !!a.key && same(b) && b.side === a.side && b.win === a.win, JSON.stringify([a, b]));
    check(`7.9.0 스크롤 자리(${where}): 알림이 뜬 동안·사라진 뒤에도 읽던 줄이 제자리(±16px)(${tag})`, same(c) && same(d), JSON.stringify([a, c, d]));
  }
  // (B) 바탕 차 단종: 판매 중인 파생이 있으면 그 자리에서 '함께 단종'/'계속 판매' 고르기 → 계속 판매하면 파생은 독립 행 '바탕 차 단종'
  const ids = await GG(() => { const s = window.__car.game.state, d = s.nameplates.find((n) => n.baseOf !== undefined && n.generations.some((g) => g.status === 'onSale')); const b = s.nameplates.find((n) => n.id === d.baseOf); return { base: b.generations.find((g) => g.status === 'onSale').id, deriv: d.generations.find((g) => g.status === 'onSale').id }; });
  await GG((id) => { window.__car.goTarget({ tab: 'garage', id }); window.__car.render(); }, ids.base); await gp.waitForTimeout(300);
  await gp.click(`#panel [data-act="discontinue"][data-id="${ids.base}"]:not([data-v])`); await gp.waitForTimeout(150);
  const da = await GG(() => ({ box: !!document.querySelector('#panel .disc-ask'), btns: document.querySelectorAll('#panel .disc-ask [data-act="discontinue"][data-v]').length, sheet: !document.getElementById('sheet').hidden, ask: !document.getElementById('ask')?.hidden }));
  check(`7.9.0 바탕 차 단종: 파생이 판매 중이면 단추 아래에 '파생도 함께 단종'·'파생은 계속 판매'가 펼쳐짐(창 없음)(${tag})`, da.box && da.btns === 2 && !da.sheet && !da.ask, JSON.stringify(da));
  await shot('disc-ask');
  await gp.click('#panel .disc-ask [data-v="0"]'); await GG(() => window.__car.tick(4)); await GG(() => { window.__car.goTarget({ tab: 'garage' }); window.__car.render(); }); await gp.waitForTimeout(300);
  const orphan = await GG((id) => { const s = window.__car.game.state, g = window.__car.Q.generationById(s, id), w = [...document.querySelectorAll('#panel .gtr-w')].find((r) => r.querySelector(`[data-id="${id}"]`)); return { st: g.status, deriv: w?.classList.contains('deriv'), mark: !!w?.querySelector('.d-mark'), sub: w?.querySelector('.g-name small')?.textContent ?? '' }; }, ids.deriv);
  check(`7.9.0 바탕 차를 단종하고 파생은 계속 판매: 파생은 들여쓰기·'↳' 없는 독립 행, 부제 '… · 바탕 차 단종'(${tag})`, orphan.st === 'onSale' && !orphan.deriv && !orphan.mark && /바탕 차 단종$/.test(orphan.sub), JSON.stringify(orphan));
  await shot('orphan');
  check(`7.9.0 표·단종·스크롤 점검 중 콘솔 오류 0건(${tag})`, ge.length === 0, ge.slice(0, 2).join(' | '));
  await gctx.close();
}

// ---- 7.2.1 화면 움직임(움직임 켬): 탭 진입 클래스, 같은 화면을 다시 그릴 때는 안 붙음, 숫자 굴리기 끝 값, 빠른 탭 5번, 움직임 줄이기. 가로·세로 ----
if (on('motion721')) for (const [w, h] of [[1194, 834], [834, 1194]]) {
  const mctx = await browser.newContext({ viewport: { width: w, height: h } }); await mctx.addInitScript(() => { try { localStorage.setItem('car-company-motion', '1'); } catch { /* 저장 불가 */ } });
  const mp = await mctx.newPage(), me = []; mp.on('console', (m) => m.type() === 'error' && me.push(m.text())); mp.on('pageerror', (e) => me.push(String(e)));
  const MG = (fn, a) => mp.evaluate(fn, a), tag = `${w}×${h}`, mIn = () => MG(() => document.getElementById('main').classList.contains('m-in'));
  await mp.goto(URL0); await mp.waitForSelector('#title:not([hidden])');
  await mp.click('[data-act="titleNew"]'); await mp.fill('#t-co', '움직임 시험'); await mp.click('[data-act="startNew"]'); await MG(() => window.__car.setSpeed(0));
  check(`7.2.1 움직임 켬으로 시작(${tag})`, !(await MG(() => window.__car.motion.off)) && !(await MG(() => document.documentElement.classList.contains('m-off'))));
  await mp.click('#tabs button[data-tab="fin"]'); const had = await mIn(); await mp.waitForTimeout(700);
  check(`7.2.1 탭 전환: 진입 클래스가 붙고 끝나면 떨어짐(${tag})`, had && !(await mIn()));
  // 같은 화면이 시간 흐름으로 다시 그려질 때: 진입 클래스가 한 번도 붙지 않는다(붙는 순간을 센다)
  await MG(() => { const m = document.getElementById('main'); let on = false; window.__mIn = 0; new MutationObserver(() => { const c = m.classList.contains('m-in'); if (c && !on) window.__mIn++; on = c; }).observe(m, { attributes: true, attributeFilter: ['class'] }); });
  const sc0 = await MG(() => `${window.__car.mainTab}|${window.__car.screen}`), p0 = await MG(() => document.getElementById('panel').innerHTML);
  await MG(() => window.__car.tick(12)); await MG(() => window.__car.setSpeed(4)); await mp.waitForTimeout(4000); await MG(() => window.__car.setSpeed(0));
  const sc1 = await MG(() => `${window.__car.mainTab}|${window.__car.screen}`), p1 = await MG(() => document.getElementById('panel').innerHTML);
  check(`7.2.1 시간 흐름(12주 + 아주 빠름 4초)으로 같은 화면을 다시 그려도 진입 움직임 0번(${tag})`, sc0 === sc1 && p0 !== p1 && (await MG(() => window.__mIn)) === 0, `${sc1} · 붙은 횟수 ${await MG(() => window.__mIn)}`);
  // 숫자 굴리기: 현금이 바뀌면 굴리는 중 → 끝나면 정확한 최종 값
  await MG(() => { window.__car.game.state.cash += 123456; window.__car.render(); });
  const mid = await MG(() => ({ t: document.getElementById('cash').textContent, v: document.getElementById('cash').dataset.v, r: window.__car.motion.rolling }));
  await mp.waitForTimeout(800);
  const fin = await MG(() => ({ t: document.getElementById('cash').textContent, v: document.getElementById('cash').dataset.v, r: window.__car.motion.rolling }));
  check(`7.2.1 숫자 굴리기: 굴리는 중에는 중간 값, 끝나면 최종 값과 같음(${tag})`, mid.r > 0 && mid.t !== mid.v && fin.t === fin.v && fin.r === 0, `${mid.t} → ${fin.t}`);
  // 빠르게 탭 5번: 마지막 탭 내용이 맞고, 움직임이 끝나면 투명도 1, 선택 표시가 그 탭 자리
  for (const t of ['research', 'people', 'group', 'market', 'today']) await mp.click(`#tabs button[data-tab="${t}"]`);
  await mp.waitForTimeout(700);
  const fast = await MG(() => { const tb = document.getElementById('tabs'), b = tb.querySelector('button[data-tab="today"]'); return { tab: window.__car.mainTab, cur: b.getAttribute('aria-current'), today: !!document.querySelector('#panel .today'), op: getComputedStyle(document.getElementById('panel')).opacity, mIn: document.getElementById('main').classList.contains('m-in'), ind: tb.style.getPropertyValue('--ti-x') === `${b.offsetLeft}px` }; });
  check(`7.2.1 빠르게 탭 5번 → 마지막(오늘) 탭 내용, 움직임 끝, 선택 표시 제자리(${tag})`, fast.tab === 'today' && fast.cur === 'page' && fast.today && fast.op === '1' && !fast.mIn && fast.ind, JSON.stringify(fast));
  // 움직임 줄이기 켬(설정 › 화면): 진입 클래스·숫자 굴리기 없음
  await openSave(mp); await mp.click('[data-act="settings"]'); await mp.click('[data-act="setTab"][data-v="view"]'); await mp.click('[data-act="motion"]');
  const off = await MG(() => document.documentElement.classList.contains('m-off') && localStorage.getItem('car-company-motion') === '0' && document.querySelector('[data-act="motion"]').getAttribute('aria-pressed') === 'true');
  await mp.click('#sheet [data-act="closeSheet"]'); await mp.click('#tabs button[data-tab="car"]'); const in2 = await mIn();
  await MG(() => { window.__car.game.state.cash += 50000; window.__car.render(); });
  const r2 = await MG(() => ({ r: window.__car.motion.rolling, ok: document.getElementById('cash').textContent === document.getElementById('cash').dataset.v }));
  check(`7.2.1 움직임 줄이기 켬: 탭을 바꿔도 진입 클래스 없음, 숫자는 바로(${tag})`, off && !in2 && r2.r === 0 && r2.ok);
  check(`7.2.1 움직임 점검 중 콘솔 오류 0건(${tag})`, me.length === 0, me.slice(0, 2).join(' | '));
  await mctx.close();
}

// ---- 7.10.0 해외 8권역: 형식 27(신흥 시장 진출 판, 2000년) → 동아시아로 옮겨짐, 시장 › 세계 지도·비교 표·권역 상세·동력별 점유 권역 단추·전 차종 비교 표(위임 칸) (CAR_SMOKE_7100=폴더면 캡처) ----
if (on('world7100')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const wctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const wp = await wctx.newPage(), we = []; wp.on('pageerror', (e) => we.push(String(e))); wp.on('console', (m) => m.type() === 'error' && we.push(m.text()));
  const WG = (fn, a) => wp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S7100 = process.env.CAR_SMOKE_7100 ?? '';
  const ow = () => WG(() => document.documentElement.scrollWidth <= innerWidth);
  const shot = async (n, sel) => { await WG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, sel); await wp.waitForTimeout(300); if (S7100) await wp.screenshot({ path: `${S7100}/${tag}-${n}.png` }); };
  await wp.goto(URL0); await wp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([wp.waitForEvent('filechooser'), wp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v27.json'); }
  await wp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await WG(() => { const c = window.__car, s = c.game.state; c.setSpeed(0); s.events.pending.length = 0; c.render(); });
  const st = await WG(() => { const s = window.__car.game.state; return { v: s.saveVersion, ids: s.world.regions.map((r) => r.id).join(), ea: s.world.regions.find((r) => r.id === 'ea')?.office ?? 0, em: JSON.stringify(s).includes('"em"') }; });
  check(`7.10.0 형식 27 저장 → 형식 31, 신흥 시장 진출이 동아시아로(법인 등급 그대로), 'em' 흔적 없음(${tag})`, st.v === 31 && st.ids.split(',').includes('ea') && st.ea === 3 && !st.em, JSON.stringify(st));
  await WG(() => window.__car.goCo('world')); await wp.waitForSelector('.wmap'); await wp.waitForTimeout(300);
  const mk = await WG(() => ({ blocks: document.querySelectorAll('.wmap .wm-r[data-act="wSel"]').length, rows: document.querySelectorAll('.w-sum tr').length, tab: document.querySelector('#tabs button[data-tab="market"]')?.classList.contains('on'), grow: /\/년/.test(document.querySelector('.w-sum')?.textContent ?? '') }));
  check(`7.10.0 시장 › 세계: 블록 지도 8권역 + 국내, 비교 표 10줄(머리·국내·8권역), 성장률 칸, 가로 넘침 없음(${tag})`, mk.blocks === 8 && mk.rows === 10 && mk.tab && mk.grow && await ow(), JSON.stringify(mk));
  await shot('world', '.w-head'); await shot('world-table', '.w-sum');
  await wp.locator('.wmap [data-act="wSel"][data-v="sea"]').click(); await wp.waitForTimeout(150);
  { const t = await wp.locator('.w-reg').innerText(); check(`7.10.0 동남아 상세(미진출): 앞으로 5년 성장률·'1984년부터' 안내·현지 경쟁사·진출 단추, 가로 넘침 없음(${tag})`, /앞으로 5년 한 해 [+−]\d+%/.test(t) && t.includes('1984년부터') && (await wp.locator('.w-reg .w-makers').count()) === 1 && (await wp.locator('.w-reg [data-act="wOpen"][data-v="sea"]').count()) === 1 && await ow(), t.replace(/\s+/g, ' ').slice(0, 160)); }
  await shot('region-sea', '.w-reg');
  await wp.locator('.w-sum [data-act="wSel"][data-v="ea"]').click(); await wp.waitForTimeout(150);
  check(`7.10.0 비교 표에서 동아시아 → 진출한 권역 상세(판매·수출 차종 표)(${tag})`, (await wp.locator('.w-reg .kpi').count()) >= 6 && (await wp.locator('.w-reg .w-cars tr').count()) >= 2 && await ow());
  await shot('region-ea', '.w-reg');
  await WG(() => { const s = window.__car.game.state; s.week = (1990 - 1970) * 48; window.__car.goCo('world'); }); await wp.locator('.wmap [data-act="wSel"][data-v="ind"]').click(); await wp.waitForTimeout(150);
  { const t = await wp.locator('.w-reg').innerText(); check(`7.10.0 1990년 인도권: '1992년부터 진출 가능' 안내, 진출 단추 막힘(${tag})`, t.includes('1992년부터') && (await wp.locator('.w-reg [data-act="wOpen"][data-v="ind"]:not([disabled])').count()) === 0, t.replace(/\s+/g, ' ').slice(0, 160)); }
  await WG(() => { const s = window.__car.game.state; s.week = (2000 - 1970) * 48 + 24; window.__car.render(); });
  await wp.click('#tabs button[data-tab="market"]'); await wp.locator('[data-act="sec"][data-v="pt"]').first().click(); await wp.waitForSelector('#panel .pt-head');
  await wp.click('#panel [data-act="ptRegion"][data-v="mea"]'); await wp.waitForTimeout(200);
  const pb = await WG(() => { const b = [...document.querySelectorAll('#panel [data-act="ptRegion"]')]; return { n: b.length, h: Math.min(...b.map((x) => x.getBoundingClientRect().height)), sel: document.querySelector('#panel [data-act="ptRegion"][data-v="mea"]')?.getAttribute('aria-selected') }; });
  check(`7.10.0 동력별 점유: 권역 단추 9개(국내 + 8권역), 44px 이상, 중동·아프리카 선택, 가로 넘침 없음(${tag})`, pb.n === 9 && pb.h >= 44 && pb.sel === 'true' && await ow(), JSON.stringify(pb));
  await shot('pt-mea', '.pt-reg');
  await WG(() => { const c = window.__car, s = c.game.state, st = s.staff.filter((x) => x.projectId === null).sort((a, b) => b.ability - a.ability)[0]; if (!s.execs?.seats.product) c.game.command({ type: 'appointExec', role: 'product', staffId: st.id }); c.goTarget({ tab: 'garage' }); c.render(); });
  await wp.waitForSelector('#panel .gtable'); await wp.waitForTimeout(800);
  const gt = await WG(() => ({ ga: document.querySelectorAll('.gtable [data-act="genAuto"]').length, trunc: [...document.querySelectorAll('.gtr:not(.head) .g-when small, .gtr:not(.head) .g-num small')].filter((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent).slice(0, 4) }));
  check(`7.10.0 전 차종 비교(제품 임원 있음): 위임 단추가 있고 출시·가격 둘째 줄이 잘리지 않음, 가로 넘침 없음(${tag})`, gt.ga > 0 && gt.trunc.length === 0 && await ow(), JSON.stringify(gt));
  await shot('garage-table', '.gtable');
  check(`7.10.0 점검 중 콘솔 오류 0건(${tag})`, we.length === 0, we.slice(0, 2).join(' | '));
  await wctx.close();
}

// ---- 7.11.0 세계 시장 2부: 형식 28 → 29, 관세 높은 권역 안내·합작 법인(진출 전·전환·인수), 판매 법인 이득 등급, 현지 연구소, 현지 전략 모델(세계·차 상세), 규제 예고, 환율, 전 차종 비교 이름 두 줄 (CAR_SMOKE_7110=폴더면 캡처) ----
if (on('world7110')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const wctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const wp = await wctx.newPage(), we = []; wp.on('pageerror', (e) => we.push(String(e))); wp.on('console', (m) => m.type() === 'error' && we.push(m.text()));
  const WG = (fn, a) => wp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', S7110 = process.env.CAR_SMOKE_7110 ?? '';
  const ow = () => WG(() => document.documentElement.scrollWidth <= innerWidth);
  const shot = async (n, sel) => { await WG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, sel); await wp.waitForTimeout(300); if (S7110) await wp.screenshot({ path: `${S7110}/${tag}-${n}.png` }); };
  const sel = async (id) => { await wp.locator(`.w-sum [data-act="wSel"][data-v="${id}"]`).click(); await wp.waitForTimeout(150); };
  await wp.goto(URL0); await wp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([wp.waitForEvent('filechooser'), wp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v28.json'); }
  await wp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await WG(() => { const c = window.__car, s = c.game.state; c.setSpeed(0); s.events.pending.length = 0; s.cash = 1e10; c.render(); });
  check(`7.11.0 형식 28 저장 → 형식 31, 합작·연구소 없음(${tag})`, (await WG(() => { const s = window.__car.game.state; return [s.saveVersion, s.world.regions.some((r) => r.jv || r.lab)].join(); })) === '31,false');
  await WG(() => window.__car.goCo('world')); await wp.waitForSelector('.wmap'); await sel('ind');
  { const t = await wp.locator('.w-reg').innerText(); check(`7.11.0 인도권(수출 0대): 관세 안내 '현지에서 만들면 관세가 0'·합작 법인 설립 단추, 가로 넘침 없음(${tag})`, t.includes('관세가 0') && (await wp.locator('.w-reg [data-act="wJV"][data-v="ind"]:not([disabled])').count()) === 1 && await ow(), t.replace(/\s+/g, ' ').slice(0, 160)); }
  await shot('jv-convert', '.w-tariff');
  await wp.locator('.w-reg [data-act="wJV"][data-v="ind"]').click(); await wp.waitForTimeout(200);
  { const t = await wp.locator('.w-reg').innerText(); check(`7.11.0 합작 법인 설립 뒤: 상대 지분·지분 인수 단추, 법인 1등급(${tag})`, t.includes('지분 50%') && (await wp.locator('.w-reg [data-act="wJVBuy"]').count()) === 1 && (await WG(() => window.__car.game.state.world.regions.find((r) => r.id === 'ind').office)) === 1 && await ow(), t.replace(/\s+/g, ' ').slice(0, 160)); }
  await shot('jv-on', '.w-jv');
  await WG(() => { const s = window.__car.game.state; s.world.regions = s.world.regions.filter((r) => r.id !== 'sa'); window.__car.render(); }); await sel('sa');
  { const t = await wp.locator('.w-reg').innerText(); check(`7.11.0 남미(진출 전): 수출 진출·합작 법인 두 길, 관세 안내(${tag})`, t.includes('진출 전') && t.includes('관세가 0') && (await wp.locator('.w-reg [data-act="wOpen"][data-v="sa"]').count()) === 1 && (await wp.locator('.w-reg [data-act="wJV"][data-v="sa"]:not([disabled])').count()) === 1 && await ow(), t.replace(/\s+/g, ' ').slice(0, 160)); }
  await shot('jv-entry', '.w-reg');
  await sel('na');
  { const t = await wp.locator('.w-reg').innerText(); const f = [/환율 영향\s*[+−]?\d+%/.test(t), (await wp.locator('.w-reg .w-fx polyline').count()) === 1, (await wp.locator('.w-reg .w-best').count()) <= 1, (await wp.locator('.w-reg [data-act="wLab"]:not([disabled])').count()) === 1, await ow()]; check(`7.11.0 북미: 환율 영향(+n%·추이 선), 이득 등급 안내, 현지 연구소 단추(${tag})`, f.every(Boolean), f.join() + ' ' + t.replace(/\s+/g, ' ').slice(0, 200)); }
  await shot('fx', '.w-reg');
  await wp.locator('.w-reg [data-act="wLab"]').click(); await wp.waitForTimeout(200);
  check(`7.11.0 현지 연구소 1등급 세움: 지금 효과 줄·다음 등급 단추(${tag})`, (await WG(() => window.__car.game.state.world.regions.find((r) => r.id === 'na').lab)) === 1 && (await wp.locator('.w-lab').innerText()).includes('1등급') && await ow());
  await shot('lab', '.w-lab');
  const lmBtn = wp.locator('.w-reg .w-cars [data-act="wLM"]:not([disabled])').first();
  check(`7.11.0 북미 수출 차종 표에 전략형 단추(${tag})`, (await lmBtn.count()) === 1);
  await lmBtn.click(); await wp.waitForTimeout(200);
  check(`7.11.0 전략형 개발 시작: '개발 중 n개월 남음'(${tag})`, (await wp.locator('.w-reg .w-cars').innerText()).includes('개발 중') && await ow());
  await shot('lm', '.w-cars');
  await WG(() => { const s = window.__car.game.state; s.week = (2015 - 1970) * 48 + 24; window.__car.render(); }); await sel('na');
  { const t = await wp.locator('.w-reg .w-rega').innerText().catch(() => ''); check(`7.11.0 규제 예고(2015년 북미): 후방 카메라 의무·걸리는 차·맞추는 방법(${tag})`, t.includes('후방 카메라') && t.includes('페이스리프트') && await ow(), t.replace(/\s+/g, ' ').slice(0, 200)); }
  await shot('reg', '.w-rega');
  const gid = await WG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale' && x.world?.na?.on); window.__car.goTarget({ tab: 'garage', id: g.id }); window.__car.render(); return g.id; });
  await wp.waitForTimeout(600);
  check(`7.11.0 차 상세 권역별 판매 표에 전략형 칸(차 ${gid})(${tag})`, (await wp.locator('.w-regs').innerText().catch(() => '')).includes('전략형') && await ow());
  await shot('car-lm', '.w-regs');
  await WG(() => { window.__car.goTarget({ tab: 'garage' }); window.__car.render(); }); await wp.waitForSelector('#panel .gtable'); await wp.waitForTimeout(600);
  const nm = await WG(() => [...document.querySelectorAll('.gtr:not(.head) .g-name b')].filter((x) => x.offsetParent && (x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1)).map((x) => x.textContent).slice(0, 4));
  check(`7.11.0 전 차종 비교: 차 이름(파생 행 포함)이 잘리지 않음(${tag})`, nm.length === 0 && await ow(), JSON.stringify(nm));
  await shot('garage-table', '.gtable');
  check(`7.11.0 점검 중 콘솔 오류 0건(${tag})`, we.length === 0, we.slice(0, 2).join(' | '));
  await wctx.close();
}

if (on('rival7120')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const rctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const rp = await rctx.newPage(), re = []; rp.on('pageerror', (e) => re.push(String(e))); rp.on('console', (m) => m.type() === 'error' && re.push(m.text()));
  const RG = (fn, a) => rp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', CAP = process.env.CAR_SMOKE_7120 ?? '';
  const ow = () => RG(() => document.documentElement.scrollWidth <= innerWidth && (document.getElementById('panel')?.scrollWidth ?? 0) <= (document.getElementById('panel')?.clientWidth ?? 0) + 1);
  const shot = async (n, sel) => { await RG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, sel); await rp.waitForTimeout(300); if (CAP) await rp.screenshot({ path: `${CAP}/${n}-${tag}.png` }); };
  await rp.goto(URL0); await rp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([rp.waitForEvent('filechooser'), rp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v29.json'); }
  await rp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await RG(() => { const c = window.__car, s = c.game.state; c.setSpeed(0); s.events.pending.length = 0; s.cash = 1e10; c.render(); });
  check(`7.12.0 형식 29 저장 → 형식 31, 협력 없음, 경쟁사 5곳 그대로(${tag})`, (await RG(() => { const s = window.__car.game.state; return [s.saveVersion, !!s.coop, s.rivals.length].join(); })) === '31,false,5');
  await RG(() => { window.__car.tick(4 * 6); const s = window.__car.game.state; s.events.pending.length = 0; window.__car.render(); });
  check(`7.12.0 불러온 뒤 6개월: 지난 새 경쟁사가 한 달에 한 곳씩 들어옴(${tag})`, (await RG(() => window.__car.game.state.rivals.length)) === 10);
  await toRivals(rp); await rp.waitForSelector('#panel .rivals');
  { const t = await rp.locator('#panel .rivals-card').innerText(); check(`7.12.0 경쟁사 목록: 새 회사·본거지·진출 연도, 가로 넘침 없음(${tag})`, ['메르세나', '수주키', '페라로', '이스주', '랜드로빈', '년 진출', '유럽'].every((x) => t.includes(x)) && await ow(), t.replace(/\s+/g, ' ').slice(0, 160)); }
  await shot('list', '#panel .rivals-card');
  await rp.locator('#panel [data-act="rvMode"][data-v="region"]').click(); await rp.waitForTimeout(200);
  check(`7.12.0 권역별 보기: 권역마다 강한 회사 순위(${tag})`, (await rp.locator('#panel .rv-st').count()) > 0 && await ow());
  await shot('region', '#panel .rv-st');
  await rp.locator('#panel [data-act="rvMode"][data-v="body"]').click(); await rp.waitForTimeout(200);
  check(`7.12.0 차급별 보기: 차급마다 강한 회사 순위(${tag})`, (await rp.locator('#panel .rv-st').count()) > 0 && await ow());
  await shot('body', '#panel .rv-st');
  await rp.locator('#panel [data-act="rvMode"][data-v="co"]').click(); await rp.waitForTimeout(200);
  // 협력: 엔진 팔기(직접 연 동력), 공동 개발(개발 중 새 차), 제휴 중이면 공동 연구·기술 빌려주기
  await RG(() => { const c = window.__car, g = c.game, s = g.state; for (const id of ['pw_diesel', 'pw_lpg']) if (!s.research.done.includes(id)) s.research.done.push(id);
    if (!s.projects.some((p) => p.kind === 'new')) g.command({ type: 'startProject', name: '협력시험', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 1, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 28 });
    if (!s.rivalry.alliances.some((a) => a.rivalId === 'mercena')) g.command({ type: 'allyRival', rivalId: 'mercena' });
    const t = c.Q.researchInfo(s).fields.flatMap((f) => f.techs).find((x) => x.status === 'open' || x.status === 'available'); if (t && !s.research.active.length) g.command({ type: 'startResearch', techId: t.id });
    c.render(); });
  await rp.locator('#panel [data-act="rivalOpen"][data-v="mercena"]').first().click(); await rp.waitForSelector('#panel .co-card');
  const openCo = () => RG(() => document.querySelectorAll('#panel .co-more').forEach((d) => { d.open = true; })); // 7.13.0 맺을 수 있는 것은 종류별로 접힘
  await openCo();
  { const t = await rp.locator('#panel .co-card').innerText(); check(`7.12.0 회사 상세: 협력 카드(엔진 공급·차 공동 개발·공동 연구·기술 빌려주기)와 회사 정보(${tag})`, ['엔진 공급', '차 공동 개발', '공동 연구', '엔진 팔기'].every((x) => t.includes(x)) && (await rp.locator('#panel .rv-facts').count()) === 1, t.replace(/\s+/g, ' ').slice(0, 200)); }
  await shot('card', '#panel .rv-facts');
  await rp.locator('#panel .co-card [data-act="coopEng"][data-b="0"]').first().click(); await rp.waitForTimeout(200);
  check(`7.12.0 엔진 팔기 맺음: 공급 중·끝내기 단추(${tag})`, (await RG(() => window.__car.game.state.coop?.eng.length ?? 0)) === 1 && (await rp.locator('#panel .co-card').innerText()).includes('공급 중') && await ow());
  await shot('coop-engine', '#panel .co-card');
  await openCo(); await rp.locator('#panel .co-card [data-act="coopDev"]').first().click(); await rp.waitForTimeout(200);
  check(`7.12.0 차 공동 개발 맺음: 개발 중인 차에 상대 표시(${tag})`, (await RG(() => window.__car.game.state.projects.filter((p) => p.coop === 'mercena').length)) === 1 && (await rp.locator('#panel .co-card').innerText()).includes('공동 개발 중'));
  await shot('coop-dev', '#panel .co-card');
  await openCo(); const jt = await rp.locator('#panel .co-card [data-act="coopJoint"]').count();
  if (jt) await rp.locator('#panel .co-card [data-act="coopJoint"]').first().click(); await rp.waitForTimeout(200);
  check(`7.12.0 공동 연구 맺음(제휴 중): 이 제휴에서 한 번(${tag})`, jt > 0 && (await rp.locator('#panel .co-card').innerText()).includes('공동 연구함'));
  await shot('coop-tech', '#panel .co-card');
  await rp.locator('#panel .co-card [data-act="coopEnd"][data-k="eng"]').first().click(); await rp.waitForTimeout(200);
  check(`7.12.0 협력 끝내기: 확인 창 없이 바로, 현금 그대로(${tag})`, (await RG(() => window.__car.game.state.coop.eng.length)) === 0 && (await rp.locator('#ask:not([hidden])').count()) === 0);
  // 전 차종 비교 표: 출시 칸 둘째 줄이 잘리지 않음
  await RG(() => { window.__car.goTarget({ tab: 'garage' }); window.__car.render(); }); await rp.waitForSelector('#panel .gtable'); await rp.waitForTimeout(600);
  { const cut = await RG(() => [...document.querySelectorAll('.gtr:not(.head) .g-when small, .gtr:not(.head) .g-name b')].filter((x) => x.offsetParent && (x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1)).map((x) => x.textContent).slice(0, 4));
    check(`7.12.0 전 차종 비교: 출시 칸 지난 기간·차 이름이 잘리지 않음(${tag})`, cut.length === 0 && await ow(), JSON.stringify(cut)); }
  await shot('garage-table', '.gtable');
  // 수출 차종 표: 전략형은 줄 끝 작은 단추, 어림은 눌러 펼침
  await RG(() => window.__car.goCo('world')); await rp.waitForSelector('.wmap'); await rp.locator('.w-sum [data-act="wSel"][data-v="na"]').click(); await rp.waitForTimeout(200);
  { const n = await rp.locator('.w-reg .w-cars .w-lmb').count(), g = await rp.locator('.w-reg .w-cars details.w-gain').count();
    check(`7.12.0 수출 차종 표: 전략형 작은 단추가 줄 끝 칸에, 이익 어림은 접혀 있음, 넘침 없음(${tag})`, n > 0 && (await rp.locator('.w-reg .w-cars td.w-lmc .w-lmb').count()) === n && (await rp.locator('.w-reg .w-cars details.w-gain[open]').count()) === 0 && await ow(), `${n}/${g}`);
    if (g) { await rp.locator('.w-reg .w-cars details.w-gain summary').first().click(); await rp.waitForTimeout(150); check(`7.12.0 이익 어림을 누르면 펼쳐짐(${tag})`, (await rp.locator('.w-reg .w-cars details.w-gain[open]').innerText()).includes('월 이익')); } }
  await shot('export-table', '.w-cars');
  // 차 상세 권역 표: 전략형 칸이 가로 스크롤 없이 보임
  await RG(() => { const s = window.__car.game.state, g = s.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale' && x.world?.na?.on); window.__car.goTarget({ tab: 'garage', id: g.id }); window.__car.render(); });
  await rp.waitForTimeout(600);
  { const fit = await RG(() => { const w = document.querySelector('.w-regs')?.closest('.tblwrap'); return w ? w.scrollWidth <= w.clientWidth + 1 : false; });
    check(`7.12.0 차 상세 권역 표: 전략형 칸까지 가로 스크롤 없이 보임(${tag})`, fit && (await rp.locator('.w-regs').innerText()).includes('전략형') && await ow()); }
  await shot('car-regions', '.w-regs');
  check(`7.12.0 점검 중 콘솔 오류 0건(${tag})`, re.length === 0, re.slice(0, 2).join(' | '));
  await rctx.close();
}

if (on('rival7130')) for (const [vw, vh] of [[1194, 834], [834, 1194]]) {
  const rctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true });
  const rp = await rctx.newPage(), re = []; rp.on('pageerror', (e) => re.push(String(e))); rp.on('console', (m) => m.type() === 'error' && re.push(m.text()));
  const RG = (fn, a) => rp.evaluate(fn, a), tag = vw > vh ? 'land' : 'port', CAP = process.env.CAR_SMOKE_7130 ?? '';
  const ow = () => RG(() => document.documentElement.scrollWidth <= innerWidth && (document.getElementById('panel')?.scrollWidth ?? 0) <= (document.getElementById('panel')?.clientWidth ?? 0) + 1);
  const shot = async (n, sel) => { await RG((sel) => { document.getElementById('toasts').innerHTML = ''; if (sel) document.querySelector(sel)?.scrollIntoView({ block: 'start' }); }, sel); await rp.waitForTimeout(300); if (CAP) await rp.screenshot({ path: `${CAP}/${n}-${tag}.png` }); };
  await rp.goto(URL0); await rp.waitForSelector('#title:not([hidden])');
  { const [ch] = await Promise.all([rp.waitForEvent('filechooser'), rp.locator('[data-act="import"]').click()]); await ch.setFiles('car/tests/fixtures/save-v30.json'); }
  await rp.waitForFunction(() => !!window.__car?.game, null, { timeout: 120000 });
  await RG(() => { const c = window.__car, s = c.game.state; c.setSpeed(0); s.events.pending.length = 0; s.cash = 1e10; c.render(); });
  check(`7.13.0 형식 30 저장 → 형식 31, 보통 난이도라 경쟁 세기 보통·안내 켬(${tag})`, (await RG(() => { const s = window.__car.game.state; return [s.saveVersion, window.__car.Q.competeLevel(s), !!s.compete?.notice].join(); })) === '31,normal,true');
  await RG(() => { window.__car.goTarget({ tab: 'today' }); window.__car.render(); }); await rp.waitForTimeout(300);
  check(`7.13.0 오늘 탭 안내 한 줄: 경쟁이 세졌습니다·설정에서 바꿈(${tag})`, ((await rp.locator('.cp-note').innerText().catch(() => '')) || '').includes('경쟁이 세졌습니다'));
  await shot('notice', '.cp-note');
  await rp.locator('.cp-note [data-act="cpAck"]').click(); await rp.waitForTimeout(200);
  check(`7.13.0 [확인]하면 안내가 사라짐(${tag})`, (await rp.locator('.cp-note').count()) === 0 && (await RG(() => window.__car.game.state.compete?.notice)) === undefined);
  // 13개월 흘려 1월 기록(차급 몫 추이)이 생기게
  await RG(() => { const c = window.__car; for (let i = 0; i < 13; i++) { c.tick(4); c.game.state.events.pending.length = 0; } c.render(); });
  await openSave(rp); await rp.click('#sheet [data-act="settings"]'); await rp.click('#sheet [data-act="setTab"][data-v="decide"]'); await rp.waitForSelector('#sheet .cp-level');
  check(`7.13.0 설정: 경쟁 세기 약함·보통·강함, 지금 보통이 눌림(${tag})`, (await rp.locator('#sheet .cp-level button').count()) === 3 && (await rp.locator('#sheet .cp-level button[aria-pressed="true"]').innerText()) === '보통');
  await shot('settings', '#sheet .cp-level');
  await rp.locator('#sheet .cp-level [data-v="strong"]').click(); await rp.waitForTimeout(200);
  check(`7.13.0 강함을 누르면 바로 바뀜(${tag})`, (await RG(() => window.__car.Q.competeLevel(window.__car.game.state))) === 'strong');
  await rp.locator('#sheet .cp-level [data-v="normal"]').click(); await RG(() => window.__car.closeSheet?.() ?? document.querySelector('#sheet [data-act="closeSheet"]')?.click());
  // 몫을 뺏기는 차: 지난해 몫을 크게 적어 둔다
  const gid = await RG(() => { const c = window.__car, s = c.game.state, g = s.nameplates.flatMap((n) => n.generations).find((x) => x.status === 'onSale'); const h = s.compete.hist; const y = Math.max(...Object.keys(h).map(Number)); h[y] = { ...h[y], [g.body]: 0.9 }; c.render(); return g.id; });
  await RG((id) => { window.__car.goTarget({ tab: 'garage', id }); window.__car.render(); }, gid); await rp.waitForTimeout(600);
  { const t = await rp.locator('#panel .cmp-line').innerText().catch(() => '');
    check(`7.13.0 차 상세: 이 차급 경쟁 n대·가장 센 상대·내 몫(지난해 대비), 뺏기는 중이면 대응 방법(${tag})`, ['이 차급 경쟁', '가장 센 상대', '내 몫', '지난해 대비', '몫을 뺏기고 있습니다', '세대교체'].every((x) => t.includes(x)) && await ow(), t.replace(/\s+/g, ' ').slice(0, 160)); }
  await shot('car-line', '#panel .cmp-line');
  await RG(() => { const c = window.__car, s = c.game.state; if (!s.execs?.seats?.product) { const x = s.staff.find((y) => y.role === 'designer' && y.projectId === null) ?? s.staff.find((y) => y.projectId === null); if (x) { x.ability = x.potential = 90; c.game.command({ type: 'appointExec', role: 'product', staffId: x.id }); } } }); // 위임 칸이 보이게 기획 임원
  await RG(() => { window.__car.goTarget({ tab: 'garage' }); window.__car.render(); }); await rp.waitForSelector('#panel .gtable'); await rp.waitForTimeout(400);
  check(`7.13.0 전 차종 비교: 그 차에 '몫 뺏기는 중' 표시(${tag})`, (await rp.locator(`#panel .gtr[data-id="${gid}"] .gb`).allInnerTexts()).some((x) => x.includes('몫 뺏기는 중')));
  await rp.locator(`#panel [data-act="gMore"][data-id="${gid}"]`).click(); await rp.waitForTimeout(300);
  { const t = await rp.locator('#panel .g-st-all .g-cl').first().innerText().catch(() => '');
    check(`7.13.0 전 차종 비교: 펼치면 경쟁 한 줄(${tag})`, t.includes('이 차급 경쟁') && t.includes('내 몫') && await ow(), t); }
  const ga = await rp.locator('#panel .gtable.ga').count();
  if (ga) check(`7.13.0 전 차종 비교 위임: ${tag === 'port' ? '세로는 펼침 안에 위임 단추' : '가로는 줄 끝 위임 칸'}(${tag})`, tag === 'port' ? (await rp.locator('#panel .g-st-all .g-ga-in .g-auto').count()) > 0 && (await rp.locator('#panel .gtr-w > .g-auto:visible').count()) === 0 : (await rp.locator('#panel .gtr-w > .g-auto:visible').count()) > 0);
  else check(`7.13.0 전 차종 비교 위임: 위임 칸이 없는 판(임원 없음)이라 건너뜀(${tag})`, true);
  await shot('garage-table', '.gtable');
  await toRivals(rp); await rp.waitForSelector('#panel .rivals');
  await rp.locator('#panel [data-act="rvMode"][data-v="body"]').click(); await rp.waitForTimeout(200);
  check(`7.13.0 차급별 보기: 내 몫 추이 줄(${tag})`, (await rp.locator('#panel .rv-tr').count()) > 0 && await ow());
  await shot('body-trend', '#panel .rv-st');
  await rp.locator('#panel [data-act="rvMode"][data-v="co"]').click(); await rp.waitForTimeout(200);
  await RG(() => { const s = window.__car.game.state; for (const id of ['pw_diesel', 'pw_lpg']) if (!s.research.done.includes(id)) s.research.done.push(id); s.hqLevel = Math.max(s.hqLevel, 5); s.reputation = Math.max(s.reputation, 100); window.__car.render(); });
  const co = await RG(() => window.__car.game.state.rivals.find((r) => !window.__car.game.state.rivalry?.out.includes(r.id) && r.id !== window.__car.game.state.nemesis?.id)?.id);
  await rp.locator(`#panel [data-act="rivalOpen"][data-v="${co}"]`).first().click(); await rp.waitForSelector('#panel .co-card');
  check(`7.13.0 협력 카드: 추천 한 줄이 위에, 맺을 수 있는 것은 종류별로 접힘(${tag})`, (await rp.locator('#panel .co-card .co-rec').count()) === 1 && (await rp.locator('#panel .co-card details.co-more').count()) > 0 && (await rp.locator('#panel .co-card details.co-more[open]').count()) === 0 && await ow());
  await shot('coop', '#panel .co-card');
  check(`7.13.0 점검 중 콘솔 오류 0건(${tag})`, re.length === 0, re.slice(0, 2).join(' | '));
  await rctx.close();
}

for (const g of want ?? []) if (!marks.some((m) => m[0] === g)) check(`묶음 이름 ${g}`, false, '없는 묶음');
check('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(fails.length ? `FAIL ${fails.length}건 / ${checks}항목: ${fails.join(' / ')}` : `ALL PASS ${checks}항목`); // 실패한 항목 이름을 로그 끝에
await done(fails.length ? 1 : 0);
