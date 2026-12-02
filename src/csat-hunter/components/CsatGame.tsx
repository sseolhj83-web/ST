import { useEffect, useRef, useState } from 'react';
import { Camera, MousePointer2 } from 'lucide-react';
import { CsatHunterEngine, type CameraMode } from '../game/GameEngine';

interface CsatGameProps {
  onExit: () => void;
}

export function CsatGame({ onExit }: CsatGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<CsatHunterEngine | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>('FIRST');
  const [pointerLocked, setPointerLocked] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new CsatHunterEngine(canvas, {
      onCameraModeChange: setCameraMode,
      onPointerLockChange: setPointerLocked,
    });
    engineRef.current = engine;

    // 개발 중 3D 상태를 콘솔에서 확인할 수 있는 디버그 핸들 (프로덕션 빌드에는 포함되지 않음)
    const debugWindow = window as unknown as { __csatEngine?: CsatHunterEngine };
    if (import.meta.env.DEV) debugWindow.__csatEngine = engine;

    return () => {
      if (debugWindow.__csatEngine === engine) delete debugWindow.__csatEngine;
      engineRef.current = null;
      engine.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#0b1118] text-white">
      <canvas
        ref={canvasRef}
        className="block w-full h-full touch-none"
        style={{ cursor: pointerLocked ? 'none' : 'pointer' }}
        aria-label="CSAT HUNTER 3D 교실"
      />

      {/* 시점 안내 및 조작 UI */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-4 left-4 w-[270px] rounded-2xl border border-white/15 bg-slate-950/80 px-4 py-3 shadow-2xl backdrop-blur">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold tracking-[0.32em] text-amber-300">EXAM HALL / 3D</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-white">CSAT HUNTER</h1>
              <p className="mt-1 text-[11px] text-slate-300">대한민국 수능 시험장</p>
            </div>
            <div className="mt-1 rounded-lg border border-amber-300/30 bg-amber-300/10 p-1.5 text-amber-200">
              <Camera className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
            <span className="text-[11px] text-slate-400">현재 시점</span>
            <span className="text-xs font-black text-amber-200">
              {cameraMode === 'FIRST' ? '1인칭' : '3인칭'}
            </span>
          </div>

          <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-slate-300">
            <p><span className="font-bold text-white">WASD</span> 이동 · <span className="font-bold text-white">Shift</span> 달리기</p>
            <p><span className="font-bold text-white">Space</span> 점프 · <span className="font-bold text-white">V</span> 시점 전환</p>
            <p><span className="font-bold text-white">마우스</span> 시점 회전 · <span className="font-bold text-white">ESC</span> 잠금 해제</p>
          </div>
        </div>

        {cameraMode === 'FIRST' && pointerLocked && (
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="h-1.5 w-1.5 rounded-full border border-white/80 bg-white/20" />
          </div>
        )}

        {!pointerLocked && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/20">
            <div className="rounded-2xl border border-white/20 bg-slate-950/85 px-8 py-6 text-center shadow-2xl backdrop-blur-md">
              <MousePointer2 className="mx-auto h-6 w-6 text-amber-300" />
              <p className="mt-3 text-[10px] font-bold tracking-[0.3em] text-amber-300">CLASSROOM READY</p>
              <h2 className="mt-1 text-3xl font-black">CSAT HUNTER</h2>
              <p className="mt-3 text-sm text-slate-200">클릭하여 마우스 시점을 잠그세요</p>
              <p className="mt-1 text-xs text-slate-400">
                WASD 이동 · Shift 달리기 · Space 점프 · V 시점 전환
              </p>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onExit}
        className="absolute right-4 top-4 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs font-bold text-slate-200 shadow-lg backdrop-blur transition hover:border-amber-300/50 hover:text-white"
      >
        게임 선택으로 돌아가기
      </button>
    </div>
  );
}
