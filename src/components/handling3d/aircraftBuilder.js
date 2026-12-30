import * as THREE from "three";
import { AIRCRAFT_3D_FAMILIES } from "../../utils/aircraft3dProfiles";
import { createFuselageLiveryTexture, createTailFinTexture } from "./airportTextures";

/**
 * Generates a mathematically lofted swept NACA-style airfoil wing mesh
 * extending strictly along +X (right wing) or -X (via mirror scale.x = -1).
 * Leading edge is rounded, trailing edge tapers sharp, chord sweeps cleanly toward -Z!
 */
function createAirfoilSurfaceGeometry({
  spanHalf,
  rootChord,
  tipChord,
  sweepBack,
  rootThickness,
  tipThickness,
  dihedral = 0.06,
  stations = 6,
  profilePoints = 18,
}) {
  // Normalized closed NACA-0012-like airfoil loop around chord (s in 0..1 from LE to TE and back)
  const airfoilLoop = [];
  for (let i = 0; i < profilePoints; i++) {
    const theta = (i / profilePoints) * Math.PI * 2;
    const xNorm = 0.5 * (1 - Math.cos(theta)); // 0 at leading edge, 1 at trailing edge
    const sign = Math.sin(theta) >= 0 ? 1 : -1;
    // Classic NACA 4-digit thickness distribution (max around 30% chord)
    const yt =
      5 *
      (0.2969 * Math.sqrt(Math.max(0, xNorm)) -
        0.126 * xNorm -
        0.3516 * xNorm * xNorm +
        0.2843 * Math.pow(xNorm, 3) -
        0.1015 * Math.pow(xNorm, 4));
    // Slight realistic wing camber on upper surface
    const camber = 0.03 * Math.sin(xNorm * Math.PI);
    airfoilLoop.push({ u: xNorm, v: camber + sign * yt * 1.45 });
  }

  const positions = [];
  const uvs = [];
  const indices = [];
  const ringLen = profilePoints;

  for (let sIdx = 0; sIdx <= stations; sIdx++) {
    const t = sIdx / stations; // 0 = root, 1 = tip
    const x = t * spanHalf;
    const y = Math.tan(dihedral) * x;
    const chord = THREE.MathUtils.lerp(rootChord, tipChord, t);
    const thick = THREE.MathUtils.lerp(rootThickness, tipThickness, t);
    const leZ = rootChord * 0.45 - t * sweepBack; // Leading edge sweeps aft (-Z)

    for (let p = 0; p < ringLen; p++) {
      const pt = airfoilLoop[p];
      const z = leZ - pt.u * chord;
      const py = y + pt.v * thick;
      positions.push(x, py, z);
      uvs.push(t, pt.u);
    }
  }

  // Connect adjacent station rings
  for (let sIdx = 0; sIdx < stations; sIdx++) {
    const r0 = sIdx * ringLen;
    const r1 = (sIdx + 1) * ringLen;
    for (let p = 0; p < ringLen; p++) {
      const pn = (p + 1) % ringLen;
      const a = r0 + p;
      const b = r0 + pn;
      const c = r1 + pn;
      const d = r1 + p;
      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }

  // Cap wingtip cleanly
  const tipRingStart = stations * ringLen;
  const tipCenterIdx = positions.length / 3;
  positions.push(spanHalf, Math.tan(dihedral) * spanHalf, rootChord * 0.45 - sweepBack - tipChord * 0.4);
  uvs.push(1, 0.5);
  for (let p = 0; p < ringLen; p++) {
    const pn = (p + 1) % ringLen;
    indices.push(tipCenterIdx, tipRingStart + pn, tipRingStart + p);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a curved blended winglet (rising smoothly upward from the wingtip).
 */
function createBlendedWinglet(height, baseChord, tipChord, sweepBack, thickness, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(baseChord * 0.5, 0);
  shape.lineTo(-baseChord * 0.5, 0);
  shape.quadraticCurveTo(-baseChord * 0.45 - sweepBack * 0.5, height * 0.5, -sweepBack - tipChord * 0.5, height);
  shape.lineTo(-sweepBack + tipChord * 0.5, height);
  shape.quadraticCurveTo(baseChord * 0.2 - sweepBack * 0.4, height * 0.45, baseChord * 0.5, 0);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -thickness / 2);
  geom.rotateY(-Math.PI / 2); // X=thick, Y=height, Z=chord(+/-)
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Generates a swept vertical stabilizer fin with smooth dorsal fillet base.
 */
function createTailFinMesh(height, baseChord, tipChord, sweepBack, thickness, material) {
  const shape = new THREE.Shape();
  // Smooth dorsal strake fillet sweeping forward along spine
  shape.moveTo(baseChord * 0.85, 0);
  shape.quadraticCurveTo(baseChord * 0.42, height * 0.06, baseChord * 0.28, height * 0.16);
  shape.lineTo(-sweepBack + tipChord * 0.55, height);
  shape.lineTo(-sweepBack - tipChord * 0.45, height);
  shape.lineTo(-baseChord * 0.48, 0);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -thickness / 2);
  geom.rotateY(-Math.PI / 2); // X=thickness, Y=height, Z=chord(+fwd/-aft)

  // Normalize UVs cleanly per side face so logo & registration read correctly (never mirrored) on BOTH sides
  geom.computeVertexNormals();
  const pos = geom.attributes.position;
  const nrm = geom.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  let minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const dz = Math.max(0.01, maxZ - minZ);
  const dy = Math.max(0.01, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const uRaw = (pos.getZ(i) - minZ) / dz;
    const nx = nrm ? nrm.getX(i) : 0;
    // Looking from +X (starboard), +Z (nose) is left; flip u so text & logo read left-to-right!
    uv[i * 2] = nx > 0.35 ? 1 - uRaw : uRaw;
    uv[i * 2 + 1] = (pos.getY(i) - minY) / dy;
  }
  geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Generates a realistic sculpted turbofan engine nacelle using LatheGeometry
 * with chrome inlet lip, acoustic intake liner, spinning fan blades, bypass fairing,
 * and dark titanium exhaust core cone.
 */
function buildTurbofanPod(radius, length, matBody, matDark, matChrome, matTitanium) {
  const group = new THREE.Group();

  // Outer aerodynamic cowling profile (gentle barrel curve)
  const cowlPts = [
    new THREE.Vector2(radius * 0.90, -length * 0.45),
    new THREE.Vector2(radius * 1.00, -length * 0.15),
    new THREE.Vector2(radius * 1.04, length * 0.18),
    new THREE.Vector2(radius * 0.96, length * 0.46),
    new THREE.Vector2(radius * 0.85, length * 0.50),
  ];
  const cowlGeom = new THREE.LatheGeometry(cowlPts, 32);
  cowlGeom.rotateX(Math.PI / 2);
  const cowl = new THREE.Mesh(cowlGeom, matBody);
  cowl.castShadow = true;
  group.add(cowl);

  // Inner dark intake barrel lining
  const innerInlet = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.86, radius * 0.82, length * 0.45, 24, 1, true),
    matDark
  );
  innerInlet.rotation.x = Math.PI / 2;
  innerInlet.position.z = length * 0.25;
  innerInlet.material = matDark.clone();
  innerInlet.material.side = THREE.BackSide;
  group.add(innerInlet);

  // Polished aluminum leading-edge lip ring
  const lip = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.91, radius * 0.085, 16, 32),
    matChrome
  );
  lip.position.z = length * 0.48;
  group.add(lip);

  // Core exhaust nozzle + titanium plug cone
  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.72, radius * 0.54, length * 0.34, 24),
    matTitanium
  );
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.z = -length * 0.56;
  group.add(nozzle);

  const plugCone = new THREE.Mesh(
    new THREE.ConeGeometry(radius * 0.30, length * 0.42, 20),
    matDark
  );
  plugCone.rotation.x = -Math.PI / 2;
  plugCone.position.z = -length * 0.76;
  group.add(plugCone);

  // Spinning Fan Disc + Swept Titanium Blades
  const fanGroup = new THREE.Group();
  fanGroup.position.z = length * 0.30;
  const spinner = new THREE.Mesh(
    new THREE.ConeGeometry(radius * 0.26, radius * 0.48, 16),
    matDark
  );
  spinner.rotation.x = Math.PI / 2;
  fanGroup.add(spinner);

  // White spiral spinner mark
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 0.06, radius * 0.14, 0.04),
    matBody
  );
  stripe.position.set(radius * 0.08, radius * 0.06, radius * 0.12);
  fanGroup.add(stripe);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: "#334155",
    roughness: 0.3,
    metalness: 0.9,
  });
  for (let i = 0; i < 16; i++) {
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 0.13, radius * 0.78, 0.03),
      bladeMat
    );
    blade.rotation.z = (i * Math.PI) / 8;
    blade.rotation.y = 0.32;
    fanGroup.add(blade);
  }
  group.add(fanGroup);

  return { group, fanGroup };
}

function buildTurbopropPod(radius, length, matBody, matDark, matChrome) {
  const group = new THREE.Group();
  const nacellePts = [
    new THREE.Vector2(radius * 0.42, -length * 0.52),
    new THREE.Vector2(radius * 0.76, -length * 0.25),
    new THREE.Vector2(radius * 0.86, length * 0.22),
    new THREE.Vector2(radius * 0.62, length * 0.48),
  ];
  const nacelleGeom = new THREE.LatheGeometry(nacellePts, 24);
  nacelleGeom.rotateX(Math.PI / 2);
  const nacelle = new THREE.Mesh(nacelleGeom, matBody);
  nacelle.castShadow = true;
  group.add(nacelle);

  const chinIntake = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 0.82, radius * 0.44, length * 0.32),
    matDark
  );
  chinIntake.position.set(0, -radius * 0.56, length * 0.26);
  group.add(chinIntake);

  // 6-Blade Scimitar Propeller
  const propGroup = new THREE.Group();
  propGroup.position.z = length * 0.52;
  const hub = new THREE.Mesh(
    new THREE.ConeGeometry(radius * 0.46, radius * 1.05, 20),
    matChrome
  );
  hub.rotation.x = Math.PI / 2;
  hub.position.z = radius * 0.38;
  propGroup.add(hub);

  const bladeMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.38, metalness: 0.7 });
  const tipMat = new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.42, metalness: 0.2 });
  const bladeLen = radius * 3.25;
  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.19, bladeLen, 0.038), bladeMat);
    blade.position.y = bladeLen * 0.5;
    blade.rotation.y = 0.36;
    arm.add(blade);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.24, 0.04), tipMat);
    tip.position.y = bladeLen * 0.94;
    tip.rotation.y = 0.36;
    arm.add(tip);
    propGroup.add(arm);
  }
  group.add(propGroup);

  return { group, propGroup };
}

function buildGearStrut({ wheelRadius, wheelWidth, height, dualWheels, matMetal, matTire, matBody }) {
  const pivot = new THREE.Group();

  const upperStrut = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelRadius * 0.24, wheelRadius * 0.21, height * 0.62, 14),
    matBody
  );
  upperStrut.position.y = -height * 0.31;
  upperStrut.castShadow = true;
  pivot.add(upperStrut);

  const oleoPiston = new THREE.Mesh(
    new THREE.CylinderGeometry(wheelRadius * 0.16, wheelRadius * 0.16, height * 0.48, 14),
    matMetal
  );
  oleoPiston.position.y = -height * 0.68;
  pivot.add(oleoPiston);

  // Scissor Torque Link
  const torqueUpper = new THREE.Mesh(
    new THREE.BoxGeometry(wheelRadius * 0.08, height * 0.2, wheelRadius * 0.28),
    matMetal
  );
  torqueUpper.position.set(0, -height * 0.58, -wheelRadius * 0.22);
  torqueUpper.rotation.x = 0.55;
  pivot.add(torqueUpper);

  // Landing Gear Door Flap hanging slightly beside bay
  const bayDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, height * 0.52, wheelRadius * 1.45),
    matBody
  );
  bayDoor.position.set(wheelRadius * 0.85, -height * 0.26, 0);
  pivot.add(bayDoor);

  const axleGroup = new THREE.Group();
  axleGroup.position.y = -height + wheelRadius;

  const makeWheel = (offsetX) => {
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24),
      matTire
    );
    tire.rotation.z = Math.PI / 2;
    tire.position.x = offsetX;
    tire.castShadow = true;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.55, wheelRadius * 0.55, wheelWidth + 0.03, 18),
      matMetal
    );
    rim.rotation.z = Math.PI / 2;
    rim.position.x = offsetX;
    const hubCap = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius * 0.24, wheelRadius * 0.24, wheelWidth + 0.06, 12),
      matBody
    );
    hubCap.rotation.z = Math.PI / 2;
    hubCap.position.x = offsetX;
    axleGroup.add(tire, rim, hubCap);
  };

  if (dualWheels) {
    const gap = wheelWidth * 0.96;
    makeWheel(-gap);
    makeWheel(gap);
  } else {
    makeWheel(0);
  }

  pivot.add(axleGroup);
  return pivot;
}

export function buildAircraft3D(profile, maxAniso = 8) {
  const root = new THREE.Group();
  const dims = profile.dimensions;
  const r = dims.radius;
  const fuselageLen = dims.length * 0.62;
  const noseLen = dims.length * 0.21;
  const tailConeLen = dims.length * 0.25;
  const centerY = dims.fuselageBottomY + r;

  const liveryTex = createFuselageLiveryTexture(profile, maxAniso);
  const tailTex = createTailFinTexture(profile, maxAniso);

  // Clearcoat aviation lacquer PBR finishes
  const matFuselage = new THREE.MeshPhysicalMaterial({
    map: liveryTex,
    roughness: 0.26,
    metalness: 0.14,
    clearcoat: 0.68,
    clearcoatRoughness: 0.18,
  });
  const matCleanPaint = new THREE.MeshPhysicalMaterial({
    color: profile.palette.fuselage,
    roughness: 0.26,
    metalness: 0.14,
    clearcoat: 0.68,
    clearcoatRoughness: 0.18,
  });
  const matWing = new THREE.MeshPhysicalMaterial({
    color: profile.palette.wing,
    roughness: 0.30,
    metalness: 0.22,
    clearcoat: 0.45,
    clearcoatRoughness: 0.24,
  });
  const matAccent = new THREE.MeshPhysicalMaterial({
    color: profile.palette.accent,
    roughness: 0.28,
    metalness: 0.26,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
  });
  const matNavy = new THREE.MeshPhysicalMaterial({
    color: profile.palette.secondary,
    roughness: 0.28,
    metalness: 0.24,
    clearcoat: 0.62,
    clearcoatRoughness: 0.18,
  });
  const matTail = new THREE.MeshPhysicalMaterial({
    map: tailTex,
    roughness: 0.3,
    metalness: 0.2,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: "#e2e8f0",
    roughness: 0.14,
    metalness: 0.94,
  });
  const matTitanium = new THREE.MeshStandardMaterial({
    color: "#64748b",
    roughness: 0.32,
    metalness: 0.85,
  });
  const matDark = new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.62,
    metalness: 0.32,
  });
  const matTire = new THREE.MeshStandardMaterial({
    color: "#111827",
    roughness: 0.9,
    metalness: 0.04,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: "#09111f",
    roughness: 0.06,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    emissive: "#0284c7",
    emissiveIntensity: 0.12,
  });

  const airframe = new THREE.Group();
  root.add(airframe);

  // 1. Main Cylindrical Cabin with gentle real-world oval cross-section
  const cabinGeom = new THREE.CylinderGeometry(r, r, fuselageLen, 42, 1, false);
  cabinGeom.rotateX(Math.PI / 2);
  const cabinMesh = new THREE.Mesh(cabinGeom, matFuselage);
  cabinMesh.scale.set(0.97, 1.04, 1);
  cabinMesh.position.set(0, centerY, fuselageLen * 0.02);
  cabinMesh.castShadow = true;
  cabinMesh.receiveShadow = true;
  airframe.add(cabinMesh);

  // 2. Sculpted Nose Radome & Aerodynamic Cockpit Section (Lathe)
  const nosePts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18; // 0 = nose tip, 1 = cabin join
    const yProfile = r * Math.pow(t, 0.56);
    nosePts.push(new THREE.Vector2(yProfile, (1 - t) * noseLen));
  }
  const noseGeom = new THREE.LatheGeometry(nosePts, 38);
  noseGeom.rotateX(Math.PI / 2);
  const noseMesh = new THREE.Mesh(noseGeom, matCleanPaint);
  noseMesh.scale.set(0.97, 1.04, 1);
  noseMesh.position.set(0, centerY, fuselageLen * 0.52);
  noseMesh.castShadow = true;
  airframe.add(noseMesh);

  // Subtle dark nose radome weather radar tip cap
  const radomeCap = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.25, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
    matDark
  );
  radomeCap.rotation.x = Math.PI / 2;
  radomeCap.scale.set(1, 0.85, 1.15);
  radomeCap.position.set(0, centerY - r * 0.04, fuselageLen * 0.52 + noseLen * 0.91);
  airframe.add(radomeCap);

  // Realistic Wraparound Multi-Pane Cockpit Windshield + Center Mullion
  const visorZ = fuselageLen * 0.52 + noseLen * 0.28;
  const visorY = centerY + r * 0.34;
  [-1, 1].forEach((side) => {
    const frontPane = new THREE.Mesh(
      new THREE.BoxGeometry(r * 0.44, r * 0.28, 0.08),
      matGlass
    );
    frontPane.position.set(side * r * 0.24, visorY, visorZ + r * 0.52);
    frontPane.rotation.y = side * 0.38;
    frontPane.rotation.x = -0.36;
    airframe.add(frontPane);

    const sidePane = new THREE.Mesh(
      new THREE.BoxGeometry(r * 0.46, r * 0.24, 0.08),
      matGlass
    );
    sidePane.position.set(side * r * 0.58, visorY - r * 0.04, visorZ + r * 0.14);
    sidePane.rotation.y = side * 1.12;
    sidePane.rotation.x = -0.14;
    airframe.add(sidePane);
  });

  // 3. Smooth Upswept Tailcone & APU Metallic Exhaust
  const tailPts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16; // 0 = cabin join, 1 = APU tail tip
    const rad = r * (1 - Math.pow(t, 1.28) * 0.84);
    tailPts.push(new THREE.Vector2(rad, t * tailConeLen));
  }
  const tailConeGeom = new THREE.LatheGeometry(tailPts, 34);
  tailConeGeom.rotateX(-Math.PI / 2);
  const tailConeMesh = new THREE.Mesh(tailConeGeom, matCleanPaint);
  tailConeMesh.scale.set(0.97, 1.04, 1);
  tailConeMesh.position.set(0, centerY + r * 0.06, -fuselageLen * 0.48);
  tailConeMesh.rotation.x = 0.065;
  tailConeMesh.castShadow = true;
  airframe.add(tailConeMesh);

  // APU Exhaust Cone
  const apuCone = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.14, r * 0.11, r * 0.45, 16),
    matTitanium
  );
  apuCone.rotation.x = Math.PI / 2;
  apuCone.position.set(0, centerY + r * 0.34, -fuselageLen * 0.48 - tailConeLen * 0.99);
  airframe.add(apuCone);

  // 4. True Aerodynamic Wing-to-Body Belly Fairing (smooth canoe belly!)
  if (profile.family !== AIRCRAFT_3D_FAMILIES.TURBOPROP_HIGHWING) {
    const fairing = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.98, 22, 16),
      matWing
    );
    fairing.scale.set(1.06, 0.48, (dims.wingChord * 1.45) / Math.max(0.5, r));
    fairing.position.set(0, dims.fuselageBottomY + r * 0.18, dims.wingZ + 0.4);
    fairing.castShadow = true;
    airframe.add(fairing);
  }

  // 5. Lofted Airfoil Main Wings + Flap Track Fairings + Blended Winglets
  const isHighWing = profile.family === AIRCRAFT_3D_FAMILIES.TURBOPROP_HIGHWING;
  const halfSpan = dims.wingSpan * 0.5;
  const wingSweep = Math.tan((dims.wingSweep * Math.PI) / 180) * halfSpan * 0.78;
  const wingDihedral = isHighWing ? -0.025 : 0.065;

  const rightWingGeom = createAirfoilSurfaceGeometry({
    spanHalf: halfSpan,
    rootChord: dims.wingChord,
    tipChord: dims.wingChord * (isHighWing ? 0.52 : 0.30),
    sweepBack: wingSweep,
    rootThickness: r * (isHighWing ? 0.22 : 0.26),
    tipThickness: r * 0.08,
    dihedral: wingDihedral,
    stations: 7,
    profilePoints: 20,
  });
  const rightWing = new THREE.Mesh(rightWingGeom, matWing);
  rightWing.position.set(r * 0.42, dims.wingY, dims.wingZ);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  airframe.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -r * 0.42;
  airframe.add(leftWing);

  // Underwing Flap Track Fairings (3 realistic streamlined canoes per wing on jets)
  if (!isHighWing) {
    [0.24, 0.46, 0.68].forEach((frac) => {
      const fx = r * 0.42 + frac * halfSpan;
      const fy = dims.wingY + Math.tan(wingDihedral) * (frac * halfSpan) - r * 0.10;
      const localChord = THREE.MathUtils.lerp(dims.wingChord, dims.wingChord * 0.3, frac);
      const teZ = dims.wingZ + dims.wingChord * 0.45 - frac * wingSweep - localChord;

      [-1, 1].forEach((side) => {
        const canoe = new THREE.Mesh(
          new THREE.CapsuleGeometry(r * 0.075, localChord * 0.42, 6, 10),
          matWing
        );
        canoe.rotation.x = Math.PI / 2;
        canoe.position.set(side * fx, fy, teZ + localChord * 0.12);
        airframe.add(canoe);
      });
    });

    // Curved Blended Winglets on wingtips
    const wlHeight = r * (profile.family === AIRCRAFT_3D_FAMILIES.NARROWBODY_AIRLINER ? 1.4 : 1.15);
    const tipY = dims.wingY + Math.tan(wingDihedral) * halfSpan;
    const tipZ = dims.wingZ + dims.wingChord * 0.45 - wingSweep - dims.wingChord * 0.15;
    [-1, 1].forEach((side) => {
      const wl = createBlendedWinglet(
        wlHeight,
        dims.wingChord * 0.32,
        dims.wingChord * 0.12,
        dims.wingChord * 0.24,
        0.07,
        matNavy
      );
      wl.position.set(side * (r * 0.41 + halfSpan), tipY, tipZ);
      wl.rotation.z = -side * 0.24;
      airframe.add(wl);
    });
  } else {
    // High-wing ATR/Dash8 lower fuselage landing gear sponsons
    const sponson = new THREE.Mesh(
      new THREE.CapsuleGeometry(r * 0.46, dims.length * 0.22, 10, 18),
      matCleanPaint
    );
    sponson.rotation.x = Math.PI / 2;
    sponson.scale.set(2.35, 0.72, 1);
    sponson.position.set(0, dims.fuselageBottomY + r * 0.32, dims.mainGearZ);
    sponson.castShadow = true;
    airframe.add(sponson);
  }

  // 6. Vertical Stabilizer (with dorsal fillet + livery) & Airfoil Horizontal Tailplanes
  const finH = dims.tailHeight - (centerY + r * 0.55);
  const finBase = dims.wingChord * 1.12;
  const finTip = dims.wingChord * 0.52;
  const finSweep = finH * 0.62;
  const finZ = -fuselageLen * 0.46 - tailConeLen * 0.44;

  const vFin = createTailFinMesh(finH, finBase, finTip, finSweep, r * 0.15, matTail);
  vFin.position.set(0, centerY + r * 0.58, finZ);
  airframe.add(vFin);

  const isTTail =
    profile.family === AIRCRAFT_3D_FAMILIES.REGIONAL_T_TAIL ||
    profile.family === AIRCRAFT_3D_FAMILIES.BUSINESS_JET ||
    profile.family === AIRCRAFT_3D_FAMILIES.TURBOPROP_HIGHWING;

  const hSpanHalf = dims.wingSpan * 0.19;
  const hChord = dims.wingChord * 0.56;
  const hSweep = hSpanHalf * 0.44;
  const hGeom = createAirfoilSurfaceGeometry({
    spanHalf: hSpanHalf,
    rootChord: hChord,
    tipChord: hChord * 0.38,
    sweepBack: hSweep,
    rootThickness: r * 0.12,
    tipThickness: r * 0.05,
    dihedral: isTTail ? -0.02 : 0.09,
    stations: 4,
    profilePoints: 14,
  });

  const hRight = new THREE.Mesh(hGeom, matWing);
  if (isTTail) {
    hRight.position.set(0.02, dims.tailHeight - 0.12, finZ - finSweep * 0.88);
    // Bullet fairing on T-Tail junction
    const bullet = new THREE.Mesh(
      new THREE.CapsuleGeometry(r * 0.18, hChord * 0.72, 8, 12),
      matNavy
    );
    bullet.rotation.x = Math.PI / 2;
    bullet.position.set(0, dims.tailHeight - 0.12, finZ - finSweep * 0.88);
    airframe.add(bullet);
  } else {
    hRight.position.set(r * 0.22, centerY + r * 0.4, finZ - finBase * 0.16);
  }
  airframe.add(hRight);
  const hLeft = hRight.clone();
  hLeft.scale.x = -1;
  hLeft.position.x = -hRight.position.x;
  airframe.add(hLeft);

  // 7. Engines (Sculpted Underwing Turbofans / Aft Twin / F900 Tri / High-Wing Turboprops)
  const fans = [];
  const props = [];

  if (
    profile.family === AIRCRAFT_3D_FAMILIES.NARROWBODY_AIRLINER ||
    profile.family === AIRCRAFT_3D_FAMILIES.EJET_TWIN
  ) {
    const engRadius = r * 0.56;
    const engLen = r * 2.25;
    [-1, 1].forEach((side) => {
      const pod = buildTurbofanPod(engRadius, engLen, matCleanPaint, matDark, matChrome, matTitanium);
      // Aerodynamic swept pylon fairing
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(engRadius * 0.28, engRadius * 1.1, engLen * 0.78),
        matWing
      );
      pylon.position.set(0, engRadius * 0.88, -engLen * 0.14);
      pylon.rotation.x = -0.1;
      pod.group.add(pylon);
      pod.group.position.set(
        side * (r * 2.75),
        dims.wingY - engRadius * 0.76,
        dims.wingZ + dims.wingChord * 0.42
      );
      airframe.add(pod.group);
      fans.push(pod.fanGroup);
    });
  } else if (profile.family === AIRCRAFT_3D_FAMILIES.TURBOPROP_HIGHWING) {
    const engRadius = r * 0.42;
    const engLen = r * 2.55;
    [-1, 1].forEach((side) => {
      const pod = buildTurbopropPod(engRadius, engLen, matCleanPaint, matDark, matChrome);
      pod.group.position.set(
        side * (r * 2.65),
        dims.wingY - engRadius * 0.36,
        dims.wingZ + dims.wingChord * 0.42
      );
      airframe.add(pod.group);
      props.push(pod.propGroup);
    });
  } else {
    // Aft-fuselage twin engines (Regional T-Tail & Business Jets)
    const engRadius = r * 0.44;
    const engLen = r * 2.65;
    const engZ = -fuselageLen * 0.40;
    [-1, 1].forEach((side) => {
      const pod = buildTurbofanPod(engRadius, engLen, matCleanPaint, matDark, matChrome, matTitanium);
      const stub = new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.68, engRadius * 0.34, engLen * 0.62),
        matWing
      );
      stub.position.set(-side * r * 0.54, -engRadius * 0.1, 0);
      pod.group.add(stub);
      pod.group.position.set(side * (r * 1.4), centerY + r * 0.32, engZ);
      airframe.add(pod.group);
      fans.push(pod.fanGroup);
    });
    if (profile.isTriEngine) {
      const centerPod = buildTurbofanPod(
        engRadius * 0.85,
        engLen * 0.9,
        matNavy,
        matDark,
        matChrome,
        matTitanium
      );
      centerPod.group.position.set(0, centerY + r * 1.5, engZ - 0.8);
      airframe.add(centerPod.group);
      fans.push(centerPod.fanGroup);
    }
  }

  // 8. Animated L1 Forward Cabin Door (Left side) & Belly Cargo Door (Right side)
  const l1Pivot = new THREE.Group();
  l1Pivot.position.set(dims.l1Door.x, dims.l1Door.y, dims.l1Door.z);
  const l1DoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, r * 0.88, r * 0.54),
    matCleanPaint
  );
  l1DoorMesh.position.z = -r * 0.25;
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, r * 0.72, r * 0.4),
    matAccent
  );
  doorFrame.position.set(0.02, 0, -r * 0.25);
  l1Pivot.add(l1DoorMesh, doorFrame);
  airframe.add(l1Pivot);

  const cargoPivot = new THREE.Group();
  cargoPivot.position.set(dims.cargoDoor.x, dims.cargoDoor.y, dims.cargoDoor.z);
  const cargoDoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, r * 0.54, r * 0.82),
    matNavy
  );
  cargoPivot.add(cargoDoorMesh);
  airframe.add(cargoPivot);

  const l1Recess = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, r * 0.85, r * 0.5),
    new THREE.MeshStandardMaterial({ color: "#0f172a", emissive: "#fef08a", emissiveIntensity: 0.3 })
  );
  l1Recess.position.set(dims.l1Door.x + 0.08, dims.l1Door.y, dims.l1Door.z - r * 0.25);
  airframe.add(l1Recess);

  // 9. Retractable Tricycle Landing Gear with Torque Links & Gear Doors (flush on y = 0!)
  const gearHeight = dims.fuselageBottomY + r * 0.16;
  const wheelR = Math.max(0.28, r * 0.27);

  const noseGear = buildGearStrut({
    wheelRadius: wheelR * 0.74,
    wheelWidth: wheelR * 0.32,
    height: gearHeight,
    dualWheels: true,
    matMetal: matChrome,
    matTire,
    matBody: matCleanPaint,
  });
  noseGear.position.set(0, gearHeight, dims.noseGearZ);
  airframe.add(noseGear);

  const mainGearLeft = buildGearStrut({
    wheelRadius: wheelR,
    wheelWidth: wheelR * 0.44,
    height: gearHeight,
    dualWheels: true,
    matMetal: matChrome,
    matTire,
    matBody: matCleanPaint,
  });
  mainGearLeft.position.set(-dims.mainGearTrack, gearHeight, dims.mainGearZ);
  airframe.add(mainGearLeft);

  const mainGearRight = buildGearStrut({
    wheelRadius: wheelR,
    wheelWidth: wheelR * 0.44,
    height: gearHeight,
    dualWheels: true,
    matMetal: matChrome,
    matTire,
    matBody: matCleanPaint,
  });
  mainGearRight.position.set(dims.mainGearTrack, gearHeight, dims.mainGearZ);
  airframe.add(mainGearRight);

  // 10. Wheel Chocks
  const chocksGroup = new THREE.Group();
  const chockMat = new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.65, metalness: 0.1 });
  const makeChockPair = (x, z) => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.18), chockMat);
    f.position.set(x, 0.08, z + wheelR * 0.85);
    const b = f.clone();
    b.position.z = z - wheelR * 0.85;
    chocksGroup.add(f, b);
  };
  makeChockPair(0, dims.noseGearZ);
  makeChockPair(-dims.mainGearTrack, dims.mainGearZ);
  makeChockPair(dims.mainGearTrack, dims.mainGearZ);
  root.add(chocksGroup);

  // 11. Aviation Antennas & Anti-Collision Beacons & Nav Lights
  const antMat = matCleanPaint;
  const vhfTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, r * 0.28, r * 0.26), antMat);
  vhfTop.position.set(0, centerY + r * 1.15, fuselageLen * 0.18);
  const satcomDome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.18, 14, 10), antMat);
  satcomDome.scale.set(0.85, 0.45, 2.2);
  satcomDome.position.set(0, centerY + r * 1.05, -fuselageLen * 0.05);
  airframe.add(vhfTop, satcomDome);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: "#ef4444",
    emissive: "#ef4444",
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), beaconMat);
  topBeacon.position.set(0, centerY + r * 1.06, dims.wingZ + 1.4);
  const bellyBeacon = topBeacon.clone();
  bellyBeacon.position.set(0, dims.fuselageBottomY - 0.06, dims.wingZ - 0.5);
  airframe.add(topBeacon, bellyBeacon);

  const tipY = dims.wingY + Math.tan(wingDihedral) * halfSpan;
  const tipZ = dims.wingZ + dims.wingChord * 0.45 - wingSweep - dims.wingChord * 0.15;
  const navLeft = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 10),
    new THREE.MeshStandardMaterial({ color: "#ef4444", emissive: "#ef4444", emissiveIntensity: 1.6 })
  );
  navLeft.position.set(-(r * 0.41 + halfSpan), tipY, tipZ);
  const navRight = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 10),
    new THREE.MeshStandardMaterial({ color: "#22c55e", emissive: "#22c55e", emissiveIntensity: 1.6 })
  );
  navRight.position.set(r * 0.41 + halfSpan, tipY, tipZ);
  airframe.add(navLeft, navRight);

  const landingBeamMat = new THREE.MeshStandardMaterial({
    color: "#fef9c3",
    emissive: "#fef08a",
    emissiveIntensity: 2.2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const landingCone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 8.5, 16, 1, true), landingBeamMat);
  landingCone.rotation.x = Math.PI / 2;
  landingCone.position.set(0, wheelR * 1.4, dims.noseGearZ + 4.8);
  airframe.add(landingCone);

  const smokeGroup = new THREE.Group();
  const smokeMat = new THREE.MeshStandardMaterial({
    color: "#e2e8f0",
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const smokePuffs = [];
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), smokeMat);
    puff.position.set(
      (i % 2 === 0 ? -1 : 1) * dims.mainGearTrack,
      0.45 + (i % 3) * 0.25,
      dims.mainGearZ - i * 0.65
    );
    smokeGroup.add(puff);
    smokePuffs.push(puff);
  }
  airframe.add(smokeGroup);

  return {
    root,
    airframe,
    parts: {
      fans,
      props,
      l1Pivot,
      cargoPivot,
      noseGear,
      mainGearLeft,
      mainGearRight,
      chocksGroup,
      beaconMat,
      landingBeamMat,
      smokeMat,
      smokePuffs,
    },
    dispose: () => {
      liveryTex.dispose();
      tailTex.dispose();
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose?.();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else obj.material?.dispose?.();
        }
      });
    },
  };
}
