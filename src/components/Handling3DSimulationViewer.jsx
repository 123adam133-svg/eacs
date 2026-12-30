import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
  Eye,
  Plane,
} from "lucide-react";
import {
  resolveAircraft3dProfile,
  deriveSimulationState,
  PHASE_LABELS,
  SIM_PHASES,
} from "../utils/aircraft3dProfiles";
import { normalizeServiceRounds, summarizeServiceFromRounds } from "../utils/groundHandlingSheet";
import { biText } from "../utils/langMode";
import { buildAircraft3D } from "./handling3d/aircraftBuilder";
import { buildGseFleet3D } from "./handling3d/gseVehiclesBuilder";
import {
  createRadialShadowTexture,
  createRunwayTexture,
  createStandMarkingTexture,
} from "./handling3d/airportTextures";

const CAMERA_PRESETS = [
  { id: "OVERVIEW", ar: "نظرة عامة", en: "Overview" },
  { id: "LEFT_CABIN", ar: "السلالم والتنظيف", en: "Cabin / Stairs" },
  { id: "WING_FUEL", ar: "الجناح والوقود", en: "Wing / Fuel" },
  { id: "RIGHT_CARGO", ar: "الحقائب والخدمات", en: "Cargo / Belt" },
  { id: "NOSE_PUSH", ar: "المقدمة والدفع", en: "Nose / GPU" },
  { id: "FOLLOW_FLIGHT", ar: "تتبع الحركة", en: "Track Flight" },
];

const SIM_MODES = [
  { id: "LIVE", ar: "بيانات حية", en: "Live Sync" },
  { id: "REPLAY_ARRIVAL", ar: "محاكاة الهبوط", en: "Arrival Sim" },
  { id: "REPLAY_TURNAROUND", ar: "الخدمات الأرضية", en: "Turnaround" },
  { id: "REPLAY_DEPARTURE", ar: "الإغلاق والإقلاع", en: "Departure Sim" },
  { id: "REPLAY_FULL", ar: "الدورة الكاملة", en: "Full Cycle" },
];

const SERVICE_FOCUS_ITEMS = [
  { key: "fueling", ar: "الوقود", en: "Fuel", cam: "WING_FUEL" },
  { key: "stairs", ar: "السلالم", en: "Stairs", cam: "LEFT_CABIN" },
  { key: "crewBus", ar: "حافلة الأطقم", en: "Crew Bus", cam: "LEFT_CABIN" },
  { key: "cleaning", ar: "التنظيفات", en: "Cleaning", cam: "LEFT_CABIN" },
  { key: "bagBelt", ar: "سير الحقائب", en: "Belt Loader", cam: "RIGHT_CARGO" },
  { key: "lavatoryCart", ar: "عربة المرحاض", en: "Lavatory", cam: "RIGHT_CARGO" },
  { key: "waterCart", ar: "عربة المياه", en: "Water", cam: "LEFT_CABIN" },
  { key: "gpu", ar: "مولد الكهرباء", en: "GPU", cam: "NOSE_PUSH" },
  { key: "towBar", ar: "عربة الدفع", en: "Pushback", cam: "NOSE_PUSH" },
];

function computePresetCamera(presetId, dims, aircraftPos, yaw) {
  const s = Math.max(1, dims.length * 0.8);
  const cos = Math.cos(yaw || 0);
  const sin = Math.sin(yaw || 0);
  const worldPt = (lx, ly, lz) =>
    new THREE.Vector3(
      aircraftPos.x + lx * cos + lz * sin,
      aircraftPos.y + ly,
      aircraftPos.z - lx * sin + lz * cos
    );

  switch (presetId) {
    case "LEFT_CABIN":
      return {
        pos: worldPt(-s * 0.78, s * 0.34, dims.l1Door.z * 0.65),
        target: worldPt(dims.l1Door.x - 1, 2.1, dims.l1Door.z * 0.2),
      };
    case "WING_FUEL":
      return {
        pos: worldPt(s * 0.75, s * 0.36, -dims.length * 0.12),
        target: worldPt(dims.wingFuelPos.x * 0.7, 1.8, dims.wingFuelPos.z),
      };
    case "RIGHT_CARGO":
      return {
        pos: worldPt(s * 0.78, s * 0.36, dims.cargoDoor.z + 4),
        target: worldPt(dims.cargoDoor.x + 1, 1.9, dims.cargoDoor.z - 2),
      };
    case "NOSE_PUSH":
      return {
        pos: worldPt(s * 0.45, s * 0.28, dims.noseZ + s * 0.55),
        target: worldPt(0, 1.7, dims.noseGearZ),
      };
    case "FOLLOW_FLIGHT":
      return {
        pos: worldPt(-s * 0.92, s * 0.44, -s * 0.65),
        target: worldPt(0, 2.2, 2),
      };
    case "OVERVIEW":
    default:
      return {
        pos: new THREE.Vector3(s * 0.98, s * 0.62, s * 0.88),
        target: new THREE.Vector3(0, 2.2, 0),
      };
  }
}

function getLatestActionSummary(record, serviceDefs, lbl, phaseDisplay, simSnapshot) {
  // 1) If aircraft is on stand with open door / docked equipment (e.g. Stairs + GPU),
  //    show the combined active live state clearly so the HUD matches the 3D scene!
  const isStandPhase =
    simSnapshot?.phase === SIM_PHASES.APRON_SERVICES ||
    simSnapshot?.phase === SIM_PHASES.APRON_IDLE;
  if (isStandPhase && simSnapshot?.gse) {
    const dockedItems = [];
    if ((simSnapshot.aircraft?.l1DoorOpen || 0) >= 0.7) {
      dockedItems.push(lbl("الباب مفتوح", "Door Open"));
    }
    const labelMap = {
      stairs: { ar: "السلالم", en: "Stairs" },
      gpu: { ar: "مولد الكهرباء", en: "GPU" },
      fueling: { ar: "الوقود", en: "Fueling" },
      cleaning: { ar: "التنظيفات", en: "Cleaning" },
      crewBus: { ar: "حافلة الأطقم", en: "Crew Bus" },
      bagBelt: { ar: "سير الحقائب", en: "Belt" },
      lavatoryCart: { ar: "المرحاض", en: "Lavatory" },
      waterCart: { ar: "المياه", en: "Water" },
      towBar: { ar: "الدفع", en: "Pushback" },
    };
    const priorityKeys = [
      "stairs",
      "gpu",
      "fueling",
      "cleaning",
      "bagBelt",
      "crewBus",
      "lavatoryCart",
      "waterCart",
      "towBar",
    ];
    for (const k of priorityKeys) {
      const g = simSnapshot.gse[k];
      if (g && (g.dock >= 0.5 || g.status === "IN_PROGRESS" || g.status === "REQUESTED")) {
        const meta = labelMap[k];
        if (meta) dockedItems.push(lbl(meta.ar, meta.en));
      }
    }
    if (dockedItems.length > 0 && !(dockedItems.length === 1 && (simSnapshot.aircraft?.l1DoorOpen || 0) >= 0.7)) {
      const newestEvt = Array.isArray(record?.events) && record.events[0];
      const timeStr = newestEvt?.at ? String(newestEvt.at).slice(11, 16) + "Z" : "";
      return {
        label: dockedItems.join(" · "),
        time: timeStr,
        isIdle: false,
      };
    }
  }

  // 2) Check aircraft movement milestones (newest operational milestone first)
  const mov = record?.movement || record?.flight?.groundServices?.movement || {};
  const movOrder = [
    { key: "chocksOn", ar: "وضع الصدّادات (Chocks On)", en: "Chocks On" },
    { key: "touchdown", ar: "ملامسة المدرج (Touchdown)", en: "Touchdown" },
    { key: "airborne", ar: "إقلاع الطائرة (Airborne)", en: "Airborne" },
    { key: "taxi", ar: "التاكسي نحو المدرج", en: "Taxi Out" },
    { key: "pushBack", ar: "الدفع الخلفي (Pushback)", en: "Pushback" },
    { key: "chocksOff", ar: "إزالة الصدّادات (Chocks Off)", en: "Chocks Off" },
    { key: "doorClose", ar: "إغلاق الباب", en: "Door Close" },
  ];
  for (const m of movOrder) {
    if (mov[m.key]) {
      return {
        label: lbl(m.ar, m.en),
        time: String(mov[m.key]),
        isIdle: false,
      };
    }
  }

  // 3) Check newest logged ground services event
  const events = Array.isArray(record?.events) ? record.events : [];
  if (events.length > 0) {
    const newest = events[0];
    const txt = lbl(newest.textAr || newest.textEn || "", newest.textEn || newest.textAr || "");
    const timeStr = newest.at ? String(newest.at).slice(11, 16) + "Z" : "";
    if (txt) {
      return {
        label: txt,
        time: timeStr,
        isIdle: false,
      };
    }
  }

  // 4) Check fueling or ground services latest timed action (reading multi-round entries properly)
  const candidates = [];
  const fuel = record?.fueling || record?.flight?.groundServices?.fueling || {};
  const fuelSummary = summarizeServiceFromRounds(normalizeServiceRounds(fuel), fuel.status);
  if (fuelSummary.endTime) candidates.push({ label: lbl("الوقود · مكتمل", "Fueling · Completed"), time: fuelSummary.endTime });
  else if (fuelSummary.startTime) candidates.push({ label: lbl("الوقود · جاري", "Fueling · In Progress"), time: fuelSummary.startTime });
  else if (fuelSummary.requestTime) candidates.push({ label: lbl("الوقود · مطلوب", "Fueling · Requested"), time: fuelSummary.requestTime });

  const svcs = record?.services || record?.flight?.groundServices?.services || {};
  for (const def of serviceDefs || []) {
    const s = svcs[def.key] || {};
    const sum = summarizeServiceFromRounds(normalizeServiceRounds(s), s.status);
    if (sum.endTime) {
      candidates.push({ label: `${lbl(def.ar, def.en)} · ${lbl("مكتمل", "Done")}`, time: sum.endTime });
    } else if (sum.startTime) {
      candidates.push({ label: `${lbl(def.ar, def.en)} · ${lbl("جاري", "Active")}`, time: sum.startTime });
    } else if (sum.requestTime) {
      candidates.push({ label: `${lbl(def.ar, def.en)} · ${lbl("مطلوب", "Requested")}`, time: sum.requestTime });
    }
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => String(b.time || "").localeCompare(String(a.time || "")));
    return { ...candidates[0], isIdle: false };
  }

  // 5) Empty / Idle flight state
  return {
    label: phaseDisplay || lbl("على الموقف — لا توجد خدمات بعد", "On Stand — No services started"),
    time: "",
    isIdle: true,
  };
}

export default function Handling3DSimulationViewer({
  record,
  fleet = [],
  settings = {},
  serviceDefs = [],
  lang = "bi",
  canManage = false,
  THEME,
}) {
  const lbl = useCallback((ar, en) => biText(lang, ar, en), [lang]);

  const profile = useMemo(
    () => resolveAircraft3dProfile(record, fleet, settings),
    [record, fleet, settings]
  );

  const [simMode, setSimMode] = useState("LIVE");
  const [replayProgress, setReplayProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMult, setSpeedMult] = useState(1);
  const [cameraPreset, setCameraPreset] = useState("OVERVIEW");
  // Extra controls stay hidden by default; only managers (canManage) can reveal them
  const [managerControlsOpen, setManagerControlsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const mountRef = useRef(null);
  const sceneCtxRef = useRef(null);

  // Refs read smoothly inside Three.js animation loop without recreating WebGLRenderer
  const simParamsRef = useRef({
    record,
    serviceDefs,
    mode: simMode,
    progress: replayProgress,
    isPlaying,
    speedMult,
    cameraPreset,
    profile,
  });

  useEffect(() => {
    simParamsRef.current.record = record;
    simParamsRef.current.serviceDefs = serviceDefs;
    simParamsRef.current.mode = simMode;
    simParamsRef.current.progress = replayProgress;
    simParamsRef.current.isPlaying = isPlaying;
    simParamsRef.current.speedMult = speedMult;
    simParamsRef.current.cameraPreset = cameraPreset;
    simParamsRef.current.profile = profile;
  }, [record, serviceDefs, simMode, replayProgress, isPlaying, speedMult, cameraPreset, profile]);

  // Derived snapshot for React HUD display
  const [liveCycleTick, setLiveCycleTick] = useState(0);
  const simSnapshot = useMemo(
    () =>
      deriveSimulationState({
        record,
        serviceDefs,
        mode: simMode,
        progress: replayProgress,
        liveCycleT: (liveCycleTick % 100) / 100,
      }),
    [record, serviceDefs, simMode, replayProgress, liveCycleTick]
  );

  // Advance replay scrubber smoothly in React state while playing
  useEffect(() => {
    if (simMode === "LIVE" || !isPlaying) return undefined;
    const durationMs =
      simMode === "REPLAY_FULL"
        ? 26000
        : simMode === "REPLAY_TURNAROUND"
        ? 16000
        : 15000;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      setReplayProgress((prev) => {
        const next = prev + (dt * speedMult) / durationMs;
        return next >= 1 ? 0 : next;
      });
    }, 50);
    return () => clearInterval(timer);
  }, [simMode, isPlaying, speedMult]);

  // Gentle live cycle ticker when active movement phase (Pushback/Taxi/Takeoff/Landing)
  useEffect(() => {
    if (simMode !== "LIVE") return undefined;
    const t = setInterval(() => {
      setLiveCycleTick((v) => (v + 1) % 100);
    }, 120);
    return () => clearInterval(t);
  }, [simMode]);

  // One-time WebGLRenderer & Environment Setup
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      // Quick probe for software GL before creating full renderer
      const probeCanvas = document.createElement("canvas");
      const glProbe =
        probeCanvas.getContext("webgl2") ||
        probeCanvas.getContext("webgl") ||
        probeCanvas.getContext("experimental-webgl");
      if (!glProbe) {
        setWebglError(true);
        return undefined;
      }
      const dbg = glProbe.getExtension("WEBGL_debug_renderer_info");
      const gpuStr = dbg
        ? String(glProbe.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "")
        : "";
      const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(
        Math.max(1, container.clientWidth),
        Math.max(1, container.clientHeight)
      );
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";

      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const skyColor = new THREE.Color("#dbeafe");
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2("#dbeafe", 0.0022);

      // Studio-grade IBL environment (always active on every device)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        42,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.5,
        900
      );
      camera.position.set(34, 21, 32);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.minDistance = 8;
      controls.maxDistance = 175;
      controls.target.set(0, 2.2, 0);

      let userControlling = false;
      let cameraAnimating = false;
      let camGoalPos = new THREE.Vector3(34, 21, 32);
      let camGoalTarget = new THREE.Vector3(0, 2.2, 0);

      const onControlStart = () => {
        userControlling = true;
        cameraAnimating = false;
      };
      const onControlEnd = () => {
        userControlling = false;
      };
      controls.addEventListener("start", onControlStart);
      controls.addEventListener("end", onControlEnd);

      // Aviation Apron Daylight Lighting Rig
      const hemiLight = new THREE.HemisphereLight("#e0f2fe", "#64748b", 0.72);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight("#fff7ed", 2.35);
      sunLight.position.set(55, 78, 42);
      if (!isSoftwareGl) {
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.camera.near = 10;
        sunLight.shadow.camera.far = 220;
        sunLight.shadow.camera.left = -55;
        sunLight.shadow.camera.right = 55;
        sunLight.shadow.camera.top = 55;
        sunLight.shadow.camera.bottom = -55;
        sunLight.shadow.bias = -0.0005;
      }
      scene.add(sunLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // 1. Airport Grounds: Surrounding Grass/Tarmac Horizon + Apron Stand + Parallel Runway
      const outerGround = new THREE.Mesh(
        new THREE.PlaneGeometry(900, 900),
        new THREE.MeshStandardMaterial({ color: "#94a3b8", roughness: 0.96, metalness: 0.02 })
      );
      outerGround.rotation.x = -Math.PI / 2;
      outerGround.position.y = -0.03;
      outerGround.receiveShadow = true;
      scene.add(outerGround);

      const standTex = createStandMarkingTexture(
        simParamsRef.current.profile.flightNo,
        simParamsRef.current.profile.reg,
        maxAniso
      );
      const standPad = new THREE.Mesh(
        new THREE.PlaneGeometry(66, 66),
        new THREE.MeshStandardMaterial({
          map: standTex,
          roughness: 0.88,
          metalness: 0.04,
        })
      );
      standPad.rotation.x = -Math.PI / 2;
      standPad.position.y = 0;
      standPad.receiveShadow = true;
      scene.add(standPad);

      const runwayTex = createRunwayTexture(maxAniso);
      const runwayMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 420),
        new THREE.MeshStandardMaterial({
          map: runwayTex,
          roughness: 0.9,
          metalness: 0.05,
        })
      );
      runwayMesh.rotation.x = -Math.PI / 2;
      runwayMesh.position.set(-68, 0.005, 0);
      runwayMesh.receiveShadow = true;
      scene.add(runwayMesh);

      // Taxiway link connector between Stand and Runway
      const taxiConnector = new THREE.Mesh(
        new THREE.PlaneGeometry(46, 22),
        new THREE.MeshStandardMaterial({ color: "#374151", roughness: 0.9 })
      );
      taxiConnector.rotation.x = -Math.PI / 2;
      taxiConnector.position.set(-40, 0.002, -26);
      taxiConnector.receiveShadow = true;
      scene.add(taxiConnector);

      // Airport Apron Mast Lights & Terminal Edge Backdrop (depth & realism)
      const airportProps = new THREE.Group();
      const terminalMat = new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.5, metalness: 0.2 });
      const glassMat = new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.12, metalness: 0.85 });
      const terminal = new THREE.Mesh(new THREE.BoxGeometry(58, 9, 14), terminalMat);
      terminal.position.set(0, 4.5, 48);
      terminal.castShadow = true;
      airportProps.add(terminal);
      const termGlass = new THREE.Mesh(new THREE.BoxGeometry(54, 4.8, 0.4), glassMat);
      termGlass.position.set(0, 5.1, 40.9);
      airportProps.add(termGlass);

      // Control Tower silhouette in background left
      const towerStem = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.1, 24, 14), terminalMat);
      towerStem.position.set(-34, 12, 56);
      airportProps.add(towerStem);
      const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 3.4, 4.2, 16), glassMat);
      towerCab.position.set(-34, 25.5, 56);
      airportProps.add(towerCab);

      // Apron Floodlight Poles
      [-28, 28].forEach((px) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 14, 10), terminalMat);
        pole.position.set(px, 7, 34);
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.5, 0.9),
          new THREE.MeshStandardMaterial({ color: "#f8fafc", emissive: "#fef08a", emissiveIntensity: 0.8 })
        );
        head.position.set(px, 14.1, 34);
        airportProps.add(pole, head);
      });
      scene.add(airportProps);

      // Soft Contact Shadow Decal beneath Aircraft
      const shadowTex = createRadialShadowTexture();
      const contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(32, 32),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        })
      );
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = 0.025;
      scene.add(contactShadow);

      sceneCtxRef.current = {
        renderer,
        scene,
        camera,
        controls,
        standPad,
        standTex,
        runwayTex,
        shadowTex,
        contactShadow,
        envRT,
        maxAniso,
        aircraftObj: null,
        gseObj: null,
        currentProfileKey: "",
        triggerCameraPreset: (presetId) => {
          const cur = simParamsRef.current;
          const acPos = sceneCtxRef.current?.aircraftObj?.root?.position || new THREE.Vector3();
          const acYaw = sceneCtxRef.current?.aircraftObj?.root?.rotation?.y || 0;
          const nextCam = computePresetCamera(presetId, cur.profile.dimensions, acPos, acYaw);
          camGoalPos.copy(nextCam.pos);
          camGoalTarget.copy(nextCam.target);
          cameraAnimating = true;
        },
      };

      const onResize = () => {
        if (!container || !renderer) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      const handleContextLost = (e) => {
        e.preventDefault();
        setWebglLost(true);
      };
      const handleContextRestored = () => {
        setWebglLost(false);
      };
      renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.addEventListener("webglcontextrestored", handleContextRestored);

      // Animation Loop with Software-GL pacing
      let disposed = false;
      let rafId = null;
      let timerId = null;
      let lastTime = performance.now();
      let livePhaseTimer = 0;

      // Smoothed state memory
      const smoothed = {
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        gear: 1,
        l1Door: 0,
        cargoDoor: 0,
      };

      const afterDraw = (fn) => {
        if (disposed) return;
        if (isSoftwareGl) {
          timerId = setTimeout(fn, 16);
        } else {
          rafId = requestAnimationFrame(fn);
        }
      };

      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;
        livePhaseTimer = (livePhaseTimer + dt * 0.085) % 1;

        const ctx = sceneCtxRef.current;
        const params = simParamsRef.current;

        // Rebuild aircraft/GSE cleanly only if flight registration, type, or company logo changed
        const profKey = `${params.profile.reg}__${params.profile.icaoCode}__${params.profile.flightNo}__${params.profile.companyLogo || ""}`;
        if (ctx && ctx.currentProfileKey !== profKey) {
          if (ctx.aircraftObj) {
            scene.remove(ctx.aircraftObj.root);
            ctx.aircraftObj.dispose();
          }
          if (ctx.gseObj) {
            scene.remove(ctx.gseObj.root);
            ctx.gseObj.dispose();
          }
          ctx.aircraftObj = buildAircraft3D(params.profile, ctx.maxAniso);
          ctx.gseObj = buildGseFleet3D(params.profile);
          scene.add(ctx.aircraftObj.root);
          scene.add(ctx.gseObj.root);
          ctx.currentProfileKey = profKey;

          // Update stand ground marking for this tail reg
          const newStandTex = createStandMarkingTexture(
            params.profile.flightNo,
            params.profile.reg,
            ctx.maxAniso
          );
          ctx.standPad.material.map = newStandTex;
          ctx.standPad.material.needsUpdate = true;
          ctx.standTex?.dispose?.();
          ctx.standTex = newStandTex;

          // Scale contact shadow to wingspan
          const spanScale = Math.max(20, params.profile.dimensions.wingSpan * 1.15);
          ctx.contactShadow.scale.set(spanScale / 32, spanScale / 32, 1);

          ctx.triggerCameraPreset(params.cameraPreset);
        }

        const sim = deriveSimulationState({
          record: params.record,
          serviceDefs: params.serviceDefs,
          mode: params.mode,
          progress: params.progress,
          liveCycleT: livePhaseTimer,
        });

        const ac = ctx?.aircraftObj;
        const gse = ctx?.gseObj;

        if (ac) {
          const dampK = params.mode === "LIVE" ? 4.2 : 12.0;
          smoothed.x = THREE.MathUtils.damp(smoothed.x, sim.aircraft.x, dampK, dt);
          smoothed.y = THREE.MathUtils.damp(smoothed.y, sim.aircraft.y, dampK, dt);
          smoothed.z = THREE.MathUtils.damp(smoothed.z, sim.aircraft.z, dampK, dt);
          smoothed.yaw = THREE.MathUtils.damp(smoothed.yaw, sim.aircraft.yaw, dampK, dt);
          smoothed.pitch = THREE.MathUtils.damp(smoothed.pitch, sim.aircraft.pitch, dampK, dt);
          smoothed.gear = THREE.MathUtils.damp(smoothed.gear, sim.aircraft.gearExtend, 5, dt);
          smoothed.l1Door = THREE.MathUtils.damp(smoothed.l1Door, sim.aircraft.l1DoorOpen, 5, dt);
          smoothed.cargoDoor = THREE.MathUtils.damp(smoothed.cargoDoor, sim.aircraft.cargoDoorOpen, 5, dt);

          ac.root.position.set(smoothed.x, smoothed.y, smoothed.z);
          ac.root.rotation.y = smoothed.yaw;
          ac.airframe.rotation.x = smoothed.pitch;

          // Retract landing gear upward into wheel wells during climb
          const retractAngle = (1 - smoothed.gear) * (Math.PI * 0.48);
          ac.parts.noseGear.rotation.x = -retractAngle;
          ac.parts.mainGearLeft.rotation.z = -retractAngle;
          ac.parts.mainGearRight.rotation.z = retractAngle;
          ac.parts.noseGear.visible = smoothed.gear > 0.08;
          ac.parts.mainGearLeft.visible = smoothed.gear > 0.08;
          ac.parts.mainGearRight.visible = smoothed.gear > 0.08;

          // L1 cabin door & cargo door pivot
          ac.parts.l1Pivot.rotation.y = -smoothed.l1Door * 1.95;
          ac.parts.cargoPivot.rotation.z = smoothed.cargoDoor * 1.85;

          // Wheel Chocks visibility (only when chocksOn & parked near ground)
          ac.parts.chocksGroup.visible = Boolean(sim.aircraft.chocksOn) && smoothed.y < 0.25;

          // Spin engine fans & turboprops
          const spinDelta = dt * (1.2 + sim.aircraft.enginePower * 24);
          ac.parts.fans.forEach((f) => {
            f.rotation.z += spinDelta;
          });
          ac.parts.props.forEach((p) => {
            p.rotation.z += spinDelta * 1.4;
          });

          // Flashing red anti-collision beacon
          const beaconFlash = sim.aircraft.beaconOn
            ? Math.sin(now * 0.009) > 0.35
              ? 3.2
              : 0.15
            : 0;
          ac.parts.beaconMat.emissiveIntensity = beaconFlash;

          // Landing / Taxi light cone
          ac.parts.landingBeamMat.opacity = sim.aircraft.landingLights ? 0.24 : 0;

          // Touchdown Tire Smoke
          ac.parts.smokeMat.opacity = sim.aircraft.smokeIntensity * 0.55;
          ac.parts.smokePuffs.forEach((puff, i) => {
            const wobble = 1 + Math.sin(now * 0.012 + i) * 0.25;
            puff.scale.setScalar(sim.aircraft.smokeIntensity > 0.02 ? wobble : 0.01);
          });

          // Contact shadow tracks aircraft XY on ground and fades softly as altitude rises
          ctx.contactShadow.position.set(smoothed.x, 0.025, smoothed.z);
          ctx.contactShadow.rotation.z = -smoothed.yaw;
          ctx.contactShadow.material.opacity = Math.max(0.08, 0.72 * Math.exp(-smoothed.y * 0.09));
        }

        // Animate all 9 Ground Support Vehicles
        if (gse) {
          Object.values(gse.actors).forEach((actor) => {
            const target = sim.gse[actor.key] || { status: "IDLE", dock: 0, active: false };

            // Special Pushback Tug behavior: track aircraft nose gear when attached!
            if (actor.key === "towBar" && sim.aircraft.towAttached) {
              actor.currentDock = THREE.MathUtils.damp(actor.currentDock, 1, 5, dt);
              const noseAttachOffset = params.profile.dimensions.noseGearZ + 4.3 + params.profile.dimensions.radius * 0.6;
              const cosY = Math.cos(smoothed.yaw);
              const sinY = Math.sin(smoothed.yaw);
              const tx = smoothed.x + noseAttachOffset * sinY;
              const tz = smoothed.z + noseAttachOffset * cosY;
              actor.group.position.set(tx, 0, tz);
              actor.group.rotation.y = smoothed.yaw;
            } else {
              actor.currentDock = THREE.MathUtils.damp(actor.currentDock, target.dock, 3.6, dt);
              actor.group.position.lerpVectors(actor.idlePos, actor.dockPos, actor.currentDock);
              actor.group.rotation.y = THREE.MathUtils.lerp(
                actor.idleYaw,
                actor.dockYaw,
                actor.currentDock
              );
            }

            // Amber warning beacon flashes when requested or actively servicing
            const amberOn = target.status === "IN_PROGRESS" || target.status === "REQUESTED";
            actor.beaconMat.emissiveIntensity = amberOn
              ? Math.sin(now * 0.011 + actor.idlePos.x) > 0.1
                ? 2.6
                : 0.2
              : 0;

            // Show hoses/cables/towbar only once approaching/docked
            if (actor.activeAccessory) {
              actor.activeAccessory.visible = actor.currentDock > 0.62;
              if (actor.key === "bagBelt" && target.active) {
                // Animate luggage bags moving gently up/down belt
                actor.activeAccessory.children.forEach((bag, idx) => {
                  const shift = ((now * 0.0008 + idx * 0.33) % 1) * 1.6 - 0.8;
                  bag.position.z = shift;
                });
              }
            }
          });
        }

        // Follow-flight camera or smooth preset glide
        if (params.cameraPreset === "FOLLOW_FLIGHT" && !userControlling && ac) {
          const nextCam = computePresetCamera(
            "FOLLOW_FLIGHT",
            params.profile.dimensions,
            ac.root.position,
            smoothed.yaw
          );
          camera.position.lerp(nextCam.pos, Math.min(1, dt * 3.5));
          controls.target.lerp(nextCam.target, Math.min(1, dt * 4.5));
        } else if (cameraAnimating && !userControlling) {
          camera.position.lerp(camGoalPos, Math.min(1, dt * 4.5));
          controls.target.lerp(camGoalTarget, Math.min(1, dt * 5.0));
          if (
            camera.position.distanceTo(camGoalPos) < 0.25 &&
            controls.target.distanceTo(camGoalTarget) < 0.15
          ) {
            cameraAnimating = false;
          }
        }

        controls.update();
        renderer.render(scene, camera);
        afterDraw(tick);
      };

      afterDraw(tick);

      return () => {
        disposed = true;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (timerId !== null) clearTimeout(timerId);
        ro.disconnect();
        controls.removeEventListener("start", onControlStart);
        controls.removeEventListener("end", onControlEnd);
        controls.dispose();
        renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
        renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);

        if (sceneCtxRef.current?.aircraftObj) sceneCtxRef.current.aircraftObj.dispose();
        if (sceneCtxRef.current?.gseObj) sceneCtxRef.current.gseObj.dispose();
        standTex.dispose();
        runwayTex.dispose();
        shadowTex.dispose();
        envRT.dispose();
        scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.geometry?.dispose?.();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
            else obj.material?.dispose?.();
          }
        });
        renderer.dispose();
        sceneCtxRef.current = null;
      };
    } catch {
      setWebglError(true);
      return undefined;
    }
  }, []);

  const handleSelectCamera = (presetId) => {
    setCameraPreset(presetId);
    sceneCtxRef.current?.triggerCameraPreset?.(presetId);
  };

  const handleModeChange = (nextMode) => {
    setSimMode(nextMode);
    if (nextMode !== "LIVE") {
      setReplayProgress(0);
      setIsPlaying(true);
      if (nextMode === "REPLAY_ARRIVAL" || nextMode === "REPLAY_DEPARTURE" || nextMode === "REPLAY_FULL") {
        handleSelectCamera("FOLLOW_FLIGHT");
      } else {
        handleSelectCamera("OVERVIEW");
      }
    } else {
      handleSelectCamera("OVERVIEW");
    }
  };

  const phaseMeta = PHASE_LABELS[simSnapshot.phase] || PHASE_LABELS[SIM_PHASES.APRON_IDLE];
  const phaseDisplay = lbl(phaseMeta.ar, phaseMeta.en);
  const latestAction = useMemo(
    () =>
      simMode === "LIVE"
        ? getLatestActionSummary(record, serviceDefs, lbl, phaseDisplay, simSnapshot)
        : { label: phaseDisplay, time: `${Math.round(replayProgress * 100)}%`, isIdle: false },
    [simMode, record, serviceDefs, lbl, phaseDisplay, simSnapshot, replayProgress]
  );

  return (
    <div
      className={`${
        isExpanded
          ? "fixed inset-2 sm:inset-4 z-50 rounded-2xl shadow-2xl border"
          : "relative rounded-xl border overflow-hidden"
      } flex flex-col`}
      style={{
        backgroundColor: "#0f172a",
        borderColor: THEME?.borderLight || "#334155",
        height: isExpanded ? "calc(100vh - 16px)" : "clamp(290px, 44vh, 430px)",
      }}
    >
      {/* Top Minimal Overlay: Flight ID · Registration · Route + Single Fullscreen Toggle */}
      <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-10 flex items-center justify-between gap-2">
        <div
          className="pointer-events-auto rounded-lg px-2.5 py-1 text-white border border-white/15 flex items-center gap-2 text-[11px] min-w-0 max-w-[84%]"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.86)" }}
        >
          <span className="font-mono font-bold text-sky-300 whitespace-nowrap">
            {profile.flightNo}
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="font-mono font-semibold text-white whitespace-nowrap">
            {profile.reg}
          </span>
          <span className="hidden sm:inline text-slate-500" aria-hidden="true">·</span>
          <span className="hidden sm:inline text-slate-300 truncate">
            {profile.typeLabel}
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="font-mono text-slate-300 whitespace-nowrap">
            {profile.dep} → {profile.arr}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="pointer-events-auto min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] rounded-lg border border-white/15 text-white hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.86)" }}
          aria-label={lbl("تكبير / تصغير العرض", "Toggle Fullscreen")}
          title={lbl("تكبير / تصغير العرض", "Toggle Fullscreen")}
        >
          {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Unobstructed 3D Viewport Canvas Mount */}
      <div className="relative flex-1 min-h-0">
        <div ref={mountRef} className="w-full h-full" />

        {(webglError || webglLost) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 text-white p-6 text-center gap-2">
            <Plane className="w-8 h-8 text-sky-400 opacity-70" />
            <p className="text-xs font-bold">
              {webglLost
                ? lbl("انقطع سياق العرض ثلاثي الأبعاد — جاري الاستعادة", "3D Display Context Lost")
                : lbl("العرض ثلاثي الأبعاد غير مدعوم على هذا المتصفح", "WebGL 3D View Unavailable")}
            </p>
          </div>
        )}
      </div>

      {/* Clean Minimal Bottom Strip: ONLY Latest Action / Current Idle Flight State */}
      <div
        className="border-t border-white/15 text-white z-10"
        style={{ backgroundColor: "#0f172a" }}
      >
        <div className="px-3 py-2 flex items-center justify-between gap-2 min-h-[42px]">
          <div className="min-w-0 flex items-center gap-2 text-[11.5px] sm:text-xs">
            <span className="text-slate-400 font-medium whitespace-nowrap shrink-0">
              {latestAction.isIdle
                ? lbl("وضع الرحلة:", "Flight Status:")
                : lbl("آخر إجراء:", "Latest:")}
            </span>
            <span
              className={`font-semibold truncate ${
                latestAction.isIdle ? "text-slate-200" : "text-sky-300"
              }`}
            >
              {latestAction.label}
            </span>
            {latestAction.time ? (
              <span className="font-mono text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                {latestAction.time}
              </span>
            ) : null}
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setManagerControlsOpen((v) => !v)}
              className="px-2.5 py-1.5 min-h-[32px] rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>{managerControlsOpen ? lbl("إخفاء", "Hide") : lbl("تحكم", "Controls")}</span>
              {managerControlsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        {/* Manager-Only Expandable Simulation Controls */}
        {canManage && managerControlsOpen && (
          <div className="px-3 pb-2.5 pt-2 border-t border-white/10 space-y-2">
            {/* Replay / Live Mode Selector */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                {SIM_MODES.map((m) => {
                  const active = simMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleModeChange(m.id)}
                      className={`px-2 py-1 rounded text-[10.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        active
                          ? "bg-sky-600 text-white"
                          : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                      }`}
                    >
                      {lbl(m.ar, m.en)}
                    </button>
                  );
                })}
              </div>

              {simMode !== "LIVE" && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((v) => !v)}
                    className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                    aria-label={isPlaying ? lbl("إيقاف مؤقت", "Pause") : lbl("تشغيل", "Play")}
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplayProgress(0);
                      setIsPlaying(true);
                    }}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    aria-label={lbl("إعادة التشغيل", "Restart")}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeedMult((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-[10px] font-bold text-amber-300 cursor-pointer tabular-nums"
                  >
                    {speedMult}x
                  </button>
                </div>
              )}
            </div>

            {simMode !== "LIVE" && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-slate-400 w-9 tabular-nums">
                  {Math.round(replayProgress * 100)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.005}
                  value={replayProgress}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setReplayProgress(Number(e.target.value));
                  }}
                  className="flex-1 h-1.5 accent-sky-500 cursor-pointer"
                />
              </div>
            )}

            {/* Camera Angles */}
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-slate-400 inline-flex items-center gap-1 me-1">
                <Eye className="w-3 h-3 text-sky-400" />
                {lbl("الكاميرا:", "Cam:")}
              </span>
              {CAMERA_PRESETS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleSelectCamera(cam.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    cameraPreset === cam.id
                      ? "bg-sky-500/25 border border-sky-400/50 text-sky-200"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {lbl(cam.ar, cam.en)}
                </button>
              ))}
            </div>

            {/* Service Focus (Manager-Only) */}
            <div className="flex flex-wrap items-center gap-1">
              {SERVICE_FOCUS_ITEMS.map((item) => {
                const st = simSnapshot.gse?.[item.key]?.status || "IDLE";
                const cls =
                  st === "COMPLETED"
                    ? "bg-emerald-600/20 text-emerald-200 border-emerald-500/40"
                    : st === "IN_PROGRESS"
                    ? "bg-sky-600/25 text-sky-100 border-sky-400/50"
                    : st === "REQUESTED"
                    ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
                    : "bg-slate-800 text-slate-400 border-slate-700";
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectCamera(item.cam)}
                    className={`px-2 py-0.5 rounded border text-[10px] font-medium cursor-pointer whitespace-nowrap ${cls}`}
                  >
                    {lbl(item.ar, item.en)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
