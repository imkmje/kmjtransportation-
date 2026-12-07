// 7.4.0 거리 풍경: 로우폴리 거리 한 구간(왕복 차로, 양옆 인도·가로수·가로등, 뒤쪽 건물)과 그 위를 다니는 차.
// Stage의 렌더러·캔버스를 빌려 그린다(Stage.setExt). sim을 모르고, 화면 쪽에서 받은 구성(StreetSpec)만 그린다.
// 차 모양은 차 모델 생성 코드(buildCar)를 그대로 쓰고, 모양 하나를 재질별로 합친 뒤 인스턴싱한다(차 60대도 그리기 호출은 '모양 수 × 재질 수').
// 정적인 배경은 꼭짓점 색을 쓴 한 메시로 합친다. 애니메이션(차 흐름·빈자리 채우기)의 난수는 여기서만 쓴다(sim 구성은 시드 기반).
import * as THREE from 'three';
import type { ExtScene } from './stage';
import type { CarLook } from './look';
import { applyFinish, buildCar, createCarMaterials, type CarMaterials } from './carBuilder';
import { chassisOf } from './variant';

export type Quality = 'low' | 'mid' | 'high';
export interface StreetCarSpec { key: string; look: CarLook; n: number; taxi?: boolean; mob?: number }
export interface StreetSpec { stage: number; region: string; quality: Quality; chargers: number; landmarks: string[]; myColor: string; cars: StreetCarSpec[]; parked: number; seed: number }
/** 점검용 프레임 기록 */
export const streetStats = { frames: 0, ms: 0, worst: 0, cars: 0, drawn: 0, models: 0, calls: 0, cpu: 0, cpuN: 0, cpuWorst: 0 }; // ms·worst: 프레임 간격, cpu: 갱신 + 그리기 명령(자바스크립트 쪽) 합

const LW = 3.3, X = 85, PARK = 2.5, WALK = 5; // 차로 폭, 도로 반 길이(이 밖으로 나가면 반대쪽 끝에서 다시 들어온다), 주차 칸 폭, 인도 폭
const GAP = 2.6; // 앞차와 띄우는 거리(m)
const PR: Record<Quality, number> = { low: 1, mid: 1.5, high: 2 };

// ---------- 정적 배경: 꼭짓점 색을 쓴 한 덩어리 ----------
class Kit {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  private c = new THREE.Color();
  add(geo: THREE.BufferGeometry, color: string | number, m?: THREE.Matrix4): void {
    const g = m ? geo.clone().applyMatrix4(m) : geo; if (!g.getAttribute('normal')) g.computeVertexNormals();
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), base = this.pos.length / 3; this.c.set(color);
    for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(this.c.r, this.c.g, this.c.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    if (m) g.dispose();
  }
  /** 상자(가운데 아래 기준: y는 바닥 높이) */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string | number, ry = 0): void {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + sy / 2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
    this.add(BOX, color, m);
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const GABLE = (() => { const s = new THREE.Shape([new THREE.Vector2(-.5, 0), new THREE.Vector2(.5, 0), new THREE.Vector2(0, 1)]); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g; })(); // 박공 지붕(용마루가 x축)
const CYL = new THREE.CylinderGeometry(.5, .5, 1, 12, 1).translate(0, .5, 0);
const CONE = new THREE.ConeGeometry(.5, 1, 7, 1).translate(0, .5, 0);
const BALL = new THREE.IcosahedronGeometry(.5, 1);

/** 권역별 건물 분위기(색·지붕·높이 배수). 실제 도시를 본뜨지 않는다 */
const STYLE: Record<string, { wall: string[]; roof: string; pitched: number; h: number; tank: boolean; win: string }> = {
  domestic: { wall: ['#f1e4d3', '#e6d3c0', '#dde5ec', '#efd9c4', '#e1e7dc', '#ece6f0'], roof: '#8f7f74', pitched: .2, h: 1, tank: true, win: '#9fb8cc' },
  na: { wall: ['#c98f78', '#b97f69', '#e3d2bd', '#cdd6dc', '#d9b48f'], roof: '#6b5a50', pitched: .05, h: 1.15, tank: false, win: '#8ea7ba' },
  eu: { wall: ['#f3e6c8', '#ead6ae', '#efe2d1', '#dccfbb', '#e8d0c4'], roof: '#5d6672', pitched: .85, h: .8, tank: false, win: '#8fa3b5' },
  em: { wall: ['#f6c8b6', '#bfe2d6', '#f4e19e', '#cdd8f2', '#f1c3d5', '#e8efc4'], roof: '#b8a38f', pitched: .1, h: .7, tank: true, win: '#a7c2cf' }, // 7.9.0까지의 신흥 시장(옛 표 시험용)
  ea: { wall: ['#e9edf2', '#d8dee6', '#f0e6da', '#dfe7e1', '#e6dcea', '#d3dbe4'], roof: '#7d838c', pitched: .15, h: 1.15, tank: true, win: '#8fb0c9' }, // 7.10.0 새 권역
  sea: { wall: ['#f6c8b6', '#bfe2d6', '#f4e19e', '#cdd8f2', '#f1c3d5', '#e8efc4'], roof: '#b8a38f', pitched: .1, h: .7, tank: true, win: '#a7c2cf' },
  ind: { wall: ['#f2c9a0', '#e8b4b8', '#f5dfa0', '#c9e0c3', '#e7c6e3', '#f0d2b5'], roof: '#a58c74', pitched: .05, h: .65, tank: true, win: '#b0c4cf' },
  sa: { wall: ['#f3b6a0', '#a9d8e8', '#f7e09a', '#b9e0b4', '#f1b9cf', '#e9d4b0'], roof: '#9c7c66', pitched: .3, h: .8, tank: true, win: '#9fbccc' },
  mea: { wall: ['#efdcbc', '#e6cfa8', '#f3e6cc', '#dcc7a3', '#efe1c9', '#e3d2b3'], roof: '#b49a76', pitched: 0, h: .75, tank: true, win: '#9ab3c0' },
  oc: { wall: ['#efe3cf', '#d9e4e8', '#e8d6c2', '#dbe6d3', '#f0dccf'], roof: '#6f7a72', pitched: .6, h: .7, tank: false, win: '#93adbf' },
};
const WARM = ['em', 'sea', 'ind', 'sa', 'mea']; // 흙빛 땅·짙은 잎
/** 시대 단계별: 층수 범위, 차로 수(방향마다), 길 색 */
const ERA = [
  { floors: [2, 4], lanes: 1, road: '#8c9097', walk: '#d8cdbd', sign: .8, trees: 6 },
  { floors: [3, 8], lanes: 2, road: '#7f848c', walk: '#d6d0c6', sign: 1, trees: 9 },
  { floors: [5, 14], lanes: 2, road: '#767b84', walk: '#dedbd3', sign: .7, trees: 12 },
  { floors: [8, 26], lanes: 2, road: '#6f747d', walk: '#e4e2dc', sign: .4, trees: 16 },
];
const SIGN = ['#e86a5a', '#4f8fd6', '#f2b84b', '#5cb88a', '#d46fa8', '#ffffff'];

interface Tpl { key: string; parts: THREE.InstancedMesh[]; L: number; W: number; H: number; paint: THREE.Material[]; used: number }
interface Car { key: string; tpl: string; lane: number; x: number; z: number; dir: 1 | -1; v: number; v0: number; taxi: boolean; mob: boolean; parked: boolean }

export class StreetScene implements ExtScene {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(32, 1.5, 1, 900);
  pixelRatio: number;
  onPick: ((key: string | null) => void) | null = null;
  still = false; // 움직임 줄이기: 차가 서 있는 정지 화면(모양 만들기·그리기는 계속)
  private R: THREE.WebGLRenderer | null = null;
  private env: THREE.Texture | null = null;
  private world = new THREE.Group();
  private worldKey = '';
  private sun = new THREE.DirectionalLight(0xfff3df, 2.4);
  private base: CarMaterials;
  private tpls = new Map<string, Tpl>();
  private queue: string[] = [];
  private looks = new Map<string, StreetCarSpec>();
  private want = new Map<string, number>();
  private cars: Car[] = [];
  private lanes = 1;
  private spec: StreetSpec | null = null;
  private yaw = 0;
  private aspect = 1.5;
  private blob: THREE.InstancedMesh; private taxi: THREE.InstancedMesh; private stripe: THREE.InstancedMesh; private mark: THREE.Mesh;
  private owned: { dispose(): void }[] = [];
  private picked: Car | null = null;
  private swapT = 0; private t = 0;
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private V = new THREE.Vector3(); private S = new THREE.Vector3(1, 1, 1);

  constructor(quality: Quality) {
    this.pixelRatio = Math.min(globalThis.devicePixelRatio || 1, PR[quality]);
    Object.assign(streetStats, { frames: 0, ms: 0, worst: 0, cars: 0, drawn: 0, models: 0, calls: 0, cpu: 0, cpuN: 0, cpuWorst: 0 }); // 장면마다 새로 잰다
    const keep = <T extends { dispose(): void }>(x: T) => (this.owned.push(x), x);
    this.scene.background = new THREE.Color(0xd4e8f4); this.scene.fog = new THREE.Fog(0xd4e8f4, 140, 420);
    this.scene.add(new THREE.HemisphereLight(0xeef6ff, 0xd9ccb4, 1.9), this.sun, this.sun.target, this.world);
    this.sun.position.set(-40, 70, 45); this.sun.target.position.set(0, 0, -10);
    Object.assign(this.sun.shadow.camera, { left: -110, right: 110, top: 70, bottom: -70, near: 10, far: 260 }); this.sun.shadow.bias = -.0008;
    this.base = createCarMaterials('#ffffff');
    // 차 밑 그림자(차마다 하나, 인스턴싱)
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(20,24,30,.55)'); gr.addColorStop(1, 'rgba(20,24,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const plane = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    this.blob = new THREE.InstancedMesh(plane, keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false })), 80);
    this.taxi = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(.55, .2, .28)), keep(new THREE.MeshStandardMaterial({ color: 0xffc94a, emissive: 0xffb000, emissiveIntensity: .35, roughness: .5 })), 80);
    this.stripe = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, .1, 1)), keep(new THREE.MeshStandardMaterial({ color: 0x18b4c8, roughness: .5 })), 80);
    for (const m of [this.blob, this.taxi, this.stripe]) { m.frustumCulled = false; m.count = 0; this.scene.add(m); }
    this.blob.renderOrder = -1;
    this.mark = new THREE.Mesh(keep(new THREE.ConeGeometry(.55, 1.1, 4).rotateX(Math.PI)), keep(new THREE.MeshBasicMaterial({ color: 0xffc94a })));
    this.mark.visible = false; this.scene.add(this.mark);
  }

  attach(R: THREE.WebGLRenderer): void {
    this.R = R;
    if (!this.env) { // 낮 하늘 반사(차 도장·유리에 하늘과 땅이 비친다)
      const es = new THREE.Scene(); es.background = new THREE.Color(0xbcd6ea);
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })); sky.position.y = 12; sky.rotation.x = Math.PI / 2; es.add(sky);
      const gnd = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: 0x8a8378, side: THREE.DoubleSide })); gnd.position.y = -3; gnd.rotation.x = Math.PI / 2; es.add(gnd);
      const pm = new THREE.PMREMGenerator(R); this.env = pm.fromScene(es, .04).texture; pm.dispose();
      sky.geometry.dispose(); (sky.material as THREE.Material).dispose(); gnd.geometry.dispose(); (gnd.material as THREE.Material).dispose();
      this.scene.environment = this.env; this.scene.environmentIntensity = .8;
    }
    R.shadowMap.needsUpdate = true;
  }

  resize(w: number, h: number): void { this.aspect = w / h; this.place(); }
  drag(dx: number): void { this.yaw = Math.max(-.5, Math.min(.5, this.yaw - dx * .004)); this.place(); }
  private place(): void {
    const cam = this.cam, a = this.aspect, fit = 44; // 화면 폭에 도로 약 44m가 들어오게(세로 화면은 조금 덜)
    cam.aspect = a;
    const hf = Math.atan(Math.tan(cam.fov * Math.PI / 360) * a), d = Math.min(120, Math.max(40, fit / 2 / Math.tan(hf))), el = .62, yw = -.2 + this.yaw, ty = 1.5, tz = -5;
    cam.position.set(Math.sin(yw) * Math.cos(el) * d, ty + Math.sin(el) * d, tz + Math.cos(yw) * Math.cos(el) * d);
    cam.lookAt(0, ty + (a < 1 ? 3 : 0), tz); cam.updateProjectionMatrix();
  }

  /** 구성·시대·권역·화질을 맞춘다. 배경은 바뀐 때만 다시 짓고, 차는 빈자리가 생길 때마다 새 구성으로 천천히 바뀐다 */
  setSpec(sp: StreetSpec): void {
    const first = !this.spec; this.spec = sp;
    this.pixelRatio = Math.min(globalThis.devicePixelRatio || 1, PR[sp.quality]);
    const wk = [sp.stage, sp.region, sp.quality, sp.chargers, sp.landmarks.join(), sp.myColor].join('|');
    if (wk !== this.worldKey) { this.worldKey = wk; this.buildWorld(sp); }
    this.looks.clear(); this.want.clear();
    for (const c of sp.cars) { this.looks.set(c.key, c); this.want.set(c.key, c.n); if (!this.tpls.has(this.tplKey(c)) && !this.queue.includes(c.key)) this.queue.push(c.key); }
    const total = sp.cars.reduce((a, c) => a + c.n, 0), place = `${sp.stage}|${sp.region}`;
    if (first || place !== this.placeKey) { this.placeKey = place; this.fill(total); } // 권역·시대가 바뀌면 처음부터
    else { // 수가 늘면 길 끝에서 새로 들어오고, 줄면 길 끝을 지날 때 빠진다
      for (let k = this.cars.length; k < total; k++) this.spawn(this.deficit() ?? sp.cars[0]?.key, false);
      if (this.still) for (const c of [...this.cars]) this.recast(c); // 정지 화면은 길 끝을 지나는 차가 없어 제자리에서 바꾼다
    }
    this.prune();
  }
  private placeKey = '';
  private tplKey(c: StreetCarSpec): string { return JSON.stringify(c.look); }

  /** 처음 채우기: 구성 그대로 섞어 세워 둔 차와 다니는 차로 나눈다 */
  private fill(total: number): void {
    this.cars = []; this.picked = null; this.mark.visible = false; this.lanes = ERA[this.spec!.stage].lanes;
    const keys = [...this.want].flatMap(([k, n]) => Array(n).fill(k) as string[]);
    for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
    const P = Math.round(total * this.spec!.parked);
    keys.forEach((k, i) => this.spawn(k, i < P));
    // 다니는 차는 차로마다 고르게 펼친다
    for (let l = 0; l < this.lanes * 2; l++) { const L = this.cars.filter((c) => !c.parked && c.lane === l); L.forEach((c, i) => { c.x = -X + (i + Math.random() * .5) * (2 * X / Math.max(1, L.length)); }); }
  }
  private laneZ(l: number): number { const dir = l < this.lanes ? 1 : -1, i = l % this.lanes; return dir * (.3 + (i + .5) * LW); }
  private spawn(key: string | undefined, parked: boolean): void {
    if (!key) return;
    const sp = this.looks.get(key)!, mobHave = this.cars.filter((c) => c.key === key && c.mob).length;
    const c: Car = { key, tpl: this.tplKey(sp), lane: 0, x: 0, z: 0, dir: 1, v: 0, v0: 8 + Math.random() * 5, taxi: !!sp.taxi, mob: mobHave < (sp.mob ?? 0), parked };
    if (parked) {
      const used = new Set(this.cars.filter((q) => q.parked).map((q) => `${q.dir}:${Math.round(q.x)}`)), slots: [number, 1 | -1][] = [];
      for (let x = -48; x <= 48; x += 6.4) for (const d of [1, -1] as const) if (!used.has(`${d}:${Math.round(x)}`) && !(d === -1 && this.chargeX.some((q) => Math.abs(q - x) < 3.5))) slots.push([x, d]);
      if (!slots.length) { c.parked = false; } else {
        const [x, d] = slots[Math.floor(Math.random() * slots.length)]; c.x = x; c.dir = d; c.z = d * (.3 + this.lanes * LW + PARK / 2 + .15);
      }
    }
    if (!c.parked) { // 가장 비어 있는 차로의 길 끝(화면 밖)
      let best = 0, bn = Infinity; for (let l = 0; l < this.lanes * 2; l++) { const n = this.cars.filter((q) => !q.parked && q.lane === l).length; if (n < bn) { bn = n; best = l; } }
      c.lane = best; c.dir = best < this.lanes ? 1 : -1; c.z = this.laneZ(best); c.x = -c.dir * X; c.v = c.v0 * .7;
    }
    this.cars.push(c);
  }
  /** 모자란 차 종류(구성 − 지금 수가 가장 큰 것) */
  private deficit(): string | undefined {
    const have = new Map<string, number>(); for (const c of this.cars) have.set(c.key, (have.get(c.key) ?? 0) + 1);
    let best: string | undefined, bv = 0;
    for (const [k, n] of this.want) { const d = n - (have.get(k) ?? 0); if (d > bv || (d === bv && d > 0 && Math.random() < .5)) { bv = d; best = k; } }
    return best;
  }
  /** 남는 종류의 차 하나를 모자란 종류로 바꾼다(다니는 차가 길 끝을 지날 때, 세워 둔 차는 몇 초에 한 대) */
  private recast(c: Car): boolean {
    const total = [...this.want.values()].reduce((a, n) => a + n, 0);
    if (this.cars.length > total) { this.cars.splice(this.cars.indexOf(c), 1); if (this.picked === c) this.pick(null); return true; }
    const have = this.cars.filter((q) => q.key === c.key).length;
    if (have <= (this.want.get(c.key) ?? 0)) return false;
    const k = this.deficit(); if (!k) return false;
    const sp = this.looks.get(k)!; c.key = k; c.tpl = this.tplKey(sp); c.taxi = !!sp.taxi; c.mob = this.cars.filter((q) => q.key === k && q.mob).length < (sp.mob ?? 0);
    if (this.picked === c) this.pick(null);
    return true;
  }
  /** 쓰지 않는 차 모양을 치운다(지금 구성·다니는 차가 쓰는 것과 최근 30개는 남긴다) */
  private prune(): void {
    const live = new Set([...this.cars.map((c) => c.tpl), ...[...this.looks.values()].map((c) => this.tplKey(c))]);
    const dead = [...this.tpls.values()].filter((t) => !live.has(t.key)).sort((a, b) => a.used - b.used);
    for (const t of dead.slice(0, Math.max(0, this.tpls.size - 30))) this.dropTpl(t);
  }
  private dropTpl(t: Tpl): void {
    for (const p of t.parts) { this.scene.remove(p); p.geometry.dispose(); p.dispose(); }
    for (const m of t.paint) m.dispose();
    this.tpls.delete(t.key);
  }

  /** 차 모양 하나: 차 모델 생성 코드 그대로 만들고 재질별로 합친 뒤 인스턴싱 */
  private build(sp: StreetCarSpec): void {
    const key = this.tplKey(sp); if (this.tpls.has(key)) return;
    const paint = this.base.paint.clone(), crease = this.base.crease.clone(); paint.color.set(sp.look.color); crease.color = paint.color;
    const M: CarMaterials = { ...this.base, paint, crease }; applyFinish(M, sp.look);
    const g = buildCar(sp.look, M); g.updateMatrixWorld(true);
    const bins = new Map<THREE.Material, { geo: THREE.BufferGeometry; m: THREE.Matrix4 }[]>(), multi: THREE.Mesh[] = [];
    g.traverse((o) => { if (o instanceof THREE.Mesh) { if (Array.isArray(o.material)) multi.push(o); else { const b = bins.get(o.material) ?? []; b.push({ geo: o.geometry, m: o.matrixWorld }); bins.set(o.material, b); } } });
    const parts: THREE.InstancedMesh[] = [];
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[]) => { const im = new THREE.InstancedMesh(geo, mat, 80); im.frustumCulled = false; im.count = 0; im.receiveShadow = true; this.scene.add(im); parts.push(im); };
    for (const o of multi) inst(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material as THREE.Material[]);
    for (const [mat, list] of bins) inst(mergeGeos(list), mat);
    g.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    const ch = chassisOf(sp.look);
    this.tpls.set(key, { key, parts, L: ch.L, W: ch.W, H: ch.roof, paint: [paint, crease], used: this.t });
  }

  private chargeX: number[] = [];
  /** 배경 짓기: 길·인도·차선 표시·가로수·가로등·건물·간판·충전기·랜드마크(시대·권역마다, 시드로 같은 모습) */
  private buildWorld(sp: StreetSpec): void {
    for (const o of [...this.world.children]) { this.world.remove(o); if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }
    const E = ERA[sp.stage], st = STYLE[sp.region] ?? STYLE.domestic, k = new Kit(), lanes = E.lanes;
    let seed = sp.seed >>> 0 || 1; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
    const half = .3 + lanes * LW, curb = half + PARK, walkOut = curb + WALK;
    // 땅·길·주차 칸·인도
    k.box(0, -.3, -60, 600, .2, 400, WARM.includes(sp.region) ? '#e4d6bd' : '#d9dcc8');
    k.box(0, -.05, 0, 2 * X + 80, .05, 2 * curb, E.road);
    for (const d of [1, -1]) {
      k.box(0, 0, d * (half + PARK / 2), 2 * X + 80, .012, PARK - .1, shade(E.road, .06)); // 주차 칸은 조금 밝게
      k.box(0, 0, d * (curb + WALK / 2), 2 * X + 80, .16, WALK, E.walk); // 인도(연석 높이)
      k.box(0, 0, d * (curb + .12), 2 * X + 80, .2, .24, '#c9c4ba'); // 연석
      if (sp.stage >= 3) k.box(0, .16, d * (curb + 1.4), 2 * X + 80, .02, 1.5, '#8fc7a0'); // 자전거 길
    }
    // 차선 표시
    const dash = (z: number, color: string, len = 3, gap = 5, w = .14) => { for (let x = -X - 20; x < X + 20; x += len + gap) k.box(x, 0, z, len, .02, w, color); };
    if (sp.stage === 0) dash(0, '#f4f1e8');
    else { k.box(0, 0, -.12, 2 * X + 80, .02, .12, '#f3c14b'); k.box(0, 0, .12, 2 * X + 80, .02, .12, '#f3c14b'); }
    for (let i = 1; i < lanes; i++) for (const d of [1, -1]) dash(d * (.3 + i * LW), '#f4f1e8');
    for (const d of [1, -1]) k.box(0, 0, d * half, 2 * X + 80, .02, .12, '#f4f1e8'); // 바깥 실선
    if (sp.stage >= 1) for (let z = -half + .5; z < half; z += 1.1) k.box(22, 0, z, 3.2, .021, .55, '#f4f1e8'); // 횡단보도
    // 가로수·가로등(양쪽 인도 바깥 줄)
    const treeN = E.trees, lampEvery = sp.stage === 0 ? 22 : 16;
    for (const d of [1, -1]) {
      for (let i = 0; i < treeN; i++) {
        const x = -X + (i + .5) * (2 * X / treeN) + (rnd() - .5) * 3, z = d * (curb + WALK - 1.1);
        if (Math.abs(x - 22) < 3) continue;
        k.box(x, .16, z, .25, 2.2, .25, '#8a6b52');
        const leaf = WARM.includes(sp.region) ? '#6fbf73' : pick(['#7cbf7a', '#8ccf86', '#6fb57c']);
        if (sp.stage === 0 && rnd() < .5) k.add(CONE, leaf, mat(x, 1.6, z, 2.4, 4, 2.4)); else k.add(BALL, leaf, mat(x, 3.4, z, 3.2, 3, 3.2));
      }
      for (let x = -X + 8; x < X; x += lampEvery) {
        const z = d * (curb + .5), h = sp.stage === 0 ? 6 : 8;
        k.box(x, .16, z, .16, h, .16, sp.stage === 0 ? '#6f6a64' : '#5d636b');
        if (sp.stage === 0) k.box(x, h, z, .5, .3, .5, '#fff2c2');
        else { k.box(x, h, z - d * .9, .12, .12, 1.8, '#5d636b'); k.box(x, h - .2, z - d * 1.7, .6, .18, .45, sp.stage === 1 ? '#ffb35c' : '#f4f8ff'); }
        if (sp.stage === 0 && d === -1) { k.box(x + 8, .16, z - 3.4, .26, 9, .26, '#8a6b52'); k.box(x + 8, 8.2, z - 3.4, .2, .14, 1.8, '#8a6b52'); } // 나무 전봇대
      }
    }
    // 정류장(2000년대부터)
    if (sp.stage >= 2) { const z = curb + 2.6; k.box(-30, .16, z, 5, .12, 2, '#9fb3c4'); k.box(-30, 2.6, z, 5.2, .12, 2.2, '#4f6274'); k.box(-32.4, .16, z + .9, .1, 2.5, .1, '#4f6274'); k.box(-27.6, .16, z + .9, .1, 2.5, .1, '#4f6274'); k.box(-30, .3, z + 1, 4.6, 2.2, .06, '#cfe4f1'); }
    // 전기차 충전기(먼 쪽 인도, 주차 칸 앞)
    this.chargeX = [];
    for (let i = 0; i < (sp.stage >= 2 ? sp.chargers : 0); i++) { const x = -38 + i * 12.8; this.chargeX.push(x); k.box(x, .16, -(curb + .7), .55, 1.5, .4, '#f4f7fa'); k.box(x, 1.05, -(curb + .48), .4, .35, .05, '#18b4c8'); k.box(x, .16, -(curb + .35), 2.2, .015, PARK - .3, '#5bc2a0'); }
    // 건물: 먼 쪽 두 줄(앞줄 + 뒤쪽 높은 줄), 가까운 쪽은 낮은 가게 한 줄(길이 가리지 않게)
    const fl = 3.2, row = (z0: number, dir: 1 | -1, hMul: number) => {
      for (let x = -X - 30; x < X + 30;) {
        const w = 8 + rnd() * (sp.region === 'na' ? 14 : 9), dpt = 10 + rnd() * 8, cx = x + w / 2;
        const [a, b] = E.floors, floors = Math.max(1, Math.round((a + rnd() * (b - a)) * st.h * hMul)), h = floors * fl;
        const wall = pick(st.wall), cz = z0 - dir * dpt / 2;
        const glass = sp.stage >= 2 && rnd() < (sp.stage === 3 ? .7 : .35);
        if (glass && sp.stage === 3 && rnd() < .3) { k.add(CYL, '#b9d3e4', mat(cx, 0, cz, Math.min(w, dpt) * .95, h * 1.2, Math.min(w, dpt) * .95)); for (let f = 1; f < floors * 1.2; f++) k.add(CYL, '#e9eef2', mat(cx, f * fl, cz, Math.min(w, dpt) * .97, .35, Math.min(w, dpt) * .97)); x += w + .6; continue; }
        k.box(cx, 0, cz, w - .6, h, dpt, glass ? '#bcd3e3' : wall);
        // 창: 유리 건물은 층마다 띠, 아니면 칸 창(앞면만)
        const fz = z0 - dir * .02, cols = Math.max(1, Math.floor((w - 1.6) / 2.4));
        for (let f = 0; f < floors; f++) {
          const y = f * fl + (f === 0 ? 1 : 1.1);
          if (glass) k.box(cx, f * fl + 2.7, fz, w - .5, .5, .12, '#eef2f5');
          else if (f > 0) for (let c = 0; c < cols; c++) k.box(cx - (cols - 1) * 1.2 + c * 2.4, y, fz, 1.3, 1.4, .1, st.win);
        }
        // 가게 앞(1층): 차양·간판
        if (!glass || sp.stage >= 2) {
          const sc = pick(SIGN);
          if (rnd() < E.sign) k.box(cx, fl * .78, z0 + dir * .25, w * .8, .7, .3, sc); // 가로 간판
          if (sp.stage === 1 && floors > 3 && rnd() < .6) k.box(cx + w / 2 - 1, fl * 1.2, z0 + dir * .9, .3, Math.min(h - fl * 1.4, 7), 1.2, pick(SIGN)); // 세로 간판
          if (sp.stage === 0 && rnd() < .6) k.box(cx, fl * .62, z0 + dir * .7, w * .7, .08, 1.4, pick(['#e8a87c', '#9cc7d8', '#e7d27a'])); // 차양
          if (sp.stage >= 2 && !glass) k.box(cx, .1, z0 + dir * .05, w - 1, fl * .7, .1, '#cfe4f1'); // 1층 유리
        }
        // 지붕
        if (!glass && rnd() < st.pitched) { k.add(GABLE, st.roof, mat(cx, h, cz, w - .2, Math.min(5, w * .35), dpt + .4)); }
        else {
          k.box(cx, h, cz, w - .4, .5, dpt + .2, shade(glass ? '#bcd3e3' : wall, -.08)); // 난간
          if (st.tank && !glass && rnd() < .5) k.add(CYL, '#e9e2d6', mat(cx + (rnd() - .5) * w * .4, h + .5, cz, 1.8, 1.8, 1.8));
          if (sp.stage === 3 && rnd() < .5) k.box(cx, h + .5, cz, w * .7, .4, dpt * .6, '#8fc98e'); // 옥상 정원
        }
        x += w + .6;
      }
    };
    const front = -(walkOut + .5);
    row(front, 1, .65); row(front - 26, 1, 1.25); row(front - 60, 1, 2); // 앞줄은 낮게, 뒤로 갈수록 높게(길이 벽에 막혀 보이지 않게)
    // 가까운 쪽: 인도 뒤 잔디와 낮은 생울타리(건물을 두면 길이 가린다)
    k.box(0, 0, walkOut + 3, 2 * X + 80, .08, 6, WARM.includes(sp.region) ? '#cfe0a8' : '#bcdcae');
    for (let x = -X; x < X; x += 7) k.box(x + 3, .08, walkOut + 1.2, 5.2, .9, 1, '#8cbf84');
    // 랜드마크
    if (sp.landmarks.includes('tower')) { k.box(-24, 0, front - 30, 16, 128, 16, '#c9dcea'); k.box(-24, 128, front - 30, 12, 8, 12, sp.myColor); for (let y = 8; y < 128; y += 8) k.box(-24, y, front - 30, 16.3, .5, 16.3, '#f2f6f9'); }
    if (sp.landmarks.includes('hall')) { k.box(40, 0, front - 6, 26, 7, 12, '#d7ebf5'); k.box(40, 7, front - 6, 26.4, .7, 12.4, sp.myColor); }
    if (sp.landmarks.includes('flagship')) { k.box(-6, 0, front - 6, 22, 10, 12, '#d7ebf5'); k.box(-6, 10, front - 6, 22.4, .9, 12.4, sp.myColor); }
    const mesh = new THREE.Mesh(k.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: 0 }));
    const shadows = sp.quality !== 'low';
    mesh.castShadow = shadows; mesh.receiveShadow = shadows; this.world.add(mesh);
    if (this.R) { this.R.shadowMap.enabled = true; this.R.shadowMap.needsUpdate = true; }
    this.sun.castShadow = shadows; this.sun.shadow.mapSize.set(sp.quality === 'high' ? 2048 : 1024, sp.quality === 'high' ? 2048 : 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
  }

  /** 누르기: 가장 앞에 맞은 차를 고른다(없으면 고르기 해제) */
  tap(nx: number, ny: number): void {
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(nx, ny), this.cam);
    let best: Car | null = null, bd = Infinity; const box = new THREE.Box3(), hit = new THREE.Vector3();
    for (const c of this.cars) {
      const t = this.tpls.get(c.tpl); if (!t) continue;
      box.min.set(c.x - t.L / 2, 0, c.z - t.W / 2); box.max.set(c.x + t.L / 2, t.H, c.z + t.W / 2);
      if (rc.ray.intersectBox(box, hit)) { const d = hit.distanceTo(this.cam.position); if (d < bd) { bd = d; best = c; } }
    }
    this.pick(best);
  }
  /** 범례에서 고르기: 그 종류 중 화면 가운데에 가장 가까운 차 */
  highlight(key: string | null): boolean {
    if (!key) { this.pick(null); return false; }
    const c = this.cars.filter((q) => q.key === key && this.tpls.has(q.tpl)).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0] ?? null;
    this.pick(c); return !!c;
  }
  /** 점검용: 차마다 (종류, 길 위 위치 x) — 시간 흐름 뒤에도 차가 이어서 달리는지(처음 자리로 튀지 않는지) 본다 */
  probeCars(): [string, number][] { return this.cars.map((c) => [c.key, Math.round(c.x * 100) / 100]); }
  /** 점검용: 화면 가운데에 가장 가까운 세워 둔 차(그려진 것)의 캔버스 위치(−1~1, 위가 +1) */
  probe(): [number, number] | null {
    const c = this.cars.filter((q) => q.parked && this.tpls.has(q.tpl)).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
    if (!c) return null;
    const v = new THREE.Vector3(c.x, (this.tpls.get(c.tpl)!.H) / 2, c.z).project(this.cam); return [v.x, v.y];
  }
  private pick(c: Car | null): void { this.picked = c; this.mark.visible = !!c; this.onPick?.(c?.key ?? null); }
  get pickedKey(): string | null { return this.picked?.key ?? null; }

  spent(ms: number): void { streetStats.cpu += ms; streetStats.cpuN++; streetStats.cpuWorst = Math.max(streetStats.cpuWorst, ms); }
  private lastNow = 0;
  tick(dt0: number): void {
    const dt = this.still ? 0 : dt0;
    this.t += dt;
    const now = performance.now(), f = this.lastNow ? now - this.lastNow : 0; this.lastNow = now; // 실제 프레임 간격(점검용, 화면 그리기 포함)
    if (f > 0 && f < 2000) { streetStats.frames++; streetStats.ms += f; streetStats.worst = Math.max(streetStats.worst, f); }
    // 차 모양은 한 프레임에 하나씩 만든다(처음 열 때 화면이 멈추지 않게)
    while (this.queue.length) { const k = this.queue.shift()!, sp = this.looks.get(k); if (sp && !this.tpls.has(this.tplKey(sp))) { this.build(sp); break; } }
    // 흐름: 차로마다 앞차와 거리를 두고 달린다. 길 끝을 지나면 반대쪽 끝에서 다시 들어온다(그때 구성에 맞춰 종류가 바뀔 수 있다)
    for (let l = 0; l < this.lanes * 2; l++) {
      const L = this.cars.filter((c) => !c.parked && c.lane === l).sort((a, b) => (a.x - b.x) * a.dir);
      L.forEach((c, i) => {
        const lead = L[(i + 1) % L.length], tl = this.tpls.get(c.tpl)?.L ?? 4.4, ll = this.tpls.get(lead.tpl)?.L ?? 4.4;
        let gap = lead === c ? 999 : ((lead.x - c.x) * c.dir + 2 * X) % (2 * X) - (tl + ll) / 2;
        if (gap < 0) gap = 0;
        const want = Math.min(c.v0, Math.max(0, (gap - GAP) / 1.1));
        c.v += Math.max(-7 * dt, Math.min(2.2 * dt, want - c.v));
        c.x += c.v * dt * c.dir;
        if (c.x * c.dir > X) { c.x -= c.dir * 2 * X; this.recast(c); }
      });
    }
    this.swapT += dt;
    if (this.swapT > 4) { this.swapT = 0; const p = this.cars.filter((c) => c.parked && c !== this.picked); for (const c of p.sort(() => Math.random() - .5)) if (this.recast(c)) break; }
    this.draw();
  }

  private draw(): void {
    const M = this.M, Q = this.Q, V = this.V, S = this.S, n = new Map<string, number>(), part = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    let bi = 0, ti = 0, si = 0, drawn = 0;
    for (const t of this.tpls.values()) for (const p of t.parts) p.count = 0;
    for (const c of this.cars) {
      const t = this.tpls.get(c.tpl); if (!t) continue;
      t.used = this.t; drawn++;
      Q.setFromAxisAngle(up, c.dir > 0 ? 0 : Math.PI); V.set(c.x, 0, c.z); S.set(1, 1, 1); M.compose(V, Q, S);
      const i = n.get(t.key) ?? 0; n.set(t.key, i + 1);
      for (const p of t.parts) { if (i < 80) { p.setMatrixAt(i, M); p.count = i + 1; } }
      if (bi < 80) { part.compose(V.set(c.x, .03, c.z), Q, S.set(t.L * 1.15, 1, t.W * 1.5)); this.blob.setMatrixAt(bi++, part); }
      if (c.taxi && ti < 80) { part.compose(V.set(c.x - c.dir * .2, t.H + .08, c.z), Q, S.set(1, 1, 1)); this.taxi.setMatrixAt(ti++, part); }
      if (c.mob && si < 80) { part.compose(V.set(c.x, .62, c.z), Q, S.set(t.L * .72, 1, t.W + .03)); this.stripe.setMatrixAt(si++, part); }
      if (c === this.picked) { this.mark.position.set(c.x, t.H + 1.4 + Math.sin(this.t * 4) * .2, c.z); this.mark.rotation.y = this.t * 1.5; }
    }
    for (const t of this.tpls.values()) for (const p of t.parts) p.instanceMatrix.needsUpdate = true;
    this.blob.count = bi; this.taxi.count = ti; this.stripe.count = si;
    for (const m of [this.blob, this.taxi, this.stripe]) m.instanceMatrix.needsUpdate = true;
    Object.assign(streetStats, { cars: this.cars.length, drawn, models: this.tpls.size, calls: this.R?.info.render.calls ?? 0 });
  }

  /** 거리를 떠날 때: 만든 것을 모두 버린다 */
  dispose(): void {
    for (const t of [...this.tpls.values()]) this.dropTpl(t);
    for (const o of [...this.world.children]) if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    for (const m of Object.values(this.base)) m.dispose();
    for (const x of this.owned) x.dispose();
    this.env?.dispose(); this.sun.shadow.map?.dispose();
    this.cars = []; this.queue = [];
  }
}

const mat = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return `#${c.getHexString()}`; };
/** 같은 재질의 부품을 위치를 굽혀 한 기하로(꼭짓점 위치·법선만) */
function mergeGeos(list: { geo: THREE.BufferGeometry; m: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const { geo, m } of list) {
    const g = geo.clone().applyMatrix4(m); if (!g.getAttribute('normal')) g.computeVertexNormals();
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), b = pos.length / 3;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(b + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
