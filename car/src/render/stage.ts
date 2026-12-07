import * as THREE from 'three';
import type { CarLook } from './look';
import { chassisOf } from './variant';
import { applyFinish, buildCar, createCarMaterials, disposeCar, type CarMaterials } from './carBuilder';

// 회전 무대: 조명·원판·눈금·그림자·환경 반사는 데모(car-studio.html initThree)와 같다.
// 데모(r128, 구식 조명)의 세기를 지금 three의 물리 단위로 맞추려고 π를 곱한다.
const LEGACY = Math.PI;

/** 10년 단위 무대 분위기(미묘하게): 조명 색온도(주·반구광), 원판 색. 70년대 따뜻한 노란빛 → 2020년대 차가운 흰빛 */
const ERA_LOOK: [number, { key: number; sky: number; ground: number; disc: number }][] = [
  [1970, { key: 0xfff0d8, sky: 0xfff3e2, ground: 0x3a414c, disc: 0x1d232d }],
  [1980, { key: 0xfff3e4, sky: 0xfdf2ea, ground: 0x3a414c, disc: 0x1d232d }],
  [1990, { key: 0xfff7ee, sky: 0xfffaf2, ground: 0x3a414c, disc: 0x1d232d }],
  [2000, { key: 0xffffff, sky: 0xffffff, ground: 0x3a414c, disc: 0x1d232d }],
  [2010, { key: 0xf8fbff, sky: 0xf6f9ff, ground: 0x3a414c, disc: 0x1d232d }],
  [2020, { key: 0xf2f6ff, sky: 0xf2f6ff, ground: 0x3a414c, disc: 0x1d232d }],
  [2030, { key: 0xeef4ff, sky: 0xeef5ff, ground: 0x3a414c, disc: 0x1d232d }],
];
/** 출시 연출 조명 단계: off 평소, dark 어두운 무대에 뒤 윤곽광만(실루엣), lit 스포트라이트 */
export type RevealLight = 'off' | 'dark' | 'lit';
const SHOWCASE = { main: .8, rim: 1.35, spot: .75, env: 1.1 }; // 5.9.0 전시대 조명
/** 7.4.0 무대 대신 그릴 다른 장면(거리 풍경). 같은 렌더러·캔버스를 쓴다(WebGL 컨텍스트를 더 만들지 않는다) */
export interface ExtScene {
  scene: THREE.Scene; cam: THREE.PerspectiveCamera; pixelRatio: number;
  attach(R: THREE.WebGLRenderer): void; tick(dt: number): void; resize(w: number, h: number): void;
  drag(dx: number): void; tap(nx: number, ny: number): void; // nx·ny: 캔버스 안 위치(−1~1, 위가 +1)
  spent?(ms: number): void; // 한 프레임의 갱신 + 그리기 명령 시간(자바스크립트 쪽, 점검용)
}

export class Stage {
  private R: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(28, 2, .1, 100);
  private table = new THREE.Group();
  private carG = new THREE.Group();
  private blob: THREE.Mesh;
  private contact: THREE.Mesh;
  private M: CarMaterials;
  private target = new THREE.Color();
  private pop = 1;
  private auto = true;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private raf = 0; // 0이면 그리기 멈춤
  private loop: (now: number) => void;
  private ro: ResizeObserver;
  private owned: { dispose(): void }[] = [];
  private canvas: HTMLCanvasElement;
  private host: HTMLElement;
  private hemi: THREE.HemisphereLight;
  private key: THREE.DirectionalLight;
  private rim: THREE.DirectionalLight;
  private spot: THREE.SpotLight;
  private disc: THREE.MeshStandardMaterial;
  private ringMat!: THREE.MeshBasicMaterial; private glow!: THREE.Mesh; private show = false; // 5.9.0 전시대 조명
  private eraT = { key: new THREE.Color(0xffffff), sky: new THREE.Color(0xffffff), ground: new THREE.Color(0x3a414c), disc: new THREE.Color(0x1d232d) };
  // 조명 배율(지금 값 → 목표 값으로 부드럽게): 주·반구광, 윤곽광, 스포트, 환경 반사
  private lk = { main: 1, rim: 1, spot: 0, env: 1 };
  private lkT = { main: 1, rim: 1, spot: 0, env: 1 };
  private lkRate = 3;
  private spin = 1; // 자동 회전 빠르기 배율(출시 연출은 천천히)

  static supported(): boolean {
    try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
  }

  constructor(canvas: HTMLCanvasElement, host: HTMLElement) {
    this.canvas = canvas; this.host = host;
    const R = this.R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
    const { scene, table, owned } = this;
    const keep = <T extends { dispose(): void }>(x: T) => (owned.push(x), x);

    // 반사용 가상 스튜디오(조명 판 3장 + 바닥)
    // 5.0.0 어두운 스튜디오: 짙은 방에 밝은 조명 판(위 큰 판 + 옆 가늘고 긴 판 + 뒤 판). 도장·유리에 또렷한 반사 띠가 생겨 곡면이 읽힌다
    const es = new THREE.Scene(); es.background = new THREE.Color(0x56606e);
    const board = (w: number, h: number, x: number, y: number, z: number, c: number) => {
      const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
    };
    board(10, 3.2, 0, 9, 0, 0xffffff); board(16, .5, -7, 1.1, 7, 0xffffff); board(16, .5, 7, 1.3, -7, 0xeef3ff); board(16, .35, 0, 1.6, 9, 0xf4f6ff);
    // 5.1.0 옆면에 길게 걸리는 밝은 띠(5.5.1: 앞 줄의 주석이 이 줄을 삼켜 빠져 있던 것을 되살렸다. 바닥 판이 어두워 옆판 아래가 어둡게 비친다)
    board(14, 1.4, -8, 2.6, 6, 0xf2f6ff); board(14, 1.4, 8, 2.6, -6, 0xffffff); board(8, 2.4, -9, 4, -6, 0xc9d8ff); board(6, 2, 9, 3, 6, 0x9aa6b8); board(40, 40, 0, -4, 0, 0x30363f);
    const pm = keep(new THREE.PMREMGenerator(R));
    scene.environment = keep(pm.fromScene(es, .03).texture);
    const hemi = this.hemi = new THREE.HemisphereLight(0xffffff, 0xb9c2cc, .55 * LEGACY); scene.add(hemi);
    const key = this.key = new THREE.DirectionalLight(0xffffff, 1.05 * LEGACY);
    key.position.set(4, 9, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 25 });
    key.shadow.bias = -.0004; key.shadow.radius = 3; scene.add(key);
    // 림 라이트: 뒤 위에서 차 윤곽(지붕선·어깨)을 밝혀 바닥과 떨어져 보이게(그림자 없음, 비용 거의 없음)
    const rim = this.rim = new THREE.DirectionalLight(0xdfe9ff, .9 * LEGACY); rim.position.set(-6, 5, -7); scene.add(rim);
    // 출시 연출용 스포트라이트: 그림자 없음(그림자 맵을 더 만들지 않는다), 평소에는 꺼 둔다
    const spot = this.spot = new THREE.SpotLight(0xfff4e0, 0, 22, .42, .55, 0); spot.position.set(1.5, 9, 3.5); spot.target.position.set(0, .4, 0); scene.add(spot, spot.target);

    // 회전 무대
    scene.add(table);
    const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(3.05, 3.05, .08, 96)), this.disc = keep(new THREE.MeshStandardMaterial({ color: 0x1d232d, roughness: .32, metalness: .1 })));
    disc.position.y = -.04; disc.receiveShadow = true; table.add(disc);
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(2.86, 2.89, 128)), this.ringMat = keep(new THREE.MeshBasicMaterial({ color: 0x3a4352 })));
    // 5.9.0 전시대: 특별한 차를 올리면 원판 둘레에 빛나는 노란 띠(평소에는 숨김)
    const glow = this.glow = new THREE.Mesh(keep(new THREE.RingGeometry(2.92, 3.04, 128)), keep(new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: .85 })));
    glow.rotation.x = -Math.PI / 2; glow.position.y = .003; glow.visible = false; table.add(glow);
    ring.rotation.x = -Math.PI / 2; ring.position.y = .002; table.add(ring);
    const tickMat = [keep(new THREE.MeshBasicMaterial({ color: 0x4a5362 })), keep(new THREE.MeshBasicMaterial({ color: 0xffc94a }))];
    const tickGeo = [keep(new THREE.PlaneGeometry(.05, .012)), keep(new THREE.PlaneGeometry(.12, .012))];
    for (let i = 0; i < 48; i++) {
      const t = new THREE.Mesh(tickGeo[i % 4 ? 0 : 1], tickMat[i % 12 ? 0 : 1]), a = i / 48 * Math.PI * 2;
      t.rotation.x = -Math.PI / 2; t.rotation.z = -a; t.position.set(Math.cos(a) * 2.74, .002, Math.sin(a) * 2.74); table.add(t);
    }
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(40, 40)), keep(new THREE.ShadowMaterial({ opacity: .35 })));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.08; floor.receiveShadow = true; scene.add(floor);
    // 바닥에 붙는 부드러운 그림자
    const c2 = document.createElement('canvas'); c2.width = c2.height = 128;
    const g = c2.getContext('2d')!, gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(10,14,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.blob = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(c2)), transparent: true, depthWrite: false })));
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = .004; table.add(this.blob);
    // 접촉 그림자: 차 바로 밑의 좁고 진한 그림자(바퀴·차체가 바닥에 닿아 보이게)
    const c3 = document.createElement('canvas'); c3.width = c3.height = 128;
    const g3 = c3.getContext('2d')!, gr3 = g3.createRadialGradient(64, 64, 20, 64, 64, 64);
    gr3.addColorStop(0, 'rgba(0,0,0,.85)'); gr3.addColorStop(.6, 'rgba(0,0,0,.45)'); gr3.addColorStop(1, 'rgba(6,8,12,0)'); g3.fillStyle = gr3; g3.fillRect(0, 0, 128, 128);
    this.contact = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(c3)), transparent: true, depthWrite: false })));
    this.contact.rotation.x = -Math.PI / 2; this.contact.position.y = .005; this.blob.parent!.add(this.contact);
    table.add(this.carG);
    // 7.0.0 공개 행사 덮개: 차를 덮는 반구 천(평소에는 숨김). 벗기면 위로 떠오르며 사라진다
    this.coverMat = keep(new THREE.MeshStandardMaterial({ color: 0x6e1f2a, roughness: .9, metalness: 0, transparent: true, side: THREE.DoubleSide }));
    const cg = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), cp = cg.attributes.position; // 덮개: 상자 같은 차를 덮도록 각진 반구(초타원체, 지수 4)
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), d = (x ** 4 + y ** 4 + z ** 4) ** .25; cp.setXYZ(i, x / d, y / d, z / d); }
    cg.computeVertexNormals();
    this.cover = new THREE.Mesh(keep(cg), this.coverMat);
    this.cover.castShadow = true; this.cover.visible = false; table.add(this.cover);
    this.M = createCarMaterials('#ffffff');

    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size();

    // 끌어서 돌리기
    let drag = false, lx = 0, idle = 0;
    table.rotation.y = -.65;
    let d0 = [0, 0];
    canvas.onpointerdown = e => { drag = true; lx = e.clientX; d0 = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => { if (drag) { if (this.ext) this.ext.drag(e.clientX - lx); else table.rotation.y += (e.clientX - lx) * .008; lx = e.clientX; idle = 2.5; } };
    canvas.onpointerup = e => { drag = false; const b = canvas.getBoundingClientRect(); if (this.ext && Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) < 8 && b.width) this.ext.tap((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); };
    canvas.onpointercancel = () => { drag = false; };
    let last = performance.now();
    const loop = this.loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(.05, Math.max(0, now - last) / 1000); last = now; // 멈췄다 다시 그릴 때 한 번에 튀지 않게 0.05초로 자른다
      if (this.ext) { const t0 = performance.now(); this.ext.tick(dt); R.render(this.ext.scene, this.ext.cam); this.ext.spent?.(performance.now() - t0); return; }
      if (idle > 0) idle -= dt;
      else if (!drag && this.aimYaw != null) { // 고르는 부품이 보이는 각도로 부드럽게 돈다(가까운 쪽으로)
        const df = Math.atan2(Math.sin(this.aimYaw - table.rotation.y), Math.cos(this.aimYaw - table.rotation.y));
        table.rotation.y += this.still ? df : df * Math.min(1, dt * 4);
      } else if (!drag && this.auto && !this.still) table.rotation.y += dt * .22 * this.spin;
      this.tickLights(dt);
      if (this.cover.visible && !this.coverOn) this.liftCover(this.still ? 1 : this.coverK + dt / .9);
      this.pop += (1 - this.pop) * Math.min(1, dt * 9);
      const k = .9 + .1 * this.pop; this.carG.scale.set(k, k, k);
      this.M.paint.color.lerp(this.target, Math.min(1, dt * 7));
      R.render(this.scene, this.cam);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** 조명·원판 색을 목표로 조금씩(시대가 바뀔 때·출시 연출) */
  private tickLights(dt: number) {
    const a = Math.min(1, dt * 1.2), b = Math.min(1, dt * this.lkRate), E = this.eraT, k = this.lk, T = this.lkT;
    this.key.color.lerp(E.key, a); this.hemi.color.lerp(E.sky, a); this.hemi.groundColor.lerp(E.ground, a); this.disc.color.lerp(this.bdDisc ?? E.disc, a);
    for (const n of ['main', 'rim', 'spot', 'env'] as const) k[n] += (T[n] - k[n]) * b;
    this.hemi.intensity = .35 * LEGACY * k.main; this.key.intensity = 1.1 * LEGACY * k.main;
    this.rim.intensity = .9 * LEGACY * k.rim; this.spot.intensity = 2.8 * LEGACY * k.spot; this.spot.visible = k.spot > .01;
    this.scene.environmentIntensity = k.env;
  }

  /** 연도에 맞춘 무대 분위기(10년 단위, 2.5초쯤에 걸쳐 바뀐다). 처음 부르면 바로 맞춘다 */
  setEra(year: number): void {
    const d = Math.max(1970, Math.min(2030, Math.floor(year / 10) * 10)), L = ERA_LOOK.find(([y]) => y === d)![1], E = this.eraT, first = !this.eraSet;
    E.key.set(L.key); E.sky.set(L.sky); E.ground.set(L.ground); E.disc.set(L.disc); this.eraSet = true;
    if (first) { this.key.color.copy(E.key); this.hemi.color.copy(E.sky); this.hemi.groundColor.copy(E.ground); this.disc.color.copy(E.disc); }
  }
  private eraSet = false;

  /** 출시 연출 조명. dark→lit은 빠르게(스포트라이트가 탁 켜짐), off로는 천천히 돌아온다 */
  setRevealLight(m: RevealLight): void {
    Object.assign(this.lkT, m === 'dark' ? { main: 0, rim: .55, spot: 0, env: .03 } : m === 'lit' ? { main: .2, rim: 1, spot: 1, env: .55 } : this.show ? SHOWCASE : { main: 1, rim: 1, spot: 0, env: 1 });
    this.lkRate = m === 'lit' ? 14 : m === 'dark' ? 10 : 4;
    this.spin = m === 'off' ? 1 : .7;
    if (m === 'dark') Object.assign(this.lk, this.lkT); // 장면이 검은 화면에서 서서히 나타나므로 바로 어둡게
  }

  /** 캔버스를 잠시 다른 칸(출시 연출)으로 옮겨 그린다. 돌려놓는 함수를 돌려준다(새 렌더러를 만들지 않는다) */
  borrow(host: HTMLElement): () => void {
    const home = this.canvas.parentElement, old = this.host;
    host.append(this.canvas); this.host = host; this.ro.disconnect(); this.ro.observe(host); this.size();
    return () => { if (home) home.prepend(this.canvas); this.host = old; this.ro.disconnect(); this.ro.observe(old); this.size(); };
  }

  private size() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    if (this.ext) { this.R.setSize(w, h, false); this.ext.resize(w, h); return; }
    const cam = this.cam;
    this.R.setSize(w, h, false); cam.aspect = w / h;
    // 0.9.0 무대가 좁고 길어져(화면의 약 40%) 원판 전체 대신 차 길이(약 5m)에 맞춰 당긴다: 차가 폭의 약 85%를 채워 작아 보이지 않게(원판 가장자리는 잘려도 된다)
    const d = Math.max(7.8, 10.8 / cam.aspect) * this.zoomK; // 차 길이(약 5m)가 무대 폭의 약 75~90%(5.0.0 차 탭 큰 무대는 zoomK로 물러나 글자·단추 자리를 남긴다)
    // 세로로 긴 무대: 위쪽 이름 글자를 피해 차를 화면 가운데보다 조금 아래(높이의 약 55%)에 둔다. 카메라 높이는 그대로 두고 보는 점만 올린다(위에서 내려다보지 않게)
    const below = Math.min(.08, Math.max(0, 1 - cam.aspect) * .25), ty = .5 + 2 * below * Math.tan(cam.fov * Math.PI / 360) * d;
    if (this.top) { cam.position.set(0, d * 1.3, d * .62); cam.lookAt(0, .2, 0); } // 6.0.0 사진 모드 '위'
    else { cam.position.set(0, d * .22 + .5, d); cam.lookAt(0, ty, 0); }
    cam.updateProjectionMatrix();
  }

  // ---------- 6.0.0 사진 모드 ----------
  private top = false;
  private bdDisc: THREE.Color | null = null;
  /** 위에서 내려다보기 켜기·끄기 */
  setTop(on: boolean): void { if (on !== this.top) { this.top = on; this.size(); } }
  /** 배경에 맞춘 원판 색: 전시장(null, 시대 색)·흰 배경(밝은 원판)·어두운 무대(검은 원판) */
  setBackdrop(b: 'hall' | 'white' | 'dark'): void {
    this.bdDisc = b === 'white' ? new THREE.Color(0xe6eaf0) : b === 'dark' ? new THREE.Color(0x07090c) : null;
    this.disc.color.copy(this.bdDisc ?? this.eraT.disc);
    this.ringMat.color.set(b === 'white' ? 0xc9d0d9 : this.show ? 0xffc94a : 0x3a4352);
  }

  private zoomK = 1;
  /** 5.0.0 카메라 거리 배율(1 = 기본). 차 탭의 큰 무대는 위 글자·오른쪽 수치·아래 단추를 피해 차를 조금 작게 */
  setZoom(k: number): void { if (k !== this.zoomK) { this.zoomK = k; this.size(); } }

  /** 그리기 켜기/끄기: 무대가 안 보일 때(회사·기록 탭, 숨은 문서) 끈다 */
  setActive(on: boolean): void {
    if (on === this.active) return;
    if (on) this.raf = requestAnimationFrame(this.loop); else { cancelAnimationFrame(this.raf); this.raf = 0; }
  }
  get active(): boolean { return this.raf !== 0; }

  /** 차를 치우고 빈 원판만 남긴다 */
  clear(): void {
    while (this.carG.children.length) { const c = this.carG.children.pop()!; disposeCar(c); }
    this.blob.visible = this.contact.visible = false;
  }
  get empty(): boolean { return !this.carG.children.length; }

  // ---------- 7.0.0 공개 행사 덮개 ----------
  private cover: THREE.Mesh; private coverMat: THREE.MeshStandardMaterial; private coverOn = false; private coverK = 1; private coverFit = { L: 4.4, W: 1.75, H: 1.45 };
  /** 덮개 씌우기(on) · 벗기기(off, instant면 바로 사라짐) */
  setCover(on: boolean, instant = false): void {
    this.coverOn = on;
    if (on) { const f = this.coverFit; this.cover.scale.set(f.L * .62, f.H * 1.12, f.W * .68); this.cover.position.y = 0; this.coverMat.opacity = 1; this.coverK = 0; this.cover.visible = true; }
    else if (instant) this.liftCover(1);
  }
  get covered(): boolean { return this.cover.visible; }
  private liftCover(k: number): void {
    this.coverK = Math.min(1, k); const e = this.coverK * this.coverK, f = this.coverFit;
    this.cover.position.y = e * 2.6; this.coverMat.opacity = 1 - this.coverK; this.cover.scale.set(f.L * .62 * (1 + e * .15), f.H * 1.12 * (1 - e * .3), f.W * .68 * (1 + e * .15));
    if (this.coverK >= 1) this.cover.visible = false;
  }

  setCar(look: CarLook): void {
    const first = !this.carG.children.length;
    this.clear(); this.blob.visible = true;
    applyFinish(this.M, look); this.showcase(!!look.show);
    this.carG.add(buildCar(look, this.M));
    const b = chassisOf(look);
    this.coverFit = { L: b.L, W: b.W, H: b.roof + .08 };
    this.blob.scale.set(b.L * 1.25, b.W * 1.7, 1); this.contact.scale.set(b.L * 1.02, b.W * 1.08, 1); this.contact.visible = true;
    this.pop = this.still ? 1 : 0;
    this.setColor(look.color);
    if (first) this.M.paint.color.copy(this.target);
  }

  /** 5.9.0 전시대 조명: 주광을 조금 낮추고 스포트라이트·윤곽광을 켜고 원판 둘레를 노랗게(출시 연출 중이 아니면 바로) */
  private showcase(on: boolean): void {
    if (on === this.show) return;
    this.show = on; this.glow.visible = on; this.ringMat.color.set(on ? 0xffc94a : 0x3a4352);
    if (this.lkT.spot !== 1 && this.lkT.main !== 0) Object.assign(this.lkT, on ? SHOWCASE : { main: 1, rim: 1, spot: 0, env: 1 });
  }
  setColor(hex: string): void {
    this.target.set(hex);
    if (this.still) this.M.paint.color.copy(this.target);
  }

  setAutoRotate(on: boolean): void { this.auto = on; }
  private aimYaw: number | null = null;
  /** 무대가 이 각도(setYaw와 같은 기준)를 향해 부드럽게 돌아가 멈춘다. null이면 평소처럼 자동 회전 */
  aim(yaw: number | null): void { this.aimYaw = yaw; }
  /** 무대의 회전(기본 앞 3/4 = −0.65, 0=옆, −π/2=정면, π/2=뒷면)을 정한다. 이후 끌기·자동 회전은 여기서 이어진다 */
  setYaw(rad: number): void { this.table.rotation.y = rad; }

  /** 작은 PNG(data URL): 후보 썸네일·차종 계보 사진. 본 무대의 차·회전·크기를 잠시 바꿨다가 같은 틱 안에 되돌린다.
      yaw: 무대 회전(기본 앞 3/4, 0=옆, −π/2=정면, π/2=뒷면). fit: 보이는 폭(m)을 고정해 여러 차의 실제 크기를 비교할 때 */
  renderThumb(look: CarLook, w: number, h: number, yaw = -.65, fit?: number, top = false): string {
    const { R, table, carG, blob } = this, M = createCarMaterials(look.color); applyFinish(M, look); const car = buildCar(look, M), c = chassisOf(look);
    const { contact } = this, old = { pr: R.getPixelRatio(), size: R.getSize(new THREE.Vector2()), yaw: table.rotation.y, vis: blob.visible, sc: blob.scale.clone(), cv: contact.visible, cs: contact.scale.clone() };
    const show0 = this.show; this.showcase(!!look.show); // 5.9.0 사진도 그 차의 전시대로
    carG.visible = false; table.add(car); table.rotation.y = yaw;
    blob.visible = true; blob.scale.set(c.L * 1.25, c.W * 1.7, 1); contact.visible = true; contact.scale.set(c.L * 1.02, c.W * 1.08, 1);
    // 보이는 폭(길이·폭을 각도로 섞음)에 맞춰 거리를 정한다: 정면 사진도 차가 작아지지 않게
    const ext = fit ?? Math.max(2.6, Math.abs(Math.cos(yaw)) * c.L + Math.abs(Math.sin(yaw)) * c.W);
    const cam = new THREE.PerspectiveCamera(28, w / h, .1, 100), d = Math.max(ext * 1.4, ext * 2 * h / w) + Math.abs(Math.sin(yaw)) * (c.L - c.W) / 2; // 정면·뒷면이면 가까운 끝까지의 거리를 더한다
    const ly = .62 - .2 * Math.abs(Math.sin(yaw)); cam.position.set(0, d * .22 + ly - .12, d); cam.lookAt(0, ly, 0); // 정면·뒷면은 범퍼까지 보이게 조금 낮춰 본다
    if (top) { cam.position.set(0, d * 1.3, d * .62); cam.lookAt(0, .2, 0); } // 6.0.0 사진 모드 '위'
    let url = '';
    try {
      R.setPixelRatio(1); R.setSize(w, h, false);
      R.render(this.scene, cam);
      url = this.canvas.toDataURL('image/png');
    } finally {
      table.remove(car); disposeCar(car); for (const m of Object.values(M)) m.dispose();
      this.showcase(show0); carG.visible = true; table.rotation.y = old.yaw; blob.visible = old.vis; blob.scale.copy(old.sc); contact.visible = old.cv; contact.scale.copy(old.cs);
      R.setPixelRatio(old.pr); R.setSize(old.size.x, old.size.y, false);
      R.render(this.scene, this.cam); // 화면에 보이기 전에 본 장면으로 다시 그린다
    }
    return url;
  }

  // ---------- 7.4.0 거리 풍경 ----------
  private ext: ExtScene | null = null;
  /** 무대 대신 다른 장면을 그린다(null이면 무대로). 화질 단계의 화소 비율, 그림자 맵은 그 장면이 정한 때만 다시 그린다 */
  setExt(x: ExtScene | null): void {
    if (x === this.ext) return;
    this.ext = x;
    this.R.setPixelRatio(x ? x.pixelRatio : Math.min(devicePixelRatio || 1, 2));
    this.R.shadowMap.autoUpdate = !x; this.R.shadowMap.needsUpdate = true;
    x?.attach(this.R);
    this.size();
  }
  /** 화질을 바꾼 뒤 화소 비율을 다시 맞춘다 */
  refit(): void { if (this.ext) { this.R.setPixelRatio(this.ext.pixelRatio); this.size(); } }
  get renderer(): THREE.WebGLRenderer { return this.R; }

  snapshot(): string {
    if (this.ext) { this.R.render(this.ext.scene, this.ext.cam); return this.canvas.toDataURL('image/png'); }
    this.R.render(this.scene, this.cam); // 버퍼가 지워지기 전에 같은 틱에서 읽는다
    return this.canvas.toDataURL('image/png');
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const c = this.canvas;
    c.onpointerdown = c.onpointermove = c.onpointerup = c.onpointercancel = null;
    disposeCar(this.carG);
    for (const m of Object.values(this.M)) m.dispose();
    for (const x of this.owned) x.dispose();
    this.R.dispose();
  }
}
