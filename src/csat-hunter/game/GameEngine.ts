import * as THREE from 'three';
import { createClassroom, ROOM_BOUNDS, type CollisionBox } from './classroom';
import { createStudentModel } from './playerModel';
import { createStudentSystem } from './students';

export type CameraMode = 'FIRST' | 'THIRD';

interface GameEngineCallbacks {
  onCameraModeChange: (mode: CameraMode) => void;
  onPointerLockChange: (locked: boolean) => void;
}

const PLAYER_RADIUS = 0.3;
const WALK_SPEED = 3.0;
const RUN_SPEED = 5.35;
const JUMP_SPEED = 5.15;
const GRAVITY = 18;
const THIRD_PERSON_DISTANCE = 4.2;
const THIRD_PERSON_HEIGHT = 1.02;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export class CsatHunterEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: GameEngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(62, 1, 0.05, 100);
  private readonly clock = new THREE.Clock();
  private readonly playerModel = createStudentModel();
  private readonly students = createStudentSystem();
  private readonly colliders: CollisionBox[];
  private readonly position = new THREE.Vector3(0, 0, 0.6);
  private readonly velocity = new THREE.Vector3();
  private readonly keys = new Set<string>();

  private cameraMode: CameraMode = 'FIRST';
  private yaw = 0;
  private pitch = -0.04;
  private verticalVelocity = 0;
  private onGround = true;
  private jumpQueued = false;
  private bobPhase = 0;
  private cameraSnap = true;
  private raf = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, callbacks: GameEngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene.background = new THREE.Color('#b8cbd3');
    this.scene.add(new THREE.HemisphereLight('#f4f8ff', '#756b5b', 1.25));
    this.scene.add(new THREE.AmbientLight('#fff2dc', 0.28));

    const sun = new THREE.DirectionalLight('#fff0d5', 2.35);
    sun.position.set(-9, 8, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 24;
    sun.shadow.bias = -0.0005;
    sun.target.position.set(0, 1, 0);
    this.scene.add(sun);
    this.scene.add(sun.target);

    for (const x of [-3.6, 3.6]) {
      const ceilingLight = new THREE.PointLight('#ffe9c3', 7.5, 8.5, 2);
      ceilingLight.position.set(x, 3.05, 0);
      this.scene.add(ceilingLight);
    }

    const classroom = createClassroom();
    this.colliders = classroom.colliders;
    this.scene.add(classroom.group);

    this.scene.add(this.students.group);

    this.playerModel.group.visible = false;
    this.scene.add(this.playerModel.group);

    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 1.56, 0.6);
    this.resize();

    this.canvas.addEventListener('click', this.onCanvasClick);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);

    this.clock.start();
    this.raf = requestAnimationFrame(this.animate);
  }

  requestPointerLock() {
    if (document.pointerLockElement === this.canvas) return;
    const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    if (result && typeof result.catch === 'function') result.catch(() => {});
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'FIRST' ? 'THIRD' : 'FIRST';
    this.playerModel.group.visible = this.cameraMode === 'THIRD';
    this.cameraSnap = true;
    this.callbacks.onCameraModeChange(this.cameraMode);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();

    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) value.dispose();
        }
        material.dispose();
      }
    });
    this.renderer.dispose();
  }

  private animate = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.animate);
  };

  private update(dt: number) {
    this.updateMovement(dt);
    this.updatePlayerVisual(dt);
    this.students.update(dt);
    this.updateCamera(dt);
  }

  private updateMovement(dt: number) {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const movement = new THREE.Vector3();

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) movement.add(forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) movement.sub(forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) movement.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) movement.sub(right);

    if (movement.lengthSq() > 0) movement.normalize();
    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = running ? RUN_SPEED : WALK_SPEED;
    const acceleration = this.onGround ? 15 : 5;

    this.velocity.x = damp(this.velocity.x, movement.x * speed, acceleration, dt);
    this.velocity.z = damp(this.velocity.z, movement.z * speed, acceleration, dt);

    if (this.jumpQueued && this.onGround) {
      this.verticalVelocity = JUMP_SPEED;
      this.onGround = false;
    }
    this.jumpQueued = false;

    this.verticalVelocity -= GRAVITY * dt;
    this.position.y += this.verticalVelocity * dt;
    if (this.position.y <= 0) {
      this.position.y = 0;
      this.verticalVelocity = 0;
      this.onGround = true;
    }

    const oldX = this.position.x;
    const oldZ = this.position.z;

    this.position.x += this.velocity.x * dt;
    this.position.x = clamp(this.position.x, ROOM_BOUNDS.minX, ROOM_BOUNDS.maxX);
    this.resolveCollisions('x', oldX);

    this.position.z += this.velocity.z * dt;
    this.position.z = clamp(this.position.z, ROOM_BOUNDS.minZ, ROOM_BOUNDS.maxZ);
    this.resolveCollisions('z', oldZ);
  }

  private resolveCollisions(axis: 'x' | 'z', oldValue: number) {
    for (const collider of this.colliders) {
      if (!this.overlaps(collider)) continue;

      if (axis === 'x') {
        if (oldValue + PLAYER_RADIUS <= collider.minX + 0.001) {
          this.position.x = collider.minX - PLAYER_RADIUS;
        } else if (oldValue - PLAYER_RADIUS >= collider.maxX - 0.001) {
          this.position.x = collider.maxX + PLAYER_RADIUS;
        } else {
          this.position.x = oldValue;
        }
        this.velocity.x = 0;
      } else {
        if (oldValue + PLAYER_RADIUS <= collider.minZ + 0.001) {
          this.position.z = collider.minZ - PLAYER_RADIUS;
        } else if (oldValue - PLAYER_RADIUS >= collider.maxZ - 0.001) {
          this.position.z = collider.maxZ + PLAYER_RADIUS;
        } else {
          this.position.z = oldValue;
        }
        this.velocity.z = 0;
      }
    }
  }

  private overlaps(collider: CollisionBox) {
    return (
      this.position.x + PLAYER_RADIUS > collider.minX &&
      this.position.x - PLAYER_RADIUS < collider.maxX &&
      this.position.z + PLAYER_RADIUS > collider.minZ &&
      this.position.z - PLAYER_RADIUS < collider.maxZ
    );
  }

  private updatePlayerVisual(dt: number) {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.playerModel.group.position.copy(this.position);
    this.playerModel.group.rotation.y = this.yaw;
    this.playerModel.update(dt, speed, this.onGround);

    if (this.cameraMode === 'FIRST' && this.onGround && speed > 0.2) {
      this.bobPhase += dt * speed * 2.3;
    }
  }

  private updateCamera(dt: number) {
    let bob = 0;
    if (this.cameraMode === 'FIRST' && this.onGround) {
      bob = Math.sin(this.bobPhase) * 0.018;
    }

    if (this.cameraMode === 'FIRST') {
      this.camera.position.set(this.position.x, this.position.y + 1.56 + bob, this.position.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.cameraSnap = true;
      return;
    }

    const target = new THREE.Vector3(
      this.position.x,
      this.position.y + THIRD_PERSON_HEIGHT,
      this.position.z,
    );
    const cosPitch = Math.cos(this.pitch);
    const desired = new THREE.Vector3(
      this.position.x + Math.sin(this.yaw) * cosPitch * THIRD_PERSON_DISTANCE,
      target.y - Math.sin(this.pitch) * THIRD_PERSON_DISTANCE + 0.52,
      this.position.z + Math.cos(this.yaw) * cosPitch * THIRD_PERSON_DISTANCE,
    );

    desired.x = clamp(desired.x, -6.72, 6.72);
    desired.z = clamp(desired.z, -4.72, 4.72);
    desired.y = clamp(desired.y, 0.58, 3.16);

    if (this.cameraSnap) {
      this.camera.position.copy(desired);
      this.cameraSnap = false;
    } else {
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 14));
    }
    this.camera.lookAt(target);
  }

  private resize() {
    const width = this.canvas.clientWidth || 960;
    const height = this.canvas.clientHeight || 540;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private onResize = () => {
    this.resize();
  };

  private onCanvasClick = () => {
    this.requestPointerLock();
  };

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.canvas;
    if (!locked) {
      this.keys.clear();
      this.jumpQueued = false;
    }
    this.callbacks.onPointerLockChange(locked);
  };

  private onMouseMove = (event: MouseEvent) => {
    if (document.pointerLockElement !== this.canvas) return;
    this.yaw -= event.movementX * 0.0022;
    this.pitch -= event.movementY * 0.0022;
    this.pitch = clamp(this.pitch, -1.32, 1.32);
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.code === 'KeyV' && !event.repeat) {
      this.toggleCameraMode();
      return;
    }
    if (
      event.code === 'KeyW' ||
      event.code === 'KeyA' ||
      event.code === 'KeyS' ||
      event.code === 'KeyD' ||
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight' ||
      event.code === 'Space'
    ) {
      event.preventDefault();
    }
    this.keys.add(event.code);
    if (event.code === 'Space' && !event.repeat) this.jumpQueued = true;
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.jumpQueued = false;
  };
}
