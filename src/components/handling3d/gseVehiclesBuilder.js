import * as THREE from "three";

const MAT_SHARED = {
  tire: new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.88, metalness: 0.05 }),
  rim: new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.28, metalness: 0.75 }),
  chassis: new THREE.MeshStandardMaterial({ color: "#1f2937", roughness: 0.65, metalness: 0.45 }),
  glass: new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.08, metalness: 0.85, emissive: "#38bdf8", emissiveIntensity: 0.12 }),
  metal: new THREE.MeshStandardMaterial({ color: "#94a3b8", roughness: 0.3, metalness: 0.82 }),
};

function addAxleWheels(group, trackHalf, zPositions, radius = 0.34, width = 0.22) {
  zPositions.forEach((z) => {
    [-1, 1].forEach((side) => {
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, width, 16),
        MAT_SHARED.tire
      );
      tire.rotation.z = Math.PI / 2;
      tire.position.set(side * trackHalf, radius, z);
      tire.castShadow = true;
      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.02, 12),
        MAT_SHARED.rim
      );
      rim.rotation.z = Math.PI / 2;
      rim.position.set(side * trackHalf, radius, z);
      group.add(tire, rim);
    });
  });
}

function addWarningBeacon(group, x, y, z) {
  const mat = new THREE.MeshStandardMaterial({
    color: "#f59e0b",
    emissive: "#f59e0b",
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 12), mat);
  beacon.position.set(x, y, z);
  group.add(beacon);
  return mat;
}

function createTruckCab(colorHex, width = 1.8, height = 1.35, length = 1.45) {
  const cabMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.18 });
  const cab = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), cabMat);
  body.position.y = height * 0.5;
  body.castShadow = true;
  cab.add(body);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.88, height * 0.44, 0.08),
    MAT_SHARED.glass
  );
  windshield.position.set(0, height * 0.68, length * 0.5 + 0.01);
  cab.add(windshield);
  return cab;
}

function buildFuelBowser(dims) {
  const group = new THREE.Group();
  addAxleWheels(group, 1.05, [-2.2, 0.2, 2.3], 0.44, 0.28);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 6.4), MAT_SHARED.chassis);
  frame.position.set(0, 0.6, 0);
  frame.castShadow = true;
  group.add(frame);

  const cab = createTruckCab("#f8fafc", 2.1, 1.65, 1.65);
  cab.position.set(0, 0.72, 2.45);
  group.add(cab);

  // Cylindrical Fuel Tank + Orange Hazard Stripes
  const tankMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.32, metalness: 0.22 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 4.2, 20), tankMat);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, 1.65, -0.75);
  tank.castShadow = true;
  group.add(tank);

  const stripeMat = new THREE.MeshStandardMaterial({ color: "#ea580c", roughness: 0.4, metalness: 0.1 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.7, 20), stripeMat);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 1.65, -0.75);
  group.add(band);

  // Elevated hose boom connecting toward aircraft wing refueling nozzle
  const boomMat = new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.75, metalness: 0.1 });
  const hoseGroup = new THREE.Group();
  const vertRise = Math.max(0.4, dims.wingFuelPos.y - 1.6);
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.7, 1.6, 0.4),
    new THREE.Vector3(-1.35, 1.2 + vertRise * 0.45, 0.2),
    new THREE.Vector3(-2.15, dims.wingFuelPos.y - 0.15, 0),
  ]);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 14, 0.065, 8, false), boomMat);
  hoseGroup.add(hose);
  group.add(hoseGroup);

  const beaconMat = addWarningBeacon(group, 0, 2.48, 2.5);
  return { group, beaconMat, activeAccessory: hoseGroup };
}

function buildAirstairTruck(dims) {
  const group = new THREE.Group();
  addAxleWheels(group, 0.92, [-1.8, 1.8], 0.36, 0.24);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.24, 4.9), MAT_SHARED.chassis);
  frame.position.set(0, 0.52, 0);
  group.add(frame);

  const cab = createTruckCab("#0284c7", 1.75, 1.25, 1.25);
  cab.position.set(0.05, 0.64, -1.7);
  group.add(cab);

  // Angled Staircase Ramp climbing toward +Z at target door height
  const stairGroup = new THREE.Group();
  const targetH = Math.max(1.75, dims.l1Door.y - 0.25);
  const stairLen = 3.8;
  const angle = Math.atan2(targetH - 0.65, stairLen * 0.72);
  const rampMat = new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.42, metalness: 0.45 });
  const railMat = new THREE.MeshStandardMaterial({ color: "#0284c7", roughness: 0.38, metalness: 0.28 });

  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.18, stairLen), rampMat);
  ramp.position.set(0, 0.65 + (targetH - 0.65) * 0.48, 0.35);
  ramp.rotation.x = -angle;
  ramp.castShadow = true;
  stairGroup.add(ramp);

  [-0.64, 0.64].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, stairLen), railMat);
    rail.position.set(rx, 0.65 + (targetH - 0.65) * 0.48 + 0.46, 0.35);
    rail.rotation.x = -angle;
    stairGroup.add(rail);
  });

  // Top landing platform
  const platform = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 1.15), railMat);
  platform.position.set(0, targetH, 2.25);
  platform.castShadow = true;
  stairGroup.add(platform);
  group.add(stairGroup);

  const beaconMat = addWarningBeacon(group, 0, 2.0, -1.7);
  return { group, beaconMat, activeAccessory: null };
}

function buildCrewBus() {
  const group = new THREE.Group();
  addAxleWheels(group, 1.02, [-2.4, 2.4], 0.4, 0.26);

  const bodyMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.35, metalness: 0.15 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: "#0ea5e9", roughness: 0.4, metalness: 0.2 });

  const shell = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.05, 6.8), bodyMat);
  shell.position.set(0, 1.48, 0);
  shell.castShadow = true;
  group.add(shell);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.32, 6.82), stripeMat);
  stripe.position.set(0, 0.92, 0);
  group.add(stripe);

  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(2.19, 0.68, 5.8), MAT_SHARED.glass);
  glassBand.position.set(0, 1.88, 0.1);
  group.add(glassBand);

  const beaconMat = addWarningBeacon(group, 0, 2.6, 2.9);
  return { group, beaconMat, activeAccessory: null };
}

function buildBeltLoader(dims) {
  const group = new THREE.Group();
  addAxleWheels(group, 0.78, [-1.45, 1.45], 0.32, 0.22);

  const bodyMat = new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.42, metalness: 0.25 });
  const beltMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.82, metalness: 0.1 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.52, 4.2), bodyMat);
  base.position.set(0, 0.62, 0);
  base.castShadow = true;
  group.add(base);

  // Tilted Conveyor Belt Boom pointing toward cargo hatch
  const beltBoom = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.22, 5.6), beltMat);
  beltBoom.position.set(0, Math.max(1.25, dims.cargoDoor.y * 0.68), 0.7);
  beltBoom.rotation.x = -0.26;
  beltBoom.castShadow = true;
  group.add(beltBoom);

  // Suitcases traveling on belt + trailing baggage cart
  const bagColors = ["#dc2626", "#2563eb", "#0f766e", "#7c3aed"];
  const luggageGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.32, 0.58),
      new THREE.MeshStandardMaterial({ color: bagColors[i % bagColors.length], roughness: 0.65 })
    );
    bag.position.set(0, Math.max(1.25, dims.cargoDoor.y * 0.68) + 0.18 + i * 0.22, -0.5 + i * 0.9);
    luggageGroup.add(bag);
  }
  group.add(luggageGroup);

  const beaconMat = addWarningBeacon(group, -0.6, 0.98, 1.8);
  return { group, beaconMat, activeAccessory: luggageGroup };
}

function buildCleaningHiLift(dims) {
  const group = new THREE.Group();
  addAxleWheels(group, 0.96, [-1.9, 1.9], 0.38, 0.24);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.26, 5.2), MAT_SHARED.chassis);
  frame.position.set(0, 0.56, 0);
  group.add(frame);

  const cab = createTruckCab("#10b981", 1.85, 1.35, 1.3);
  cab.position.set(0, 0.68, 2.0);
  group.add(cab);

  const boxMat = new THREE.MeshStandardMaterial({ color: "#ecfdf5", roughness: 0.36, metalness: 0.15 });
  const vanBox = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.75, 3.6), boxMat);
  const liftY = Math.max(1.65, dims.aftDoor.y - 0.15);
  vanBox.position.set(0, liftY, -0.55);
  vanBox.castShadow = true;
  group.add(vanBox);

  // Scissor lift struts underneath
  const scissor = new THREE.Mesh(new THREE.BoxGeometry(0.95, Math.max(0.6, liftY - 0.8), 1.4), MAT_SHARED.metal);
  scissor.position.set(0, 0.68 + (liftY - 0.8) * 0.45, -0.55);
  group.add(scissor);

  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.16, 1.1),
    new THREE.MeshStandardMaterial({ color: "#059669", roughness: 0.45 })
  );
  bridge.position.set(0, liftY - 0.65, 1.4);
  group.add(bridge);

  const beaconMat = addWarningBeacon(group, 0, 2.15, 2.0);
  return { group, beaconMat, activeAccessory: bridge };
}

function buildServiceTankTruck(tankColor, hoseColor) {
  const group = new THREE.Group();
  addAxleWheels(group, 0.78, [-1.3, 1.3], 0.32, 0.2);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 3.8), MAT_SHARED.chassis);
  frame.position.set(0, 0.48, 0);
  group.add(frame);

  const cab = createTruckCab("#f1f5f9", 1.5, 1.15, 1.1);
  cab.position.set(0, 0.58, 1.25);
  group.add(cab);

  const tank = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 1.15, 2.15),
    new THREE.MeshStandardMaterial({ color: tankColor, roughness: 0.35, metalness: 0.2 })
  );
  tank.position.set(0, 1.18, -0.6);
  tank.castShadow = true;
  group.add(tank);

  const hoseGroup = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.45, 0.4),
    new THREE.Vector3(0, 1.75, 1.35),
    new THREE.Vector3(0, 1.55, 2.2),
  ]);
  const hose = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 12, 0.055, 8, false),
    new THREE.MeshStandardMaterial({ color: hoseColor, roughness: 0.5 })
  );
  hoseGroup.add(hose);
  group.add(hoseGroup);

  const beaconMat = addWarningBeacon(group, 0, 1.85, 1.25);
  return { group, beaconMat, activeAccessory: hoseGroup };
}

function buildGpuCart() {
  const group = new THREE.Group();
  addAxleWheels(group, 0.65, [-0.9, 0.9], 0.26, 0.16);

  const bodyMat = new THREE.MeshStandardMaterial({ color: "#eab308", roughness: 0.4, metalness: 0.3 });
  const unit = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 2.2), bodyMat);
  unit.position.set(0, 0.78, 0);
  unit.castShadow = true;
  group.add(unit);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.08), MAT_SHARED.chassis);
  grille.position.set(0, 0.82, 1.11);
  group.add(grille);

  // Orange heavy 400Hz Ground Power Cable looping toward aircraft nose
  const cableGroup = new THREE.Group();
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.35, 0.75, 1.05),
    new THREE.Vector3(-0.85, 0.16, 1.65),
    new THREE.Vector3(-1.35, 1.45, 2.1),
  ]);
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(cableCurve, 14, 0.05, 8, false),
    new THREE.MeshStandardMaterial({ color: "#f97316", roughness: 0.55 })
  );
  cableGroup.add(cable);
  group.add(cableGroup);

  const beaconMat = addWarningBeacon(group, 0, 1.35, -0.7);
  return { group, beaconMat, activeAccessory: cableGroup };
}

function buildPushbackTug(dims) {
  const group = new THREE.Group();
  addAxleWheels(group, 1.05, [-1.45, 1.45], 0.46, 0.34);

  const tugMat = new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.38, metalness: 0.35 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.88, 3.85), tugMat);
  body.position.set(0, 0.85, 0);
  body.castShadow = true;
  group.add(body);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 1.45), MAT_SHARED.glass);
  cab.position.set(0, 1.55, -0.5);
  group.add(cab);

  // Red Steel Towbar extending toward nose gear
  const barLen = Math.max(2.2, dims.radius * 1.8);
  const towbar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, barLen, 10),
    new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.4, metalness: 0.65 })
  );
  towbar.rotation.x = Math.PI / 2;
  towbar.position.set(0, 0.38, -1.9 - barLen * 0.45);
  group.add(towbar);

  const beaconMat = addWarningBeacon(group, 0, 2.02, -0.5);
  return { group, beaconMat, activeAccessory: towbar };
}

export function buildGseFleet3D(profile) {
  const dims = profile.dimensions;
  const r = dims.radius;

  const definitions = {
    fueling: {
      build: () => buildFuelBowser(dims),
      dockPos: new THREE.Vector3(dims.wingFuelPos.x + 2.4, 0, dims.wingFuelPos.z - 0.3),
      dockYaw: 0.15,
      idlePos: new THREE.Vector3(dims.wingSpan * 0.5 + 14, 0, -9),
      idleYaw: -0.45,
    },
    stairs: {
      build: () => buildAirstairTruck(dims),
      dockPos: new THREE.Vector3(dims.l1Door.x - 1.25, 0, dims.l1Door.z - 2.3),
      dockYaw: 0.05,
      idlePos: new THREE.Vector3(-dims.wingSpan * 0.5 - 11, 0, 16),
      idleYaw: 0.6,
    },
    crewBus: {
      build: () => buildCrewBus(),
      dockPos: new THREE.Vector3(dims.l1Door.x - 6.6, 0, dims.l1Door.z - 3.6),
      dockYaw: 0.18,
      idlePos: new THREE.Vector3(-dims.wingSpan * 0.5 - 16, 0, 23),
      idleYaw: 0.9,
    },
    bagBelt: {
      build: () => buildBeltLoader(dims),
      dockPos: new THREE.Vector3(dims.cargoDoor.x + 2.85, 0, dims.cargoDoor.z - 0.8),
      dockYaw: -Math.PI * 0.5,
      idlePos: new THREE.Vector3(dims.wingSpan * 0.5 + 12, 0, 11),
      idleYaw: -Math.PI * 0.55,
    },
    cleaning: {
      build: () => buildCleaningHiLift(dims),
      dockPos: new THREE.Vector3(dims.aftDoor.x - 1.9, 0, dims.aftDoor.z - 1.3),
      dockYaw: 0.04,
      idlePos: new THREE.Vector3(-dims.wingSpan * 0.5 - 13, 0, -14),
      idleYaw: 0.4,
    },
    lavatoryCart: {
      build: () => buildServiceTankTruck("#0ea5e9", "#0369a1"),
      dockPos: new THREE.Vector3(dims.lavPos.x + 2.6, 0, dims.lavPos.z),
      dockYaw: -Math.PI * 0.48,
      idlePos: new THREE.Vector3(dims.wingSpan * 0.5 + 11, 0, -18),
      idleYaw: -Math.PI * 0.7,
    },
    waterCart: {
      build: () => buildServiceTankTruck("#06b6d4", "#0891b2"),
      dockPos: new THREE.Vector3(dims.waterPos.x - 2.6, 0, dims.waterPos.z),
      dockYaw: Math.PI * 0.48,
      idlePos: new THREE.Vector3(-dims.wingSpan * 0.5 - 11, 0, -21),
      idleYaw: Math.PI * 0.7,
    },
    gpu: {
      build: () => buildGpuCart(),
      dockPos: new THREE.Vector3(dims.gpuPos.x + 2.2, 0, dims.gpuPos.z - 1.2),
      dockYaw: -0.45,
      idlePos: new THREE.Vector3(dims.wingSpan * 0.4 + 8, 0, dims.noseZ + 9),
      idleYaw: -0.85,
    },
    towBar: {
      build: () => buildPushbackTug(dims),
      dockPos: new THREE.Vector3(0, 0, dims.noseGearZ + 4.3 + r * 0.6),
      dockYaw: 0,
      idlePos: new THREE.Vector3(-7.5, 0, dims.noseZ + 12.5),
      idleYaw: -0.4,
    },
  };

  const fleetGroup = new THREE.Group();
  const actors = {};

  Object.entries(definitions).forEach(([key, def]) => {
    const built = def.build();
    built.group.position.copy(def.idlePos);
    built.group.rotation.y = def.idleYaw;
    fleetGroup.add(built.group);

    actors[key] = {
      key,
      group: built.group,
      beaconMat: built.beaconMat,
      activeAccessory: built.activeAccessory,
      dockPos: def.dockPos,
      dockYaw: def.dockYaw,
      idlePos: def.idlePos,
      idleYaw: def.idleYaw,
      currentDock: 0,
    };
  });

  return {
    root: fleetGroup,
    actors,
    dispose: () => {
      fleetGroup.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose?.();
          if (obj.material && !Object.values(MAT_SHARED).includes(obj.material)) {
            obj.material.dispose?.();
          }
        }
      });
    },
  };
}
