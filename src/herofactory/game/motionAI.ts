import { CANVAS_SIZE, DrawingStroke } from './types';

/**
 * 플레이어가 그린 그림을 분석해 "어떻게 움직일지"를 만들어 내는 로컬 모션 AI.
 * 외부 서버 없이 획의 방향·곡률·닫힘·색만으로 걸음새와 기술 궤적을 추론한다.
 */

export type SkillPattern =
  | 'STRAIGHT'
  | 'WAVE'
  | 'SPIRAL'
  | 'HOMING'
  | 'BOOMERANG'
  | 'BOUNCE'
  | 'SPREAD';

export const SKILL_PATTERN_LABEL: Record<SkillPattern, string> = {
  STRAIGHT: '직선 돌진',
  WAVE: '물결 궤적',
  SPIRAL: '나선 회전',
  HOMING: '적 추적',
  BOOMERANG: '부메랑 회귀',
  BOUNCE: '탄성 바운드',
  SPREAD: '다중 분사',
};

export interface SketchStats {
  strokeCount: number;
  pointCount: number;
  /** 전체 획 길이 대비 시작점-끝점 직선 거리의 비율 (1에 가까울수록 곧다) */
  straightness: number;
  /** 전체 회전량을 한 바퀴(2π) 기준으로 정규화한 값. 클수록 곡선·나선에 가깝다. */
  curvature: number;
  /** 진행 방향이 얼마나 자주 뒤집히는지 (지그재그) */
  zigzag: number;
  /** 시작점과 끝점이 붙어 있는 획이 있는지 */
  closed: boolean;
  width: number;
  height: number;
  aspect: number;
  /** 점 밀도 (그림이 얼마나 빽빽한지) */
  density: number;
  /** 세로 획 비중 (-1 = 가로, 1 = 세로) */
  verticalBias: number;
  /** 좌우 균형 (1에 가까울수록 대칭) */
  symmetry: number;
  /** 가장 많이 쓴 색 */
  color: string;
  colorCount: number;
}

export interface CharacterMotion {
  /** 이동 속도 배율 */
  speedMul: number;
  /** 걸을 때 위아래로 튀는 높이(px) */
  bobAmp: number;
  /** 걸음 주기 */
  bobFreq: number;
  /** 좌우로 흔들리는 각도(rad) */
  swayAmp: number;
  /** 앞으로 기우는 각도(rad) */
  leanAmp: number;
  /** 점프 중 몸이 늘어나는 정도 */
  stretch: number;
  /** 이동 잔상 거리(px). 0이면 잔상 없음 */
  trail: number;
  /** 가만히 있을 때 숨쉬는 높이(px) */
  idleAmp: number;
  /** 기술을 쏠 때 뒤로 밀리는 거리(px) */
  recoil: number;
  /** 피격 시 젖혀지는 각도(rad) */
  flinch: number;
  /** 쓰러질 때 회전하는 비율 (1이면 완전히 눕는다) */
  fall: number;
}

export interface SkillMotion {
  pattern: SkillPattern;
  speedMul: number;
  sizePx: number;
  spinRate: number;
  waveAmp: number;
  waveFreq: number;
  /** 적을 따라가는 회전 강도 */
  homing: number;
  /** 바닥·천장에서 튕기는 힘 */
  bounce: number;
  /** 한 번에 발사되는 개수 */
  count: number;
}

export interface MotionProfile {
  element: string;
  color: string;
  summary: string;
  tags: string[];
  character: CharacterMotion;
  skill: SkillMotion;
}

const EMPTY_STATS: SketchStats = {
  strokeCount: 0,
  pointCount: 0,
  straightness: 0.5,
  curvature: 0.3,
  zigzag: 0.2,
  closed: false,
  width: 0,
  height: 0,
  aspect: 1,
  density: 0,
  verticalBias: 0,
  symmetry: 0.5,
  color: '#38bdf8',
  colorCount: 0,
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function hexToRgb(hex: string) {
  const value = hex.replace('#', '');
  if (value.length !== 6) return { r: 56, g: 189, b: 248 };
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function describeColor(hex: string): { element: string; color: string } {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;

  if (max > 236 && saturation < 0.16) return { element: '빛', color: hex };
  if (max < 64) return { element: '그림자', color: hex };
  if (saturation < 0.18) return { element: '그림자', color: hex };

  let hue = 0;
  if (max === r) hue = ((g - b) / (max - min)) * 60;
  else if (max === g) hue = ((b - r) / (max - min)) * 60 + 120;
  else hue = ((r - g) / (max - min)) * 60 + 240;
  if (hue < 0) hue += 360;

  if (hue < 20 || hue >= 340) return { element: '불꽃', color: hex };
  if (hue < 48) return { element: '불꽃', color: hex };
  if (hue < 70) return { element: '빛', color: hex };
  if (hue < 160) return { element: '자연', color: hex };
  if (hue < 200) return { element: '얼음', color: hex };
  if (hue < 252) return { element: '번개', color: hex };
  return { element: '환상', color: hex };
}

/** 지우개 획은 제외하고 실제로 보이는 선만 분석한다. */
export function analyzeStrokes(strokes: DrawingStroke[]): SketchStats {
  const brush = strokes.filter(
    (stroke) => stroke.tool === 'BRUSH' && stroke.points.length > 0,
  );
  if (brush.length === 0) return { ...EMPTY_STATS };

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let pathLength = 0;
  let chordLength = 0;
  let pointCount = 0;
  let turnSum = 0;
  let turnCount = 0;
  let signChanges = 0;
  let horizontal = 0;
  let vertical = 0;
  let closed = false;

  const colorCounts = new Map<string, number>();
  let left = 0;
  let right = 0;

  for (const stroke of brush) {
    colorCounts.set(stroke.color, (colorCounts.get(stroke.color) ?? 0) + 1);
    const points = stroke.points;
    pointCount += points.length;

    let sMinX = Infinity;
    let sMinY = Infinity;
    let sMaxX = -Infinity;
    let sMaxY = -Infinity;

    for (const point of points) {
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.y < minY) minY = point.y;
      if (point.y > maxY) maxY = point.y;
      if (point.x < sMinX) sMinX = point.x;
      if (point.x > sMaxX) sMaxX = point.x;
      if (point.y < sMinY) sMinY = point.y;
      if (point.y > sMaxY) sMaxY = point.y;
      if (point.x < CANVAS_SIZE / 2) left += 1;
      else right += 1;
    }
    let strokeLength = 0;
    for (let i = 1; i < points.length; i += 1) {
      const dx = points[i].x - points[i - 1].x;
      const dy = points[i].y - points[i - 1].y;
      const length = Math.hypot(dx, dy);
      strokeLength += length;
      pathLength += length;
      horizontal += Math.abs(dx);
      vertical += Math.abs(dy);
    }

    if (points.length > 1) {
      const closeDist = Math.hypot(
        points[points.length - 1].x - points[0].x,
        points[points.length - 1].y - points[0].y,
      );
      chordLength += closeDist;
      // 획 자체의 크기와 비교해야 지그재그처럼 길게 오간 획을 닫힌 도형으로 오해하지 않는다.
      const span = Math.hypot(sMaxX - sMinX, sMaxY - sMinY);
      if (strokeLength > 40 && closeDist < Math.max(10, span * 0.18)) closed = true;
    }

    let previousCross = 0;
    for (let i = 1; i < points.length - 1; i += 1) {
      const ax = points[i].x - points[i - 1].x;
      const ay = points[i].y - points[i - 1].y;
      const bx = points[i + 1].x - points[i].x;
      const by = points[i + 1].y - points[i].y;
      const la = Math.hypot(ax, ay);
      const lb = Math.hypot(bx, by);
      if (la < 0.001 || lb < 0.001) continue;

      const dot = clamp((ax * bx + ay * by) / (la * lb), -1, 1);
      turnSum += Math.acos(dot);
      turnCount += 1;

      const cross = ax * by - ay * bx;
      if (previousCross !== 0 && Math.sign(cross) !== Math.sign(previousCross) && Math.abs(cross) > 0.001) {
        signChanges += 1;
      }
      if (Math.abs(cross) > 0.001) previousCross = cross;
    }
  }

  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const straightness = pathLength > 0 ? clamp(chordLength / pathLength, 0, 1) : 0.5;
  const curvature = clamp(turnSum / (Math.PI * 2), 0, 1);
  const zigzag = turnCount > 0 ? clamp((signChanges / turnCount) * 2.2, 0, 1) : 0;
  const totalAxis = horizontal + vertical;
  const verticalBias = totalAxis > 0 ? (vertical - horizontal) / totalAxis : 0;
  const totalPoints = left + right;
  const symmetry = totalPoints > 0 ? 1 - Math.abs(left - right) / totalPoints : 0.5;

  let dominantColor = '#38bdf8';
  let dominantCount = 0;
  for (const [color, count] of colorCounts) {
    if (count > dominantCount) {
      dominantColor = color;
      dominantCount = count;
    }
  }

  return {
    strokeCount: brush.length,
    pointCount,
    straightness,
    curvature,
    zigzag,
    closed,
    width,
    height,
    aspect: width / height,
    density: clamp(pointCount / (width * height + 1), 0, 1),
    verticalBias,
    symmetry,
    color: dominantColor,
    colorCount: colorCounts.size,
  };
}

/**
 * 획의 성격에 따라 기술 궤적을 고른다.
 * 위에서부터 먼저 맞는 규칙을 적용해 결과를 설명하기 쉽게 유지한다.
 */
function decidePattern(stats: SketchStats): SkillPattern {
  if (stats.closed) return 'BOOMERANG';
  if (stats.zigzag > 0.5) return 'WAVE';
  if (stats.curvature > 0.52) return 'SPIRAL';
  if (stats.verticalBias > 0.45) return 'BOUNCE';
  if (stats.strokeCount >= 4 && stats.aspect > 1.5) return 'SPREAD';
  if (stats.straightness > 0.66) return 'STRAIGHT';
  return 'HOMING';
}

const PATTERN_TAG: Record<SkillPattern, string> = {
  STRAIGHT: '곧게 뻗은 획 → 정면으로 직선 돌진',
  WAVE: '지그재그 획 → 위아래로 흔들리며 비행',
  SPIRAL: '곡선 위주 → 나선으로 회전',
  HOMING: '불규칙한 획 → 가장 가까운 적을 추적',
  BOOMERANG: '닫힌 도형 → 앞으로 갔다가 되돌아옴',
  BOUNCE: '세로로 긴 획 → 바닥과 천장을 튕김',
  SPREAD: '넓게 퍼진 획 → 한 번에 여러 발',
};

function characterWord(motion: CharacterMotion): string {
  if (motion.trail > 0 && motion.bobAmp > 5) return '잔상을 남기며 통통 튀는';
  if (motion.trail > 0) return '잔상을 남기며 미끄러지는';
  if (motion.bobAmp > 5.5) return '경쾌하게 튀는';
  if (motion.speedMul > 1.04) return '빠르게 달리는';
  if (motion.speedMul < 0.97) return '묵직하게 걷는';
  return '리듬감 있게 걷는';
}

export function analyzeMotion(
  characterDrawing: DrawingStroke[],
  skillDrawing: DrawingStroke[] = [],
): MotionProfile {
  const characterStats = analyzeStrokes(characterDrawing);
  const skillStats = analyzeStrokes(skillDrawing);
  const stats = skillStats.strokeCount > 0 ? skillStats : characterStats;
  const pattern = decidePattern(stats);
  const { element, color } = describeColor(stats.color);

  const character: CharacterMotion = {
    speedMul: clamp(1 + (characterStats.straightness - 0.5) * 0.22, 0.9, 1.12),
    bobAmp: 2.5 + characterStats.curvature * 6 + characterStats.zigzag * 2,
    bobFreq: 9 + characterStats.zigzag * 7,
    swayAmp: 0.015 + characterStats.curvature * 0.09 + characterStats.zigzag * 0.03,
    leanAmp: 0.05 + characterStats.straightness * 0.1,
    stretch: 0.05 + Math.max(0, characterStats.verticalBias) * 0.1 + characterStats.curvature * 0.03,
    trail: characterStats.pointCount > 220 ? 3 : characterStats.pointCount > 90 ? 2 : 0,
    idleAmp: 0.6 + characterStats.density * 2,
    recoil: clamp(4 + characterStats.straightness * 6 + characterStats.curvature * 2, 4, 12),
    flinch: 0.14 + characterStats.zigzag * 0.2 + characterStats.curvature * 0.08,
    fall: clamp(0.82 + (1 - characterStats.symmetry) * 0.3, 0.7, 1),
  };

  const skill: SkillMotion = {
    pattern,
    speedMul: clamp(0.9 + stats.straightness * 0.3 - stats.curvature * 0.08, 0.82, 1.22),
    sizePx: clamp(40 + stats.strokeCount * 3 + stats.curvature * 8, 38, 64),
    spinRate:
      3 +
      stats.curvature * 9 +
      (pattern === 'BOOMERANG' ? 6 : 0) +
      (pattern === 'SPIRAL' ? 8 : 0),
    waveAmp: 10 + stats.curvature * 40 + stats.zigzag * 12,
    waveFreq: 5 + stats.zigzag * 8 + stats.curvature * 3,
    homing: pattern === 'HOMING' ? 2.6 + stats.symmetry * 2 : 0,
    bounce: pattern === 'BOUNCE' ? 520 : 0,
    count: pattern === 'SPREAD' ? Math.round(clamp(stats.strokeCount, 2, 4)) : 1,
  };

  const speedPercent = Math.round((character.speedMul - 1) * 100);
  const tags: string[] = [
    PATTERN_TAG[pattern],
    `${element} 속성 · 획 ${stats.strokeCount}개`,
    `걸음 바운스 ${character.bobAmp.toFixed(1)}px · 속도 ${speedPercent >= 0 ? '+' : ''}${speedPercent}%`,
  ];
  if (character.trail > 0) tags.push('획이 많아 이동 잔상 생성');
  tags.push(
    `사격 반동 ${Math.round(character.recoil)}px · 피격 흔들림 ${Math.round(
      (character.flinch * 180) / Math.PI,
    )}° · 쓰러짐 ${Math.round(character.fall * 90)}°`,
  );

  const summary = `${element} 그림체 — ${characterWord(character)} 걸음, 기술은 ${SKILL_PATTERN_LABEL[pattern]}`;

  return { element, color, summary, tags, character, skill };
}
