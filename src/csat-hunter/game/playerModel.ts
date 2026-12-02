import * as THREE from 'three';

export interface StudentModel {
  group: THREE.Group;
  update(dt: number, speed: number, grounded: boolean): void;
}

function part(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 3인칭에서 전신이 보이는 수험생 캐릭터. 이후 옷/얼굴 커스터마이징을 붙이기 쉽게 분리했다. */
export function createStudentModel(): StudentModel {
  const group = new THREE.Group();

  const skin = new THREE.MeshStandardMaterial({ color: '#e8b98f', roughness: 0.82 });
  const uniform = new THREE.MeshStandardMaterial({ color: '#253654', roughness: 0.72 });
  const uniformDark = new THREE.MeshStandardMaterial({ color: '#1b2942', roughness: 0.76 });
  const trousers = new THREE.MeshStandardMaterial({ color: '#2c3442', roughness: 0.82 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#171b22', roughness: 0.6 });
  const shirt = new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.78 });
  const hair = new THREE.MeshStandardMaterial({ color: '#171514', roughness: 0.9 });
  const tie = new THREE.MeshStandardMaterial({ color: '#9b2f3a', roughness: 0.74 });
  const backpack = new THREE.MeshStandardMaterial({ color: '#30343b', roughness: 0.85 });

  // 몸통과 교복
  group.add(part(0.46, 0.58, 0.28, uniform, 0, 1.06, 0));
  group.add(part(0.2, 0.4, 0.02, shirt, 0, 1.1, -0.15));
  group.add(part(0.07, 0.28, 0.02, tie, 0, 1.12, -0.165));
  group.add(part(0.27, 0.08, 0.29, uniformDark, 0, 1.34, 0));

  // 머리
  group.add(part(0.24, 0.26, 0.24, skin, 0, 1.52, 0));
  group.add(part(0.26, 0.09, 0.26, hair, 0, 1.66, 0.005));
  group.add(part(0.24, 0.035, 0.03, hair, 0, 1.62, -0.125));
  group.add(part(0.035, 0.045, 0.02, new THREE.MeshBasicMaterial({ color: '#211a18' }), -0.058, 1.53, -0.126));
  group.add(part(0.035, 0.045, 0.02, new THREE.MeshBasicMaterial({ color: '#211a18' }), 0.058, 1.53, -0.126));
  group.add(part(0.12, 0.03, 0.02, new THREE.MeshBasicMaterial({ color: '#b87367' }), 0, 1.46, -0.128));

  // 가방
  group.add(part(0.32, 0.39, 0.15, backpack, 0, 1.1, 0.2));
  group.add(part(0.04, 0.36, 0.03, uniformDark, -0.2, 1.1, -0.055));
  group.add(part(0.04, 0.36, 0.03, uniformDark, 0.2, 1.1, -0.055));

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 1.3, 0);
  leftArm.add(part(0.12, 0.52, 0.14, uniform, 0, -0.26, 0));
  leftArm.add(part(0.1, 0.1, 0.12, skin, 0, -0.56, -0.01));
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.31, 1.3, 0);
  rightArm.add(part(0.12, 0.52, 0.14, uniform, 0, -0.26, 0));
  rightArm.add(part(0.1, 0.1, 0.12, skin, 0, -0.56, -0.01));
  group.add(rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.13, 0.82, 0);
  leftLeg.add(part(0.17, 0.72, 0.19, trousers, 0, -0.36, 0));
  leftLeg.add(part(0.19, 0.09, 0.28, shoe, 0, -0.75, -0.04));
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.13, 0.82, 0);
  rightLeg.add(part(0.17, 0.72, 0.19, trousers, 0, -0.36, 0));
  rightLeg.add(part(0.19, 0.09, 0.28, shoe, 0, -0.75, -0.04));
  group.add(rightLeg);

  let phase = 0;

  return {
    group,
    update(dt, speed, grounded) {
      const moving = speed > 0.12;
      if (moving && grounded) phase += dt * (6 + speed * 1.5);

      const swing = moving && grounded ? Math.sin(phase) * Math.min(0.52, 0.16 + speed * 0.07) : 0;
      const targetLeftLeg = grounded ? swing : -0.24;
      const targetRightLeg = grounded ? -swing : 0.24;
      const targetLeftArm = grounded ? -swing * 0.82 : 0.32;
      const targetRightArm = grounded ? swing * 0.82 : -0.32;
      const damp = 1 - Math.exp(-dt * 12);

      leftLeg.rotation.x += (targetLeftLeg - leftLeg.rotation.x) * damp;
      rightLeg.rotation.x += (targetRightLeg - rightLeg.rotation.x) * damp;
      leftArm.rotation.x += (targetLeftArm - leftArm.rotation.x) * damp;
      rightArm.rotation.x += (targetRightArm - rightArm.rotation.x) * damp;
    },
  };
}
