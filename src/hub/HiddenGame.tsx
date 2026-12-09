interface HiddenGameProps {
  title: string;
  onExit: () => void;
}

/**
 * 허브에서 숨긴 게임의 진입점 대신 표시하는 잠금 화면.
 * 게임 본체 컴포넌트는 저장소에 그대로 남아 있고, 이 화면만 되돌리면 다시 열 수 있다.
 */
export function HiddenGame({ title, onExit }: HiddenGameProps) {
  return (
    <div className="w-full h-screen flex flex-col items-center justify-center gap-6 bg-gradient-to-br from-slate-950 via-slate-900 to-black px-6 text-center text-white">
      <p className="text-[10px] font-bold tracking-[0.32em] text-slate-500">
        TEMPORARILY UNAVAILABLE
      </p>
      <h1 className="text-3xl font-black tracking-tight">{title}</h1>
      <p className="max-w-md text-sm leading-relaxed text-slate-400">
        이 게임은 현재 플레이할 수 없습니다.
        <br />
        게임 선택 화면으로 돌아가 주세요.
      </p>
      <button
        onClick={onExit}
        className="rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-bold transition-colors hover:bg-white/10"
      >
        게임 선택으로 돌아가기
      </button>
    </div>
  );
}
