import * as THREE from 'three';

export interface CollisionBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Classroom {
  group: THREE.Group;
  colliders: CollisionBox[];
}

export const ROOM_BOUNDS = {
  minX: -6.6,
  maxX: 6.6,
  minZ: -4.6,
  maxZ: 4.6,
};

/** 학생 책상 배치. 학생 NPC도 같은 좌표를 사용하므로 교실과 항상 일치한다. */
export const DESK_XS = [-4.2, -1.4, 1.4, 4.2];
export const DESK_ZS = [-1.7, 0.9, 3.5];
/** 책상 중심에서 의자 중심까지의 거리 (뒤쪽) */
export const CHAIR_OFFSET_Z = 0.86;
export const DESKS_PER_ROW = DESK_XS.length;

const ROOM_WIDTH = 14;
const ROOM_DEPTH = 10;
const ROOM_HEIGHT = 3.4;

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function plane(
  w: number,
  h: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotationY = 0,
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  return mesh;
}

function buildFloorTexture() {
  const texture = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#c9c1b1';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i += 1) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const alpha = 0.018 + Math.random() * 0.035;
      ctx.fillStyle = `rgba(83, 72, 58, ${alpha})`;
      ctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    ctx.strokeStyle = 'rgba(137, 126, 109, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 5);
  return texture;
}

function buildWoodTexture() {
  const texture = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#b6814f';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 80; i += 1) {
      const y = Math.random() * 256;
      ctx.strokeStyle = `rgba(${70 + Math.random() * 45}, ${43 + Math.random() * 30}, 25, ${0.08 + Math.random() * 0.16})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(70, y + 6, 170, y - 5, 256, y + 3);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 225, 175, 0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i += 1) {
      const y = 8 + i * 21;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y + 4);
      ctx.stroke();
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  return texture;
}

function buildBlackboardTexture() {
  return canvasTexture(1024, 280, (ctx) => {
    ctx.fillStyle = '#224b3e';
    ctx.fillRect(0, 0, 1024, 280);
    ctx.strokeStyle = '#17362d';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 1006, 262);
    ctx.fillStyle = 'rgba(227, 239, 224, 0.9)';
    ctx.textAlign = 'center';
    ctx.font = 'bold 50px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('2026학년도 대학수학능력시험', 512, 92);
    ctx.font = 'bold 30px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillStyle = 'rgba(227, 239, 224, 0.72)';
    ctx.fillText('시험 시간  08:40  ~  10:00      수험 번호  ____', 512, 154);
    ctx.font = '24px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('차분하게, 끝까지 최선을 다하세요.', 512, 207);
    ctx.strokeStyle = 'rgba(227, 239, 224, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(264, 235);
    ctx.lineTo(760, 235);
    ctx.stroke();
  });
}

function buildClockTexture() {
  return canvasTexture(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = '#f4f0e4';
    ctx.beginPath();
    ctx.arc(128, 128, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b3a36';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#3b3a36';
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const inner = i % 3 === 0 ? 82 : 94;
      ctx.beginPath();
      ctx.arc(128 + Math.sin(angle) * inner, 128 - Math.cos(angle) * inner, i % 3 === 0 ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#2b2a27';
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.sin(-0.35) * 54, 128 - Math.cos(-0.35) * 54);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.sin(1.25) * 82, 128 - Math.cos(1.25) * 82);
    ctx.stroke();
    ctx.fillStyle = '#9b2f3a';
    ctx.beginPath();
    ctx.arc(128, 128, 7, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** 창문 3개의 월드 Z 위치. addWindow와 파노라마 매핑이 같은 값을 사용한다. */
const WINDOW_CENTERS_Z = [-3, 0, 3];
/** 창문 평면 하나의 크기 (addWindow의 plane과 동일). */
const WINDOW_PLANE_WIDTH = 2.45;
const WINDOW_PLANE_HEIGHT = 1.48;
/** 창문 3개가 이어서 보여 주는 외부 파노라마의 전체 폭. */
const WINDOW_PANORAMA_SPAN = 8.45;
/** 사진 위쪽에서부터 잘라 보여 줄 구간의 시작 비율 (0 = 사진 맨 위). */
const WINDOW_PHOTO_TOP = 0.32;
/** 창문 밖 배경으로 사용하는 아파트 파노라마 사진. */
const WINDOW_PHOTO_URL = new URL(
  '../assets/apartment-window-view.jpg',
  import.meta.url,
).href;

/**
 * 아파트 사진을 창문 하나에 매핑한다.
 * 세 창문이 하나의 이어진 외부 공간으로 보이도록 월드 Z 위치에 따라
 * 사진의 가로 구간을 나누고, 사진 비율이 유지되는 세로 구간만 잘라 쓴다.
 */
function configureWindowTexture(texture: THREE.Texture, z: number, aspect: number) {
  const repeatX = WINDOW_PLANE_WIDTH / WINDOW_PANORAMA_SPAN;
  // 사진 전체 폭을 파노라마 폭에 맞출 때의 사진 높이(월드 단위)
  const photoWorldHeight = WINDOW_PANORAMA_SPAN / aspect;
  const repeatY = WINDOW_PLANE_HEIGHT / photoWorldHeight;

  // 플레인 로컬 +X는 월드 -Z를 향하므로, 월드 +Z에서 -Z로 갈수록
  // 사진의 왼쪽에서 오른쪽으로 읽히도록 오프셋을 잡는다.
  const offsetX =
    (WINDOW_PANORAMA_SPAN / 2 - z - WINDOW_PLANE_WIDTH / 2) / WINDOW_PANORAMA_SPAN;
  const offsetY = 1 - WINDOW_PHOTO_TOP - repeatY;

  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.offset.set(offsetX, offsetY);
}

function buildWindowTexture(z: number) {
  // 사진이 준비되기 전 아주 잠깐 보이는 하늘색 바탕.
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 4);
    sky.addColorStop(0, '#b8d4e4');
    sky.addColorStop(1, '#e6edf1');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 4, 4);
  }

  const texture = new THREE.Texture<HTMLCanvasElement | HTMLImageElement>(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  configureWindowTexture(texture, z, canvas.width / canvas.height);
  texture.needsUpdate = true;

  // 실제 배경 사진은 비동기로 로드한 뒤 같은 텍스처에 교체한다.
  const image = new Image();
  image.onload = () => {
    texture.image = image;
    configureWindowTexture(texture, z, image.naturalWidth / image.naturalHeight);
    texture.needsUpdate = true;
  };
  image.src = WINDOW_PHOTO_URL;

  return texture;
}

function buildPosterTexture() {
  return canvasTexture(512, 360, (ctx) => {
    ctx.fillStyle = '#f4f0e4';
    ctx.fillRect(0, 0, 512, 360);
    ctx.strokeStyle = '#d6cdbd';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 488, 336);
    ctx.fillStyle = '#2d3d52';
    ctx.textAlign = 'left';
    ctx.font = 'bold 42px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('수험생 유의사항', 38, 82);
    ctx.fillStyle = '#43515f';
    ctx.font = '25px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    const lines = [
      '1. 시험 시작 전 좌석을 확인하세요.',
      '2. 전자기기는 반드시 전원을 끄세요.',
      '3. 시험 중에는 자리를 이동할 수 없습니다.',
      '4. 감독관의 안내에 따라 주세요.',
    ];
    lines.forEach((line, index) => {
      ctx.fillText(line, 40, 143 + index * 42);
    });
    ctx.fillStyle = '#9b2f3a';
    ctx.fillRect(38, 312, 126, 5);
  });
}

function addWindow(
  group: THREE.Group,
  windowTexture: THREE.Texture,
  frameMaterial: THREE.Material,
  z: number,
) {
  const windowMaterial = new THREE.MeshBasicMaterial({ map: windowTexture, toneMapped: false });
  group.add(plane(2.45, 1.48, windowMaterial, -6.885, 2.02, z, Math.PI / 2));

  group.add(box(0.09, 0.08, 2.68, frameMaterial, -6.79, 2.8, z));
  group.add(box(0.09, 0.08, 2.68, frameMaterial, -6.79, 1.24, z));
  group.add(box(0.09, 1.64, 0.09, frameMaterial, -6.79, 2.02, z - 1.3));
  group.add(box(0.09, 1.64, 0.09, frameMaterial, -6.79, 2.02, z + 1.3));
  group.add(box(0.08, 1.56, 0.06, frameMaterial, -6.79, 2.02, z));
  group.add(box(0.14, 0.1, 2.72, frameMaterial, -6.76, 1.2, z));
}

export function createClassroom(): Classroom {
  const group = new THREE.Group();
  const colliders: CollisionBox[] = [];
  const textures = {
    floor: buildFloorTexture(),
    wood: buildWoodTexture(),
    board: buildBlackboardTexture(),
    clock: buildClockTexture(),
    window: WINDOW_CENTERS_Z.map((z) => buildWindowTexture(z)),
    poster: buildPosterTexture(),
  };

  const wallMaterial = new THREE.MeshStandardMaterial({ color: '#ddd6c7', roughness: 0.94 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: '#8b7964', roughness: 0.82 });
  const ceilingMaterial = new THREE.MeshStandardMaterial({ color: '#eee9dd', roughness: 0.95 });
  const floorMaterial = new THREE.MeshStandardMaterial({
    map: textures.floor,
    roughness: 0.78,
    metalness: 0.02,
  });
  const woodMaterial = new THREE.MeshStandardMaterial({
    map: textures.wood,
    color: '#d4a26a',
    roughness: 0.6,
    metalness: 0.02,
  });
  const darkWoodMaterial = new THREE.MeshStandardMaterial({
    map: textures.wood,
    color: '#6e4c32',
    roughness: 0.72,
  });
  const chairMaterial = new THREE.MeshStandardMaterial({
    map: textures.wood,
    color: '#8e7150',
    roughness: 0.75,
  });
  const metalMaterial = new THREE.MeshStandardMaterial({
    color: '#59616b',
    roughness: 0.45,
    metalness: 0.55,
  });
  const boardFrameMaterial = new THREE.MeshStandardMaterial({ color: '#4f3827', roughness: 0.65 });
  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#b9afa0', roughness: 0.7 });
  const paperMaterial = new THREE.MeshStandardMaterial({ color: '#f5f0df', roughness: 0.9 });
  const lightPanelMaterial = new THREE.MeshBasicMaterial({ color: '#fff7dc', toneMapped: false });
  const doorMaterial = new THREE.MeshStandardMaterial({ color: '#7b5131', roughness: 0.67 });
  const handleMaterial = new THREE.MeshStandardMaterial({
    color: '#c1a466',
    roughness: 0.34,
    metalness: 0.72,
  });

  // 바닥 · 천장 · 벽
  group.add(box(ROOM_WIDTH, 0.12, ROOM_DEPTH, floorMaterial, 0, -0.06, 0, false));
  group.add(box(ROOM_WIDTH, 0.16, ROOM_DEPTH, ceilingMaterial, 0, ROOM_HEIGHT + 0.08, 0, false));
  group.add(box(ROOM_WIDTH, ROOM_HEIGHT, 0.2, wallMaterial, 0, ROOM_HEIGHT / 2, -5, false));
  group.add(box(ROOM_WIDTH, ROOM_HEIGHT, 0.2, wallMaterial, 0, ROOM_HEIGHT / 2, 5, false));
  group.add(box(0.2, ROOM_HEIGHT, ROOM_DEPTH, wallMaterial, -7, ROOM_HEIGHT / 2, 0, false));
  group.add(box(0.2, ROOM_HEIGHT, ROOM_DEPTH, wallMaterial, 7, ROOM_HEIGHT / 2, 0, false));

  // 걸레받이와 천장 몰딩
  group.add(box(ROOM_WIDTH, 0.18, 0.05, trimMaterial, 0, 0.09, -4.88, false));
  group.add(box(ROOM_WIDTH, 0.18, 0.05, trimMaterial, 0, 0.09, 4.88, false));
  group.add(box(0.05, 0.18, ROOM_DEPTH, trimMaterial, -6.88, 0.09, 0, false));
  group.add(box(0.05, 0.18, ROOM_DEPTH, trimMaterial, 6.88, 0.09, 0, false));
  group.add(box(ROOM_WIDTH, 0.1, 0.08, trimMaterial, 0, 3.34, -4.87, false));
  group.add(box(ROOM_WIDTH, 0.1, 0.08, trimMaterial, 0, 3.34, 4.87, false));

  // 창문 3개: 같은 아파트 파노라마 사진을 하나의 외부 공간처럼 이어서 보여 준다.
  WINDOW_CENTERS_Z.forEach((z, index) => {
    addWindow(group, textures.window[index], frameMaterial, z);
  });

  // 칠판
  group.add(box(6.9, 2.0, 0.12, boardFrameMaterial, 0, 1.78, -4.86));
  const boardMaterial = new THREE.MeshStandardMaterial({ map: textures.board, roughness: 0.86 });
  group.add(plane(6.55, 1.8, boardMaterial, 0, 1.78, -4.79));
  group.add(box(6.7, 0.08, 0.22, darkWoodMaterial, 0, 0.86, -4.7));
  group.add(box(0.18, 0.04, 0.04, paperMaterial, -2.2, 0.92, -4.73, false));
  group.add(box(0.18, 0.04, 0.04, paperMaterial, -1.96, 0.92, -4.73, false));
  group.add(box(0.05, 0.03, 0.03, paperMaterial, 1.85, 0.92, -4.73, false));

  // 시계
  group.add(plane(0.9, 0.9, new THREE.MeshBasicMaterial({ color: '#f4f0e4', toneMapped: false }), 4.8, 2.92, -4.87));
  group.add(plane(0.82, 0.82, new THREE.MeshBasicMaterial({ map: textures.clock, transparent: true }), 4.8, 2.92, -4.855));
  group.add(new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.46, 48),
    new THREE.MeshBasicMaterial({ color: '#373530', side: THREE.DoubleSide, toneMapped: false }),
  ).translateX(4.8).translateY(2.92).translateZ(-4.845));

  // 출입문
  group.add(box(0.1, 2.25, 1.42, frameMaterial, 6.83, 1.125, 3.45));
  group.add(box(0.08, 2.08, 1.16, doorMaterial, 6.78, 1.04, 3.45));
  group.add(box(0.03, 0.38, 0.55, new THREE.MeshStandardMaterial({ color: '#8f6b43', roughness: 0.7 }), 6.73, 1.7, 3.45));
  group.add(new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 16, 12),
    handleMaterial,
  ).translateX(6.86).translateY(1.04).translateZ(2.98));
  const exitSignTexture = canvasTexture(256, 96, (ctx) => {
    ctx.fillStyle = '#1d5c42';
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = '#f0f5de';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('출입문', 128, 61);
  });
  group.add(box(0.04, 0.28, 0.74, new THREE.MeshBasicMaterial({ map: exitSignTexture, toneMapped: false }), 6.82, 2.4, 3.45));

  // 수험생 유의사항 게시물
  group.add(plane(1.25, 0.9, new THREE.MeshBasicMaterial({ map: textures.poster }), -5.45, 2.1, -4.87));

  // 천장 형광등
  for (const x of [-3.6, 3.6]) {
    for (const z of [-2.15, 2.15]) {
      group.add(box(1.5, 0.045, 0.48, lightPanelMaterial, x, 3.34, z, false));
      group.add(box(1.62, 0.06, 0.56, frameMaterial, x, 3.37, z, false));
    }
  }

  // 학생 책상 12개 + 의자
  for (let row = 0; row < DESK_ZS.length; row += 1) {
    for (let col = 0; col < DESK_XS.length; col += 1) {
      const x = DESK_XS[col];
      const z = DESK_ZS[row];
      const number = row * DESKS_PER_ROW + col + 1;

      const desk = new THREE.Group();
      desk.position.set(x, 0, z);

      // 책상 상판
      desk.add(box(1.12, 0.07, 0.62, woodMaterial, 0, 0.78, 0));
      // 책상 앞막이 · 서랍
      desk.add(box(1.03, 0.3, 0.05, woodMaterial, 0, 0.58, -0.285));
      desk.add(box(0.92, 0.22, 0.42, darkWoodMaterial, 0, 0.56, 0.02));
      // 다리
      for (const lx of [-0.48, 0.48]) {
        for (const lz of [-0.22, 0.22]) {
          desk.add(box(0.055, 0.74, 0.055, metalMaterial, lx, 0.38, lz));
        }
      }

      // 시험지
      desk.add(box(0.34, 0.008, 0.46, paperMaterial, -0.16, 0.82, 0.04, false));
      desk.add(box(0.24, 0.009, 0.34, paperMaterial, 0.25, 0.822, -0.02, false));
      // 연필
      const pencil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: '#d9a52d', roughness: 0.65 }),
      );
      pencil.rotation.z = Math.PI / 2;
      pencil.position.set(0.25, 0.837, 0.18);
      pencil.castShadow = true;
      desk.add(pencil);

      // 수험번호 카드
      desk.add(box(0.2, 0.11, 0.02, paperMaterial, 0, 0.83, -0.31, false));
      desk.add(box(0.02, 0.09, 0.012, new THREE.MeshBasicMaterial({ color: '#38546a' }), 0, 0.83, -0.322, false));

      // 의자
      const chair = new THREE.Group();
      chair.position.set(0, 0, CHAIR_OFFSET_Z);
      chair.add(box(0.48, 0.07, 0.44, chairMaterial, 0, 0.46, 0));
      chair.add(box(0.48, 0.5, 0.07, chairMaterial, 0, 0.72, 0.24));
      for (const lx of [-0.18, 0.18]) {
        for (const lz of [-0.15, 0.15]) {
          chair.add(box(0.045, 0.44, 0.045, metalMaterial, lx, 0.22, lz));
        }
      }
      desk.add(chair);

      // 간단한 수험번호 표시 천
      const cardTexture = canvasTexture(128, 96, (ctx) => {
        ctx.fillStyle = '#f9f5e9';
        ctx.fillRect(0, 0, 128, 96);
        ctx.fillStyle = '#35495c';
        ctx.textAlign = 'center';
        ctx.font = 'bold 30px "Malgun Gothic", sans-serif';
        ctx.fillText(`수험 ${String(number).padStart(2, '0')}`, 64, 58);
      });
      desk.add(plane(0.19, 0.14, new THREE.MeshBasicMaterial({ map: cardTexture }), 0, 0.84, -0.323));

      group.add(desk);
      colliders.push({
        minX: x - 0.61,
        maxX: x + 0.61,
        minZ: z - 0.37,
        maxZ: z + 1.07,
      });
    }
  }

  // 교탁과 교사 의자
  const teacherDesk = new THREE.Group();
  teacherDesk.position.set(4.8, 0, -3.9);
  teacherDesk.add(box(2.0, 0.09, 0.82, woodMaterial, 0, 0.8, 0));
  teacherDesk.add(box(1.9, 0.62, 0.06, woodMaterial, 0, 0.49, -0.38));
  teacherDesk.add(box(1.86, 0.2, 0.7, darkWoodMaterial, 0, 0.66, 0.05));
  for (const lx of [-0.84, 0.84]) {
    for (const lz of [-0.31, 0.31]) {
      teacherDesk.add(box(0.07, 0.82, 0.07, metalMaterial, lx, 0.41, lz));
    }
  }
  teacherDesk.add(box(0.38, 0.03, 0.28, paperMaterial, -0.42, 0.86, 0.03, false));
  teacherDesk.add(box(0.32, 0.03, 0.24, paperMaterial, 0.2, 0.86, 0.08, false));
  const teacherChair = new THREE.Group();
  teacherChair.position.set(-0.05, 0, 0.9);
  teacherChair.add(box(0.52, 0.08, 0.48, chairMaterial, 0, 0.48, 0));
  teacherChair.add(box(0.52, 0.62, 0.08, chairMaterial, 0, 0.81, 0.27));
  for (const lx of [-0.2, 0.2]) {
    for (const lz of [-0.17, 0.17]) {
      teacherChair.add(box(0.05, 0.46, 0.05, metalMaterial, lx, 0.23, lz));
    }
  }
  teacherDesk.add(teacherChair);
  group.add(teacherDesk);
  colliders.push({ minX: 3.75, maxX: 5.85, minZ: -4.4, maxZ: -2.95 });

  return { group, colliders };
}
