import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eraser, MousePointer2, Move, Save, Trash2, ZoomIn, ZoomOut } from 'lucide-react';

type Category = 'buildings' | 'nature' | 'terrain' | 'life' | 'disasters';
type PlaceKind = 'object' | 'terrain' | 'disaster';
type TerrainId = 'plains' | 'forest' | 'mountain' | 'desert' | 'snow' | 'sea' | 'lake' | 'volcanic';

interface PlaceableDef {
  id: string; name: string; category: Category; kind: PlaceKind;
  icon: string; color: string; w?: number; h?: number; radius?: number; description: string;
}
interface PlacedObject { id: string; defId: string; x: number; y: number; }
type AgentState = 'idle' | 'wander' | 'flee';
interface Agent {
  id: string; defId: string; x: number; y: number;
  vx: number; vy: number; dir: number; // radians
  state: AgentState; nextDecisionAt: number; speed: number;
}
interface DisasterFx { id: string; type: string; x: number; y: number; radius: number; startedAt: number; duration: number; }
interface Camera { x: number; y: number; zoom: number; }
interface WorldState {
  objects: PlacedObject[];
  agents: Agent[];
  terrainPaint: { x: number; y: number; r: number; terrain: TerrainId }[];
  scorched: { x: number; y: number; r: number }[];
  floods: { x: number; y: number; r: number }[];
  savedAt: number | null;
}

const MAP_W = 2400;
const MAP_H = 1600;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.2;
const STORAGE_KEY = 'world-sandbox-save-v1';

const CATEGORIES: { id: Category; label: string; icon: string }[] = [
  { id: 'buildings', label: '건물', icon: 'B' },
  { id: 'nature', label: '자연', icon: 'N' },
  { id: 'terrain', label: '지형', icon: 'T' },
  { id: 'life', label: '생명체', icon: 'L' },
  { id: 'disasters', label: '재난', icon: 'D' },
];

const DEFS: PlaceableDef[] = [
  { id: 'house', name: '집', category: 'buildings', kind: 'object', icon: 'H', color: '#c2410c', w: 56, h: 48, description: '작은 주거 건물' },
  { id: 'village', name: '마을', category: 'buildings', kind: 'object', icon: 'V', color: '#b45309', w: 96, h: 72, description: '여러 집이 모인 마을' },
  { id: 'castle', name: '성', category: 'buildings', kind: 'object', icon: 'C', color: '#64748b', w: 110, h: 96, description: '견고한 성채' },
  { id: 'farm', name: '농장', category: 'buildings', kind: 'object', icon: 'F', color: '#a16207', w: 90, h: 70, description: '식량을 생산하는 농장' },
  { id: 'warehouse', name: '창고', category: 'buildings', kind: 'object', icon: 'W', color: '#78716c', w: 72, h: 56, description: '물자를 보관하는 창고' },
  { id: 'tower', name: '탑', category: 'buildings', kind: 'object', icon: 'T', color: '#6d28d9', w: 44, h: 82, description: '감시용 탑' },

  { id: 'tree', name: '나무', category: 'nature', kind: 'object', icon: 't', color: '#16a34a', w: 34, h: 40, description: '일반 나무' },
  { id: 'forest', name: '숲', category: 'nature', kind: 'object', icon: 'F', color: '#15803d', w: 110, h: 90, description: '울창한 숲' },
  { id: 'rock', name: '바위', category: 'nature', kind: 'object', icon: 'R', color: '#78716c', w: 42, h: 34, description: '큰 바위' },
  { id: 'lake_obj', name: '호수', category: 'nature', kind: 'object', icon: 'L', color: '#38bdf8', w: 120, h: 84, description: '작은 호수(오브젝트)' },
  { id: 'flower', name: '꽃', category: 'nature', kind: 'object', icon: 'f', color: '#f472b6', w: 36, h: 28, description: '꽃밭' },
  { id: 'bush', name: '덤불', category: 'nature', kind: 'object', icon: 'b', color: '#4ade80', w: 40, h: 30, description: '작은 덤불' },

  { id: 'paint_plains', name: '평지', category: 'terrain', kind: 'terrain', icon: 'P', color: '#86b35a', radius: 70, description: '평지를 칠합니다' },
  { id: 'paint_mountain', name: '산', category: 'terrain', kind: 'terrain', icon: 'M', color: '#8b7b6b', radius: 70, description: '산맥 지형을 만듭니다' },
  { id: 'paint_desert', name: '사막', category: 'terrain', kind: 'terrain', icon: 'D', color: '#e6c97a', radius: 80, description: '사막 지형을 만듭니다' },
  { id: 'paint_snow', name: '설원', category: 'terrain', kind: 'terrain', icon: 'S', color: '#e5eef5', radius: 80, description: '눈 덮인 지형을 만듭니다' },
  { id: 'paint_volcanic', name: '화산 지형', category: 'terrain', kind: 'terrain', icon: 'V', color: '#5b3a2e', radius: 65, description: '화산 지형을 만듭니다' },
  { id: 'paint_sea', name: '바다', category: 'terrain', kind: 'terrain', icon: 'O', color: '#2d7dd2', radius: 90, description: '바다를 만듭니다' },
  { id: 'paint_lake', name: '호수(지형)', category: 'terrain', kind: 'terrain', icon: 'L', color: '#5cc3e8', radius: 65, description: '물 지형을 만듭니다' },

  { id: 'human', name: '인간', category: 'life', kind: 'object', icon: 'H', color: '#f59e0b', w: 26, h: 30, description: '사람' },
  { id: 'sheep', name: '양', category: 'life', kind: 'object', icon: 'S', color: '#e5e7eb', w: 34, h: 26, description: '동물: 양' },
  { id: 'cow', name: '소', category: 'life', kind: 'object', icon: 'C', color: '#a78b71', w: 38, h: 28, description: '동물: 소' },
  { id: 'horse', name: '말', category: 'life', kind: 'object', icon: 'M', color: '#92400e', w: 40, h: 30, description: '동물: 말' },
  { id: 'bird', name: '새', category: 'life', kind: 'object', icon: 'B', color: '#60a5fa', w: 24, h: 20, description: '동물: 새' },

  { id: 'earthquake', name: '지진', category: 'disasters', kind: 'disaster', icon: 'E', color: '#a16207', radius: 120, description: '주변 지형과 구조물에 충격' },
  { id: 'meteor', name: '운석 충돌', category: 'disasters', kind: 'disaster', icon: 'M', color: '#ef4444', radius: 95, description: '충돌 지점에 큰 피해' },
  { id: 'volcano', name: '화산 폭발', category: 'disasters', kind: 'disaster', icon: 'V', color: '#f97316', radius: 110, description: '용암과 화산재 확산' },
  { id: 'flood', name: '홍수', category: 'disasters', kind: 'disaster', icon: 'F', color: '#38bdf8', radius: 130, description: '넓은 지역을 물로 덮음' },
  { id: 'wildfire', name: '산불', category: 'disasters', kind: 'disaster', icon: 'W', color: '#fb7185', radius: 110, description: '주변을 태우는 불길' },
];

const DEF_BY_ID = Object.fromEntries(DEFS.map((d) => [d.id, d])) as Record<string, PlaceableDef>;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function agentSpeed(defId: string) {
  switch (defId) { case 'bird': return 38; case 'horse': return 34; case 'sheep': return 18; case 'cow': return 14; case 'human': return 24; default: return 18; }
}
function makeAgent(defId: string, x: number, y: number): Agent {
  const dir = Math.random() * Math.PI * 2;
  return { id: uid(), defId, x, y, vx: Math.cos(dir) * 10, vy: Math.sin(dir) * 10, dir, state: 'wander', nextDecisionAt: 0, speed: agentSpeed(defId) };
}
function normalizeAgents(raw: any): Agent[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((a: any) => a && typeof a.defId === 'string' && typeof a.x === 'number' && typeof a.y === 'number').slice(0, 500).map((a: any) => {
    const defId = String(a.defId);
    const dir = typeof a.dir === 'number' ? a.dir : Math.random() * Math.PI * 2;
    const speed = typeof a.speed === 'number' ? a.speed : agentSpeed(defId);
    const state: AgentState = a.state === 'flee' || a.state === 'idle' || a.state === 'wander' ? a.state : 'wander';
    return { id: typeof a.id === 'string' ? a.id : uid(), defId, x: a.x, y: a.y, vx: typeof a.vx === 'number' ? a.vx : Math.cos(dir) * 10, vy: typeof a.vy === 'number' ? a.vy : Math.sin(dir) * 10, dir, state, nextDecisionAt: typeof a.nextDecisionAt === 'number' ? a.nextDecisionAt : 0, speed };
  });
}
function makeInitialState(): WorldState {
  return { objects: [], agents: [], terrainPaint: [], scorched: [], floods: [], savedAt: null };
}
function loadState(): WorldState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return makeInitialState();
    const p = JSON.parse(raw) as Partial<WorldState> & { objects?: any[]; agents?: any[] };
    const base = makeInitialState();
    const rawObjects = Array.isArray(p.objects) ? p.objects.filter((o: any) => o && typeof o.defId === 'string' && typeof o.x === 'number' && typeof o.y === 'number').slice(0, 2000) : [];
    const staticObjects: PlacedObject[] = [];
    const migratedAgents: Agent[] = [];
    for (const o of rawObjects) {
      const def = DEF_BY_ID[o.defId];
      if (def && def.category === 'life') migratedAgents.push(makeAgent(o.defId, o.x, o.y));
      else staticObjects.push({ id: typeof o.id === 'string' ? o.id : uid(), defId: o.defId, x: o.x, y: o.y });
    }
    const agents = [...normalizeAgents((p as any).agents), ...migratedAgents].slice(0, 500);
    return {
      ...base,
      objects: staticObjects,
      agents,
      terrainPaint: Array.isArray(p.terrainPaint) ? p.terrainPaint.slice(0, 2000) : [],
      scorched: Array.isArray(p.scorched) ? p.scorched.slice(0, 1000) : [],
      floods: Array.isArray(p.floods) ? p.floods.slice(0, 1000) : [],
      savedAt: typeof p.savedAt === 'number' ? p.savedAt : null,
    };
  } catch { return makeInitialState(); }
}
function saveState(s: WorldState) { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, savedAt: Date.now() })); }

function terrainAtBase(x: number, y: number): TerrainId {
  const nx = x / MAP_W;
  const ny = y / MAP_H;
  const edgeDist = Math.min(x, y, MAP_W - x, MAP_H - y);
  if (edgeDist < 70) return 'sea';
  if (edgeDist < 110 && (nx < 0.12 || nx > 0.9 || ny > 0.9)) return 'sea';
  if (x < 260 && y > 260 && y < 1350) return 'sea';
  if (Math.hypot(x - 1500, y - 520) < 120) return 'lake';
  if (Math.hypot(x - 760, y - 1180) < 90) return 'lake';
  if (ny < 0.18) return 'snow';
  if (ny < 0.26 && nx > 0.25 && nx < 0.8) return 'snow';
  if (nx > 0.68 && ny > 0.62) return 'desert';
  if (nx > 0.78 && ny > 0.45) return 'desert';
  const inMount1 = Math.abs((x - 980) * 0.6 + (y - 520) * 0.1) < 120 && Math.abs(y - 520) < 220;
  const inMount2 = Math.hypot(x - 1250, y - 760) < 140;
  const inMount3 = Math.hypot(x - 1120, y - 350) < 110;
  if (inMount1 || inMount2 || inMount3) return 'mountain';
  const forestA = Math.hypot(x - 620, y - 520) < 180;
  const forestB = Math.hypot(x - 520, y - 820) < 160;
  const forestC = Math.hypot(x - 1650, y - 980) < 150;
  const forestD = Math.hypot(x - 1850, y - 420) < 130;
  if (forestA || forestB || forestC || forestD) return 'forest';
  if (Math.hypot(x - 1980, y - 1150) < 120) return 'volcanic';
  return 'plains';
}
function terrainColor(t: TerrainId): string {
  switch (t) {
    case 'plains': return '#7daa55';
    case 'forest': return '#5f8f45';
    case 'mountain': return '#8a837a';
    case 'desert': return '#e3c77a';
    case 'snow': return '#eef4f8';
    case 'sea': return '#2f7ecf';
    case 'lake': return '#56bde6';
    case 'volcanic': return '#6a4a3b';
  }
}
function terrainDetailColor(t: TerrainId): string {
  switch (t) {
    case 'plains': return '#6f9a4a';
    case 'forest': return '#4f7d39';
    case 'mountain': return '#766f67';
    case 'desert': return '#d8b867';
    case 'snow': return '#dfeaf2';
    case 'sea': return '#2a72bc';
    case 'lake': return '#47add8';
    case 'volcanic': return '#5a3d31';
  }
}
function resolveTerrain(base: TerrainId, x: number, y: number, paints: WorldState['terrainPaint'], floods: WorldState['floods']): TerrainId {
  let t = base;
  for (let i = paints.length - 1; i >= 0; i--) {
    const p = paints[i];
    if (Math.hypot(x - p.x, y - p.y) <= p.r) { t = p.terrain; break; }
  }
  for (let i = floods.length - 1; i >= 0; i--) {
    const f = floods[i];
    if (Math.hypot(x - f.x, y - f.y) <= f.r) { t = 'lake'; break; }
  }
  return t;
}
function canPlaceOnTerrain(def: PlaceableDef, terrain: TerrainId): boolean {
  if (def.kind !== 'object') return true;
  if (terrain === 'sea' || terrain === 'lake') return false;
  if (terrain === 'mountain') return ['rock', 'tower', 'castle', 'human', 'sheep', 'bird'].includes(def.id);
  return true;
}

export function WorldSandboxRoot({ onExit, exitLabel = '허브로', title = 'WORLD SANDBOX', subtitle = '카메라로 세계를 둘러보며 자유롭게 배치하고 재난을 일으키는 2D 신 모드' }: { onExit: () => void; exitLabel?: string; title?: string; subtitle?: string }) {
  const [world, setWorld] = useState<WorldState>(() => loadState());
  const worldRef = useRef(world);
  useEffect(() => { worldRef.current = world; }, [world]);

  const [category, setCategory] = useState<Category>('buildings');
  const [selectedId, setSelectedId] = useState<string>('house');
  const [camera, setCamera] = useState<Camera>({ x: MAP_W / 2, y: MAP_H / 2, zoom: 0.75 });
  const cameraRef = useRef(camera);
  useEffect(() => { cameraRef.current = camera; }, [camera]);

  const [mouseWorld, setMouseWorld] = useState<{ x: number; y: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [hoverBlocked, setHoverBlocked] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [disasters, setDisasters] = useState<DisasterFx[]>([]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; camX: number; camY: number; button: number } | null>(null);
  const lastTimeRef = useRef(0);
  const rafRef = useRef(0);
  const toastTimer = useRef<number | null>(null);
  const mouseWorldRef = useRef(mouseWorld);
  useEffect(() => { mouseWorldRef.current = mouseWorld; }, [mouseWorld]);
  const selectedIdRef = useRef(selectedId);
  useEffect(() => { selectedIdRef.current = selectedId; }, [selectedId]);
  const isPanningRef = useRef(isPanning);
  useEffect(() => { isPanningRef.current = isPanning; }, [isPanning]);
  const hoverBlockedRef = useRef(hoverBlocked);
  useEffect(() => { hoverBlockedRef.current = hoverBlocked; }, [hoverBlocked]);
  const disastersRef = useRef(disasters);
  useEffect(() => { disastersRef.current = disasters; }, [disasters]);

  const selectedDef = DEF_BY_ID[selectedId];
  const defsInCategory = DEFS.filter((d) => d.category === category);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1500);
  };

  const getCanvasSize = () => {
    const c = canvasRef.current;
    if (!c) return { w: 1200, h: 700 };
    return { w: c.clientWidth, h: c.clientHeight };
  };
  const screenToWorld = useCallback((sx: number, sy: number, cam = cameraRef.current) => {
    const { w, h } = getCanvasSize();
    return { x: cam.x + (sx - w / 2) / cam.zoom, y: cam.y + (sy - h / 2) / cam.zoom };
  }, []);
  const clampCamera = useCallback((cam: Camera) => {
    const { w, h } = getCanvasSize();
    const halfW = (w / 2) / cam.zoom;
    const halfH = (h / 2) / cam.zoom;
    const minX = Math.min(MAP_W / 2, halfW);
    const maxX = Math.max(MAP_W / 2, MAP_W - halfW);
    const minY = Math.min(MAP_H / 2, halfH);
    const maxY = Math.max(MAP_H / 2, MAP_H - halfH);
    return { ...cam, x: clamp(cam.x, minX, maxX), y: clamp(cam.y, minY, maxY), zoom: clamp(cam.zoom, MIN_ZOOM, MAX_ZOOM) };
  }, []);

  useEffect(() => { setCamera((c) => clampCamera(c)); }, [clampCamera]);
  useEffect(() => {
    const resize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      canvas.style.width = `${Math.floor(rect.width)}px`;
      canvas.style.height = `${Math.floor(rect.height)}px`;
      setCamera((c) => clampCamera(c));
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [clampCamera]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
      if (e.key === 'Escape') setSelectedId('');
    };
    const up = (e: KeyboardEvent) => { keysRef.current[e.key.toLowerCase()] = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => saveState(worldRef.current), 500);
    return () => window.clearTimeout(t);
  }, [world.objects, world.terrainPaint, world.scorched, world.floods]);

  const commitWorld = (updater: (prev: WorldState) => WorldState) => {
    setWorld((prev) => {
      const next = updater(prev);
      worldRef.current = next;
      return next;
    });
  };
  const triggerDisaster = (def: PlaceableDef, x: number, y: number) => {
    const radius = def.radius || 100;
    const fx: DisasterFx = { id: uid(), type: def.id, x, y, radius, startedAt: performance.now(), duration: def.id === 'flood' ? 5000 : def.id === 'wildfire' ? 4500 : 2600 };
    setDisasters((prev) => [...prev, fx].slice(-30));
    commitWorld((prev) => {
      let objects = [...prev.objects];
      let terrainPaint = [...prev.terrainPaint];
      let scorched = [...prev.scorched];
      let floods = [...prev.floods];
      if (def.id === 'earthquake') {
        objects = objects.filter((o) => {
          const od = DEF_BY_ID[o.defId]; if (!od) return false;
          const d = Math.hypot(o.x - x, o.y - y);
          if (d > radius) return true;
          if (['castle', 'tower', 'rock'].includes(od.id)) return d > radius * 0.45;
          return d > radius * 0.7;
        });
        scorched = [...scorched, { x, y, r: radius * 0.75 }];
      } else if (def.id === 'meteor') {
        objects = objects.filter((o) => Math.hypot(o.x - x, o.y - y) > radius * 0.75);
        scorched = [...scorched, { x, y, r: radius }];
        terrainPaint = [...terrainPaint, { x, y, r: radius * 0.55, terrain: 'volcanic' }];
      } else if (def.id === 'volcano') {
        objects = objects.filter((o) => {
          const d = Math.hypot(o.x - x, o.y - y); const od = DEF_BY_ID[o.defId]; if (!od) return false;
          if (d < radius * 0.5) return false;
          if (d < radius && ['tree','forest','flower','bush','farm','house','village'].includes(od.id)) return false;
          return true;
        });
        scorched = [...scorched, { x, y, r: radius * 0.9 }];
        terrainPaint = [...terrainPaint, { x, y, r: radius * 0.8, terrain: 'volcanic' }, { x, y, r: radius * 0.35, terrain: 'mountain' }];
      } else if (def.id === 'flood') {
        objects = objects.filter((o) => {
          const od = DEF_BY_ID[o.defId]; if (!od) return false;
          const d = Math.hypot(o.x - x, o.y - y); if (d > radius) return true;
          if (['castle','tower','rock'].includes(od.id)) return true;
          if (od.category === 'life') return d > radius * 0.5;
          return d > radius * 0.65;
        });
        floods = [...floods, { x, y, r: radius * 0.9 }].slice(-1000);
      } else if (def.id === 'wildfire') {
        objects = objects.filter((o) => {
          const od = DEF_BY_ID[o.defId]; if (!od) return false;
          const d = Math.hypot(o.x - x, o.y - y); if (d > radius) return true;
          if (['tree','forest','flower','bush','farm','house','village','warehouse'].includes(od.id)) return false;
          return true;
        });
        scorched = [...scorched, { x, y, r: radius * 0.85 }];
      }
      return { ...prev, objects, terrainPaint: terrainPaint.slice(-2000), scorched: scorched.slice(-1000), floods };
    });
    showToast(`${def.name} 발생!`);
  };

  const placeAt = useCallback((wx: number, wy: number) => {
    const def = DEF_BY_ID[selectedId];
    if (!def) return;
    if (wx < 0 || wy < 0 || wx > MAP_W || wy > MAP_H) return;
    const w = worldRef.current;
    const t = resolveTerrain(terrainAtBase(wx, wy), wx, wy, w.terrainPaint, w.floods);
    if (def.kind === 'terrain') {
      const terrainId = def.id.replace('paint_', '') as TerrainId;
      commitWorld((prev) => ({ ...prev, terrainPaint: [...prev.terrainPaint, { x: wx, y: wy, r: def.radius || 70, terrain: terrainId }].slice(-2000) }));
      showToast(`${def.name} 지형 적용`);
      return;
    }
    if (def.kind === 'disaster') { triggerDisaster(def, wx, wy); return; }
    if (!canPlaceOnTerrain(def, t)) { showToast('이 위치에는 배치할 수 없습니다.'); return; }
    const objW = def.w || 40; const objH = def.h || 40;
    const tooCloseObj = w.objects.some((o) => {
      const od = DEF_BY_ID[o.defId]; if (!od) return false;
      return Math.hypot(o.x - wx, o.y - wy) < Math.max(16, Math.min(objW, objH, od.w || 40, od.h || 40) * 0.45);
    });
    const tooCloseAgent = w.agents.some((a) => Math.hypot(a.x - wx, a.y - wy) < 18);
    if (tooCloseObj || tooCloseAgent) { showToast('너무 가까워서 배치할 수 없습니다.'); return; }
    if (def.category === 'life') {
      commitWorld((prev) => ({ ...prev, agents: [...prev.agents, makeAgent(def.id, wx, wy)].slice(-500) }));
      return;
    }
    commitWorld((prev) => ({ ...prev, objects: [...prev.objects, { id: uid(), defId: def.id, x: wx, y: wy }].slice(-2000) }));
  }, [selectedId]);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const isPanButton = e.button === 1 || e.button === 2 || (e.button === 0 && (e.altKey || keysRef.current[' ']));
    if (isPanButton) {
      dragRef.current = { active: true, startX: sx, startY: sy, camX: cameraRef.current.x, camY: cameraRef.current.y, button: e.button };
      setIsPanning(true);
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      return;
    }
    if (e.button === 0) { const wp = screenToWorld(sx, sy); placeAt(wp.x, wp.y); }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left; const sy = e.clientY - rect.top;
    const wp = screenToWorld(sx, sy);
    setMouseWorld(wp);
    const drag = dragRef.current;
    if (drag?.active) {
      const dx = sx - drag.startX; const dy = sy - drag.startY;
      setCamera((c) => clampCamera({ ...c, x: drag.camX - dx / c.zoom, y: drag.camY - dy / c.zoom }));
      return;
    }
    const def = DEF_BY_ID[selectedId];
    if (!def) { setHoverBlocked(false); return; }
    if (def.kind === 'object') {
      const t = resolveTerrain(terrainAtBase(wp.x, wp.y), wp.x, wp.y, worldRef.current.terrainPaint, worldRef.current.floods);
      setHoverBlocked(!canPlaceOnTerrain(def, t) || wp.x < 0 || wp.y < 0 || wp.x > MAP_W || wp.y > MAP_H);
    } else {
      setHoverBlocked(wp.x < 0 || wp.y < 0 || wp.x > MAP_W || wp.y > MAP_H);
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.active) { dragRef.current = null; setIsPanning(false); }
    try { (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); } catch {}
  };

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left; const sy = e.clientY - rect.top;
      const before = screenToWorld(sx, sy);
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      setCamera((c) => {
        const nextZoom = clamp(c.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        const { w, h } = getCanvasSize();
        const nx = before.x - (sx - w / 2) / nextZoom;
        const ny = before.y - (sy - h / 2) / nextZoom;
        return clampCamera({ ...c, x: nx, y: ny, zoom: nextZoom });
      });
    };
    canvas.addEventListener('wheel', onWheelNative, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheelNative);
  }, [clampCamera, screenToWorld]);

  function updateAgents(dt: number, timeMs: number) {
    const w = worldRef.current;
    if (w.agents.length === 0) return;
    const fx = disastersRef.current;
    let changed = false;
    const nextAgents = w.agents.map((a) => {
      let { x, y, vx, vy, dir, state, nextDecisionAt, speed } = a;
      // flee from active disasters
      let fleeX = 0; let fleeY = 0; let fleeing = false;
      for (const f of fx) {
        const age = (timeMs - f.startedAt) / 1000;
        if (age < 0 || age > f.duration / 1000 + 0.8) continue;
        const d = Math.hypot(x - f.x, y - f.y);
        const r = f.radius + 40;
        if (d < r) {
          const push = (r - d) / r;
          const nx = d === 0 ? Math.random() - 0.5 : (x - f.x) / d;
          const ny = d === 0 ? Math.random() - 0.5 : (y - f.y) / d;
          fleeX += nx * push; fleeY += ny * push; fleeing = true;
        }
      }
      if (fleeing) {
        state = 'flee';
        const fl = Math.hypot(fleeX, fleeY) || 1;
        dir = Math.atan2(fleeY / fl, fleeX / fl);
        const sp = speed * 1.8;
        vx = Math.cos(dir) * sp; vy = Math.sin(dir) * sp;
        nextDecisionAt = timeMs + 300;
      } else {
        if (state === 'flee') { state = 'wander'; nextDecisionAt = 0; }
        if (timeMs >= nextDecisionAt) {
          // decide new behavior
          const roll = Math.random();
          if (roll < 0.25) {
            state = 'idle'; vx = 0; vy = 0; nextDecisionAt = timeMs + 800 + Math.random() * 1600;
          } else {
            state = 'wander';
            dir += (Math.random() - 0.5) * Math.PI * 0.9;
            const sp = speed * (0.5 + Math.random() * 0.6);
            vx = Math.cos(dir) * sp; vy = Math.sin(dir) * sp;
            nextDecisionAt = timeMs + 900 + Math.random() * 1800;
          }
        }
      }

      let nx = x + vx * dt;
      let ny = y + vy * dt;
      // bounds
      const margin = 30;
      if (nx < margin || nx > MAP_W - margin) { dir = Math.PI - dir; vx = Math.cos(dir) * Math.abs(vx || speed * 0.5); nx = clamp(nx, margin, MAP_W - margin); nextDecisionAt = Math.min(nextDecisionAt, timeMs + 400); }
      if (ny < margin || ny > MAP_H - margin) { dir = -dir; vy = Math.sin(dir) * Math.abs(vy || speed * 0.5); ny = clamp(ny, margin, MAP_H - margin); nextDecisionAt = Math.min(nextDecisionAt, timeMs + 400); }

      // terrain avoidance (non-birds avoid sea/lake)
      const t = resolveTerrain(terrainAtBase(nx, ny), nx, ny, w.terrainPaint, w.floods);
      const canFly = a.defId === 'bird';
      const blocked = !canFly && (t === 'sea' || t === 'lake');
      const mountainBlocked = (a.defId === 'cow' || a.defId === 'horse' || a.defId === 'sheep') && t === 'mountain';
      if (blocked || mountainBlocked) {
        dir = dir + Math.PI * (0.6 + Math.random() * 0.8);
        vx = Math.cos(dir) * speed * 0.7; vy = Math.sin(dir) * speed * 0.7;
        nx = x; ny = y;
        nextDecisionAt = Math.min(nextDecisionAt, timeMs + 500);
      }

      if (nx !== a.x || ny !== a.y || vx !== a.vx || vy !== a.vy || state !== a.state || dir !== a.dir) changed = true;
      return { ...a, x: nx, y: ny, vx, vy, dir, state, nextDecisionAt, speed };
    });
    if (changed) {
      const nextWorld = { ...worldRef.current, agents: nextAgents };
      worldRef.current = nextWorld;
      // don't call setWorld every frame; render reads ref. We'll sync occasionally via save.
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    let syncAccum = 0;
    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastTimeRef.current) / 1000 || 0.016);
      lastTimeRef.current = time;
      syncAccum += dt;
      const keys = keysRef.current;
      let dx = 0; let dy = 0;
      if (keys['arrowleft'] || keys['a']) dx -= 1;
      if (keys['arrowright'] || keys['d']) dx += 1;
      if (keys['arrowup'] || keys['w']) dy -= 1;
      if (keys['arrowdown'] || keys['s']) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy) || 1;
        const speed = 700 / cameraRef.current.zoom;
        setCamera((c) => clampCamera({ ...c, x: c.x + (dx / len) * speed * dt, y: c.y + (dy / len) * speed * dt }));
      }
      setDisasters((prev) => {
        const now = performance.now();
        const next = prev.filter((f) => now - f.startedAt < f.duration + 1200);
        return next.length === prev.length ? prev : next;
      });
      updateAgents(dt, performance.now());
      if (syncAccum > 1.0) { syncAccum = 0; setWorld({ ...worldRef.current }); }
      render(ctx, canvas, worldRef.current, cameraRef.current, disastersRef.current, time);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [clampCamera]);

  function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
  }
  function shade(hex: string, amt: number) {
    const num = parseInt(hex.replace('#',''), 16);
    const r = clamp(((num >> 16) & 0xff) + amt, 0, 255);
    const g = clamp(((num >> 8) & 0xff) + amt, 0, 255);
    const b = clamp((num & 0xff) + amt, 0, 255);
    return `rgb(${r},${g},${b})`;
  }
  function drawObject(ctx: CanvasRenderingContext2D, def: PlaceableDef, x: number, y: number) {
    const w = def.w || 40; const h = def.h || 40;
    ctx.save();
    if (def.category === 'buildings') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x + 4, y + h / 2 + 2, w * 0.45, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = def.color; roundRect(ctx, x - w / 2, y - h / 2 + 8, w, h - 8, 4); ctx.fill();
      ctx.fillStyle = shade(def.color, 25); ctx.beginPath(); ctx.moveTo(x - w / 2 - 6, y - h / 2 + 12); ctx.lineTo(x, y - h / 2 - 10); ctx.lineTo(x + w / 2 + 6, y - h / 2 + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3b2a1a'; roundRect(ctx, x - 7, y + h / 2 - 18, 14, 18, 2); ctx.fill();
      ctx.fillStyle = '#fde68a'; if (w > 50) { ctx.fillRect(x - w / 4 - 5, y - 2, 10, 10); ctx.fillRect(x + w / 4 - 5, y - 2, 10, 10); } else { ctx.fillRect(x - 5, y - 4, 10, 10); }
      if (def.id === 'castle' || def.id === 'village') {
        ctx.fillStyle = 'rgba(15,23,42,0.75)'; ctx.font = '10px sans-serif'; const tw = ctx.measureText(def.name).width;
        roundRect(ctx, x - tw / 2 - 5, y + h / 2 + 4, tw + 10, 14, 6); ctx.fill();
        ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.fillText(def.name, x, y + h / 2 + 14); ctx.textAlign = 'start';
      }
    } else if (def.category === 'nature') {
      if (def.id === 'tree') {
        ctx.fillStyle = '#7a4a21'; roundRect(ctx, x - 5, y + 2, 10, 18, 3); ctx.fill();
        ctx.fillStyle = '#2f8a3a'; ctx.beginPath(); ctx.arc(x, y - 8, 16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#46a34f'; ctx.beginPath(); ctx.arc(x - 6, y - 2, 10, 0, Math.PI * 2); ctx.fill();
      } else if (def.id === 'forest') {
        ctx.fillStyle = 'rgba(22,101,52,0.25)'; ctx.beginPath(); ctx.ellipse(x, y + 10, w * 0.45, h * 0.28, 0, 0, Math.PI * 2); ctx.fill();
        const pts = [[-28,-6],[-8,-18],[14,-10],[30,-2],[0,4],[-18,8],[20,10]];
        for (const [ox,oy] of pts) { ctx.fillStyle = '#6b4220'; ctx.fillRect(x + ox - 3, y + oy + 8, 6, 12); ctx.fillStyle = '#2f8a3a'; ctx.beginPath(); ctx.arc(x + ox, y + oy, 13, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.arc(x + ox - 4, y + oy - 2, 7, 0, Math.PI * 2); ctx.fill(); }
      } else if (def.id === 'rock') {
        ctx.fillStyle = '#8a8680'; ctx.beginPath(); ctx.moveTo(x - 18, y + 12); ctx.lineTo(x - 8, y - 10); ctx.lineTo(x + 10, y - 14); ctx.lineTo(x + 22, y + 2); ctx.lineTo(x + 16, y + 14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a8a29e'; ctx.beginPath(); ctx.moveTo(x - 10, y + 10); ctx.lineTo(x - 4, y - 4); ctx.lineTo(x + 8, y - 6); ctx.lineTo(x + 10, y + 10); ctx.closePath(); ctx.fill();
      } else if (def.id === 'lake_obj') {
        ctx.fillStyle = '#4fb6e8'; ctx.beginPath(); ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7dd3f7'; ctx.beginPath(); ctx.ellipse(x - 8, y - 4, w / 2 - 14, h / 2 - 12, 0, 0, Math.PI * 2); ctx.fill();
      } else if (def.id === 'flower') {
        for (let i = 0; i < 6; i++) { const ox = (i % 3) * 10 - 10; const oy = Math.floor(i / 3) * 10 - 5; ctx.fillStyle = '#4ade80'; ctx.fillRect(x + ox - 1, y + oy, 2, 8); ctx.fillStyle = ['#fb7185','#fde047','#f9a8d4','#c4b5fd','#fdba74','#93c5fd'][i]; ctx.beginPath(); ctx.arc(x + ox, y + oy, 4, 0, Math.PI * 2); ctx.fill(); }
      } else if (def.id === 'bush') {
        ctx.fillStyle = '#3f9a45'; ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5fba63'; ctx.beginPath(); ctx.arc(x - 8, y + 4, 10, 0, Math.PI * 2); ctx.arc(x + 8, y + 4, 10, 0, Math.PI * 2); ctx.fill();
      }
    } else if (def.category === 'life') {
      if (def.id === 'human') {
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(x, y + 13, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 3, y + 4); ctx.lineTo(x - 4, y + 12); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 3, y + 4); ctx.lineTo(x + 4, y + 12); ctx.stroke();
        ctx.fillStyle = '#3b82f6'; roundRect(ctx, x - 7, y - 4, 14, 12, 4); ctx.fill();
        ctx.fillStyle = '#f6d7c3'; ctx.beginPath(); ctx.arc(x, y - 10, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4a3728'; ctx.beginPath(); ctx.arc(x, y - 11, 6.5, Math.PI, 0); ctx.lineTo(x + 6, y - 8); ctx.lineTo(x - 6, y - 8); ctx.closePath(); ctx.fill();
      } else {
        const labels: Record<string, string> = { sheep: '양', cow: '소', horse: '말', bird: '새' };
        ctx.fillStyle = def.color; ctx.beginPath(); ctx.ellipse(x, y + 2, (def.w||30)/2, (def.h||20)/2, 0, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#1f2937'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(labels[def.id] || def.name, x, y + 5); ctx.textAlign = 'start';
      }
    }
    ctx.restore();
  }

  function drawDisasterFx(ctx: CanvasRenderingContext2D, fx: DisasterFx, age: number, dur: number, time: number) {
    const p = Math.min(1, age / dur);
    const fade = age > dur ? Math.max(0, 1 - (age - dur) / 1.2) : 1;
    ctx.save(); ctx.globalAlpha = fade;
    if (fx.type === 'earthquake') {
      for (let i = 0; i < 3; i++) { const rp = ((p + i * 0.25) % 1); ctx.strokeStyle = `rgba(120,72,20,${0.7 * (1 - rp)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius * (0.2 + rp * 0.8), 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = 'rgba(120,72,20,0.12)'; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2); ctx.fill();
    } else if (fx.type === 'meteor') {
      ctx.fillStyle = `rgba(60,20,10,${0.35 * fade})`; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius * (0.6 + p * 0.4), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,120,40,${0.5 * (1 - p * 0.7)})`; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,200,120,${0.8 * (1 - p)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius * p, 0, Math.PI * 2); ctx.stroke();
    } else if (fx.type === 'volcano') {
      ctx.fillStyle = 'rgba(80,35,20,0.25)'; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2); ctx.fill();
      const g = ctx.createRadialGradient(fx.x, fx.y, 10, fx.x, fx.y, fx.radius * 0.7);
      g.addColorStop(0, `rgba(255,120,30,${0.6 * (1 - p * 0.5)})`); g.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius * 0.7, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 5; i++) { const a = (p * 0.8 + i * 0.15) % 1; ctx.fillStyle = `rgba(90,90,90,${0.25 * (1 - a)})`; ctx.beginPath(); ctx.arc(fx.x + Math.sin(i * 1.7) * 40 * a, fx.y - 30 - a * 90, 18 + a * 24, 0, Math.PI * 2); ctx.fill(); }
    } else if (fx.type === 'flood') {
      ctx.fillStyle = `rgba(56,160,230,${0.2 * fade})`; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(180,235,255,${0.6 * fade})`; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const rr = fx.radius * (0.3 + i * 0.18) + Math.sin(time / 300 + i) * 4; ctx.beginPath(); ctx.arc(fx.x, fx.y, rr, 0, Math.PI * 2); ctx.stroke(); }
    } else if (fx.type === 'wildfire') {
      ctx.fillStyle = `rgba(255,90,30,${0.12 * fade})`; ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 10; i++) { const ang = (i / 10) * Math.PI * 2 + p * 0.5; const rr = fx.radius * (0.35 + (i % 3) * 0.18); const px = fx.x + Math.cos(ang) * rr; const py = fx.y + Math.sin(ang) * rr * 0.7; const fl = 10 + Math.sin(time / 80 + i) * 5; const g = ctx.createRadialGradient(px, py, 0, px, py, fl); g.addColorStop(0,'rgba(255,220,120,0.8)'); g.addColorStop(0.5,'rgba(255,120,30,0.5)'); g.addColorStop(1,'rgba(255,60,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, fl, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }

  function render(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, w: WorldState, cam: Camera, fx: DisasterFx[], time: number) {
    const dpr = window.devicePixelRatio || 1;
    const vw = canvas.width / dpr; const vh = canvas.height / dpr;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, vw, vh);
    ctx.fillStyle = '#1a2740'; ctx.fillRect(0, 0, vw, vh);
    ctx.save(); ctx.translate(vw / 2 - cam.x * cam.zoom, vh / 2 - cam.y * cam.zoom); ctx.scale(cam.zoom, cam.zoom);

    const margin = 120 / cam.zoom;
    const minX = cam.x - vw / 2 / cam.zoom - margin; const maxX = cam.x + vw / 2 / cam.zoom + margin;
    const minY = cam.y - vh / 2 / cam.zoom - margin; const maxY = cam.y + vh / 2 / cam.zoom + margin;
    const tile = 48;
    const startX = Math.max(0, Math.floor(minX / tile) * tile);
    const endX = Math.min(MAP_W, Math.ceil(maxX / tile) * tile);
    const startY = Math.max(0, Math.floor(minY / tile) * tile);
    const endY = Math.min(MAP_H, Math.ceil(maxY / tile) * tile);
    for (let y = startY; y < endY; y += tile) {
      for (let x = startX; x < endX; x += tile) {
        const cx = x + tile / 2; const cy = y + tile / 2;
        const t = resolveTerrain(terrainAtBase(cx, cy), cx, cy, w.terrainPaint, w.floods);
        ctx.fillStyle = terrainColor(t); ctx.fillRect(x, y, tile + 1, tile + 1);
        ctx.fillStyle = terrainDetailColor(t);
        if (t === 'forest') { ctx.fillRect(x + 8, y + 10, 3, 8); ctx.fillRect(x + 28, y + 26, 3, 8); }
        else if (t === 'mountain') { ctx.beginPath(); ctx.moveTo(x + 8, y + 38); ctx.lineTo(x + 24, y + 10); ctx.lineTo(x + 40, y + 38); ctx.closePath(); ctx.fill(); }
        else if (t === 'desert') { ctx.fillRect(x + 10, y + 30, 18, 3); }
        else if (t === 'sea' || t === 'lake') { ctx.globalAlpha = 0.25; ctx.fillStyle = '#d7f3ff'; ctx.fillRect(x + 6, y + 16, 18, 2); ctx.fillRect(x + 22, y + 30, 14, 2); ctx.globalAlpha = 1; }
        else if (t === 'snow') { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.25; ctx.fillRect(x + 10, y + 10, 8, 4); ctx.globalAlpha = 1; }
        else if (t === 'volcanic') { ctx.fillStyle = '#8a4b2f'; ctx.fillRect(x + 18, y + 18, 8, 8); }
        else { ctx.globalAlpha = 0.2; ctx.fillRect(x + 10, y + 12, 2, 4); ctx.fillRect(x + 30, y + 28, 2, 4); ctx.globalAlpha = 1; }
      }
    }

    for (const s of w.scorched) { const g = ctx.createRadialGradient(s.x, s.y, s.r * 0.2, s.x, s.y, s.r); g.addColorStop(0, 'rgba(45,30,20,0.45)'); g.addColorStop(1, 'rgba(45,30,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }

    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('북부 설원', 1100, 140); ctx.fillText('서부 해역', 150, 800); ctx.fillText('중앙 산맥', 1120, 520); ctx.fillText('녹색 평원', 760, 760); ctx.fillText('동부 사막', 1900, 1180); ctx.fillText('화산 지대', 1980, 1250);
    ctx.restore();

    // objects sorted by y
    const sorted = [...w.objects].sort((a, b) => a.y - b.y);
    for (const obj of sorted) { const def = DEF_BY_ID[obj.defId]; if (!def) continue; if (obj.x < minX - 120 || obj.x > maxX + 120 || obj.y < minY - 120 || obj.y > maxY + 120) continue; drawObject(ctx, def, obj.x, obj.y); }

    // life agents (NPC/creatures) - each moves with its own AI
    const sortedAgents = [...(w.agents || [])].sort((a, b) => a.y - b.y);
    for (const ag of sortedAgents) {
      if (ag.x < minX - 80 || ag.x > maxX + 80 || ag.y < minY - 80 || ag.y > maxY + 80) continue;
      const def = DEF_BY_ID[ag.defId];
      if (!def) continue;
      const moving = ag.state === 'wander' || ag.state === 'flee';
      const bob = Math.sin(time / 180 + ag.x * 0.7 + ag.y * 0.3) * (moving ? 2.2 : 0.8);
      drawObject(ctx, def, ag.x, ag.y + bob);
      if (ag.state === 'flee') {
        ctx.fillStyle = '#fb7185';
        ctx.beginPath(); ctx.arc(ag.x, ag.y + bob - (def.h || 24) * 0.55, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    const now = performance.now();
    for (const f of fx) { const age = (now - f.startedAt) / 1000; const dur = f.duration / 1000; if (age < 0 || age > dur + 1.2) continue; drawDisasterFx(ctx, f, age, dur, time); }

    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, MAP_W, MAP_H);

    const m = mouseWorldRef.current; const selDef = selectedIdRef.current ? DEF_BY_ID[selectedIdRef.current] : null;
    if (m && selDef && !isPanningRef.current) {
      if (selDef.kind === 'terrain' || selDef.kind === 'disaster') {
        ctx.beginPath(); ctx.arc(m.x, m.y, selDef.radius || 80, 0, Math.PI * 2);
        ctx.fillStyle = selDef.kind === 'disaster' ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.12)'; ctx.fill();
        ctx.strokeStyle = hoverBlockedRef.current ? '#fb7185' : (selDef.kind === 'disaster' ? '#f97316' : '#f8fafc');
        ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
      } else {
        const ow = selDef.w || 40; const oh = selDef.h || 40;
        ctx.globalAlpha = 0.75; drawObject(ctx, selDef, m.x, m.y); ctx.globalAlpha = 1;
        ctx.strokeStyle = hoverBlockedRef.current ? '#fb7185' : '#86efac'; ctx.lineWidth = 2; ctx.strokeRect(m.x - ow / 2 - 4, m.y - oh / 2 - 4, ow + 8, oh + 8);
      }
    }
    ctx.restore();

    // minimap
    const mw = 180; const mh = 120; const pad = 14; const mx = vw - mw - pad; const my = vh - mh - pad;
    ctx.fillStyle = 'rgba(15,23,42,0.78)'; roundRect(ctx, mx, my, mw, mh, 8); ctx.fill(); ctx.strokeStyle = 'rgba(148,163,184,0.7)'; ctx.stroke();
    const stepX = MAP_W / mw; const stepY = MAP_H / mh;
    for (let py = 0; py < mh; py += 3) { for (let px = 0; px < mw; px += 3) { const wx = px * stepX; const wy = py * stepY; const t = resolveTerrain(terrainAtBase(wx, wy), wx, wy, w.terrainPaint, w.floods); ctx.fillStyle = terrainColor(t); ctx.fillRect(mx + px, my + py, 3, 3); } }
    const viewW = (vw / cam.zoom) * (mw / MAP_W); const viewH = (vh / cam.zoom) * (mh / MAP_H);
    const vx = mx + (cam.x / MAP_W) * mw - viewW / 2; const vy = my + (cam.y / MAP_H) * mh - viewH / 2;
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.5; ctx.strokeRect(vx, vy, viewW, viewH);
    ctx.fillStyle = '#fda4af';
    for (const ag of (w.agents||[])) { const ax = mx + (ag.x / MAP_W) * mw; const ay = my + (ag.y / MAP_H) * mh; ctx.fillRect(ax-1, ay-1, 2, 2); }
    ctx.fillStyle = '#e2e8f0'; ctx.font = '10px sans-serif'; ctx.fillText('미니맵', mx + 8, my + 14);
    ctx.restore();
  }

  const saveNow = () => { const stamped = { ...worldRef.current, savedAt: Date.now() }; saveState(stamped); setWorld(stamped); worldRef.current = stamped; showToast('저장되었습니다.'); };
  const clearWorld = () => { const fresh = makeInitialState(); localStorage.removeItem(STORAGE_KEY); setWorld(fresh); worldRef.current = fresh; setDisasters([]); showToast('월드를 초기화했습니다.'); };
  const deleteLast = () => { commitWorld((prev) => {
    if (prev.agents.length > 0) return { ...prev, agents: prev.agents.slice(0, -1) };
    return { ...prev, objects: prev.objects.slice(0, -1) };
  }); showToast('마지막 배치를 삭제했습니다.'); };

  const cursorLabel = selectedDef ? (selectedDef.kind === 'disaster' ? '클릭으로 재난 발생' : selectedDef.kind === 'terrain' ? '클릭으로 지형 칠하기' : '클릭으로 배치') : '선택 없음';

  return (
    <div className="h-screen bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-slate-950/95">
        <div className="flex items-center gap-3">
          <button onClick={() => { saveState(worldRef.current); onExit(); }} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm">
            <ArrowLeft size={16} /> {exitLabel}
          </button>
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-cyan-300">{title}</h1>
            <p className="text-xs text-slate-400">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button onClick={() => setCamera((c) => clampCamera({ ...c, zoom: c.zoom * 1.15 }))} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700" title="확대"><ZoomIn size={16} /></button>
          <button onClick={() => setCamera((c) => clampCamera({ ...c, zoom: c.zoom / 1.15 }))} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700" title="축소"><ZoomOut size={16} /></button>
          <button onClick={deleteLast} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm"><Eraser size={15} /> 되돌리기</button>
          <button onClick={saveNow} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-sky-900/60 hover:bg-sky-800 border border-sky-700 text-sm"><Save size={15} /> 저장</button>
          <button onClick={clearWorld} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-900/60 hover:bg-rose-800 border border-rose-700 text-sm"><Trash2 size={15} /> 초기화</button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        <div className="w-[290px] min-w-[290px] border-r border-slate-800 bg-slate-900/95 flex flex-col min-h-0">
          <div className="p-3 border-b border-slate-800">
            <div className="text-sm font-semibold text-slate-200 mb-2">인벤토리</div>
            <div className="grid grid-cols-5 gap-1">
              {CATEGORIES.map((c) => (
                <button key={c.id} onClick={() => { setCategory(c.id); const first = DEFS.find((d) => d.category === c.id); if (first) setSelectedId(first.id); }}
                  className={`flex flex-col items-center justify-center rounded-lg py-2 text-[11px] border transition-colors ${category === c.id ? 'bg-cyan-900/50 border-cyan-500 text-cyan-100' : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'}`}>
                  <span className="text-base leading-none mb-1 font-bold">{c.icon}</span>
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 border-b border-slate-800">
            <div className="text-xs text-slate-400 mb-1">선택됨</div>
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-lg font-bold text-cyan-200">{selectedDef?.icon || '-'}</div>
              <div className="min-w-0">
                <div className="font-semibold text-sm text-slate-100 truncate">{selectedDef?.name || '없음'}</div>
                <div className="text-[11px] text-slate-400 truncate">{selectedDef?.description || '인벤토리에서 선택하세요'}</div>
              </div>
            </div>
            <div className="mt-2 text-[11px] text-amber-300/90">{cursorLabel}</div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto p-3">
            <div className="grid grid-cols-2 gap-2">
              {defsInCategory.map((def) => (
                <button key={def.id} onClick={() => setSelectedId(def.id)}
                  className={`text-left rounded-xl border p-2 transition-colors ${selectedId === def.id ? 'bg-cyan-900/40 border-cyan-500' : 'bg-slate-800/60 border-slate-700 hover:bg-slate-800'}`}>
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded bg-slate-900/70 border border-slate-700 flex items-center justify-center text-xs font-bold text-cyan-200">{def.icon}</span>
                    <span className="text-sm font-medium text-slate-100 leading-tight">{def.name}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 leading-snug">{def.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
            <div className="flex items-center gap-1"><Move size={12} /> WASD / 방향키: 카메라 이동</div>
            <div>마우스 드래그(휠/우클릭): 카메라 이동</div>
            <div>휠 스크롤: 확대/축소</div>
            <div>좌클릭: 배치 / 재난 발생</div>
            <div>Esc: 선택 해제</div>
          </div>
        </div>

        <div className="flex-1 min-w-0 min-h-0 relative bg-slate-950" ref={containerRef}>
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full block"
            style={{ cursor: isPanning ? 'grabbing' : (selectedDef ? 'crosshair' : 'default') }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => { setMouseWorld(null); if (dragRef.current?.active) { dragRef.current = null; setIsPanning(false); } }}
            onContextMenu={(e) => e.preventDefault()}
          />

          <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
            <div className="px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700 text-xs text-slate-200 backdrop-blur-sm">
              <span className="text-slate-400">줌</span> {Math.round(camera.zoom * 100)}%
              <span className="mx-2 text-slate-600">|</span>
              <span className="text-slate-400">오브젝트</span> {world.objects.length}
              <span className="mx-2 text-slate-600">|</span>
              <span className="text-slate-400">생명체</span> {world.agents.length}
            </div>
          </div>
          <div className="absolute top-3 right-3 pointer-events-none">
            <div className="px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700 text-xs text-slate-300 backdrop-blur-sm max-w-[280px]">
              <div className="font-semibold text-slate-100 mb-1 flex items-center gap-1"><MousePointer2 size={12} /> {selectedDef ? selectedDef.name : '도구 없음'}</div>
              <div>{selectedDef?.kind === 'disaster' ? '지도에서 위치를 클릭하면 재난이 발생합니다.' : selectedDef?.kind === 'terrain' ? '지도 위를 클릭해 지형을 칠할 수 있습니다.' : selectedDef ? '지도 위를 클릭해 배치합니다. 우클릭/휠 드래그로 카메라 이동.' : '왼쪽 인벤토리에서 항목을 선택하세요.'}</div>
            </div>
          </div>

          {toast && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-slate-900/90 border border-cyan-600/60 text-cyan-100 text-sm shadow-lg pointer-events-none">
              {toast}
            </div>
          )}

          {mouseWorld && (
            <div className="absolute bottom-3 left-3 px-2 py-1 rounded bg-slate-950/60 border border-slate-800 text-[10px] text-slate-400 pointer-events-none">
              X {Math.round(mouseWorld.x)} · Y {Math.round(mouseWorld.y)} · {(() => { const t = resolveTerrain(terrainAtBase(mouseWorld.x, mouseWorld.y), mouseWorld.x, mouseWorld.y, world.terrainPaint, world.floods); const names: Record<TerrainId,string> = { plains:'평지', forest:'숲', mountain:'산', desert:'사막', snow:'설원', sea:'바다', lake:'호수', volcanic:'화산 지형' }; return names[t]; })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
