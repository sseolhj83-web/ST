import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Globe, RotateCcw, Save, X } from 'lucide-react';
import { WorldSandboxRoot } from '../world-sandbox/WorldSandboxRoot';

type Direction = 'down' | 'up' | 'left' | 'right';
type Stats = { economy: number; happiness: number; environment: number; crime: number; development: number };
type Flags = {
  factoryDecision: 'none' | 'built' | 'rejected';
  crimePolicy: 'none' | 'patrol' | 'community';
  parkQuestAccepted: boolean;
  parkQuestDone: boolean;
  elderHelped: boolean;
  inspectedRiver: boolean;
  endingSeen: boolean;
};
type QuestStatus = 'locked' | 'active' | 'completed';
type QuestState = { id: string; title: string; description: string; status: QuestStatus; goal: string };
type DialogueChoice = { label: string; next: string; effect?: (state: GameState) => GameState };
type DialogueNode = { speaker: string; text: (state: GameState) => string; choices: (state: GameState) => DialogueChoice[] };
type DialogueScript = Record<string, DialogueNode>;
type Npc = { id: string; name: string; x: number; y: number; color: string; accent: string; script: DialogueScript; startNode: (state: GameState) => string };
type Solid = { id: string; x: number; y: number; w: number; h: number; kind: 'building' | 'tree' | 'water' | 'wall'; label?: string; color?: string; roof?: string; hiddenWhen?: (state: GameState) => boolean };
type Deco = { id: string; x: number; y: number; w: number; h: number; kind: 'road' | 'plaza' | 'park' | 'garden' | 'factory' | 'smoke' | 'stump' | 'flower' | 'trash' | 'guard' | 'community'; hiddenWhen?: (state: GameState) => boolean };
type Interactable = { id: string; name: string; x: number; y: number; w: number; h: number; prompt: string; script: DialogueScript; startNode: (state: GameState) => string; hiddenWhen?: (state: GameState) => boolean };

interface GameState {
  stats: Stats;
  flags: Flags;
  quests: QuestState[];
  player: { x: number; y: number; dir: Direction; speed: number };
  log: string[];
  savedAt: number | null;
}

const W = 1120;
const H = 720;
const STORAGE_KEY = 'the-wrong-choice-save-v1';
const PLAYER_R = 14;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const clampStat = (v: number) => clamp(Math.round(v), 0, 100);
const applyStats = (state: GameState, delta: Partial<Stats>): GameState => {
  const stats: Stats = { ...state.stats };
  (Object.keys(delta) as (keyof Stats)[]).forEach((k) => { stats[k] = clampStat(stats[k] + (delta[k] ?? 0)); });
  return { ...state, stats };
};
const setFlag = <K extends keyof Flags,>(state: GameState, key: K, value: Flags[K]): GameState => ({ ...state, flags: { ...state.flags, [key]: value } });
const upsertQuest = (state: GameState, id: string, patch: Partial<QuestState>): GameState => ({ ...state, quests: state.quests.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
const pushLog = (state: GameState, message: string): GameState => ({ ...state, log: [message, ...state.log].slice(0, 6) });
const hasQuest = (state: GameState, id: string, status: QuestStatus) => state.quests.find((q) => q.id === id)?.status === status;
const overlap = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

function makeInitialState(): GameState {
  return {
    stats: { economy: 45, happiness: 62, environment: 74, crime: 28, development: 35 },
    flags: { factoryDecision: 'none', crimePolicy: 'none', parkQuestAccepted: false, parkQuestDone: false, elderHelped: false, inspectedRiver: false, endingSeen: false },
    quests: [
      { id: 'factory', title: '시장님의 제안', description: '마을에 공장을 세울지 결정하세요.', status: 'active', goal: '광장의 시장님과 대화하기' },
      { id: 'park', title: '공원의 미래', description: '공원지기 루나의 부탁을 들어주세요.', status: 'locked', goal: '공장 결정 후 공원지기와 대화하기' },
      { id: 'crime', title: '밤길의 불안', description: '최근 늘어난 소란을 해결할 방법을 선택하세요.', status: 'locked', goal: '상점 주인 미나와 대화하기' },
      { id: 'elder', title: '작은 친절', description: '도움이 필요한 주민을 찾아보세요.', status: 'active', goal: '버스 정류장 근처 어르신 돕기' },
    ],
    player: { x: 540, y: 470, dir: 'down', speed: 155 },
    log: ['작은 마을 에덴에 도착했습니다. 주민들과 대화해 보세요. (E/Space로 상호작용)'],
    savedAt: null,
  };
}

function loadState(): GameState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return makeInitialState();
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (!parsed?.stats || !parsed?.flags || !parsed?.quests || !parsed?.player) return makeInitialState();
    const base = makeInitialState();
    return {
      ...base,
      ...parsed,
      stats: { ...base.stats, ...parsed.stats },
      flags: { ...base.flags, ...parsed.flags },
      player: { ...base.player, ...parsed.player },
      log: Array.isArray(parsed.log) ? parsed.log.slice(0, 6) : base.log,
      quests: base.quests.map((q) => (parsed.quests as QuestState[] | undefined)?.find((p) => p.id === q.id) ?? q),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : null,
    };
  } catch {
    return makeInitialState();
  }
}

function saveState(state: GameState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, savedAt: Date.now() }));
}

function statLabel(key: keyof Stats) { return { economy: '경제', happiness: '행복도', environment: '환경', crime: '범죄율', development: '발전도' }[key]; }
function statColor(key: keyof Stats, value: number) {
  if (key === 'crime') return value >= 65 ? '#fb7185' : value >= 40 ? '#fbbf24' : '#4ade80';
  return value >= 65 ? '#4ade80' : value >= 40 ? '#fbbf24' : '#fb7185';
}
function worldMood(state: GameState) {
  const { environment, economy, happiness, crime } = state.stats;
  if (state.flags.factoryDecision === 'built' && environment < 45) return '공장은 돌아가지만 공기와 강이 탁해지고 있습니다.';
  if (state.flags.factoryDecision === 'rejected' && environment > 70) return '자연은 지켜졌지만, 새로운 일자리를 바라는 목소리도 남았습니다.';
  if (crime > 60) return '밤길이 불안해 주민들이 일찍 문을 닫습니다.';
  if (happiness > 72 && economy > 58) return '마을에 활기와 웃음이 돌아왔습니다.';
  if (happiness < 40) return '주민들의 표정이 무겁습니다. 작은 도움이 필요합니다.';
  return '작은 선택들이 마을의 내일을 만들고 있습니다.';
}
function endingText(state: GameState) {
  const { economy, happiness, environment, crime, development } = state.stats;
  const score = economy + happiness + environment + development + (100 - crime);
  if (score >= 360) return '균형의 미래: 당신은 성장과 배려 사이에서 균형을 찾았습니다. 에덴은 느리지만 단단하게 좋아졌습니다.';
  if (economy >= 70 && environment <= 40) return '번영의 그림자: 마을은 부유해졌지만 자연이 그 값을 치르고 있습니다. 다음 선택은 지구의 미래를 바꿀 수도 있습니다.';
  if (environment >= 75 && economy <= 45) return '푸른 정체: 숲과 강은 살아남았지만 경제적 어려움이 남았습니다. 지켜낸 자연 위에 어떤 미래를 세울까요?';
  if (crime >= 65) return '불안한 거리: 발전보다 먼저 서로를 지키는 약속이 필요합니다.';
  return '흔들리는 마을: 아직 결론은 나지 않았습니다. 남은 선택들이 에덴의 운명을 결정합니다.';
}

const maybeUnlockAfterFactory = (state: GameState): GameState => {
  let next = state;
  if (state.flags.factoryDecision !== 'none') {
    if (hasQuest(next, 'factory', 'active')) next = upsertQuest(next, 'factory', { status: 'completed', goal: '결정 완료' });
    if (hasQuest(next, 'park', 'locked')) next = upsertQuest(next, 'park', { status: 'active', goal: '공원지기 루나와 대화하기' });
    if (hasQuest(next, 'crime', 'locked')) next = upsertQuest(next, 'crime', { status: 'active', goal: '상점 주인 미나와 대화하기' });
  }
  return next;
};

function makeScripts(): { mayor: DialogueScript; luna: DialogueScript; mina: DialogueScript; elder: DialogueScript; river: DialogueScript; board: DialogueScript } {
  const mayor: DialogueScript = {
    start: { speaker: '시장님 해롤드', text: () => '에덴에 온 걸 환영하네. 자네, 마을의 미래에 대해 같이 생각해 주겠나?', choices: () => [{ label: '무슨 일이 있나요?', next: 'proposal' }, { label: '나중에 올게요.', next: 'end' }] },
    proposal: { speaker: '시장님 해롤드', text: (s) => s.flags.factoryDecision !== 'none' ? '공장 문제는 이미 결정됐네. 이제 중요한 건 그 선택 이후를 어떻게 돌보느냐지.' : '외부 투자자가 작은 공장을 세우자고 하네. 일자리가 생기지만 숲과 강이 걱정되기도 해. 자네라면 어떻게 하겠나?', choices: (s) => s.flags.factoryDecision !== 'none' ? [{ label: '마을은 어떻게 변하고 있나요?', next: 'after' }, { label: '알겠습니다.', next: 'end' }] : [ { label: '공장 건설을 허용한다. (경제/발전 ↑, 환경 ↓)', next: 'allow' }, { label: '공장 건설을 거부한다. (환경/행복 ↑, 경제 기회 ↓)', next: 'deny' }, { label: '아직 모르겠어요.', next: 'end' } ] },
    allow: { speaker: '시장님 해롤드', text: () => '좋아. 일자리가 생기면 젊은이들이 마을에 남겠지. 하지만 환경을 지키는 일도 잊으면 안 되네.', choices: () => [{ label: '결정을 마친다.', next: 'end', effect: (s) => maybeUnlockAfterFactory(pushLog(applyStats(setFlag(s, 'factoryDecision', 'built'), { economy: 18, development: 15, happiness: 4, environment: -18, crime: 3 }), '공장 건설을 허용했습니다. 경제가 오르지만 환경이 나빠지기 시작합니다.')) }] },
    deny: { speaker: '시장님 해롤드', text: () => '자연을 지키는 선택도 용기지. 다만 사람들의 생계는 우리가 다른 방법으로 챙겨야 하네.', choices: () => [{ label: '결정을 마친다.', next: 'end', effect: (s) => maybeUnlockAfterFactory(pushLog(applyStats(setFlag(s, 'factoryDecision', 'rejected'), { economy: -8, development: -4, happiness: 8, environment: 16 }), '공장 건설을 거부했습니다. 숲은 지켜졌지만 경제 발전은 느려집니다.')) }] },
    after: { speaker: '시장님 해롤드', text: (s) => `지금 마을은 ${worldMood(s)} 자네의 다음 선택도 중요하네.`, choices: () => [{ label: '마을 평가를 듣는다.', next: 'ending' }, { label: '돌아가겠습니다.', next: 'end' }] },
    ending: { speaker: '시장님 해롤드', text: (s) => endingText(s), choices: () => [{ label: '계속 마을을 둘러본다.', next: 'end', effect: (s) => setFlag(pushLog(s, '시장에게서 마을의 현재 평가를 들었습니다.'), 'endingSeen', true) }] },
    end: { speaker: '시장님 해롤드', text: () => '에덴은 작은 마을이지만, 선택 하나가 크게 번지곤 하지.', choices: () => [] },
  };
  const luna: DialogueScript = {
    start: { speaker: '공원지기 루나', text: (s) => s.flags.factoryDecision === 'none' ? '안녕! 나는 공원을 돌보는 루나야. 시장님 결정이 끝나면 공원 일도 부탁하고 싶어.' : s.flags.parkQuestDone ? '공원이 다시 살아났어. 고마워!' : '공원이 요즘 힘들어. 도와줄 수 있을까?', choices: (s) => s.flags.factoryDecision === 'none' ? [{ label: '알겠어.', next: 'end' }] : s.flags.parkQuestDone ? [{ label: '공원이 정말 좋아졌네.', next: 'end' }] : [{ label: '무슨 도움이 필요해?', next: 'quest' }, { label: '나중에.', next: 'end' }] },
    quest: { speaker: '공원지기 루나', text: (s) => s.flags.factoryDecision === 'built' ? '공장 때문에 쓰레기와 그을음이 늘었어. 강변을 조사하고 공원을 정리해 줄래?' : '공장을 막아준 덕분에 숲은 안전해. 대신 방치된 쓰레기를 치워서 공원을 더 좋게 만들고 싶어.', choices: () => [{ label: '내가 도울게. (퀘스트 수락)', next: 'accept' }, { label: '지금은 어려워.', next: 'end' }] },
    accept: { speaker: '공원지기 루나', text: () => '고마워! 강변 표지판을 확인하고, 공원에 있는 쓰레기를 치워 줘.', choices: () => [{ label: '알겠어.', next: 'end', effect: (s) => pushLog(upsertQuest(setFlag(s, 'parkQuestAccepted', true), 'park', { status: 'active', goal: '강변 조사 후 공원 정리하기' }), '루나의 공원 정리 부탁을 수락했습니다.') }] },
    end: { speaker: '공원지기 루나', text: () => '자연은 늦게 답하지만, 기억은 해.', choices: () => [] },
  };
  const mina: DialogueScript = {
    start: { speaker: '상점 주인 미나', text: (s) => s.flags.factoryDecision === 'none' ? '요즘 장사는 조용해. 시장님이 큰 결정을 내린다고 하던데...' : s.flags.crimePolicy !== 'none' ? (s.flags.crimePolicy === 'patrol' ? '순찰이 늘어서 밤이 조금 조용해졌어.' : '주민 프로그램 덕분에 서로 챙기게 됐어.') : '요즘 밤에 소란이 늘었어. 사람들도 불안해해. 어떻게 하는 게 좋을까?', choices: (s) => s.flags.factoryDecision === 'none' ? [{ label: '무슨 결정?', next: 'hint' }, { label: '응원할게.', next: 'end' }] : s.flags.crimePolicy !== 'none' ? [{ label: '마을 분위기는 어때?', next: 'after' }, { label: '다행이네.', next: 'end' }] : [{ label: '순찰을 늘리자. (범죄 ↓, 행복 약간 ↓)', next: 'patrol' }, { label: '주민 커뮤니티 프로그램을 만들자. (행복 ↑, 경제 ↓)', next: 'community' }, { label: '더 지켜보자.', next: 'end' }] },
    hint: { speaker: '상점 주인 미나', text: () => '광장에 있는 시장님이 공장 이야기를 하고 있어. 그게 우리 가게에도 큰 영향을 주겠지.', choices: () => [{ label: '가볼게.', next: 'end' }] },
    patrol: { speaker: '상점 주인 미나', text: () => '알겠어. 당장 눈에 띄는 효과는 있겠지. 대신 마을 분위기가 조금 딱딱해질 수도 있어.', choices: () => [{ label: '순찰 강화로 결정.', next: 'end', effect: (s) => pushLog(upsertQuest(applyStats(setFlag(s, 'crimePolicy', 'patrol'), { crime: -18, happiness: -4, development: 4 }), 'crime', { status: 'completed', goal: '순찰 강화 선택' }), '순찰을 늘렸습니다. 범죄는 줄지만 긴장감도 생깁니다.') }] },
    community: { speaker: '상점 주인 미나', text: () => '좋아. 서로 얼굴을 알면 마을이 더 따뜻해지겠지. 비용은 좀 들겠지만.', choices: () => [{ label: '커뮤니티 프로그램으로 결정.', next: 'end', effect: (s) => pushLog(upsertQuest(applyStats(setFlag(s, 'crimePolicy', 'community'), { crime: -8, happiness: 14, economy: -6, development: 3 }), 'crime', { status: 'completed', goal: '커뮤니티 프로그램 선택' }), '주민 커뮤니티 프로그램을 만들었습니다. 마을이 조금 더 따뜻해졌습니다.') }] },
    after: { speaker: '상점 주인 미나', text: (s) => s.stats.economy >= 60 ? '손님이 늘어서 정신은 없지만, 그만큼 마을도 바빠졌어.' : '손님은 많지 않지만, 그래도 마을이 포기하지 않으면 좋겠어.', choices: () => [{ label: '고마워.', next: 'end' }] },
    end: { speaker: '상점 주인 미나', text: () => '작은 가게지만, 이 마을 이야기는 전부 듣고 있지.', choices: () => [] },
  };
  const elder: DialogueScript = {
    start: { speaker: '어르신 준', text: (s) => s.flags.elderHelped ? '아까 도와줘서 고마웠네. 젊은 사람이 마을을 살피니 든든해.' : '허허, 짐이 좀 무거워서 버스 정류장까지 가기가 힘드네.', choices: (s) => s.flags.elderHelped ? [{ label: '안녕히 계세요.', next: 'end' }] : [{ label: '제가 도와드릴게요.', next: 'help' }, { label: '죄송해요, 지금은 바빠요.', next: 'busy' }] },
    help: { speaker: '어르신 준', text: () => '정말 고맙네. 이런 작은 친절이 마을을 지키는 거야.', choices: () => [{ label: '함께 정류장으로 간다.', next: 'end', effect: (s) => pushLog(upsertQuest(applyStats(setFlag(s, 'elderHelped', true), { happiness: 10, crime: -4 }), 'elder', { status: 'completed', goal: '어르신을 도와드림' }), '어르신을 도왔습니다. 마을의 분위기가 조금 따뜻해졌습니다.') }] },
    busy: { speaker: '어르신 준', text: () => '괜찮네. 누구나 바쁠 때가 있지.', choices: () => [{ label: '나중에 다시 온다.', next: 'end', effect: (s) => pushLog(s, '어르신이 도움을 필요로 하고 있습니다.') }] },
    end: { speaker: '어르신 준', text: () => '마을은 건물보다 사람이 먼저지.', choices: () => [] },
  };
  const river: DialogueScript = {
    start: { speaker: '강변 표지판', text: (s) => s.flags.factoryDecision === 'built' ? '물빛이 예전보다 탁합니다. 공장 폐수 관리가 필요합니다.' : '맑은 물이 흐르고 있습니다. 주민들이 가끔 낚시를 합니다.', choices: () => [{ label: '주변을 살펴본다.', next: 'inspect' }, { label: '돌아간다.', next: 'end' }] },
    inspect: { speaker: '강변 표지판', text: (s) => s.flags.parkQuestAccepted && !s.flags.parkQuestDone ? '쓰레기 몇 개가 보입니다. 공원을 정리하면 강도 조금 나아질 수 있습니다.' : '작은 선택이 자연의 상태를 바꿉니다.', choices: () => [{ label: '확인했다.', next: 'end', effect: (s) => { let next = pushLog(setFlag(s, 'inspectedRiver', true), '강변 상태를 확인했습니다.'); if (next.flags.parkQuestAccepted && !next.flags.parkQuestDone) next = upsertQuest(next, 'park', { goal: '공원 쓰레기 치우기 (공원에서 E)' }); return next; } }] },
    end: { speaker: '강변 표지판', text: () => '에덴의 물은 마을의 거울입니다.', choices: () => [] },
  };
  const board: DialogueScript = {
    start: { speaker: '마을 게시판', text: (s) => `에덴 소식\n- 경제 ${s.stats.economy} / 행복 ${s.stats.happiness}\n- 환경 ${s.stats.environment} / 범죄 ${s.stats.crime}\n- 발전 ${s.stats.development}`, choices: () => [{ label: '현재 평가를 본다.', next: 'mood' }, { label: '닫기', next: 'end' }] },
    mood: { speaker: '마을 게시판', text: (s) => worldMood(s), choices: () => [{ label: '닫기', next: 'end' }] },
    end: { speaker: '마을 게시판', text: () => '오늘도 누군가의 선택이 기록됩니다.', choices: () => [] },
  };
  return { mayor, luna, mina, elder, river, board };
}



interface Props { onExit: () => void; }

export function TheWrongChoiceRoot({ onExit }: Props) {
  const [mode, setMode] = useState<'story' | 'world'>('story');
  const [state, setState] = useState<GameState>(() => loadState());
  const [dialogue, setDialogue] = useState<{ title: string; script: DialogueScript; node: string } | null>(null);
  const [questOpen, setQuestOpen] = useState(false);
  const [interactHint, setInteractHint] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const keysRef = useRef<Record<string, boolean>>({});
  const stateRef = useRef(state);
  const dialogueRef = useRef(dialogue);
  const questOpenRef = useRef(questOpen);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastTimeRef = useRef(0);
  const rafRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const chooseDialogueRef = useRef<(choice: DialogueChoice) => void>(() => {});

  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { dialogueRef.current = dialogue; }, [dialogue]);
  useEffect(() => { questOpenRef.current = questOpen; }, [questOpen]);

  const scripts = useMemo(() => makeScripts(), []);

  const npcs = useMemo<Npc[]>(() => [
    { id: 'mayor', name: '시장님 해롤드', x: 540, y: 315, color: '#1e3a8a', accent: '#d1d5db', script: scripts.mayor, startNode: () => 'start' },
    { id: 'luna', name: '공원지기 루나', x: 250, y: 245, color: '#166534', accent: '#86efac', script: scripts.luna, startNode: () => 'start' },
    { id: 'mina', name: '상점 주인 미나', x: 810, y: 410, color: '#9f1239', accent: '#fda4af', script: scripts.mina, startNode: () => 'start' },
    { id: 'elder', name: '어르신 준', x: 760, y: 565, color: '#78350f', accent: '#e5e7eb', script: scripts.elder, startNode: () => 'start' },
  ], [scripts]);

  const npcRuntimeRef = useRef<Record<string, { x: number; y: number; vx: number; vy: number; dir: number; nextDecisionAt: number; state: 'idle' | 'wander' | 'talk'; homeX: number; homeY: number; speed: number; radius: number }>>({});
  useEffect(() => {
    const prev = npcRuntimeRef.current;
    const next: typeof prev = {};
    const profile = (id: string) => {
      if (id === 'mayor') return { speed: 22, radius: 90 };      // 광장 주변 순찰
      if (id === 'luna') return { speed: 28, radius: 110 };      // 공원 주변 활발히 이동
      if (id === 'mina') return { speed: 24, radius: 100 };      // 상점/광장 주변 이동
      if (id === 'elder') return { speed: 14, radius: 55 };      // 정류장 근처 느리게 이동
      return { speed: 20, radius: 80 };
    };
    for (const n of npcs) {
      const old = prev[n.id];
      const p = profile(n.id);
      next[n.id] = old ?? { x: n.x, y: n.y, vx: 0, vy: 0, dir: Math.random() * Math.PI * 2, nextDecisionAt: 0, state: 'wander', homeX: n.x, homeY: n.y, speed: p.speed, radius: p.radius } as any;
      if (next[n.id] && (next[n.id] as any).radius == null) (next[n.id] as any).radius = p.radius;
    }
    npcRuntimeRef.current = next;
  }, [npcs]);

  const solids = useMemo<Solid[]>(() => [
    { id: 'townhall', x: 450, y: 120, w: 180, h: 130, kind: 'building', label: '마을회관', color: '#7c2d12', roof: '#b45309' },
    { id: 'house1', x: 120, y: 430, w: 140, h: 110, kind: 'building', label: '주택', color: '#334155', roof: '#64748b' },
    { id: 'house2', x: 300, y: 470, w: 130, h: 100, kind: 'building', label: '주택', color: '#3f3f46', roof: '#71717a' },
    { id: 'shop', x: 780, y: 300, w: 150, h: 110, kind: 'building', label: '상점', color: '#1e40af', roof: '#60a5fa' },
    { id: 'factory', x: 870, y: 90, w: 190, h: 150, kind: 'building', label: '공장', color: '#52525b', roof: '#a1a1aa', hiddenWhen: (s) => s.flags.factoryDecision !== 'built' },
    { id: 'pond', x: 120, y: 120, w: 170, h: 120, kind: 'water' },
    { id: 'tree1', x: 70, y: 280, w: 34, h: 34, kind: 'tree' },
    { id: 'tree2', x: 330, y: 180, w: 34, h: 34, kind: 'tree' },
    { id: 'tree3', x: 360, y: 260, w: 34, h: 34, kind: 'tree' },
    { id: 'tree4', x: 700, y: 150, w: 34, h: 34, kind: 'tree', hiddenWhen: (s) => s.flags.factoryDecision === 'built' },
    { id: 'tree5', x: 760, y: 190, w: 34, h: 34, kind: 'tree', hiddenWhen: (s) => s.flags.factoryDecision === 'built' },
    { id: 'tree6', x: 960, y: 470, w: 34, h: 34, kind: 'tree' },
    { id: 'tree7', x: 1020, y: 540, w: 34, h: 34, kind: 'tree' },
    { id: 'tree8', x: 170, y: 620, w: 34, h: 34, kind: 'tree' },
    { id: 'wallTop', x: 0, y: 0, w: W, h: 20, kind: 'wall' },
    { id: 'wallBottom', x: 0, y: H - 20, w: W, h: 20, kind: 'wall' },
    { id: 'wallLeft', x: 0, y: 0, w: 20, h: H, kind: 'wall' },
    { id: 'wallRight', x: W - 20, y: 0, w: 20, h: H, kind: 'wall' },
  ], []);

  const decos = useMemo<Deco[]>(() => [
    { id: 'road1', x: 0, y: 360, w: W, h: 70, kind: 'road' },
    { id: 'road2', x: 520, y: 0, w: 80, h: H, kind: 'road' },
    { id: 'plaza', x: 470, y: 280, w: 180, h: 90, kind: 'plaza' },
    { id: 'park', x: 60, y: 90, w: 320, h: 220, kind: 'park' },
    { id: 'garden', x: 640, y: 500, w: 120, h: 90, kind: 'garden', hiddenWhen: (s) => s.flags.factoryDecision !== 'rejected' },
    { id: 'factoryDeco', x: 870, y: 90, w: 190, h: 150, kind: 'factory', hiddenWhen: (s) => s.flags.factoryDecision !== 'built' },
    { id: 'smoke1', x: 980, y: 60, w: 20, h: 20, kind: 'smoke', hiddenWhen: (s) => s.flags.factoryDecision !== 'built' },
    { id: 'stump1', x: 705, y: 160, w: 24, h: 18, kind: 'stump', hiddenWhen: (s) => s.flags.factoryDecision !== 'built' },
    { id: 'stump2', x: 765, y: 200, w: 24, h: 18, kind: 'stump', hiddenWhen: (s) => s.flags.factoryDecision !== 'built' },
    { id: 'flowers', x: 110, y: 300, w: 80, h: 40, kind: 'flower', hiddenWhen: (s) => s.flags.factoryDecision !== 'rejected' && !s.flags.parkQuestDone },
    { id: 'trash1', x: 220, y: 255, w: 18, h: 18, kind: 'trash', hiddenWhen: (s) => s.flags.parkQuestDone || !s.flags.parkQuestAccepted },
    { id: 'trash2', x: 285, y: 150, w: 18, h: 18, kind: 'trash', hiddenWhen: (s) => s.flags.parkQuestDone || !s.flags.parkQuestAccepted },
    { id: 'guard', x: 840, y: 455, w: 46, h: 40, kind: 'guard', hiddenWhen: (s) => s.flags.crimePolicy !== 'patrol' },
    { id: 'community', x: 650, y: 320, w: 70, h: 36, kind: 'community', hiddenWhen: (s) => s.flags.crimePolicy !== 'community' },
  ], []);

  const interactables = useMemo<Interactable[]>(() => [
    { id: 'riverSign', name: '강변 표지판', x: 135, y: 255, w: 40, h: 40, prompt: 'E: 강변 조사', script: scripts.river, startNode: () => 'start' },
    { id: 'board', name: '마을 게시판', x: 610, y: 320, w: 40, h: 40, prompt: 'E: 게시판 보기', script: scripts.board, startNode: () => 'start' },
    { id: 'parkClean', name: '공원 쓰레기', x: 230, y: 230, w: 70, h: 60, prompt: 'E: 공원 정리하기', hiddenWhen: (s) => s.flags.parkQuestDone || !s.flags.parkQuestAccepted, script: {
      start: { speaker: '공원', text: (s) => s.flags.inspectedRiver ? '강변을 확인했으니 이제 쓰레기를 치울 수 있습니다.' : '먼저 강변 표지판을 조사해 문제를 확인해 보세요.', choices: (s) => s.flags.inspectedRiver ? [{ label: '쓰레기를 치운다.', next: 'clean' }, { label: '나중에', next: 'end' }] : [{ label: '알겠다.', next: 'end' }] },
      clean: { speaker: '공원', text: () => '공원이 깨끗해졌습니다. 주민들이 다시 웃으며 산책할 수 있겠어요.', choices: () => [{ label: '완료', next: 'end', effect: (s) => pushLog(upsertQuest(applyStats(setFlag(s, 'parkQuestDone', true), { environment: 10, happiness: 8, development: 2 }), 'park', { status: 'completed', goal: '공원 정리 완료' }), '공원을 정리했습니다. 환경과 행복도가 올랐습니다.') }] },
      end: { speaker: '공원', text: () => '바람이 부드럽게 지나갑니다.', choices: () => [] },
    }, startNode: () => 'start' },
  ], [scripts]);

  const visibleSolids = useCallback((s: GameState) => solids.filter((o) => !o.hiddenWhen?.(s)), [solids]);
  const visibleDecos = useCallback((s: GameState) => decos.filter((o) => !o.hiddenWhen?.(s)), [decos]);
  const visibleInteractables = useCallback((s: GameState) => interactables.filter((o) => !o.hiddenWhen?.(s)), [interactables]);

  const canMoveTo = useCallback((s: GameState, x: number, y: number) => {
    const box = { x: x - PLAYER_R, y: y - PLAYER_R + 6, w: PLAYER_R * 2, h: PLAYER_R * 2 - 2 };
    for (const solid of visibleSolids(s)) {
      if (solid.kind === 'wall' || solid.kind === 'building' || solid.kind === 'tree' || solid.kind === 'water') {
        if (overlap(box.x, box.y, box.w, box.h, solid.x, solid.y, solid.w, solid.h)) return false;
      }
    }
    return true;
  }, [visibleSolids]);

  const closeDialogue = () => setDialogue(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1800);
  };
  const saveNow = useCallback((next?: GameState) => {
    const target = next ?? stateRef.current;
    const stamped = { ...target, savedAt: Date.now() };
    saveState(stamped);
    stateRef.current = stamped;
    setState(stamped);
    showToast('저장되었습니다.');
  }, []);
  const openDialogue = useCallback((title: string, script: DialogueScript, node: string) => {
    setDialogue({ title, script, node });
  }, []);
  const getNpcPos = useCallback((id: string, fallbackX: number, fallbackY: number) => {
    const r = npcRuntimeRef.current[id];
    return r ? { x: r.x, y: r.y } : { x: fallbackX, y: fallbackY };
  }, []);

  const tryInteract = useCallback(() => {
    const s = stateRef.current;
    const p = s.player;
    const near = (x: number, y: number) => Math.hypot(p.x - x, p.y - y) < 52;
    for (const npc of npcs) {
      const pos = npcRuntimeRef.current[npc.id] || { x: npc.x, y: npc.y };
      if (near(pos.x, pos.y)) { openDialogue(npc.name, npc.script, npc.startNode(s)); return; }
    }
    for (const item of visibleInteractables(s)) {
      const cx = item.x + item.w / 2;
      const cy = item.y + item.h / 2;
      if (near(cx, cy)) { openDialogue(item.name, item.script, item.startNode(s)); return; }
    }
  }, [npcs, openDialogue, visibleInteractables]);

  const chooseDialogue = useCallback((choice: DialogueChoice) => {
    setState((prev) => {
      const next = choice.effect ? choice.effect(prev) : prev;
      stateRef.current = next;
      saveState(next);
      return next;
    });
    const cur = dialogueRef.current;
    if (choice.next === 'end') setDialogue(null);
    else if (cur) setDialogue({ ...cur, node: choice.next });
  }, []);
  useEffect(() => { chooseDialogueRef.current = chooseDialogue; }, [chooseDialogue]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      if (k === 'escape') { setDialogue(null); setQuestOpen(false); return; }
      if (k === 'q') { if (!dialogueRef.current) setQuestOpen((v) => !v); return; }
      const currentDialogue = dialogueRef.current;
      if (currentDialogue && /^[1-9]$/.test(k)) {
        const node = currentDialogue.script[currentDialogue.node];
        const choices = node ? node.choices(stateRef.current) : [];
        const idx = Number(k) - 1;
        if (choices[idx]) chooseDialogueRef.current(choices[idx]);
        return;
      }
      if (k === 'e' || k === 'enter' || k === ' ') {
        if (currentDialogue) {
          const node = currentDialogue.script[currentDialogue.node];
          const choices = node ? node.choices(stateRef.current) : [];
          if (choices.length === 0) setDialogue(null);
          else if (choices.length === 1) chooseDialogueRef.current(choices[0]);
          return;
        }
        if (!questOpenRef.current) tryInteract();
      }
    };
    const onUp = (e: KeyboardEvent) => { keysRef.current[e.key.toLowerCase()] = false; };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); };
  }, [tryInteract]);

  useEffect(() => {
    const t = window.setTimeout(() => { saveState(stateRef.current); }, 500);
    return () => window.clearTimeout(t);
  }, [state.stats, state.flags, state.quests, state.log]);


  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastTimeRef.current) / 1000 || 0.016);
      lastTimeRef.current = time;
      const s = stateRef.current;
      if (!dialogueRef.current && !questOpenRef.current) {
        const keys = keysRef.current;
        let dx = 0; let dy = 0;
        if (keys['arrowleft'] || keys['a']) dx -= 1;
        if (keys['arrowright'] || keys['d']) dx += 1;
        if (keys['arrowup'] || keys['w']) dy -= 1;
        if (keys['arrowdown'] || keys['s']) dy += 1;
        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy) || 1;
          dx /= len; dy /= len;
          const speed = s.player.speed * dt;
          const dir: Direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          let finalX = s.player.x;
          let finalY = s.player.y;
          const tryX = clamp(s.player.x + dx * speed, 30, W - 30);
          const tryY = clamp(s.player.y + dy * speed, 30, H - 30);
          if (canMoveTo(s, tryX, finalY)) finalX = tryX;
          if (canMoveTo({ ...s, player: { ...s.player, x: finalX } }, finalX, tryY)) finalY = tryY;
          if (finalX !== s.player.x || finalY !== s.player.y || dir !== s.player.dir) {
            stateRef.current = { ...s, player: { ...s.player, x: finalX, y: finalY, dir } };
          }
        }
      }

      const cur = stateRef.current;
      // NPC AI movement
      if (!dialogueRef.current && !questOpenRef.current) {
        const rt = npcRuntimeRef.current;
        for (const npc of npcs) {
          const r = rt[npc.id];
          if (!r) continue;
          if (time >= r.nextDecisionAt) {
            const roll = Math.random();
            // NPC별 AI 성향
            const idleChance = npc.id === 'elder' ? 0.45 : npc.id === 'mayor' ? 0.32 : npc.id === 'luna' ? 0.18 : 0.28;
            const idleMin = npc.id === 'elder' ? 1400 : npc.id === 'mayor' ? 1000 : 700;
            const idleMax = npc.id === 'elder' ? 2600 : npc.id === 'mayor' ? 1800 : 1400;
            const moveMin = npc.id === 'luna' ? 900 : npc.id === 'elder' ? 700 : 700;
            const moveMax = npc.id === 'luna' ? 1800 : npc.id === 'elder' ? 1200 : 1500;
            if (roll < idleChance) { r.state = 'idle'; r.vx = 0; r.vy = 0; r.nextDecisionAt = time + idleMin + Math.random() * (idleMax - idleMin); }
            else {
              r.state = 'wander';
              const toHomeX = r.homeX - r.x; const toHomeY = r.homeY - r.y;
              const homeDist = Math.hypot(toHomeX, toHomeY);
              const maxR = (r as any).radius ?? 90;
              let ang = Math.random() * Math.PI * 2;
              // 미나: 상점/광장 쪽으로 더 오가게
              if (npc.id === 'mina' && Math.random() < 0.35) ang = Math.atan2(360 - r.y, 620 - r.x) + (Math.random() - 0.5) * 0.7;
              // 루나: 공원 안쪽을 더 활발히 배회
              if (npc.id === 'luna' && Math.random() < 0.25) ang = Math.atan2(210 - r.y, 220 - r.x) + (Math.random() - 0.5) * 1.0;
              // 시장: 광장 주변 순찰
              if (npc.id === 'mayor' && Math.random() < 0.25) ang = Math.atan2(330 - r.y, 540 - r.x) + (Math.random() - 0.5) * 0.9;
              if (homeDist > maxR) ang = Math.atan2(toHomeY, toHomeX) + (Math.random() - 0.5) * 0.6;
              r.dir = ang; const sp = r.speed * (0.4 + Math.random() * 0.6);
              r.vx = Math.cos(ang) * sp; r.vy = Math.sin(ang) * sp;
              r.nextDecisionAt = time + moveMin + Math.random() * (moveMax - moveMin);
            }
          }
          if (r.state === 'wander') {
            const nx = r.x + r.vx * dt;
            const ny = r.y + r.vy * dt;
            const tryNpcMove = (px: number, py: number) => {
              const box = { x: px - 12, y: py - 8, w: 24, h: 24 };
              for (const solid of visibleSolids(cur)) {
                if (solid.kind === 'wall' || solid.kind === 'building' || solid.kind === 'tree' || solid.kind === 'water') {
                  if (overlap(box.x, box.y, box.w, box.h, solid.x, solid.y, solid.w, solid.h)) return false;
                }
              }
              return px > 30 && px < W - 30 && py > 30 && py < H - 30;
            };
            let moved = false;
            if (tryNpcMove(nx, r.y)) { r.x = nx; moved = true; }
            if (tryNpcMove(r.x, ny)) { r.y = ny; moved = true; }
            if (!moved) { r.dir += Math.PI * 0.7; r.vx = Math.cos(r.dir) * r.speed * 0.4; r.vy = Math.sin(r.dir) * r.speed * 0.4; r.nextDecisionAt = time + 300; }
          }
        }
      } else {
        // pause NPCs when talking/menu open
        for (const npc of npcs) { const r = npcRuntimeRef.current[npc.id]; if (r) { r.vx = 0; r.vy = 0; r.state = 'idle'; r.nextDecisionAt = Math.max(r.nextDecisionAt, time + 300); } }
      }

      let hint: string | null = null;
      for (const npc of npcs) {
        const pos = npcRuntimeRef.current[npc.id] || npc;
        if (Math.hypot(cur.player.x - pos.x, cur.player.y - pos.y) < 52) { hint = `E: ${npc.name}와 대화`; break; }
      }
      if (!hint) {
        for (const item of visibleInteractables(cur)) {
          const cx = item.x + item.w / 2;
          const cy = item.y + item.h / 2;
          if (Math.hypot(cur.player.x - cx, cur.player.y - cy) < 52) { hint = item.prompt; break; }
        }
      }
      setInteractHint((prev) => (prev === hint ? prev : hint));

      render(ctx, cur, time / 1000);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [canMoveTo, npcs, visibleInteractables]);

  function render(ctx: CanvasRenderingContext2D, s: GameState, t: number) {
    ctx.clearRect(0, 0, W, H);
    const grassA = s.flags.factoryDecision === 'built' ? '#5f7448' : '#5f8f4a';
    const grassB = s.flags.factoryDecision === 'built' ? '#567042' : '#588646';
    ctx.fillStyle = grassA;
    ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 40) {
      for (let x = 0; x < W; x += 40) {
        const even = ((x / 40) + (y / 40)) % 2 === 0;
        ctx.fillStyle = even ? grassB : 'rgba(255,255,255,0.018)';
        ctx.fillRect(x, y, 40, 40);
        ctx.fillStyle = even ? 'rgba(30,60,20,0.10)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(x + 6, y + 10, 2, 5);
        ctx.fillRect(x + 26, y + 24, 2, 5);
      }
    }
    for (const d of visibleDecos(s)) drawDeco(ctx, d, t, s);
    for (const solid of visibleSolids(s)) {
      if (solid.kind === 'building' || solid.kind === 'tree') {
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(solid.x + solid.w / 2 + 6, solid.y + solid.h + 4, solid.w * 0.45, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const solid of visibleSolids(s)) drawSolid(ctx, solid, s);
    for (const item of visibleInteractables(s)) drawInteractable(ctx, item, t);
    for (const npc of npcs) drawNpc(ctx, npc, t, s);
    drawPlayer(ctx, s.player, t);

    if (s.flags.factoryDecision === 'built') {
      const haze = clamp((55 - s.stats.environment) / 120, 0.05, 0.28);
      ctx.fillStyle = `rgba(98, 92, 80, ${haze})`;
      ctx.fillRect(0, 0, W, H);
    } else if (s.flags.factoryDecision === 'rejected') {
      ctx.fillStyle = 'rgba(120, 220, 120, 0.05)';
      ctx.fillRect(0, 0, W, H);
    }
    const g = ctx.createRadialGradient(W / 2, H / 2, 180, W / 2, H / 2, 700);
    g.addColorStop(0, 'rgba(255,250,220,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawDeco(ctx: CanvasRenderingContext2D, d: Deco, t: number, s: GameState) {
    if (d.kind === 'road') {
      ctx.fillStyle = '#7f7668'; ctx.fillRect(d.x, d.y, d.w, d.h);
      ctx.fillStyle = '#8b8274'; ctx.fillRect(d.x + 2, d.y + 2, d.w - 4, d.h - 4);
      ctx.fillStyle = 'rgba(255,245,210,0.55)';
      if (d.w > d.h) { for (let x = d.x + 12; x < d.x + d.w; x += 44) { roundRect(ctx, x, d.y + d.h / 2 - 3, 22, 6, 2); ctx.fill(); } }
      else { for (let y = d.y + 12; y < d.y + d.h; y += 44) { roundRect(ctx, d.x + d.w / 2 - 3, y, 6, 22, 2); ctx.fill(); } }
    } else if (d.kind === 'plaza') {
      for (let x = d.x; x < d.x + d.w; x += 30) {
        for (let y = d.y; y < d.y + d.h; y += 30) {
          ctx.fillStyle = ((x + y) / 30) % 2 === 0 ? '#d6c6a6' : '#c3b08d';
          ctx.fillRect(x + 1, y + 1, 28, 28);
        }
      }
      ctx.fillStyle = '#b8a88a'; ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + d.h / 2, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7fc8ea'; ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + d.h / 2, 14, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'park') {
      ctx.fillStyle = s.flags.factoryDecision === 'built' ? '#6f8d57' : '#6ea85a'; ctx.fillRect(d.x, d.y, d.w, d.h);
      ctx.fillStyle = s.flags.factoryDecision === 'built' ? '#7a9662' : '#7fba69'; roundRect(ctx, d.x + 10, d.y + 10, d.w - 20, d.h - 20, 10); ctx.fill();
      ctx.fillStyle = '#cdb48f'; roundRect(ctx, d.x + d.w * 0.45, d.y + 20, 28, d.h - 40, 10); ctx.fill();
    } else if (d.kind === 'garden') {
      ctx.fillStyle = '#7ab85f'; roundRect(ctx, d.x, d.y, d.w, d.h, 8); ctx.fill();
      for (let i = 0; i < 5; i++) { ctx.fillStyle = ['#f472b6', '#fde047', '#fb7185', '#a78bfa'][i % 4]; ctx.beginPath(); ctx.arc(d.x + 18 + i * 22, d.y + 25 + (i % 2) * 20, 5, 0, Math.PI * 2); ctx.fill(); }
    } else if (d.kind === 'factory') {
      ctx.fillStyle = '#77716a'; ctx.fillRect(d.x - 10, d.y + d.h - 10, d.w + 30, 30);
    } else if (d.kind === 'smoke') {
      const puff = (ox: number, oy: number, r: number, delay: number) => {
        const p = (t * 0.35 + delay) % 1;
        ctx.fillStyle = `rgba(120,120,120,${0.35 * (1 - p)})`;
        ctx.beginPath(); ctx.arc(d.x + ox + p * 18, d.y + oy - p * 55, r + p * 10, 0, Math.PI * 2); ctx.fill();
      };
      puff(0, 0, 10, 0); puff(20, 10, 8, 0.4); puff(45, -5, 12, 0.7);
    } else if (d.kind === 'stump') {
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(d.x, d.y, d.w, d.h);
      ctx.fillStyle = '#a16207'; ctx.fillRect(d.x + 2, d.y + 2, d.w - 4, 5);
    } else if (d.kind === 'flower') {
      for (let i = 0; i < 6; i++) { ctx.fillStyle = ['#fde047', '#fb7185', '#f9a8d4', '#93c5fd'][i % 4]; ctx.beginPath(); ctx.arc(d.x + 8 + i * 12, d.y + 10 + (i % 2) * 10, 4, 0, Math.PI * 2); ctx.fill(); }
    } else if (d.kind === 'trash') {
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(d.x, d.y + 6, 16, 10);
      ctx.fillStyle = '#64748b'; ctx.fillRect(d.x + 10, d.y, 8, 12);
    } else if (d.kind === 'guard') {
      ctx.fillStyle = '#1e293b'; roundRect(ctx, d.x, d.y, d.w, d.h, 6); ctx.fill();
      ctx.fillStyle = '#60a5fa'; ctx.fillRect(d.x + 8, d.y - 12, 4, 14);
      ctx.fillStyle = '#93c5fd'; ctx.font = 'bold 9px sans-serif'; ctx.fillText('순찰', d.x + 9, d.y + 18);
    } else if (d.kind === 'community') {
      ctx.fillStyle = '#fef3c7'; roundRect(ctx, d.x, d.y, d.w, d.h, 8); ctx.fill();
      ctx.strokeStyle = '#f59e0b'; ctx.stroke();
      ctx.fillStyle = '#92400e'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('커뮤니티', d.x + 10, d.y + 22);
    }
  }

  function drawSolid(ctx: CanvasRenderingContext2D, solid: Solid, s: GameState) {
    if (solid.kind === 'building') {
      ctx.fillStyle = 'rgba(0,0,0,0.20)'; roundRect(ctx, solid.x + 8, solid.y + 12, solid.w, solid.h, 8); ctx.fill();
      ctx.fillStyle = solid.color || '#475569'; roundRect(ctx, solid.x, solid.y + 8, solid.w, solid.h - 8, 6); ctx.fill();
      ctx.fillStyle = solid.roof || '#94a3b8';
      ctx.beginPath(); ctx.moveTo(solid.x - 8, solid.y + 22); ctx.lineTo(solid.x + solid.w / 2, solid.y - 18); ctx.lineTo(solid.x + solid.w + 8, solid.y + 22); ctx.closePath(); ctx.fill();
      for (let wy = solid.y + 44; wy < solid.y + solid.h - 24; wy += 30) {
        for (let wx = solid.x + 18; wx < solid.x + solid.w - 18; wx += 32) {
          ctx.fillStyle = '#1e293b'; roundRect(ctx, wx - 1, wy - 1, 18, 18, 3); ctx.fill();
          ctx.fillStyle = (solid.id === 'factory' ? '#fde68a' : '#dbeafe'); roundRect(ctx, wx, wy, 16, 16, 2); ctx.fill();
        }
      }
      const dx = solid.x + solid.w / 2 - 14; const dy = solid.y + solid.h - 32;
      ctx.fillStyle = '#3b2a1a'; roundRect(ctx, dx, dy, 28, 32, 4); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(dx + 22, dy + 17, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.font = 'bold 11px sans-serif'; const label = solid.label || ''; const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(15,23,42,0.72)'; roundRect(ctx, solid.x + solid.w / 2 - tw / 2 - 8, solid.y + solid.h + 6, tw + 16, 18, 8); ctx.fill();
      ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.fillText(label, solid.x + solid.w / 2, solid.y + solid.h + 19); ctx.textAlign = 'start';
    } else if (solid.kind === 'tree') {
      const sick = s.flags.factoryDecision === 'built';
      ctx.fillStyle = '#6b4a2d'; roundRect(ctx, solid.x + 12, solid.y + 14, 10, 22, 3); ctx.fill();
      const leaf1 = sick ? '#6b8a55' : '#3f9a4a';
      const leaf2 = sick ? '#7a9662' : '#57b25f';
      const leaf3 = sick ? '#5f7a4d' : '#2f8440';
      ctx.fillStyle = leaf3; ctx.beginPath(); ctx.arc(solid.x + 17, solid.y + 10, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = leaf1; ctx.beginPath(); ctx.arc(solid.x + 12, solid.y + 8, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = leaf2; ctx.beginPath(); ctx.arc(solid.x + 24, solid.y + 12, 11, 0, Math.PI * 2); ctx.fill();
    } else if (solid.kind === 'water') {
      const bad = s.flags.factoryDecision === 'built';
      ctx.fillStyle = bad ? '#6b93a2' : '#4aa3d8'; roundRect(ctx, solid.x, solid.y, solid.w, solid.h, 18); ctx.fill();
      ctx.fillStyle = bad ? '#7aa0ad' : '#6bc0ea'; roundRect(ctx, solid.x + 6, solid.y + 6, solid.w - 12, solid.h - 12, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        const yy = solid.y + 22 + i * 22;
        ctx.beginPath();
        for (let x = solid.x + 14; x < solid.x + solid.w - 14; x += 18) ctx.quadraticCurveTo(x + 9, yy - 4, x + 18, yy);
        ctx.stroke();
      }
    }
  }

  function drawInteractable(ctx: CanvasRenderingContext2D, item: Interactable, t: number) {
    const bob = Math.sin(t * 3) * 3;
    ctx.fillStyle = item.id === 'parkClean' ? '#78716c' : '#fef08a';
    roundRect(ctx, item.x, item.y + bob, item.w, item.h, 6); ctx.fill();
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#713f12'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(item.id === 'parkClean' ? '!' : '?', item.x + item.w / 2, item.y + bob + 24);
    ctx.textAlign = 'start';
  }

  function drawNpc(ctx: CanvasRenderingContext2D, npc: Npc, t: number, s: GameState) {
    const rp = npcRuntimeRef.current[npc.id];
    const nx = rp ? rp.x : npc.x;
    const ny = rp ? rp.y : npc.y;
    const moving = rp ? (rp.state === 'wander' && (Math.abs(rp.vx) + Math.abs(rp.vy) > 0.5)) : false;
    const bob = Math.sin(t * (moving ? 5 : 2) + nx) * (moving ? 2.2 : 1.5);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(nx, ny + 20, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2f2a28'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(nx - 4, ny + 10 + bob); ctx.lineTo(nx - 5, ny + 19); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(nx + 4, ny + 10 + bob); ctx.lineTo(nx + 5, ny + 19); ctx.stroke();
    ctx.fillStyle = npc.color; roundRect(ctx, nx - 12, ny - 4 + bob, 24, 20, 7); ctx.fill();
    ctx.strokeStyle = npc.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(nx - 11, ny + 2 + bob); ctx.lineTo(nx - 16, ny + 10 + bob); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(nx + 11, ny + 2 + bob); ctx.lineTo(nx + 16, ny + 10 + bob); ctx.stroke();
    ctx.fillStyle = '#f6d7c3'; ctx.beginPath(); ctx.arc(nx - 16, ny + 11 + bob, 2.2, 0, Math.PI * 2); ctx.arc(nx + 16, ny + 11 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
    const hy = ny - 16 + bob;
    ctx.fillStyle = '#f6d7c3'; ctx.beginPath(); ctx.arc(nx, hy, 10.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = npc.accent;
    ctx.beginPath(); ctx.arc(nx, hy - 1, 11, Math.PI, 0); ctx.quadraticCurveTo(nx + 11, hy + 5, nx + 7, hy + 2); ctx.quadraticCurveTo(nx, hy - 2, nx - 7, hy + 2); ctx.quadraticCurveTo(nx - 11, hy + 5, nx - 11, hy - 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2f2a28'; ctx.beginPath(); ctx.arc(nx - 3.2, hy + 1.2, 1.35, 0, Math.PI * 2); ctx.arc(nx + 3.2, hy + 1.2, 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(nx - 3.6, hy + 0.7, 0.5, 0, Math.PI * 2); ctx.arc(nx + 2.8, hy + 0.7, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8b5e5a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(nx, hy + 4.8, 2.3, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    if (npc.id === 'elder') {
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(nx - 3.2, hy + 1.2, 2.8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(nx + 3.2, hy + 1.2, 2.8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(nx - 0.5, hy + 1.2); ctx.lineTo(nx + 0.5, hy + 1.2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(15,23,42,0.78)'; const label = npc.name; ctx.font = '10px sans-serif'; const tw = ctx.measureText(label).width;
    roundRect(ctx, nx - tw / 2 - 6, ny - 44 + bob, tw + 12, 15, 7); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.fillText(label, nx, ny - 33 + bob); ctx.textAlign = 'start';
    const hasQuestForNpc = (npc.id === 'mayor' && hasQuest(s, 'factory', 'active')) || (npc.id === 'luna' && hasQuest(s, 'park', 'active')) || (npc.id === 'mina' && hasQuest(s, 'crime', 'active')) || (npc.id === 'elder' && hasQuest(s, 'elder', 'active'));
    if (hasQuestForNpc) {
      const by = ny - 56 + bob + Math.sin(t * 4) * 2;
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(nx, by, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#78350f'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', nx, by + 4); ctx.textAlign = 'start';
    }
  }

  function drawPlayer(ctx: CanvasRenderingContext2D, p: GameState['player'], t: number) {
    const moving = keysRef.current['arrowleft'] || keysRef.current['arrowright'] || keysRef.current['arrowup'] || keysRef.current['arrowdown'] || keysRef.current['w'] || keysRef.current['a'] || keysRef.current['s'] || keysRef.current['d'];
    const bob = Math.sin(t * (moving ? 10 : 3)) * 1.8;
    const leg = moving ? Math.sin(t * 10) * 3 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 20, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#31456b'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x - 4, p.y + 10 + bob); ctx.lineTo(p.x - 5 - leg, p.y + 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x + 4, p.y + 10 + bob); ctx.lineTo(p.x + 5 + leg, p.y + 20); ctx.stroke();
    ctx.fillStyle = '#3b82f6'; roundRect(ctx, p.x - 12, p.y - 5 + bob, 24, 21, 7); ctx.fill();
    ctx.fillStyle = '#60a5fa'; roundRect(ctx, p.x - 7, p.y - 2 + bob, 14, 7, 4); ctx.fill();
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 3;
    const armSwing = moving ? Math.sin(t * 10) * 2.5 : 0;
    ctx.beginPath(); ctx.moveTo(p.x - 11, p.y + 1 + bob); ctx.lineTo(p.x - 16, p.y + 10 + bob + armSwing); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x + 11, p.y + 1 + bob); ctx.lineTo(p.x + 16, p.y + 10 + bob - armSwing); ctx.stroke();
    const hy = p.y - 17 + bob;
    ctx.fillStyle = '#f6d7c3'; ctx.beginPath(); ctx.arc(p.x, hy, 10.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3728'; ctx.beginPath(); ctx.arc(p.x, hy - 1, 11, Math.PI, 0); ctx.quadraticCurveTo(p.x + 11, hy + 5, p.x + 7, hy + 2); ctx.quadraticCurveTo(p.x, hy - 2, p.x - 7, hy + 2); ctx.quadraticCurveTo(p.x - 11, hy + 5, p.x - 11, hy - 1); ctx.closePath(); ctx.fill();
    const lookX = p.dir === 'left' ? -2 : p.dir === 'right' ? 2 : 0;
    const lookY = p.dir === 'up' ? -1 : 0;
    if (p.dir !== 'up') {
      ctx.fillStyle = '#2f2a28'; ctx.beginPath(); ctx.arc(p.x - 3.2 + lookX, hy + 1.2 + lookY, 1.35, 0, Math.PI * 2); ctx.arc(p.x + 3.2 + lookX, hy + 1.2 + lookY, 1.35, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x - 3.6 + lookX, hy + 0.7 + lookY, 0.5, 0, Math.PI * 2); ctx.arc(p.x + 2.8 + lookX, hy + 0.7 + lookY, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8b5e5a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x + lookX * 0.4, hy + 5, 2.1, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    } else {
      ctx.fillStyle = '#4a3728'; ctx.beginPath(); ctx.ellipse(p.x, hy + 2, 6, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

﻿  if (mode === 'world') {
    return <WorldSandboxRoot onExit={() => setMode('story')} exitLabel="스토리로" title="THE WRONG CHOICE: WORLD EDIT" subtitle="카메라로 세계를 둘러보며 지형·건물·생명체·재난을 배치하는 신 모드" />;
  }

  const activeNode = dialogue ? dialogue.script[dialogue.node] : null;
  const activeChoices = activeNode ? activeNode.choices(state) : [];
  const activeText = activeNode ? activeNode.text(state) : '';

  const resetGame = () => {
    const fresh = makeInitialState();
    localStorage.removeItem(STORAGE_KEY);
    stateRef.current = fresh;
    setState(fresh);
    setDialogue(null);
    setQuestOpen(false);
    showToast('새 마을로 다시 시작합니다.');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-[1500px] mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={() => { saveState(stateRef.current); onExit(); }} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm">
              <ArrowLeft size={16} /> 허브로
            </button>
            <div>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight text-amber-300">THE WRONG CHOICE</h1>
              <p className="text-sm text-slate-400">작은 선택이 마을의 운명을 바꾸는 탑다운 스토리 어드벤처</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => { saveState(stateRef.current); setMode('world'); }} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-cyan-900/60 hover:bg-cyan-800 border border-cyan-700 text-sm">
              <Globe size={16} /> 월드 편집
            </button>
            <button onClick={() => setQuestOpen((v) => !v)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-900/60 hover:bg-emerald-800 border border-emerald-700 text-sm">
              <BookOpen size={16} /> 퀘스트 (Q)
            </button>
            <button onClick={() => saveNow()} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-sky-900/60 hover:bg-sky-800 border border-sky-700 text-sm">
              <Save size={16} /> 저장
            </button>
            <button onClick={resetGame} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-900/60 hover:bg-rose-800 border border-rose-700 text-sm">
              <RotateCcw size={16} /> 리셋
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden border border-slate-700 shadow-2xl bg-slate-900">
              <canvas ref={canvasRef} width={W} height={H} className="w-full h-auto block" style={{ imageRendering: 'pixelated' }} />
              {interactHint && !dialogue && !questOpen && (
                <div className="absolute left-1/2 -translate-x-1/2 bottom-24 px-4 py-2 rounded-full bg-slate-950/85 border border-amber-400/60 text-amber-200 text-sm font-semibold shadow-lg">
                  {interactHint}
                </div>
              )}
              {toast && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-emerald-700/90 text-white text-sm font-semibold shadow-lg">
                  {toast}
                </div>
              )}
              {dialogue && activeNode && (
                <div className="absolute inset-x-0 bottom-0 p-4 md:p-6 bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-transparent">
                  <div className="max-w-4xl mx-auto rounded-2xl border border-amber-500/40 bg-slate-900/95 p-4 md:p-5 shadow-2xl">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <div className="text-xs text-amber-300/80 font-semibold tracking-wide">대화</div>
                        <div className="text-lg font-bold text-amber-200">{activeNode.speaker}</div>
                      </div>
                      <button onClick={closeDialogue} className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white" aria-label="닫기">
                        <X size={18} />
                      </button>
                    </div>
                    <p className="text-slate-100 leading-relaxed whitespace-pre-line mb-4">{activeText}</p>
                    <div className="flex flex-col gap-2">
                      {activeChoices.length === 0 ? (
                        <button onClick={closeDialogue} className="text-left px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 transition-colors">
                          <span className="text-amber-300 mr-2">1.</span> 닫기 <span className="text-slate-500 text-xs ml-2">(E/Enter)</span>
                        </button>
                      ) : activeChoices.map((choice, i) => (
                        <button key={i} onClick={() => chooseDialogue(choice)} className="text-left px-4 py-3 rounded-xl bg-slate-800 hover:bg-amber-900/40 border border-slate-600 hover:border-amber-500/60 transition-colors">
                          <span className="text-amber-300 mr-2">{i + 1}.</span>{choice.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {questOpen && !dialogue && (
                <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center p-4">
                  <div className="w-full max-w-2xl rounded-2xl border border-emerald-500/40 bg-slate-900/96 p-5 shadow-2xl">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-xl font-bold text-emerald-300 flex items-center gap-2"><BookOpen size={20} /> 퀘스트</h2>
                      <button onClick={() => setQuestOpen(false)} className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white"><X size={18} /></button>
                    </div>
                    <div className="space-y-3 max-h-[55vh] overflow-auto pr-1">
                      {state.quests.map((q) => (
                        <div key={q.id} className={`rounded-xl border p-3 ${q.status === 'completed' ? 'border-emerald-700/60 bg-emerald-950/20' : q.status === 'active' ? 'border-amber-600/60 bg-amber-950/20' : 'border-slate-700 bg-slate-800/40 opacity-80'}`}>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="font-semibold text-slate-100">{q.title}</div>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${q.status === 'completed' ? 'bg-emerald-800 text-emerald-100' : q.status === 'active' ? 'bg-amber-800 text-amber-100' : 'bg-slate-700 text-slate-300'}`}>
                              {q.status === 'completed' ? '완료' : q.status === 'active' ? '진행 중' : '잠김'}
                            </span>
                          </div>
                          <p className="text-sm text-slate-300">{q.description}</p>
                          <p className="text-xs text-slate-400 mt-2">목표: {q.goal}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                <h3 className="font-semibold text-slate-200 mb-2">조작</h3>
                <ul className="text-sm text-slate-400 space-y-1">
                  <li><span className="text-slate-200">WASD / 방향키</span> 이동</li>
                  <li><span className="text-slate-200">E / Space / Enter</span> 상호작용 · 대화 진행</li>
                  <li><span className="text-slate-200">1-9</span> 선택지 고르기</li>
                  <li><span className="text-slate-200">Q</span> 퀘스트, <span className="text-slate-200">Esc</span> 닫기</li>
                </ul>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 md:col-span-2">
                <h3 className="font-semibold text-slate-200 mb-2">마을 상황</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{worldMood(state)}</p>
                <p className="text-xs text-slate-500 mt-2">마을 게시판에서도 현재 수치를 확인할 수 있습니다.</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
              <h3 className="font-semibold text-slate-200 mb-3">마을 지표</h3>
              <div className="space-y-3">
                {(Object.keys(state.stats) as (keyof Stats)[]).map((key) => {
                  const value = state.stats[key];
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">{statLabel(key)}</span>
                        <span style={{ color: statColor(key, value) }}>{value}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${value}%`, backgroundColor: statColor(key, value) }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
              <h3 className="font-semibold text-slate-200 mb-2">선택 기록</h3>
              <ul className="text-sm space-y-1 text-slate-300">
                <li>공장: <span className="text-slate-100">{state.flags.factoryDecision === 'none' ? '미결정' : state.flags.factoryDecision === 'built' ? '건설 허용' : '건설 거부'}</span></li>
                <li>치안: <span className="text-slate-100">{state.flags.crimePolicy === 'none' ? '미결정' : state.flags.crimePolicy === 'patrol' ? '순찰 강화' : '커뮤니티 프로그램'}</span></li>
                <li>공원: <span className="text-slate-100">{state.flags.parkQuestDone ? '정리 완료' : state.flags.parkQuestAccepted ? '진행 중' : '미시작'}</span></li>
                <li>어르신 도움: <span className="text-slate-100">{state.flags.elderHelped ? '완료' : '미완료'}</span></li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
              <h3 className="font-semibold text-slate-200 mb-2">최근 기록</h3>
              <ul className="text-sm text-slate-400 space-y-2">
                {state.log.length === 0 ? <li>아직 기록이 없습니다.</li> : state.log.map((entry, i) => (
                  <li key={i} className="leading-relaxed border-l-2 border-slate-700 pl-2">{entry}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
