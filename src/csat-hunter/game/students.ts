import * as THREE from 'three';
import {
  CHAIR_OFFSET_Z,
  DESKS_PER_ROW,
  DESK_XS,
  DESK_ZS,
} from './classroom';
import {
  createStudentNpc,
  type StudentNpc,
  type StudentProfile,
} from './studentNpc';
import { CheatBehavior, type CheatStatus } from './cheating';

/** 12개 책상 중 비워 둘 자리 (0부터 시작, 왼쪽 위 → 오른쪽 아래 순서). */
export const EMPTY_DESKS = [4, 11];

export interface PlacedStudent {
  npc: StudentNpc;
  deskIndex: number;
  row: number;
  col: number;
  seatX: number;
  seatZ: number;
  /** 이 학생의 부정행위 상태 머신. null이면 부정행위를 하지 않는다. */
  behavior: CheatBehavior | null;
}

export interface StudentCheatSnapshot {
  studentId: string;
  deskIndex: number;
  status: CheatStatus | null;
}

export interface StudentSystem {
  group: THREE.Group;
  students: PlacedStudent[];
  update(dt: number): void;
  /** 학생별 부정행위 상태 스냅샷. 이후 적발/추적 시스템에서 사용한다. */
  getCheatStatuses(): StudentCheatSnapshot[];
}

const PROFILES: StudentProfile[] = [
  {
    id: 'S01',
    name: '수험생 01',
    skin: '#e8b78f',
    hair: '#171412',
    top: '#263852',
    shirt: '#f1eee4',
    trousers: '#232833',
    shoes: '#14161a',
    hairStyle: 'short',
    glasses: false,
    torsoHeight: 0.445,
    shoulderWidth: 1.0,
    headScale: 1.0,
    lean: 0.1,
    bow: 0.32,
    writeSpeed: 1.05,
    writeIntensity: 0.9,
    phase: 0.4,
    cheat: null,
  },
  {
    id: 'S02',
    name: '수험생 02',
    skin: '#f0c6a0',
    hair: '#211a15',
    top: '#414857',
    shirt: '#eef0f2',
    trousers: '#2a2f38',
    shoes: '#1b1d22',
    hairStyle: 'side',
    glasses: true,
    torsoHeight: 0.43,
    shoulderWidth: 0.96,
    headScale: 0.98,
    lean: 0.12,
    bow: 0.3,
    writeSpeed: 0.92,
    writeIntensity: 1.0,
    phase: 1.9,
    cheat: {
      kind: 'phone',
      firstDelay: [4, 9],
      duration: [4, 7],
      cooldown: [10, 20],
    },
  },
  {
    id: 'S03',
    name: '수험생 03',
    skin: '#dfae86',
    hair: '#100e0d',
    top: '#c9bda6',
    shirt: '#ffffff',
    trousers: '#39404a',
    shoes: '#25282e',
    hairStyle: 'bob',
    glasses: false,
    torsoHeight: 0.415,
    shoulderWidth: 0.93,
    headScale: 0.97,
    lean: 0.14,
    bow: 0.38,
    writeSpeed: 1.15,
    writeIntensity: 0.7,
    phase: 3.1,
    cheat: {
      kind: 'peek',
      side: -1,
      firstDelay: [7, 13],
      duration: [3.5, 6],
      cooldown: [9, 18],
    },
  },
  {
    id: 'S04',
    name: '수험생 04',
    skin: '#e6b78f',
    hair: '#2a2019',
    top: '#5b4a38',
    shirt: '#f3f0e8',
    trousers: '#2c313b',
    shoes: '#e6e2d8',
    hairStyle: 'ponytail',
    glasses: false,
    torsoHeight: 0.465,
    shoulderWidth: 1.05,
    headScale: 1.02,
    lean: 0.08,
    bow: 0.26,
    writeSpeed: 1.0,
    writeIntensity: 1.1,
    phase: 4.0,
    cheat: null,
  },
  {
    id: 'S05',
    name: '수험생 05',
    skin: '#f2c9a5',
    hair: '#171412',
    top: '#2c3340',
    shirt: '#dfe6ee',
    trousers: '#262b34',
    shoes: '#191b1f',
    hairStyle: 'bun',
    glasses: true,
    torsoHeight: 0.425,
    shoulderWidth: 0.9,
    headScale: 1.04,
    lean: 0.11,
    bow: 0.34,
    writeSpeed: 0.85,
    writeIntensity: 0.8,
    phase: 5.2,
    cheat: {
      kind: 'note',
      firstDelay: [5, 11],
      duration: [4, 7.5],
      cooldown: [11, 22],
    },
  },
  {
    id: 'S06',
    name: '수험생 06',
    skin: '#dca77e',
    hair: '#1c1613',
    top: '#364257',
    shirt: '#f4f2e8',
    trousers: '#30353f',
    shoes: '#22252b',
    hairStyle: 'bangs',
    glasses: false,
    torsoHeight: 0.45,
    shoulderWidth: 1.02,
    headScale: 0.99,
    lean: 0.13,
    bow: 0.31,
    writeSpeed: 1.2,
    writeIntensity: 0.95,
    phase: 0.9,
    cheat: null,
  },
  {
    id: 'S07',
    name: '수험생 07',
    skin: '#e9ba93',
    hair: '#24201c',
    top: '#6b5c4b',
    shirt: '#ffffff',
    trousers: '#2b2e36',
    shoes: '#1c1e22',
    hairStyle: 'short',
    glasses: false,
    torsoHeight: 0.44,
    shoulderWidth: 0.98,
    headScale: 1.01,
    lean: 0.09,
    bow: 0.28,
    writeSpeed: 0.95,
    writeIntensity: 1.15,
    phase: 2.4,
    cheat: {
      kind: 'phone',
      firstDelay: [8, 15],
      duration: [3.5, 6.5],
      cooldown: [10, 21],
    },
  },
  {
    id: 'S08',
    name: '수험생 08',
    skin: '#f0c09a',
    hair: '#0f0d0c',
    top: '#2a3a4a',
    shirt: '#e9edf2',
    trousers: '#21262e',
    shoes: '#26282d',
    hairStyle: 'bob',
    glasses: true,
    torsoHeight: 0.435,
    shoulderWidth: 0.95,
    headScale: 1.03,
    lean: 0.12,
    bow: 0.36,
    writeSpeed: 1.08,
    writeIntensity: 0.75,
    phase: 3.6,
    cheat: {
      kind: 'peek',
      side: 1,
      firstDelay: [3, 8],
      duration: [3, 6],
      cooldown: [8, 17],
    },
  },
  {
    id: 'S09',
    name: '수험생 09',
    skin: '#e2b088',
    hair: '#1f1915',
    top: '#4a4e58',
    shirt: '#f6f3ea',
    trousers: '#343943',
    shoes: '#d8d5cc',
    hairStyle: 'ponytail',
    glasses: false,
    torsoHeight: 0.455,
    shoulderWidth: 1.04,
    headScale: 0.98,
    lean: 0.1,
    bow: 0.3,
    writeSpeed: 0.88,
    writeIntensity: 0.85,
    phase: 4.8,
    cheat: null,
  },
  {
    id: 'S10',
    name: '수험생 10',
    skin: '#ecc19b',
    hair: '#191512',
    top: '#3b3f47',
    shirt: '#ffffff',
    trousers: '#2f343d',
    shoes: '#1a1c20',
    hairStyle: 'side',
    glasses: false,
    torsoHeight: 0.425,
    shoulderWidth: 0.92,
    headScale: 1.0,
    lean: 0.15,
    bow: 0.4,
    writeSpeed: 1.25,
    writeIntensity: 0.6,
    phase: 5.9,
    cheat: {
      kind: 'note',
      firstDelay: [9, 16],
      duration: [4, 7],
      cooldown: [12, 23],
    },
  },
];

/**
 * 교실 책상 배열에 맞춰 10명의 학생을 앉힌다.
 * 책상·의자 좌표는 classroom.ts의 상수를 그대로 사용하므로 구조가 바뀌어도 함께 따라간다.
 * 이후 학생별 행동/부정행위 패턴은 PlacedStudent.npc.profile 을 확장해 붙이면 된다.
 */
export function createStudentSystem(): StudentSystem {
  const group = new THREE.Group();
  const students: PlacedStudent[] = [];
  const empty = new Set(EMPTY_DESKS);
  let profileIndex = 0;

  DESK_ZS.forEach((deskZ, row) => {
    DESK_XS.forEach((deskX, col) => {
      const deskIndex = row * DESKS_PER_ROW + col;
      if (empty.has(deskIndex)) return;

      const profile = PROFILES[profileIndex % PROFILES.length];
      profileIndex += 1;

      const npc = createStudentNpc(profile);
      const seatX = deskX;
      const seatZ = deskZ + CHAIR_OFFSET_Z;

      npc.group.position.set(seatX, 0, seatZ);
      npc.group.rotation.y = 0; // 칠판(-Z)을 바라보는 방향
      group.add(npc.group);

      const behavior = profile.cheat ? new CheatBehavior(profile.cheat) : null;

      students.push({ npc, deskIndex, row, col, seatX, seatZ, behavior });
    });
  });

  return {
    group,
    students,
    update(dt: number) {
      for (const student of students) {
        const pose = student.behavior ? student.behavior.update(dt) : null;
        student.npc.setCheatPose(pose);
        student.npc.update(dt);
      }
    },
    getCheatStatuses() {
      return students.map((student) => ({
        studentId: student.npc.profile.id,
        deskIndex: student.deskIndex,
        status: student.behavior ? student.behavior.getStatus() : null,
      }));
    },
  };
}
