import * as THREE from "three";

export function createRadialShadowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(15, 23, 42, 0.56)");
  grad.addColorStop(0.5, "rgba(15, 23, 42, 0.24)");
  grad.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a high-resolution, mathematically oriented fuselage livery CanvasTexture.
 *
 * CylinderGeometry rotated X(+PI/2):
 *   old (x, y, z) -> new (x, -z, y)
 *   - v = 1 (canvas y = 0)  => +Z (NOSE)
 *   - v = 0 (canvas y = h)  => -Z (TAIL)
 *   - u = 0.0 / 1.0 (x = 0) => -Y (BELLY BOTTOM)
 *   - u = 0.25 (x = 0.25*w) => +X (RIGHT / STARBOARD)  -> rotate(+PI/2) reads left→right nose→tail, up→crown
 *   - u = 0.50 (x = 0.50*w) => +Y (TOP CROWN)
 *   - u = 0.75 (x = 0.75*w) => -X (LEFT / PORT)        -> rotate(-PI/2) reads left→right tail→nose, up→crown
 */
export function createFuselageLiveryTexture(profile, maxAniso = 8) {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // Glossy crisp aviation pearl-white fuselage
  ctx.fillStyle = profile.palette.fuselage || "#f8fafc";
  ctx.fillRect(0, 0, w, h);

  // Very subtle fuselage metallic panel seams
  ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
  ctx.lineWidth = 1.5;
  for (let py = 64; py < h; py += 96) {
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
  }

  // Belly under-fuselage light metallic grey band around u=0 & u=1
  const bellyGradL = ctx.createLinearGradient(0, 0, w * 0.16, 0);
  bellyGradL.addColorStop(0, "#cfd8e3");
  bellyGradL.addColorStop(0.85, "#dce4ee");
  bellyGradL.addColorStop(1, "#e8eef5");
  ctx.fillStyle = bellyGradL;
  ctx.fillRect(0, 0, w * 0.155, h);

  const bellyGradR = ctx.createLinearGradient(w, 0, w * 0.84, 0);
  bellyGradR.addColorStop(0, "#cfd8e3");
  bellyGradR.addColorStop(0.85, "#dce4ee");
  bellyGradR.addColorStop(1, "#e8eef5");
  ctx.fillStyle = bellyGradR;
  ctx.fillRect(w * 0.845, 0, w * 0.155, h);

  // Sleek tapered airline cheatlines (lower window sill sweeping along both sides)
  const paintCheatline = (centerX, sign) => {
    // Secondary deep navy band
    ctx.fillStyle = profile.palette.secondary;
    ctx.beginPath();
    ctx.moveTo(centerX - sign * 58, 0);
    ctx.lineTo(centerX - sign * 38, 0);
    ctx.lineTo(centerX - sign * 30, h * 0.72);
    ctx.lineTo(centerX - sign * 10, h);
    ctx.lineTo(centerX - sign * 42, h);
    ctx.lineTo(centerX - sign * 52, h * 0.7);
    ctx.closePath();
    ctx.fill();

    // Accent sky/gold pinstripe above navy band
    ctx.fillStyle = profile.palette.accent;
    ctx.beginPath();
    ctx.moveTo(centerX - sign * 36, 0);
    ctx.lineTo(centerX - sign * 24, 0);
    ctx.lineTo(centerX - sign * 16, h * 0.74);
    ctx.lineTo(centerX + sign * 4, h);
    ctx.lineTo(centerX - sign * 10, h);
    ctx.lineTo(centerX - sign * 28, h * 0.72);
    ctx.closePath();
    ctx.fill();
  };
  paintCheatline(w * 0.24, 1);
  paintCheatline(w * 0.76, -1);

  // Passenger Cabin Windows (Right: u=0.275, Left: u=0.725)
  const isBizJet = profile.family === "BUSINESS_JET";
  const isTurboprop = profile.family === "TURBOPROP_HIGHWING";
  const winCount = isBizJet ? 7 : isTurboprop ? 16 : 24;
  const startY = h * 0.14;
  const endY = h * 0.86;
  const stepY = (endY - startY) / Math.max(1, winCount - 1);
  const winW = isBizJet ? 28 : 18;
  const winH = isBizJet ? 38 : 22;

  const paintWindow = (cx, cy) => {
    // Subtle dark bezel ring
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.roundRect(cx - winW / 2 - 2, cy - winH / 2 - 2, winW + 4, winH + 4, 8);
    ctx.fill();
    // Deep cabin glass with sky reflection gradient
    const g = ctx.createLinearGradient(cx - winW / 2, cy, cx + winW / 2, cy);
    g.addColorStop(0, "#0f172a");
    g.addColorStop(0.55, "#1e3a5f");
    g.addColorStop(1, "#7dd3fc");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(cx - winW / 2, cy - winH / 2, winW, winH, 6);
    ctx.fill();
  };

  for (let i = 0; i < winCount; i++) {
    const cy = startY + i * stepY;
    // Skip door positions neatly on airliners
    if (!isBizJet && (i === 1 || i === winCount - 1)) continue;
    paintWindow(w * 0.275, cy);
    paintWindow(w * 0.725, cy);
  }

  // Painted Door Outlines (R1/L1 forward & aft service doors + emergency exit outline)
  const paintDoorOutline = (cx, cy, dw, dh) => {
    ctx.strokeStyle = "rgba(51, 65, 85, 0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - dw / 2, cy - dh / 2, dw, dh, 10);
    ctx.stroke();
    // Small door observation window
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(cx + dw * 0.08 - 7, cy - 8, 14, 16, 4);
    ctx.fill();
  };
  paintDoorOutline(w * 0.268, h * 0.14, 78, 34); // R1
  paintDoorOutline(w * 0.732, h * 0.14, 78, 34); // L1
  paintDoorOutline(w * 0.268, h * 0.86, 74, 32); // R2
  paintDoorOutline(w * 0.732, h * 0.86, 74, 32); // L2

  // Overwing Emergency Exit Markings (for airliners)
  if (!isBizJet && !isTurboprop) {
    ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(w * 0.258, h * 0.48, 42, 22);
    ctx.strokeRect(w * 0.742 - 42, h * 0.48, 42, 22);
  }

  // Static Ports & Pitot stencil markings near nose
  ctx.fillStyle = "rgba(100,116,139,0.5)";
  ctx.fillRect(w * 0.24, h * 0.08, 10, 6);
  ctx.fillRect(w * 0.76 - 10, h * 0.08, 10, 6);

  // Crisp Company Branding & Bold Registration — accurately right-side-up on BOTH sides!
  const drawSideBranding = (isLeftSide) => {
    const cx = isLeftSide ? w * 0.725 : w * 0.275;
    const rot = isLeftSide ? -Math.PI / 2 : Math.PI / 2;
    const crownShift = isLeftSide ? -64 : 64;
    const bellySideShift = isLeftSide ? 42 : -42;

    // Company / Flight title forward above window line
    const titleLabel = String(profile.companyName || profile.flightNo || "FLT")
      .trim()
      .toUpperCase()
      .slice(0, 22);
    ctx.save();
    ctx.translate(cx + crownShift, h * 0.34);
    ctx.rotate(rot);
    ctx.font = titleLabel.length > 12
      ? "900 32px 'Plus Jakarta Sans', 'Inter', sans-serif"
      : "900 42px 'Plus Jakarta Sans', 'Inter', sans-serif";
    ctx.fillStyle = profile.palette.secondary;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(titleLabel, 0, 0);
    ctx.restore();

    // Accent underline beneath title
    ctx.save();
    ctx.translate(cx + (isLeftSide ? -39 : 39), h * 0.34);
    ctx.rotate(rot);
    ctx.fillStyle = profile.palette.accent;
    ctx.fillRect(-95, -3, 190, 6);
    ctx.restore();

    // Prominent Registration Badge on aft fuselage body (clear of windows)
    ctx.save();
    ctx.translate(cx + bellySideShift, h * 0.74);
    ctx.rotate(rot);
    const regText = String(profile.reg || "—").toUpperCase();
    ctx.font = "900 46px 'JetBrains Mono', monospace";
    const regWidth = Math.max(150, ctx.measureText(regText).width + 36);
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.strokeStyle = profile.palette.secondary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-regWidth / 2, -29, regWidth, 58, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(regText, 0, 2);
    ctx.restore();

    // Forward flight number stencil beneath cockpit area
    ctx.save();
    ctx.translate(cx + bellySideShift, h * 0.24);
    ctx.rotate(rot);
    ctx.font = "800 28px 'JetBrains Mono', monospace";
    ctx.fillStyle = profile.palette.secondary;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(profile.flightNo || ""), 0, 0);
    ctx.restore();
  };

  drawSideBranding(false); // Right / Starboard (+X)
  drawSideBranding(true);  // Left / Port (-X)

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createTailFinTexture(profile, maxAniso = 8) {
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const paintBaseTail = () => {
    // Deep aviation navy base with subtle vertical lighting gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, profile.palette.secondary);
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Swept aerodynamic ribbon motif across lower portion
    ctx.fillStyle = profile.palette.accent;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.84);
    ctx.quadraticCurveTo(w * 0.45, h * 0.62, w, h * 0.44);
    ctx.lineTo(w, h * 0.62);
    ctx.quadraticCurveTo(w * 0.55, h * 0.80, 0, h * 0.98);
    ctx.closePath();
    ctx.fill();

    // Sharp pearl-white highlight arc
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.79);
    ctx.quadraticCurveTo(w * 0.45, h * 0.57, w, h * 0.39);
    ctx.lineTo(w, h * 0.42);
    ctx.quadraticCurveTo(w * 0.45, h * 0.60, 0, h * 0.82);
    ctx.closePath();
    ctx.fill();

    // Tail registration positioned cleanly near base
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 38px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(profile.reg || ""), w * 0.5, h * 0.84);
  };

  paintBaseTail();

  // Subtle emblem plate fallback so the tail looks branded immediately before image loads
  const drawLogoPlate = () => {
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.beginPath();
    ctx.arc(w * 0.48, h * 0.34, 114, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = profile.palette.accent;
    ctx.stroke();
    ctx.restore();
  };

  const drawFallbackMonogram = () => {
    drawLogoPlate();
    const raw = String(profile.companyName || profile.flightNo || "A").trim();
    const letters = raw
      .split(/\s+/)
      .map((s) => s[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "A";
    ctx.fillStyle = profile.palette.secondary;
    ctx.font = "900 84px 'Plus Jakarta Sans', 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letters, w * 0.48, h * 0.35);
  };

  drawFallbackMonogram();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;

  // Asynchronously draw actual company logo onto the tail fin if configured
  const logoSrc = String(profile.companyLogo || "").trim();
  if (logoSrc && typeof Image !== "undefined") {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        paintBaseTail();
        drawLogoPlate();
        const cx = w * 0.48;
        const cy = h * 0.34;
        const maxDim = 176;
        const iw = img.naturalWidth || img.width || maxDim;
        const ih = img.naturalHeight || img.height || maxDim;
        const scale = Math.min(maxDim / Math.max(1, iw), maxDim / Math.max(1, ih));
        const dw = iw * scale;
        const dh = ih * scale;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 108, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
        ctx.restore();
        tex.needsUpdate = true;
      } catch {
        // Keep monogram fallback if canvas draw is tainted
      }
    };
    img.onerror = () => {
      // Keep clean monogram fallback
    };
    img.src = logoSrc;
  }

  return tex;
}

export function createStandMarkingTexture(flightNo, reg, maxAniso = 8) {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#4b5563";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(30, 41, 59, 0.32)";
  ctx.lineWidth = 3;
  const step = 128;
  for (let i = step; i < w; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  const wearGrad = ctx.createLinearGradient(w / 2 - 90, 0, w / 2 + 90, 0);
  wearGrad.addColorStop(0, "rgba(15,23,42,0)");
  wearGrad.addColorStop(0.5, "rgba(15,23,42,0.18)");
  wearGrad.addColorStop(1, "rgba(15,23,42,0)");
  ctx.fillStyle = wearGrad;
  ctx.fillRect(w / 2 - 90, 0, 180, h);

  // Red safety clearance envelope
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 9;
  ctx.setLineDash([28, 16]);
  ctx.strokeRect(110, 110, w - 220, h - 220);
  ctx.setLineDash([]);

  // Yellow taxi lead-in centerline
  ctx.fillStyle = "#111827";
  ctx.fillRect(w / 2 - 14, 40, 28, h - 80);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(w / 2 - 9, 40, 18, h - 80);

  // Stop bars
  ctx.fillStyle = "#facc15";
  ctx.fillRect(w / 2 - 70, 260, 140, 15);
  ctx.fillRect(w / 2 - 52, 320, 104, 13);

  ctx.save();
  ctx.fillStyle = "#facc15";
  ctx.fillRect(w / 2 - 125, 148, 250, 68);
  ctx.fillStyle = "#111827";
  ctx.font = "900 32px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`STAND · ${reg || "A1"}`, w / 2, 182);
  ctx.restore();

  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 4;
  ctx.strokeRect(140, 230, 115, 190);
  ctx.strokeRect(w - 255, 360, 115, 175);
  ctx.strokeRect(w - 235, 160, 95, 130);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createRunwayTexture(maxAniso = 8) {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#1f2937";
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(24, 0, 14, h);
  ctx.fillRect(w - 38, 0, 14, h);

  for (let i = 0; i < 6; i++) {
    ctx.fillRect(58 + i * 68, h - 135, 36, 110);
  }

  for (let y = 30; y < h - 180; y += 110) {
    ctx.fillRect(w / 2 - 10, y, 20, 62);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}
