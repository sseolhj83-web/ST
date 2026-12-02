import * as THREE from 'three';
import type { CheatPose, CheatSetup } from './cheating';

export type HairStyle = 'short' | 'side' | 'bob' | 'ponytail' | 'bun' | 'bangs';

/** 학생 한 명의 외형/자세 설정. 이후 행동 패턴을 추가할 때 이 프로필을 확장한다. */
export interface StudentProfile {
  id: string;
  /** 내부 식별용 이름 (현재 화면에는 표시하지 않음) */
  name: string;
  skin: string;
  hair: string;
  top: string;
  shirt: string;
  trousers: string;
  shoes: string;
  hairStyle: HairStyle;
  glasses: boolean;
  /** 앉은 자세의 상체 길이 */
  torsoHeight: number;
  /** 어깨 폭 배율 */
  shoulderWidth: number;
  headScale: number;
  /** 앞으로 기우는 정도 (라디안) */
  lean: number;
  /** 고개를 숙이는 정도 (라디안) */
  bow: number;
  writeSpeed: number;
  writeIntensity: number;
  phase: number;
  /** 이 학생의 부정행위 설정. null이면 시험만 본다. */
  cheat: CheatSetup | null;
}

export interface StudentNpc {
  group: THREE.Group;
  profile: StudentProfile;
  /**
   * 현재 재생할 부정행위 포즈를 지정한다.
   * null을 넘기면 기존 응시 자세로 부드럽게 돌아간다.
   */
  setCheatPose(pose: CheatPose | null): void;
  update(dt: number): void;
}

function standard(color: string, roughness = 0.82, metalness = 0.02) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addHair(
  head: THREE.Group,
  style: HairStyle,
  material: THREE.Material,
  headW: number,
  headH: number,
  headD: number,
) {
  // 모든 학생이 공통으로 가지는 두피/뒷머리
  head.add(box(headW * 1.06, 0.09, headD * 1.06, material, 0, headH * 0.78, 0.006));
  head.add(box(headW * 0.99, headH * 0.85, 0.045, material, 0, headH * 0.4, headD * 0.46));

  switch (style) {
    case 'short':
      head.add(box(headW * 0.9, 0.055, 0.025, material, 0, headH * 0.66, -headD * 0.49));
      head.add(box(0.04, headH * 0.34, headD * 0.2, material, -headW * 0.47, headH * 0.5, -headD * 0.18));
      head.add(box(0.04, headH * 0.34, headD * 0.2, material, headW * 0.47, headH * 0.5, -headD * 0.18));
      break;
    case 'side':
      // 한쪽으로 갈라진 앞머리
      head.add(box(headW * 0.5, 0.06, 0.025, material, -headW * 0.2, headH * 0.66, -headD * 0.49));
      head.add(box(headW * 0.24, 0.12, 0.025, material, headW * 0.3, headH * 0.58, -headD * 0.49));
      head.add(box(0.035, headH * 0.4, headD * 0.22, material, headW * 0.48, headH * 0.46, -headD * 0.16));
      break;
    case 'bob':
      // 턱선까지 오는 단발
      head.add(box(headW * 0.92, 0.06, 0.03, material, 0, headH * 0.66, -headD * 0.49));
      head.add(box(0.045, headH * 1.1, headD * 0.88, material, -headW * 0.49, headH * 0.35, 0.01));
      head.add(box(0.045, headH * 1.1, headD * 0.88, material, headW * 0.49, headH * 0.35, 0.01));
      head.add(box(headW * 0.99, headH * 1.0, 0.05, material, 0, headH * 0.3, headD * 0.46));
      break;
    case 'ponytail': {
      head.add(box(headW * 0.9, 0.06, 0.03, material, 0, headH * 0.66, -headD * 0.49));
      head.add(box(0.035, headH * 0.4, headD * 0.2, material, -headW * 0.49, headH * 0.46, -headD * 0.12));
      head.add(box(0.035, headH * 0.4, headD * 0.2, material, headW * 0.49, headH * 0.46, -headD * 0.12));
      head.add(box(0.07, 0.07, 0.05, standard('#3c3a3d', 0.6), 0, headH * 0.45, headD * 0.5));
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), material);
      tail.scale.set(0.8, 1.5, 0.9);
      tail.position.set(0, headH * 0.12, headD * 0.62);
      tail.castShadow = true;
      head.add(tail);
      break;
    }
    case 'bun': {
      head.add(box(headW * 0.9, 0.06, 0.03, material, 0, headH * 0.66, -headD * 0.49));
      head.add(box(0.035, headH * 0.36, headD * 0.2, material, -headW * 0.49, headH * 0.44, -headD * 0.12));
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), material);
      bun.position.set(0, headH * 0.72, headD * 0.42);
      bun.castShadow = true;
      head.add(bun);
      break;
    }
    case 'bangs':
      head.add(box(headW * 0.94, 0.075, 0.03, material, 0, headH * 0.66, -headD * 0.49));
      head.add(box(headW * 0.42, 0.06, 0.028, material, -headW * 0.22, headH * 0.59, -headD * 0.49));
      head.add(box(headW * 0.34, 0.09, 0.028, material, headW * 0.25, headH * 0.56, -headD * 0.49));
      head.add(box(0.04, headH * 0.44, headD * 0.22, material, -headW * 0.48, headH * 0.42, -headD * 0.1));
      break;
  }
}

function addGlasses(head: THREE.Group, headW: number, headH: number, headD: number) {
  const frame = standard('#26272b', 0.38, 0.5);
  const lens = new THREE.MeshStandardMaterial({
    color: '#a9c4d6',
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.24,
  });
  const y = headH * 0.46;
  const z = -headD * 0.5 - 0.008;
  for (const side of [-1, 1]) {
    const lensMesh = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.32, headH * 0.2, 0.006), lens);
    lensMesh.position.set(side * headW * 0.23, y, z);
    head.add(lensMesh);

    head.add(box(headW * 0.36, 0.012, 0.012, frame, side * headW * 0.23, y + headH * 0.11, z - 0.002));
    head.add(box(headW * 0.36, 0.01, 0.012, frame, side * headW * 0.23, y - headH * 0.11, z - 0.002));
    head.add(box(0.012, headH * 0.22, 0.012, frame, side * headW * 0.4, y, z - 0.002));
  }
  head.add(box(headW * 0.16, 0.012, 0.012, frame, 0, y + headH * 0.06, z - 0.002));
  // 안경 다리
  head.add(box(0.012, 0.012, headD * 0.6, frame, -headW * 0.5, y + headH * 0.08, -headD * 0.25));
  head.add(box(0.012, 0.012, headD * 0.6, frame, headW * 0.5, y + headH * 0.08, -headD * 0.25));
}

/** 손에 쥐는 휴대전화 소품. 화면이 손바닥 위쪽을 향한다. */
function buildPhone() {
  const phone = new THREE.Group();
  phone.name = 'phone';
  const body = standard('#14181e', 0.42, 0.32);
  const screen = new THREE.MeshStandardMaterial({
    color: '#233a4d',
    emissive: '#9fd8ff',
    emissiveIntensity: 1.1,
    roughness: 0.22,
    metalness: 0.08,
  });
  phone.add(box(0.086, 0.014, 0.158, body, 0, 0, 0));
  phone.add(box(0.072, 0.004, 0.138, screen, 0, 0.009, -0.004));
  phone.position.set(0, 0.04, -0.014);
  return phone;
}

/** 손에 쥐는 커닝페이퍼 소품. */
function buildCheatSheet() {
  const sheet = new THREE.Group();
  sheet.name = 'cheatSheet';
  const paper = standard('#f4f0da', 0.94);
  const ink = standard('#5a6780', 0.9);
  sheet.add(box(0.132, 0.006, 0.168, paper, 0, 0, 0));
  sheet.add(box(0.092, 0.002, 0.006, ink, 0, 0.0045, -0.032));
  sheet.add(box(0.104, 0.002, 0.006, ink, 0, 0.0045, 0.004));
  sheet.add(box(0.072, 0.002, 0.006, ink, 0, 0.0045, 0.04));
  sheet.position.set(0, 0.04, -0.006);
  sheet.rotation.x = -0.62;
  return sheet;
}

/** 프레임 독립적인 지수 감쇠. 값이 목표로 부드럽게 이동한다. */
const damp = (current: number, target: number, lambda: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

/** 자기 자리에 앉아 시험을 보는 학생 NPC. 플레이어를 인식하지 않는다. */
export function createStudentNpc(profile: StudentProfile): StudentNpc {
  const group = new THREE.Group();
  group.name = profile.id;

  const skin = standard(profile.skin, 0.86);
  const hair = standard(profile.hair, 0.92);
  const top = standard(profile.top, 0.8);
  const shirt = standard(profile.shirt, 0.85);
  const trousers = standard(profile.trousers, 0.85);
  const shoes = standard(profile.shoes, 0.62);
  const dark = standard('#1a1c21', 0.72);
  const eye = standard('#241c18', 0.55);
  const mouth = standard('#9c6159', 0.75);

  const scaleX = profile.shoulderWidth;
  const torsoH = profile.torsoHeight;
  const lean = profile.lean;

  // 골반 · 허리
  group.add(box(0.36, 0.2, 0.3, trousers, 0, 0.575, 0.01));
  group.add(box(0.375, 0.05, 0.31, dark, 0, 0.655, 0.01));

  // 앉은 다리: 허벅지는 앞으로, 정강이는 아래로
  for (const side of [-1, 1]) {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.095, 0.56, 0.02);
    thigh.rotation.x = 1.35;
    thigh.add(box(0.155, 0.36, 0.19, trousers, 0, -0.18, 0));

    const shin = new THREE.Group();
    shin.position.set(0, -0.36, 0);
    shin.rotation.x = -1.35;
    shin.add(box(0.135, 0.42, 0.16, trousers, 0, -0.21, 0));
    shin.add(box(0.155, 0.085, 0.27, shoes, 0, -0.435, -0.055));
    thigh.add(shin);
    group.add(thigh);
  }

  // 상체 (앞으로 살짝 기울어진 자세)
  const torso = new THREE.Group();
  torso.name = 'torso';
  torso.position.set(0, 0.63, 0.015);
  torso.rotation.x = -lean;
  group.add(torso);

  torso.add(box(0.38 * scaleX, torsoH, 0.23, top, 0, torsoH / 2, 0));
  // 셔츠 깃과 단추 여밈
  torso.add(box(0.11 * scaleX, torsoH * 0.74, 0.018, shirt, 0, torsoH * 0.52, -0.116));
  torso.add(box(0.14 * scaleX, 0.05, 0.02, shirt, 0, torsoH - 0.012, -0.112));
  torso.add(box(0.04, torsoH * 0.34, 0.012, dark, 0, torsoH * 0.72, -0.128));
  torso.add(box(0.13 * scaleX, 0.035, 0.012, shirt, 0, 0.02, -0.116));

  // 목
  torso.add(box(0.095, 0.09, 0.095, skin, 0, torsoH + 0.02, 0));

  // 머리
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, torsoH + 0.035, 0);
  head.rotation.x = -profile.bow;
  torso.add(head);

  const headW = 0.235 * profile.headScale;
  const headH = 0.245 * profile.headScale;
  const headD = 0.225 * profile.headScale;

  head.add(box(headW, headH, headD, skin, 0, headH * 0.42, 0));
  head.add(box(0.035, 0.06, 0.03, skin, -headW * 0.52, headH * 0.42, 0.01));
  head.add(box(0.035, 0.06, 0.03, skin, headW * 0.52, headH * 0.42, 0.01));

  // 눈 · 눈썹 · 코 · 입
  const faceZ = -headD * 0.5 - 0.004;
  for (const side of [-1, 1]) {
    head.add(box(0.026, 0.015, 0.008, eye, side * headW * 0.22, headH * 0.46, faceZ));
    head.add(box(0.045, 0.011, 0.008, hair, side * headW * 0.22, headH * 0.58, faceZ));
  }
  head.add(box(0.035, 0.05, 0.03, skin, 0, headH * 0.38, faceZ - 0.008));
  head.add(box(0.055, 0.012, 0.008, mouth, 0, headH * 0.27, faceZ));

  addHair(head, profile.hairStyle, hair, headW, headH, headD);
  if (profile.glasses) addGlasses(head, headW, headH, headD);

  // 팔: 어깨에서 앞으로 뻗어 책상 위 손 위치에 닿도록 각도를 계산한다.
  const shoulderLocalY = torsoH - 0.075;
  const shoulderWorldY =
    0.63 + shoulderLocalY * Math.cos(lean) - 0.005 * Math.sin(lean);
  // 팔꿈치를 살짝 굽힌 상태까지 감안해 손이 책상 상판(0.78m) 바로 위에 오도록 맞춘다.
  const targetHandY = 0.745;
  const armLength = 0.59;
  const worldArmAngle = Math.acos(
    THREE.MathUtils.clamp((shoulderWorldY - targetHandY) / armLength, 0.2, 0.98),
  );
  const shoulderAngle = worldArmAngle + lean;

  const buildArm = (side: number) => {
    const label = side === 1 ? 'right' : 'left';
    const shoulder = new THREE.Group();
    shoulder.name = `${label}Arm`;
    shoulder.position.set(side * (0.19 * scaleX + 0.032), shoulderLocalY, 0.006);
    shoulder.rotation.x = shoulderAngle;
    shoulder.rotation.z = side * 0.06;
    shoulder.add(box(0.115, 0.29, 0.145, top, 0, -0.145, 0));
    shoulder.add(box(0.12, 0.035, 0.15, shirt, 0, -0.284, 0));

    const elbow = new THREE.Group();
    elbow.name = `${label}Elbow`;
    elbow.position.set(0, -0.29, 0);
    elbow.rotation.x = 0.16;
    elbow.add(box(0.105, 0.26, 0.12, top, 0, -0.13, 0));
    elbow.add(box(0.09, 0.08, 0.10, shirt, 0, -0.263, 0));

    const hand = box(0.072, 0.062, 0.11, skin, 0, -0.305, -0.012);
    hand.name = `${label}Hand`;
    elbow.add(hand);

    torso.add(shoulder);
    shoulder.add(elbow);
    return { shoulder, elbow, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 부정행위 소품: 평소에는 숨겨 두고 해당 행동 중에만 보인다.
  const phone = buildPhone();
  phone.visible = false;
  rightArm.hand.add(phone);

  const cheatSheet = buildCheatSheet();
  cheatSheet.visible = false;
  leftArm.hand.add(cheatSheet);

  const headBase = -profile.bow;
  const rightElbowBase = rightArm.elbow.rotation.x;
  const leftElbowBase = leftArm.elbow.rotation.x;
  let t = profile.phase;

  let cheatPose: CheatPose | null = null;
  let lastCheatPose: CheatPose | null = null;
  let cheatBlend = 0;

  return {
    group,
    profile,
    setCheatPose(pose) {
      cheatPose = pose;
      if (pose) lastCheatPose = pose;
    },
    update(dt) {
      if (dt <= 0) return;
      t += dt;

      const stroke = Math.sin(t * profile.writeSpeed * 2.6 + profile.phase);
      const slow = Math.sin(t * 0.65 + profile.phase * 0.7);
      const effort = 0.5 + 0.5 * Math.sin(t * 0.31 + profile.phase * 1.3);

      // 기본 응시 자세 (책상 위에서 필기)
      const base = {
        headX: headBase + slow * 0.012 + stroke * 0.008,
        headY: 0,
        headZ: slow * 0.008,
        torsoX: -lean + Math.sin(t * 0.9 + profile.phase) * 0.005,
        torsoY: 0,
        torsoZ: Math.sin(t * 0.43 + profile.phase) * 0.004,
        rightShoulderX: shoulderAngle,
        rightShoulderZ: 0.06,
        rightElbowX:
          rightElbowBase +
          (0.02 + effort * 0.035) * profile.writeIntensity +
          stroke * 0.018 * profile.writeIntensity,
        rightElbowZ: stroke * 0.028 * profile.writeIntensity,
        leftShoulderX: shoulderAngle,
        leftShoulderZ: -0.06,
        leftElbowX: leftElbowBase - 0.045 + slow * 0.012,
        leftElbowZ: -0.02 + slow * 0.01,
        handY: -0.305 + Math.abs(stroke) * 0.005,
      };

      // 부정행위 진입/복귀는 블렌딩으로 처리해 자세가 튀지 않게 한다.
      cheatBlend = damp(cheatBlend, cheatPose ? 1 : 0, cheatPose ? 4.2 : 2.6, dt);

      const active = cheatPose ?? lastCheatPose;
      let target = base;
      if (active && cheatBlend > 0.0005) {
        const ct = active.time;
        const cheatTorsoX = -lean + 0.03;

        if (active.kind === 'phone') {
          // 책상 아래에서 오른손으로 휴대전화를 확인한다.
          target = {
            ...base,
            headX: headBase - 0.32 + Math.sin(ct * 1.3) * 0.02,
            headY: -0.07 + Math.sin(ct * 0.55) * 0.015,
            headZ: Math.sin(ct * 0.9) * 0.012,
            torsoX: cheatTorsoX,
            rightShoulderX: 0.36,
            rightElbowX: 0.72 + Math.sin(ct * 1.5) * 0.035,
            rightElbowZ: 0,
            leftElbowX: leftElbowBase - 0.06,
            handY: -0.305,
          };
        } else if (active.kind === 'note') {
          // 왼손으로 메모지를 꺼내 내려다본다.
          target = {
            ...base,
            headX: headBase - 0.26 + Math.sin(ct * 1.1) * 0.02,
            headY: 0.14 + Math.sin(ct * 0.7) * 0.02,
            headZ: 0.02 + Math.sin(ct * 0.9) * 0.01,
            torsoX: cheatTorsoX,
            leftShoulderX: 0.92,
            leftElbowX: 0.82 + Math.sin(ct * 1.2) * 0.03,
            leftElbowZ: 0,
            rightElbowX: rightElbowBase + 0.02 + Math.sin(ct * 2.4) * 0.015,
            handY: -0.305,
          };
        } else {
          // 옆 학생의 시험지를 훔쳐본다.
          const side = active.side;
          target = {
            ...base,
            headX: headBase - 0.09 + Math.sin(ct * 2.1) * 0.018,
            headY: -side * 0.52 + Math.sin(ct * 1.4) * 0.035,
            headZ: -side * 0.05,
            torsoX: -lean + 0.02,
            torsoY: -side * 0.16,
            torsoZ: -side * 0.02,
            rightElbowX: rightElbowBase + 0.05,
            leftElbowX: leftElbowBase - 0.02,
          };
        }
      }

      const m = cheatBlend;
      const mix = (from: number, to: number) => from + (to - from) * m;

      head.rotation.x = mix(base.headX, target.headX);
      head.rotation.y = mix(base.headY, target.headY);
      head.rotation.z = mix(base.headZ, target.headZ);
      torso.rotation.x = mix(base.torsoX, target.torsoX);
      torso.rotation.y = mix(base.torsoY, target.torsoY);
      torso.rotation.z = mix(base.torsoZ, target.torsoZ);

      rightArm.shoulder.rotation.x = mix(base.rightShoulderX, target.rightShoulderX);
      rightArm.shoulder.rotation.z = mix(base.rightShoulderZ, target.rightShoulderZ);
      rightArm.elbow.rotation.x = mix(base.rightElbowX, target.rightElbowX);
      rightArm.elbow.rotation.z = mix(base.rightElbowZ, target.rightElbowZ);

      leftArm.shoulder.rotation.x = mix(base.leftShoulderX, target.leftShoulderX);
      leftArm.shoulder.rotation.z = mix(base.leftShoulderZ, target.leftShoulderZ);
      leftArm.elbow.rotation.x = mix(base.leftElbowX, target.leftElbowX);
      leftArm.elbow.rotation.z = mix(base.leftElbowZ, target.leftElbowZ);

      rightArm.hand.position.y = mix(base.handY, target.handY);

      const kind = lastCheatPose?.kind ?? null;
      phone.visible = kind === 'phone' && cheatBlend > 0.12;
      cheatSheet.visible = kind === 'note' && cheatBlend > 0.12;

      // 소품은 블렌딩에 맞춰 작게 나타났다가 커지도록 해 갑작스러운 등장을 막는다.
      const propScale = Math.min(1, Math.max(0.001, (cheatBlend - 0.1) / 0.5));
      phone.scale.setScalar(propScale);
      cheatSheet.scale.setScalar(propScale);
    },
  };
}
