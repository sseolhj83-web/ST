export type SimResourceType = 'wood' | 'stone' | 'food';
export type SimBuildingType = 'house' | 'warehouse' | 'farm';
export type VillageStage = 'settlement' | 'small_village' | 'developed_village' | 'city';

export interface SimResourceNode {
  id: string;
  type: SimResourceType;
  x: number;
  y: number;
  amount: number;
  max: number;
}

export interface SimBuilding {
  id: string;
  type: SimBuildingType;
  x: number;
  y: number;
  villageId: string;
}

export interface SimVillage {
  id: string;
  name: string;
  x: number;
  y: number;
  stage: VillageStage;
  population: number;
  resources: { wood: number; stone: number; food: number };
  buildingIds: string[];
  foodBuffer: number;
  foundedAt: number;
}

export interface SimHuman {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  villageId: string | null;
  task: 'wander' | 'gather' | 'return' | 'build' | 'social';
  targetId: string | null;
  carry: { wood: number; stone: number; food: number };
  cooldown: number;
  age: number;
}

export interface SimState {
  humans: SimHuman[];
  resources: SimResourceNode[];
  villages: SimVillage[];
  buildings: SimBuilding[];
  tick: number;
  nextId: number;
  selectedVillageId: string | null;
  notices: string[];
}

export const SIM_W = 1120;
export const SIM_H = 720;

function uid(state: SimState, prefix: string) {
  const id = `${prefix}_${state.nextId}`;
  state.nextId += 1;
  return id;
}

function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function choice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const HUMAN_NAMES = ['아린','도윤','하린','민준','서아','지호','유나','현우','시아','준서','가온','나린','다온','라온','하준'];
const VILLAGE_NAMES = ['새싹 마을','바람 마을','돌담 마을','햇살 마을','숲길 마을','강가 마을','언덕 마을','별빛 마을'];

function stageLabel(stage: VillageStage) {
  switch (stage) {
    case 'settlement': return '정착지';
    case 'small_village': return '작은 마을';
    case 'developed_village': return '발전된 마을';
    case 'city': return '도시';
  }
}

export function getStageLabel(stage: VillageStage) { return stageLabel(stage); }

function stageFromVillage(v: SimVillage): VillageStage {
  const pop = v.population;
  const totalRes = v.resources.wood + v.resources.stone + v.resources.food;
  const buildings = v.buildingIds.length;
  if (pop >= 16 && totalRes >= 120 && buildings >= 6) return 'city';
  if (pop >= 10 && totalRes >= 70 && buildings >= 4) return 'developed_village';
  if (pop >= 5 && totalRes >= 30 && buildings >= 2) return 'small_village';
  return 'settlement';
}

function wantedBuildings(stage: VillageStage): SimBuildingType[] {
  if (stage === 'settlement') return ['house'];
  if (stage === 'small_village') return ['house', 'farm', 'warehouse'];
  if (stage === 'developed_village') return ['house', 'farm', 'warehouse', 'house'];
  return ['house', 'farm', 'warehouse', 'house', 'farm'];
}

function buildingCost(type: SimBuildingType) {
  if (type === 'house') return { wood: 8, stone: 4, food: 0 };
  if (type === 'warehouse') return { wood: 10, stone: 8, food: 0 };
  return { wood: 6, stone: 3, food: 4 };
}

function canPay(v: SimVillage, cost: { wood: number; stone: number; food: number }) {
  return v.resources.wood >= cost.wood && v.resources.stone >= cost.stone && v.resources.food >= cost.food;
}

function pay(v: SimVillage, cost: { wood: number; stone: number; food: number }) {
  v.resources.wood -= cost.wood;
  v.resources.stone -= cost.stone;
  v.resources.food -= cost.food;
}

function pushNotice(state: SimState, text: string) {
  state.notices.unshift(text);
  state.notices = state.notices.slice(0, 8);
}

export function createInitialSimState(): SimState {
  const state: SimState = {
    humans: [],
    resources: [],
    villages: [],
    buildings: [],
    tick: 0,
    nextId: 1,
    selectedVillageId: null,
    notices: ['문명 시뮬레이션이 시작되었습니다. 인간들이 자원을 모으기 시작합니다.'],
  };

  const resourceSeeds: Array<{ type: SimResourceType; x: number; y: number; amount: number }> = [
    { type: 'wood', x: 90, y: 120, amount: 24 }, { type: 'wood', x: 160, y: 180, amount: 20 },
    { type: 'wood', x: 300, y: 130, amount: 22 }, { type: 'wood', x: 980, y: 520, amount: 24 },
    { type: 'wood', x: 1040, y: 580, amount: 20 }, { type: 'wood', x: 860, y: 620, amount: 18 },
    { type: 'stone', x: 210, y: 560, amount: 26 }, { type: 'stone', x: 320, y: 620, amount: 22 },
    { type: 'stone', x: 980, y: 160, amount: 20 }, { type: 'stone', x: 900, y: 250, amount: 18 },
    { type: 'food', x: 430, y: 560, amount: 20 }, { type: 'food', x: 620, y: 610, amount: 18 },
    { type: 'food', x: 700, y: 520, amount: 20 }, { type: 'food', x: 150, y: 340, amount: 16 },
    { type: 'food', x: 1000, y: 360, amount: 18 },
  ];
  for (const r of resourceSeeds) {
    state.resources.push({ id: uid(state, 'res'), type: r.type, x: r.x, y: r.y, amount: r.amount, max: r.amount });
  }

  const humanSeeds = [
    { x: 520, y: 360 }, { x: 560, y: 390 }, { x: 480, y: 400 }, { x: 600, y: 350 },
    { x: 260, y: 420 }, { x: 760, y: 260 },
  ];
  humanSeeds.forEach((h, i) => {
    state.humans.push({
      id: uid(state, 'human'),
      name: HUMAN_NAMES[i % HUMAN_NAMES.length],
      x: h.x, y: h.y,
      vx: (Math.random() - 0.5) * 20,
      vy: (Math.random() - 0.5) * 20,
      villageId: null,
      task: 'wander',
      targetId: null,
      carry: { wood: 0, stone: 0, food: 0 },
      cooldown: Math.random() * 2,
      age: 0,
    });
  });

  return state;
}

function nearestResource(state: SimState, human: SimHuman, type?: SimResourceType) {
  let best: SimResourceNode | null = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    if (r.amount <= 0) continue;
    if (type && r.type !== type) continue;
    const d = dist(human.x, human.y, r.x, r.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

function villageCenter(village: SimVillage) {
  return { x: village.x, y: village.y };
}

function ensureVillageForHumans(state: SimState) {
  // form a settlement when enough unaffiliated humans cluster
  const unaffiliated = state.humans.filter((h) => !h.villageId);
  for (const h of unaffiliated) {
    const nearby = unaffiliated.filter((o) => dist(h.x, h.y, o.x, o.y) < 90);
    if (nearby.length >= 3) {
      const avgX = nearby.reduce((s, n) => s + n.x, 0) / nearby.length;
      const avgY = nearby.reduce((s, n) => s + n.y, 0) / nearby.length;
      const tooClose = state.villages.some((v) => dist(v.x, v.y, avgX, avgY) < 140);
      if (tooClose) continue;
      const village: SimVillage = {
        id: uid(state, 'village'),
        name: VILLAGE_NAMES[state.villages.length % VILLAGE_NAMES.length] || `마을 ${state.villages.length + 1}`,
        x: clamp(avgX, 120, SIM_W - 120),
        y: clamp(avgY, 140, SIM_H - 120),
        stage: 'settlement',
        population: 0,
        resources: { wood: 0, stone: 0, food: 0 },
        buildingIds: [],
        foodBuffer: 10,
        foundedAt: state.tick,
      };
      state.villages.push(village);
      for (const n of nearby) {
        n.villageId = village.id;
        n.task = 'wander';
        n.targetId = null;
      }
      pushNotice(state, `${village.name} 정착지가 형성되었습니다.`);
      return;
    }
  }
}

function maybeBuild(state: SimState, village: SimVillage) {
  const wanted = wantedBuildings(village.stage);
  // count existing
  const counts: Record<SimBuildingType, number> = { house: 0, warehouse: 0, farm: 0 };
  for (const b of state.buildings) if (b.villageId === village.id) counts[b.type]++;
  for (const type of wanted) {
    if (type === 'house' && counts.house >= Math.ceil(village.population / 2) + 1) continue;
    if (type === 'farm' && counts.farm >= (village.stage === 'settlement' ? 0 : village.stage === 'small_village' ? 1 : 2)) continue;
    if (type === 'warehouse' && counts.warehouse >= 1) continue;
    const cost = buildingCost(type);
    if (!canPay(village, cost)) continue;
    // place building around village
    const idx = village.buildingIds.length;
    const angle = idx * 1.2;
    const radius = 34 + (idx % 3) * 22;
    const b: SimBuilding = {
      id: uid(state, 'bld'),
      type,
      x: clamp(village.x + Math.cos(angle) * radius, 60, SIM_W - 80),
      y: clamp(village.y + Math.sin(angle) * radius, 70, SIM_H - 80),
      villageId: village.id,
    };
    // avoid obvious overlap
    if (state.buildings.some((o) => dist(o.x, o.y, b.x, b.y) < 34)) continue;
    pay(village, cost);
    state.buildings.push(b);
    village.buildingIds.push(b.id);
    pushNotice(state, `${village.name}에 ${type === 'house' ? '집' : type === 'warehouse' ? '창고' : '농장'}이 건설되었습니다.`);
    return;
  }
}

function updateVillageStats(state: SimState, village: SimVillage) {
  village.population = state.humans.filter((h) => h.villageId === village.id).length;
  const nextStage = stageFromVillage(village);
  if (nextStage !== village.stage) {
    village.stage = nextStage;
    pushNotice(state, `${village.name}이(가) ${stageLabel(nextStage)} 단계로 발전했습니다!`);
  }
}

export function tickSim(prev: SimState, dt: number): SimState {
  // shallow clone containers for React; mutate cloned objects
  const state: SimState = {
    ...prev,
    humans: prev.humans.map((h) => ({ ...h, carry: { ...h.carry } })),
    resources: prev.resources.map((r) => ({ ...r })),
    villages: prev.villages.map((v) => ({ ...v, resources: { ...v.resources }, buildingIds: [...v.buildingIds] })),
    buildings: prev.buildings.map((b) => ({ ...b })),
    notices: [...prev.notices],
  };
  state.tick += dt;

  // regrow resources slowly
  for (const r of state.resources) {
    if (r.amount < r.max) r.amount = Math.min(r.max, r.amount + dt * 0.15);
  }

  for (const h of state.humans) {
    h.age += dt;
    h.cooldown = Math.max(0, h.cooldown - dt);

    const village = h.villageId ? state.villages.find((v) => v.id === h.villageId) ?? null : null;

    // pick a task
    if (h.cooldown <= 0) {
      const carried = h.carry.wood + h.carry.stone + h.carry.food;
      if (carried >= 8 && village) {
        h.task = 'return'; h.targetId = village.id;
      } else if (carried >= 8 && !village) {
        // 소속 마을이 없으면 들고 있는 자원을 들고 떠돌며 정착지를 기다린다.
        h.task = 'wander'; h.targetId = null; h.cooldown = 1.0;
      } else if (!h.targetId || h.task === 'wander') {
        // choose needed resource
        let need: SimResourceType | undefined;
        if (village) {
          const vr = village.resources;
          need = vr.food <= vr.wood && vr.food <= vr.stone ? 'food' : vr.wood <= vr.stone ? 'wood' : 'stone';
        }
        const target = nearestResource(state, h, need) || nearestResource(state, h);
        if (target) { h.task = 'gather'; h.targetId = target.id; }
        else { h.task = 'wander'; h.targetId = null; }
        h.cooldown = 0.5;
      }
    }

    let tx = h.x + h.vx * dt * 0.1;
    let ty = h.y + h.vy * dt * 0.1;
    let speed = 26;

    if (h.task === 'gather' && h.targetId) {
      const r = state.resources.find((n) => n.id === h.targetId && n.amount > 0);
      if (!r) { h.task = 'wander'; h.targetId = null; h.cooldown = 0; }
      else {
        const d = dist(h.x, h.y, r.x, r.y);
        if (d > 8) {
          h.x += ((r.x - h.x) / d) * speed * dt;
          h.y += ((r.y - h.y) / d) * speed * dt;
        } else {
          const take = Math.min(2, r.amount);
          r.amount -= take;
          h.carry[r.type] += take;
          h.cooldown = 1.2;
          const carried = h.carry.wood + h.carry.stone + h.carry.food;
          if (carried >= 8 && village) {
            h.task = 'return'; h.targetId = village.id;
          } else if (carried >= 8 && !village) {
            h.task = 'wander'; h.targetId = null;
          } else {
            h.task = 'wander'; h.targetId = null;
          }
        }
      }
    } else if (h.task === 'return' && village) {
      const c = villageCenter(village);
      const d = dist(h.x, h.y, c.x, c.y);
      if (d > 10) {
        h.x += ((c.x - h.x) / d) * speed * dt;
        h.y += ((c.y - h.y) / d) * speed * dt;
      } else {
        village.resources.wood += h.carry.wood;
        village.resources.stone += h.carry.stone;
        village.resources.food += h.carry.food;
        h.carry.wood = 0; h.carry.stone = 0; h.carry.food = 0;
        h.task = 'wander'; h.targetId = null; h.cooldown = 0.5;
      }
    } else {
      // wander / social drift
      if (Math.random() < dt * 0.8) {
        h.vx = (Math.random() - 0.5) * 40;
        h.vy = (Math.random() - 0.5) * 40;
      }
      // drift toward own village a bit
      if (village && Math.random() < 0.02) {
        const c = villageCenter(village);
        h.vx += (c.x - h.x) * 0.01;
        h.vy += (c.y - h.y) * 0.01;
      }
      h.x = clamp(h.x + h.vx * dt * 0.3, 30, SIM_W - 30);
      h.y = clamp(h.y + h.vy * dt * 0.3, 40, SIM_H - 30);
      // occasional social interaction
      if (Math.random() < dt * 0.02) {
        const other = state.humans.find((o) => o.id !== h.id && dist(o.x, o.y, h.x, h.y) < 30);
        if (other) {
          h.task = 'social'; h.cooldown = 0.8;
          h.vx = -h.vx * 0.3; h.vy = -h.vy * 0.3;
          // spread village membership when socializing near village
          if (!h.villageId && other.villageId) h.villageId = other.villageId;
          if (h.villageId && !other.villageId) other.villageId = h.villageId;
        }
      }
    }
  }

  ensureVillageForHumans(state);

  // village economy / population / building
  for (const village of state.villages) {
    updateVillageStats(state, village);
    // food consumption
    village.foodBuffer -= village.population * dt * 0.08;
    while (village.foodBuffer < 0 && village.resources.food > 0) {
      village.resources.food -= 1;
      village.foodBuffer += 6;
    }
    // starvation
    if (village.foodBuffer < -10 && village.population > 1 && Math.random() < dt * 0.05) {
      const victim = state.humans.find((h) => h.villageId === village.id);
      if (victim) {
        state.humans = state.humans.filter((h) => h.id !== victim.id);
        village.foodBuffer = 0;
        pushNotice(state, `${village.name}에서 식량 부족으로 인구가 감소했습니다.`);
      }
    }
    // growth
    const houses = state.buildings.filter((b) => b.villageId === village.id && b.type === 'house').length;
    const capacity = 3 + houses * 2;
    if (village.population >= 2 && village.population < capacity && village.resources.food >= 8 && Math.random() < dt * 0.04) {
      state.humans.push({
        id: uid(state, 'human'),
        name: choice(HUMAN_NAMES),
        x: village.x + (Math.random() - 0.5) * 20,
        y: village.y + (Math.random() - 0.5) * 20,
        vx: 0, vy: 0,
        villageId: village.id,
        task: 'wander', targetId: null,
        carry: { wood: 0, stone: 0, food: 0 },
        cooldown: 1,
        age: 0,
      });
      village.resources.food = Math.max(0, village.resources.food - 4);
      pushNotice(state, `${village.name}에 새 주민이 태어났습니다.`);
    }

    maybeBuild(state, village);
    updateVillageStats(state, village);
  }

  // keep selected village valid
  if (state.selectedVillageId && !state.villages.some((v) => v.id === state.selectedVillageId)) {
    state.selectedVillageId = null;
  }

  return state;
}
