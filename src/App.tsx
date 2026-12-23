import { useState } from 'react';
import { GameHub } from './hub/GameHub';
import { HeroFactoryRoot } from './herofactory/HeroFactoryRoot';
import { TheWrongChoiceRoot } from './the-wrong-choice/TheWrongChoiceRoot';

type GameMode = 'HUB' | 'HEROFACTORY' | 'THEWRONGCHOICE';

export default function App() {
  const [mode, setMode] = useState<GameMode>('HUB');

  if (mode === 'HUB') {
    return <GameHub onSelect={(game) => setMode(game)} />;
  }

  if (mode === 'HEROFACTORY') {
    return <HeroFactoryRoot onExit={() => setMode('HUB')} />;
  }

  if (mode === 'THEWRONGCHOICE') {
    return <TheWrongChoiceRoot onExit={() => setMode('HUB')} />;
  }

  return <GameHub onSelect={(game) => setMode(game)} />;
}
