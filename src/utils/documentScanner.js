/* ═══════════════════════════════════════════════════════════
 * SMART DOCUMENT SCANNER ENGINE
 * Pure-Canvas computer vision (zero external WASM/CDN deps):
 * - Automatic document edge & corner quad detection
 * - 3x3 Homography solver & bilinear perspective warp
 * - Adaptive shadow-free document enhancement (Color / B&W / Original)
 * - Fast offline-ready mobile execution
 * ═══════════════════════════════════════════════════════════ */

/** Order 4 corner points consistently as [TL, TR, BR, BL] */
export function orderCorners(pts) {
  if (!Array.isArray(pts) || pts.length !== 4) {
    return [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.92 },
      { x: 0.08, y: 0.92 },
    ];
  }
  const sums = pts.map((p) => p.x + p.y);
  const diffs = pts.map((p) => p.y - p.x);

  const tl = pts[sums.indexOf(Math.min(...sums))];
  const br = pts[sums.indexOf(Math.max(...sums))];
  const tr = pts[diffs.indexOf(Math.min(...diffs))];
  const bl = pts[diffs.indexOf(Math.max(...diffs))];

  // Deduplicate if degenerate
  const unique = new Set([tl, tr, br, bl]);
  if (unique.size < 4) {
    const sortedY = [...pts].sort((a, b) => a.y - b.y);
    const top = sortedY.slice(0, 2).sort((a, b) => a.x - b.x);
    const bot = sortedY.slice(2, 4).sort((a, b) => a.x - b.x);
    return [top[0], top[1], bot[1], bot[0]];
  }
  return [tl, tr, br, bl];
}

function quadArea(pts) {
  let area = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
}

function isConvexQuad(pts) {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return sign !== 0;
}

function clamp01(v) {
  return Math.max(0.01, Math.min(0.99, v));
}

function percentilePoint(values, p) {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  const idx = Math.max(
    0,
    Math.min(values.length - 1, Math.floor((values.length - 1) * p))
  );
  return values[idx];
}

/**
 * Find best 4 corners from a list of candidate boundary points (in [0..1] normalized space)
 * using extreme projections along diagonal axes with robust outlier trimming.
 */
function quadFromPoints(points) {
  if (!points || points.length < 40) return null;

  // Score by diagonal extremes:
  // TL minimizes x + y, BR maximizes x + y, TR minimizes y - x, BL maximizes y - x
  const bySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const byDiff = [...points].sort((a, b) => a.y - a.x - (b.y - b.x));

  const trim = Math.max(1, Math.floor(points.length * 0.012));
  const avg = (arr) => {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < arr.length; i += 1) {
      sx += arr[i].x;
      sy += arr[i].y;
    }
    return { x: clamp01(sx / arr.length), y: clamp01(sy / arr.length) };
  };

  const tl = avg(bySum.slice(trim, trim + Math.max(4, Math.floor(trim * 1.5))));
  const br = avg(
    bySum.slice(
      Math.max(0, bySum.length - trim - Math.max(4, Math.floor(trim * 1.5))),
      Math.max(1, bySum.length - trim)
    )
  );
  const tr = avg(byDiff.slice(trim, trim + Math.max(4, Math.floor(trim * 1.5))));
  const bl = avg(
    byDiff.slice(
      Math.max(0, byDiff.length - trim - Math.max(4, Math.floor(trim * 1.5))),
      Math.max(1, byDiff.length - trim)
    )
  );

  const ordered = orderCorners([tl, tr, br, bl]);
  if (!isConvexQuad(ordered)) return null;
  const area = quadArea(ordered);
  if (area < 0.12 || area > 0.96) return null;
  return { corners: ordered, area };
}

/**
 * Automatically detect document edges/corners from a Canvas or Video frame.
 * Returns { corners: [TL, TR, BR, BL], confidence: 0..1 }.
 */
export function detectDocumentCorners(source) {
  const fallback = {
    corners: [
      { x: 0.08, y: 0.08 },
      { x: 0.92, y: 0.08 },
      { x: 0.92, y: 0.92 },
      { x: 0.08, y: 0.92 },
    ],
    confidence: 0,
  };

  if (!source) return fallback;
  const sw = source.videoWidth || source.naturalWidth || source.width || 0;
  const sh = source.videoHeight || source.naturalHeight || source.height || 0;
  if (!sw || !sh) return fallback;

  const maxDim = 220;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const w = Math.max(32, Math.round(sw * scale));
  const h = Math.max(32, Math.round(sh * scale));

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  if (!ctx) return fallback;
  ctx.drawImage(source, 0, 0, w, h);

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const n = w * h;
  const gray = new Float32Array(n);
  const lumSample = [];

  for (let i = 0; i < n; i += 1) {
    const p = i * 4;
    const g = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    gray[i] = g;
    if (i % 13 === 0) lumSample.push(g);
  }

  // Smooth slightly (3x3 box blur) to reduce paper text noise
  const smooth = new Float32Array(n);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      smooth[i] =
        (gray[i - w - 1] +
          gray[i - w] +
          gray[i - w + 1] +
          gray[i - 1] +
          gray[i] +
          gray[i + 1] +
          gray[i + w - 1] +
          gray[i + w] +
          gray[i + w + 1]) /
        9;
    }
  }

  // Compute global brightness stats for bright-paper segmentation
  const medLum = percentilePoint([...lumSample], 0.5);
  const hiLum = percentilePoint([...lumSample], 0.85);
  const loLum = percentilePoint([...lumSample], 0.2);
  const contrast = hiLum - loLum;

  // Strategy 1: Bright paper region boundary points (great for white JL/TFL forms on darker desk/lap)
  let bestBrightQuad = null;
  if (contrast > 28) {
    const thresh = Math.max(loLum + contrast * 0.55, medLum + contrast * 0.12);
    const brightPts = [];
    // Compute centroid of bright pixels near center to reject bright borders
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    const mask = new Uint8Array(n);
    for (let y = 2; y < h - 2; y += 1) {
      for (let x = 2; x < w - 2; x += 1) {
        const i = y * w + x;
        if (smooth[i] >= thresh) {
          mask[i] = 1;
          sumX += x;
          sumY += y;
          count += 1;
        }
      }
    }

    if (count > n * 0.12 && count < n * 0.92) {
      // Collect perimeter pixels of the bright region (skipping outer 2px border noise)
      const cx = sumX / count;
      const cy = sumY / count;
      const maxDist = Math.hypot(w, h) * 0.65;
      for (let y = 3; y < h - 3; y += 2) {
        for (let x = 3; x < w - 3; x += 2) {
          const i = y * w + x;
          if (mask[i] !== 1) continue;
          const isEdge =
            mask[i - 2] === 0 ||
            mask[i + 2] === 0 ||
            mask[i - w * 2] === 0 ||
            mask[i + w * 2] === 0;
          if (isEdge && Math.hypot(x - cx, y - cy) < maxDist) {
            brightPts.push({ x: x / w, y: y / h });
          }
        }
      }
      bestBrightQuad = quadFromPoints(brightPts);
    }
  }

  // Strategy 2: Sobel edge magnitude strong points (works even when desk color is close to paper)
  let bestEdgeQuad = null;
  const edgeMag = new Float32Array(n);
  const edgeSample = [];
  for (let y = 3; y < h - 3; y += 1) {
    for (let x = 3; x < w - 3; x += 1) {
      const i = y * w + x;
      const gx =
        -smooth[i - w - 1] +
        smooth[i - w + 1] -
        2 * smooth[i - 1] +
        2 * smooth[i + 1] -
        smooth[i + w - 1] +
        smooth[i + w + 1];
      const gy =
        -smooth[i - w - 1] -
        2 * smooth[i - w] -
        smooth[i - w + 1] +
        smooth[i + w - 1] +
        2 * smooth[i + w] +
        smooth[i + w + 1];
      const mag = Math.hypot(gx, gy);
      edgeMag[i] = mag;
      if (mag > 12 && (x + y) % 5 === 0) edgeSample.push(mag);
    }
  }

  if (edgeSample.length > 60) {
    const edgeThresh = Math.max(40, percentilePoint(edgeSample, 0.82));
    const edgePts = [];
    for (let y = 4; y < h - 4; y += 2) {
      for (let x = 4; x < w - 4; x += 2) {
        if (edgeMag[y * w + x] >= edgeThresh) {
          edgePts.push({ x: x / w, y: y / h });
        }
      }
    }
    bestEdgeQuad = quadFromPoints(edgePts);
  }

  // Choose highest-confidence valid quad
  if (bestBrightQuad && bestBrightQuad.area >= 0.16 && bestBrightQuad.area <= 0.92) {
    // Boost confidence if Sobel agrees reasonably well
    const conf = bestEdgeQuad ? 0.88 : 0.72;
    return { corners: bestBrightQuad.corners, confidence: conf };
  }
  if (bestEdgeQuad && bestEdgeQuad.area >= 0.16 && bestEdgeQuad.area <= 0.92) {
    return { corners: bestEdgeQuad.corners, confidence: 0.65 };
  }
  return fallback;
}

/**
 * Solve 8x8 linear system A*x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) {
        pivotRow = r;
      }
    }
    if (Math.abs(M[pivotRow][col]) < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let c = col; c <= n; c += 1) M[col][c] /= pivot;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c += 1) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Compute 3x3 homography mapping destination quad -> source quad
 * for crisp inverse bilinear sampling.
 */
function computeHomography(dstPts, srcPts) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i += 1) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solveLinearSystem(A, b);
  if (!h) return null;
  return [...h, 1];
}

/**
 * Perspective-warp source canvas inside normalized [TL, TR, BR, BL] corners
 * into a flat straight rectangle canvas.
 */
export function warpDocumentPerspective(sourceCanvas, normalizedCorners, maxOutDim = 1600) {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const ordered = orderCorners(normalizedCorners);
  const srcPts = ordered.map((p) => ({ x: p.x * sw, y: p.y * sh }));

  const topW = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
  const botW = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
  const leftH = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
  const rightH = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);

  let outW = Math.max(120, Math.round(Math.max(topW, botW)));
  let outH = Math.max(120, Math.round(Math.max(leftH, rightH)));

  const scale = Math.min(1, maxOutDim / Math.max(outW, outH));
  outW = Math.max(120, Math.round(outW * scale));
  outH = Math.max(120, Math.round(outH * scale));

  const dstPts = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ];

  const H = computeHomography(dstPts, srcPts);
  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const outCtx = out.getContext("2d", { willReadFrequently: true });
  if (!H || !outCtx) {
    outCtx?.drawImage(sourceCanvas, 0, 0, outW, outH);
    return out;
  }

  const srcCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  const srcImg = srcCtx.getImageData(0, 0, sw, sh);
  const sData = srcImg.data;
  const dstImg = outCtx.createImageData(outW, outH);
  const dData = dstImg.data;

  const h0 = H[0], h1 = H[1], h2 = H[2];
  const h3 = H[3], h4 = H[4], h5 = H[5];
  const h6 = H[6], h7 = H[7];

  for (let y = 0; y < outH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const denom = h6 * x + h7 * y + 1;
      const sx = (h0 * x + h1 * y + h2) / denom;
      const sy = (h3 * x + h4 * y + h5) / denom;

      const di = (y * outW + x) * 4;
      if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) {
        dData[di] = 255;
        dData[di + 1] = 255;
        dData[di + 2] = 255;
        dData[di + 3] = 255;
        continue;
      }

      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      dData[di] = sData[i00] * w00 + sData[i10] * w10 + sData[i01] * w01 + sData[i11] * w11;
      dData[di + 1] =
        sData[i00 + 1] * w00 +
        sData[i10 + 1] * w10 +
        sData[i01 + 1] * w01 +
        sData[i11 + 1] * w11;
      dData[di + 2] =
        sData[i00 + 2] * w00 +
        sData[i10 + 2] * w10 +
        sData[i01 + 2] * w01 +
        sData[i11 + 2] * w11;
      dData[di + 3] = 255;
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  return out;
}

/**
 * Estimate smooth local background illumination on a coarse grid to eliminate shadows.
 */
function buildIlluminationGrid(data, w, h, gridW = 14, gridH = 14) {
  const grid = new Float32Array(gridW * gridH);
  const cellW = w / gridW;
  const cellH = h / gridH;

  for (let gy = 0; gy < gridH; gy += 1) {
    const yStart = Math.floor(gy * cellH);
    const yEnd = Math.min(h, Math.floor((gy + 1) * cellH));
    for (let gx = 0; gx < gridW; gx += 1) {
      const xStart = Math.floor(gx * cellW);
      const xEnd = Math.min(w, Math.floor((gx + 1) * cellW));
      const samples = [];
      const stepY = Math.max(1, Math.floor((yEnd - yStart) / 6));
      const stepX = Math.max(1, Math.floor((xEnd - xStart) / 6));
      for (let y = yStart; y < yEnd; y += stepY) {
        for (let x = xStart; x < xEnd; x += stepX) {
          const i = (y * w + x) * 4;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          samples.push(lum);
        }
      }
      // 85th percentile approximates paper white inside each cell (ignores ink!)
      grid[gy * gridW + gx] = Math.max(60, percentilePoint(samples, 0.85));
    }
  }
  return { grid, gridW, gridH };
}

function sampleIllumination(illum, x, y, w, h) {
  const { grid, gridW, gridH } = illum;
  const gx = Math.min(gridW - 1.001, Math.max(0, (x / w) * gridW - 0.5));
  const gy = Math.min(gridH - 1.001, Math.max(0, (y / h) * gridH - 0.5));
  const x0 = gx | 0;
  const y0 = gy | 0;
  const fx = gx - x0;
  const fy = gy - y0;
  const x1 = Math.min(gridW - 1, x0 + 1);
  const y1 = Math.min(gridH - 1, y0 + 1);

  const v00 = grid[y0 * gridW + x0];
  const v10 = grid[y0 * gridW + x1];
  const v01 = grid[y1 * gridW + x0];
  const v11 = grid[y1 * gridW + x1];

  return (
    v00 * (1 - fx) * (1 - fy) +
    v10 * fx * (1 - fy) +
    v01 * (1 - fx) * fy +
    v11 * fx * fy
  );
}

/**
 * Return a new enhanced canvas in mode: "color" (smart shadow-free scan), "bw" (crisp B&W), or "original".
 */
export function enhanceDocumentCanvas(sourceCanvas, mode = "color") {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(sourceCanvas, 0, 0);
  if (mode === "original") return out;

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const illum = buildIlluminationGrid(d, w, h, 14, 14);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const bg = sampleIllumination(illum, x, y, w, h);
      const gain = 248 / bg;

      if (mode === "color") {
        // Illumination-normalized crisp white paper while preserving ink/stamps colors
        let r = d[i] * gain;
        let g = d[i + 1] * gain;
        let b = d[i + 2] * gain;
        // Soft contrast curve
        r = (r - 128) * 1.18 + 132;
        g = (g - 128) * 1.18 + 132;
        b = (b - 128) * 1.18 + 132;
        d[i] = Math.max(0, Math.min(255, r));
        d[i + 1] = Math.max(0, Math.min(255, g));
        d[i + 2] = Math.max(0, Math.min(255, b));
      } else if (mode === "bw") {
        // Crisp high-contrast B&W document scan
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const norm = lum * gain;
        // Smooth adaptive S-curve for readable handwriting & table lines
        let val;
        if (norm > 205) val = 255;
        else if (norm < 110) val = Math.max(0, norm * 0.45);
        else val = ((norm - 110) / 95) * 255;
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return out;
}

/** Rotate a canvas 90 degrees clockwise. */
export function rotateCanvas90(sourceCanvas) {
  const out = document.createElement("canvas");
  out.width = sourceCanvas.height;
  out.height = sourceCanvas.width;
  const ctx = out.getContext("2d");
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
  return out;
}

/** Load an image File / Blob into a downscaled upright canvas across iOS Safari, Android Chrome, Samsung, and WebViews. */
export async function fileToCanvas(file, maxDim = 1800) {
  if (!file) throw new Error("No image file provided");

  // 1) Prefer createImageBitmap with EXIF orientation support (prevents sideways phone photos & reduces RAM)
  if (typeof window !== "undefined" && typeof window.createImageBitmap === "function") {
    try {
      const bitmap = await window.createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      const bw = bitmap.width || 1;
      const bh = bitmap.height || 1;
      const scale = Math.min(1, maxDim / Math.max(bw, bh));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(bw * scale));
      c.height = Math.max(1, Math.round(bh * scale));
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, c.width, c.height);
        try {
          bitmap.close?.();
        } catch {}
        return c;
      }
      try {
        bitmap.close?.();
      } catch {}
    } catch {
      // Fallback below (older Safari / WebViews / HEIC edge cases)
    }
  }

  // 2) Universal Image + ObjectURL fallback
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const nw = img.naturalWidth || img.width || 1;
        const nh = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, maxDim / Math.max(nw, nh));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(nw * scale));
        c.height = Math.max(1, Math.round(nh * scale));
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      // 3) Final DataURL fallback for restrictive mobile WebViews
      const reader = new FileReader();
      reader.onload = () => {
        const fallbackImg = new Image();
        fallbackImg.onload = () => {
          try {
            const nw = fallbackImg.naturalWidth || fallbackImg.width || 1;
            const nh = fallbackImg.naturalHeight || fallbackImg.height || 1;
            const scale = Math.min(1, maxDim / Math.max(nw, nh));
            const c = document.createElement("canvas");
            c.width = Math.max(1, Math.round(nw * scale));
            c.height = Math.max(1, Math.round(nh * scale));
            const ctx = c.getContext("2d");
            if (!ctx) throw new Error("Canvas context unavailable");
            ctx.drawImage(fallbackImg, 0, 0, c.width, c.height);
            resolve(c);
          } catch (e) {
            reject(e);
          }
        };
        fallbackImg.onerror = () => reject(new Error("Could not load image"));
        fallbackImg.src = String(reader.result || "");
      };
      reader.onerror = () => reject(new Error("Could not read image file"));
      reader.readAsDataURL(file);
    };
    img.src = url;
  });
}

function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl || "").split(",");
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binStr = atob(parts[1] || "");
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/** Convert a canvas into a JPEG File object ready for upload/storage across all mobile browsers. */
export function canvasToJpegFile(canvas, fileName = "scan.jpg", quality = 0.88) {
  const safeName = fileName.endsWith(".jpg") ? fileName : `${fileName}.jpg`;
  const makeFile = (blob) => {
    try {
      return new File([blob], safeName, { type: "image/jpeg", lastModified: Date.now() });
    } catch {
      // Very old mobile WebViews without File constructor
      blob.name = safeName;
      return blob;
    }
  };

  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(makeFile(blob));
            return;
          }
          try {
            const url = canvas.toDataURL("image/jpeg", quality);
            resolve(makeFile(dataUrlToBlob(url)));
          } catch (err) {
            reject(err || new Error("Failed to encode scanned image"));
          }
        },
        "image/jpeg",
        quality
      );
      return;
    }
    try {
      const url = canvas.toDataURL("image/jpeg", quality);
      resolve(makeFile(dataUrlToBlob(url)));
    } catch (err) {
      reject(err || new Error("Failed to encode scanned image"));
    }
  });
}
