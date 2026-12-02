/** 학생이 할 수 있는 부정행위 종류. */
export type CheatKind = 'phone' | 'note' | 'peek';

/**
 * 부정행위 행동 상태.
 * - exam: 정상 응시
 * - prepare: 부정행위를 시작하려는 짧은 준비 동작
 * - act: 실제 부정행위를 하는 중
 * - conceal: 부정행위를 숨기고 원래 자세로 돌아가는 중
 */
export type CheatState = 'exam' | 'prepare' | 'act' | 'conceal';

/** 학생 프로필에 지정하는 부정행위 설정. */
export interface CheatSetup {
  kind: CheatKind;
  /** 옆 학생을 훔쳐볼 방향. -1 = 왼쪽, 1 = 오른쪽. 생략하면 1. */
  side?: -1 | 1;
  /** 시험 시작 후 첫 부정행위까지의 대기 시간 범위(초). */
  firstDelay: [number, number];
  /** 부정행위 지속 시간 범위(초). */
  duration: [number, number];
  /** 부정행위가 끝난 뒤 다음 부정행위까지의 대기 시간 범위(초). */
  cooldown: [number, number];
}

/**
 * 학생 모델에 전달하는 현재 부정행위 포즈.
 * time은 부정행위가 시작된 뒤 흐른 시간으로, 손·고개의 미세한 움직임에 사용한다.
 */
export interface CheatPose {
  kind: CheatKind;
  side: number;
  time: number;
}

/** 이후 적발/추적 시스템에서 사용할 수 있도록 노출하는 학생별 행동 상태. */
export interface CheatStatus {
  kind: CheatKind;
  state: CheatState;
  /** prepare 또는 act 상태이면 true. */
  active: boolean;
  side: number;
  /** 현재 상태가 시작된 뒤 흐른 시간(초). */
  elapsed: number;
  /** 현재 상태의 예정 지속 시간(초). */
  phaseDuration: number;
  /** 이번 시험에서 부정행위를 시작한 횟수. */
  occurrences: number;
}

const randomInRange = (range: [number, number]) =>
  range[0] + Math.random() * (range[1] - range[0]);

/**
 * 한 학생의 부정행위 타이밍과 상태를 관리한다.
 * 무작위 시점에 prepare → act → conceal → exam 순서로 순환하며,
 * 부정행위 중에는 CheatPose를 반환해 학생 모델이 해당 자세로 부드럽게 전환하게 한다.
 */
export class CheatBehavior {
  readonly kind: CheatKind;
  readonly side: number;

  private readonly setup: CheatSetup;
  private state: CheatState = 'exam';
  private timer = 0;
  private phaseDuration: number;
  private occurrences = 0;
  private activeTime = 0;

  constructor(setup: CheatSetup) {
    this.setup = setup;
    this.kind = setup.kind;
    this.side = setup.side ?? 1;
    this.phaseDuration = randomInRange(setup.firstDelay);
  }

  getStatus(): CheatStatus {
    return {
      kind: this.kind,
      state: this.state,
      active: this.state === 'prepare' || this.state === 'act',
      side: this.side,
      elapsed: this.timer,
      phaseDuration: this.phaseDuration,
      occurrences: this.occurrences,
    };
  }

  update(dt: number): CheatPose | null {
    if (dt <= 0) {
      return this.currentPose();
    }

    this.timer += dt;

    // 프레임이 길어져 상태를 여러 번 넘어가도 안전하게 처리한다.
    let guard = 0;
    while (this.timer >= this.phaseDuration && guard < 8) {
      this.timer -= this.phaseDuration;
      this.advance();
      guard += 1;
    }

    if (this.state === 'prepare' || this.state === 'act') {
      this.activeTime += dt;
      return this.currentPose();
    }

    return null;
  }

  private currentPose(): CheatPose | null {
    if (this.state !== 'prepare' && this.state !== 'act') return null;
    return { kind: this.kind, side: this.side, time: this.activeTime };
  }

  private advance() {
    switch (this.state) {
      case 'exam':
        this.state = 'prepare';
        this.phaseDuration = 0.55 + Math.random() * 0.55;
        this.occurrences += 1;
        this.activeTime = 0;
        break;
      case 'prepare':
        this.state = 'act';
        this.phaseDuration = randomInRange(this.setup.duration);
        break;
      case 'act':
        this.state = 'conceal';
        this.phaseDuration = 0.45 + Math.random() * 0.4;
        break;
      case 'conceal':
        this.state = 'exam';
        this.phaseDuration = randomInRange(this.setup.cooldown);
        break;
    }
  }
}
