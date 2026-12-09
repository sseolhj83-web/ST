import { HiddenGame } from '../hub/HiddenGame';

interface CsatHunterRootProps {
  onExit: () => void;
}

/**
 * CSAT HUNTER는 현재 허브에서 숨겨져 있습니다.
 * 게임 본체는 `components/CsatGame.tsx`와 `game/`에 그대로 보관되어 있으며,
 * 이 컴포넌트를 다시 `<CsatGame onExit={onExit} />`로 되돌리면 플레이할 수 있습니다.
 */
export function CsatHunterRoot({ onExit }: CsatHunterRootProps) {
  return <HiddenGame title="CSAT HUNTER" onExit={onExit} />;
}
