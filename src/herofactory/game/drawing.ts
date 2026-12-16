import { CANVAS_SIZE, DrawingStroke } from './types';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/**
 * 팔/무기 레이어의 회전 pivot(어깨 위치)을 그리기 좌표계 기준으로 추정한다.
 * 팔 그림의 바운딩 박스에서 몸통 쪽(중앙)에 가까운 안쪽 끝을 pivot으로 잡는다.
 */
export function computeArmPivot(strokes: DrawingStroke[]): { x: number; y: number } {
  const pts = strokes.flatMap((s) => (s.tool === 'BRUSH' ? s.points : []));
  if (pts.length === 0) return { x: CANVAS_SIZE * 0.58, y: CANVAS_SIZE * 0.48 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const bodyCenter = CANVAS_SIZE * 0.5;
  const pivotX =
    Math.abs(minX - bodyCenter) <= Math.abs(maxX - bodyCenter) ? minX : maxX;
  const pivotY = minY + (maxY - minY) * 0.38;
  return {
    x: clamp(pivotX, CANVAS_SIZE * 0.2, CANVAS_SIZE * 0.8),
    y: clamp(pivotY, CANVAS_SIZE * 0.2, CANVAS_SIZE * 0.82),
  };
}

/**
 * 드로잉 스트로크를 offscreen canvas에 그린다.
 * 지우개는 destination-out으로 처리해 "자기보다 먼저 그린 획"만 지운다.
 * DrawingPreview의 SVG 마스크와 같은 규칙이라 미리보기와 전투 스프라이트가 일치한다.
 */
export function rasterizeDrawing(
  strokes: DrawingStroke[],
  size = 256,
): HTMLCanvasElement | null {
  if (strokes.length === 0) return null;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const scale = size / CANVAS_SIZE;
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const isEraser = stroke.tool === 'ERASER';
    ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = isEraser ? '#000000' : stroke.color;
    ctx.fillStyle = isEraser ? '#000000' : stroke.color;
    ctx.lineWidth = isEraser ? Math.max(stroke.width + 2, 4) : stroke.width;

    const [first, ...rest] = stroke.points;
    ctx.beginPath();
    if (rest.length === 0) {
      ctx.arc(
        first.x,
        first.y,
        Math.max(ctx.lineWidth / 2, 1.5),
        0,
        Math.PI * 2,
      );
      ctx.fill();
      continue;
    }

    ctx.moveTo(first.x, first.y);
    if (rest.length === 1) {
      ctx.lineTo(rest[0].x, rest[0].y);
    } else {
      for (let i = 0; i < rest.length - 1; i++) {
        const p = rest[i];
        const next = rest[i + 1];
        ctx.quadraticCurveTo(
          p.x,
          p.y,
          (p.x + next.x) / 2,
          (p.y + next.y) / 2,
        );
      }
      const last = rest[rest.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}
