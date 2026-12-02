import { CsatGame } from './components/CsatGame';

interface CsatHunterRootProps {
  onExit: () => void;
}

export function CsatHunterRoot({ onExit }: CsatHunterRootProps) {
  return <CsatGame onExit={onExit} />;
}
