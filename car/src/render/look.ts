// 렌더가 받는 차 모양 값. sim을 모르게 하려고 렌더 쪽에 따로 둔다.
import type { GrilleKind, LampKind } from './shapes';
export type BodyId = 'sedanS' | 'hatch' | 'sedanM' | 'coupe' | 'suvS' | 'suv' | 'suvL' | 'sedanL' | 'minivan' | 'kei' | 'pickup' | 'sports' | 'sedanC' | 'offroader' | 'van' | 'roadster' | 'cuv' | 'super';

export interface CarLook {
  bodyId: BodyId;
  powertrain: 'gas' | 'diesel' | 'hybrid' | 'ev' | 'lpg' | 'phev'; // 7.9.0 LPG(모양은 가솔린과 같음)·플러그인 하이브리드(충전구 덮개)
  color: string; // '#rrggbb'
  wheel: 0 | 1 | 2; // 작게/표준/크게
  sporty?: boolean; // 스포일러·배기구
  era?: number; // 출시 연도(그대로 넘기면 render가 1970·1980·1990·2010·2020 다섯 시대로 나눈다)
  chassisSeed?: number; // 세대마다 1개: 길이·지붕·객실 위치 등 옆모습(없으면 차체 기본값)
  faceSeed?: number; // 판(초기형/페이스리프트)마다 1개: 전조등·그릴·범퍼·후미등(없으면 시대 기본 얼굴)
  lamp?: LampKind; grille?: GrilleKind; // 5.7.5 고급 브랜드 디자인 언어: 시드가 고른 전조등·그릴 대신 이 부품(크기·나머지 얼굴은 시드 그대로)
  show?: 'concept' | 'halo'; // 5.9.0 특별한 차: 낮고 넓은 전시 비례·큰 바퀴·에어로(고성능판 부품), 콘셉트카는 빛나는 띠와 진주 도장, 초고급차는 깊은 금속 도장(무대는 전시대 조명)
  variant?: 'wagon' | 'gt' | 'ev' | 'cabrio' | 'long' | 'offroad' | 'taxi'; // 7.7.0 컨버터블(지붕 없음·앞유리·머리 받침), 롱바디(길이·휠베이스), 오프로드(높은 차고·큰 바퀴·짐받이·검은 몰딩), 택시(지붕 표시등). // 1.3.0 파생 모델 표시: 왜건은 지붕을 뒤 끝까지, 고성능판은 낮은 차고(쿠페판은 bodyId 'coupe'). 1.5.0 고성능판은 넓은 차폭·에어로 부품, 전기차판(powertrain 'ev'와 함께)은 전용 얼굴·청록 포인트
}
