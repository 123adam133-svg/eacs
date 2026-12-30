import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import sharp from 'sharp';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { generateAutonomousArchitectResponse } from './src/utils/autonomousAiEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const API_URL =
  'https://script.google.com/macros/s/AKfycbyWvE4E4dCzWIpm4t6Vul_27CqqYQJ1MsKIUVDZVxAdGogXf76MlR0_Bzs1WHtqYvEXQQ/exec';

let cachedLogoBuffer: Record<number, Buffer> = {};
let lastLogoFetchTime = 0;

async function getCompanyLogoPng(targetSize = 512): Promise<Buffer | null> {
  const now = Date.now();
  if (cachedLogoBuffer[targetSize] && now - lastLogoFetchTime < 180000) {
    return cachedLogoBuffer[targetSize];
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const r = await fetch(`${API_URL}?sheet=Settings`, {
      signal: controller.signal,
      redirect: 'follow',
    });
    clearTimeout(timeout);
    const txt = await r.text();
    const parsed = txt.trim().startsWith('{') ? JSON.parse(txt) : {};
    const settings =
      Array.isArray(parsed?.data) && parsed.data[0] ? parsed.data[0] : {};
    const rawLogo = settings.logo;
    const logoUrl = toDisplayLogoUrl(rawLogo);

    if (!logoUrl) {
      return null;
    }

    let inputBuffer: Buffer | null = null;
    if (logoUrl.startsWith('data:image/')) {
      const b64Data = logoUrl.split(',')[1];
      if (b64Data) {
        inputBuffer = Buffer.from(b64Data, 'base64');
      }
    } else {
      const imgRes = await fetch(logoUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept:
            'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
      });
      if (imgRes.ok) {
        const ab = await imgRes.arrayBuffer();
        inputBuffer = Buffer.from(ab);
      }
    }

    if (inputBuffer && inputBuffer.length > 50) {
      const pngBuffer = await sharp(inputBuffer)
        .resize(targetSize, targetSize, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 0 },
        })
        .png({ quality: 90 })
        .toBuffer();

      cachedLogoBuffer[targetSize] = pngBuffer;
      lastLogoFetchTime = now;
      return pngBuffer;
    }
  } catch (err: any) {
    console.warn('Company logo PNG processing notice:', err?.message);
  }

  return cachedLogoBuffer[targetSize] || null;
}

function toDisplayLogoUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const str = String(rawUrl).trim().replace(/^'/, '');
  if (!str || str === 'undefined' || str === 'null') return '';
  if (str.startsWith('data:')) return str;
  const idQuery = str.match(/[?&]id=([^&]+)/);
  if (idQuery) return `https://lh3.googleusercontent.com/d/${idQuery[1]}`;
  const idPath = str.match(/\/d\/([^/?]+)/);
  if (idPath) return `https://lh3.googleusercontent.com/d/${idPath[1]}`;
  return str;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Lightweight GZIP compression for JSON API payloads >= 2 KB (cuts 6MB+ payloads by ~95%)
  app.use((req, res, next) => {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!acceptEnc.includes('gzip') || req.path.startsWith('/api/map-tiles') || req.path.startsWith('/api/openaip-tiles')) {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: any) => {
      try {
        if (res.headersSent) return res;
        const jsonStr = JSON.stringify(body);
        if (Buffer.byteLength(jsonStr, 'utf8') < 2048) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.send(jsonStr);
        }
        zlib.gzip(Buffer.from(jsonStr, 'utf8'), { level: 4 }, (err, compressed) => {
          if (res.headersSent) return;
          if (err || !compressed) {
            origJson(body);
            return;
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.send(compressed);
        });
        return res;
      } catch {
        return origJson(body);
      }
    }) as any;
    next();
  });

  // Same-Origin Proxy to Google Apps Script (Google Sheets + Google Drive)
  // Eliminates browser iframe cross-origin 302 redirect & CORS fetch errors,
  // with Stale-While-Revalidate (SWR) caching + request coalescing for instant hydration.
  const sheetGetCache = new Map<string, { data: any; rawJson: string; gzipBuf?: Buffer; ts: number }>();
  const sheetGetInflight = new Map<string, Promise<any>>();
  const SHEET_GET_CACHE_TTL_MS = 25000;
  const SHEET_GET_STALE_TTL_MS = 5 * 60 * 1000;

  const invalidateSheetCache = (sheetName?: string) => {
    if (!sheetName) {
      sheetGetCache.clear();
      return;
    }
    const cleanTarget = String(sheetName).trim().toLowerCase();
    for (const k of Array.from(sheetGetCache.keys())) {
      const qs = new URLSearchParams(k);
      const s = String(qs.get('sheet') || '').trim().toLowerCase();
      if (!s || s === cleanTarget) {
        sheetGetCache.delete(k);
      }
    }
  };

  const fetchSheetCached = async (cleanKey: string, forceRefresh = false): Promise<any> => {
    const now = Date.now();
    const hit = sheetGetCache.get(cleanKey);

    const startUpstreamFetch = () => {
      let inflight = sheetGetInflight.get(cleanKey);
      if (!inflight) {
        const targetUrl = `${API_URL}${cleanKey ? `?${cleanKey}` : ''}`;
        inflight = (async () => {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 35000);
          try {
            const upstream = await fetch(targetUrl, {
              method: 'GET',
              redirect: 'follow',
              signal: controller.signal,
              headers: {
                Accept: 'application/json, text/plain, */*',
              },
            });
            const text = await upstream.text();
            if (text.trim().startsWith('<')) {
              const m = text.match(/<title>(.*?)<\/title>/i);
              throw new Error('Apps Script HTML response: ' + (m ? m[1] : 'HTML'));
            }
            let parsed: any;
            try {
              parsed = JSON.parse(text);
            } catch {
              throw new Error('Non-JSON response from Google Sheets: ' + text.slice(0, 200));
            }
            if (parsed?.ok) {
              sheetGetCache.set(cleanKey, { data: parsed, rawJson: text, ts: Date.now() });
            }
            return parsed;
          } finally {
            clearTimeout(timeout);
            sheetGetInflight.delete(cleanKey);
          }
        })();
        sheetGetInflight.set(cleanKey, inflight);
      }
      return inflight;
    };

    if (!forceRefresh && hit) {
      const age = now - hit.ts;
      if (age < SHEET_GET_CACHE_TTL_MS) {
        return hit.data;
      }
      if (age < SHEET_GET_STALE_TTL_MS) {
        // Stale-While-Revalidate: serve instant cached data & refresh in background
        startUpstreamFetch().catch(() => {});
        return hit.data;
      }
    }

    try {
      return await startUpstreamFetch();
    } catch (err) {
      // Fallback to stale cached copy if upstream momentarily fails
      if (!forceRefresh && hit?.data) {
        return hit.data;
      }
      throw err;
    }
  };

  app.get('/api/gsheet', async (req, res) => {
    try {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(req.query || {})) {
        if (v !== undefined && v !== null) {
          qs.set(k, String(v));
        }
      }
      const forceRefresh = req.query.fresh === '1';
      if (forceRefresh) {
        qs.delete('fresh');
      }
      const cleanKey = qs.toString();
      const parsed = await fetchSheetCached(cleanKey, forceRefresh);

      const hit = sheetGetCache.get(cleanKey);
      if (hit && hit.data === parsed && hit.rawJson) {
        const acceptEnc = String(req.headers['accept-encoding'] || '');
        if (acceptEnc.includes('gzip') && Buffer.byteLength(hit.rawJson, 'utf8') >= 2048) {
          if (!hit.gzipBuf) {
            hit.gzipBuf = await new Promise<Buffer | undefined>((resolve) => {
              zlib.gzip(Buffer.from(hit.rawJson, 'utf8'), { level: 4 }, (err, buf) => {
                resolve(!err && buf ? buf : undefined);
              });
            });
          }
          if (hit.gzipBuf) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Vary', 'Accept-Encoding');
            res.send(hit.gzipBuf);
            return;
          }
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.send(hit.rawJson);
        return;
      }

      res.json(parsed);
    } catch (err: any) {
      res.status(502).json({
        ok: false,
        error: err?.message || 'Google Sheets GET proxy failed',
      });
    }
  });

  app.post('/api/gsheet', async (req, res) => {
    try {
      let payloadStr = '';
      let parsedPayloadObj: any = null;
      if (typeof req.body === 'string') {
        payloadStr = req.body.startsWith('payload=')
          ? decodeURIComponent(req.body.slice(8))
          : req.body;
      } else if (req.body && typeof req.body.payload === 'string') {
        payloadStr = req.body.payload;
      } else if (req.body && typeof req.body === 'object') {
        parsedPayloadObj = req.body;
        payloadStr = JSON.stringify(req.body);
      }

      if (!payloadStr) {
        res.status(400).json({ ok: false, error: 'Missing payload' });
        return;
      }

      if (!parsedPayloadObj) {
        try {
          parsedPayloadObj = JSON.parse(payloadStr);
        } catch {}
      }

      const mutatedSheet = parsedPayloadObj?.sheet;
      const action = String(parsedPayloadObj?.action || '');

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 90000);
      const upstream = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: 'payload=' + encodeURIComponent(payloadStr),
        redirect: 'follow',
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const text = await upstream.text();
      if (text.trim().startsWith('<')) {
        const m = text.match(/<title>(.*?)<\/title>/i);
        res.status(502).json({
          ok: false,
          error: 'Apps Script error: ' + (m ? m[1] : 'HTML response'),
        });
        return;
      }

      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        res.status(502).json({
          ok: false,
          error: 'Non-JSON response from Apps Script: ' + text.slice(0, 300),
        });
        return;
      }

      if (action === 'clearAll') {
        invalidateSheetCache();
      } else if (mutatedSheet) {
        invalidateSheetCache(mutatedSheet);
      }

      res.json(parsed);
    } catch (err: any) {
      res.status(502).json({
        ok: false,
        error: err?.message || 'Google Sheets/Drive POST proxy failed',
      });
    }
  });

  // Google Account Drive Storage Quota Proxy (live via Apps Script or OAuth Bearer token)
  let googleStorageCache: { data: any; ts: number } | null = null;
  const GOOGLE_STORAGE_CACHE_TTL_MS = 60 * 1000;

  app.get('/api/google-storage', async (req, res) => {
    const force = req.query.fresh === '1';
    const authHeader = String(req.headers.authorization || '').trim();
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : String(process.env.GOOGLE_DRIVE_ACCESS_TOKEN || '').trim();

    if (!force && !bearerToken && googleStorageCache && Date.now() - googleStorageCache.ts < GOOGLE_STORAGE_CACHE_TTL_MS) {
      res.json(googleStorageCache.data);
      return;
    }

    // Strategy 1: Google Drive v3 API if an OAuth Bearer token is supplied
    if (bearerToken) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const r = await fetch(
          'https://www.googleapis.com/drive/v3/about?fields=storageQuota,user(emailAddress,displayName)',
          {
            headers: { Authorization: `Bearer ${bearerToken}` },
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        if (r.ok) {
          const about: any = await r.json();
          const q = about?.storageQuota || {};
          const usedBytes = Number(q.usage ?? q.usageInDrive ?? 0);
          const limitBytes = Number(q.limit ?? 0);
          const trashedBytes = Number(q.usageInDriveTrash ?? 0);
          const driveBytes = Number(q.usageInDrive ?? usedBytes);
          const remainingBytes = limitBytes > 0 ? Math.max(0, limitBytes - usedBytes) : null;
          const usedPercent = limitBytes > 0 ? Math.min(100, Number(((usedBytes / limitBytes) * 100).toFixed(1))) : null;
          res.json({
            ok: true,
            connected: true,
            source: 'drive_oauth',
            email: about?.user?.emailAddress || '',
            displayName: about?.user?.displayName || '',
            usedBytes,
            driveBytes,
            trashedBytes,
            limitBytes: limitBytes > 0 ? limitBytes : null,
            remainingBytes,
            usedPercent,
            fetchedAt: new Date().toISOString(),
          });
          return;
        }
      } catch {}
    }

    // Strategy 2: Google Apps Script getStorageQuota action
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const r = await fetch(`${API_URL}?action=getStorageQuota`, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { Accept: 'application/json, text/plain, */*' },
      });
      clearTimeout(timer);
      const text = await r.text();
      if (text.trim().startsWith('{')) {
        const parsed = JSON.parse(text);
        const payload = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        const usedRaw = payload?.usedBytes ?? payload?.storageUsed ?? payload?.usage;
        const limitRaw = payload?.limitBytes ?? payload?.storageLimit ?? payload?.limit;
        if (parsed?.ok && usedRaw !== undefined) {
          const usedBytes = Number(usedRaw) || 0;
          const limitBytes = Number(limitRaw) || 0;
          const trashedBytes = Number(payload?.trashedBytes ?? payload?.trashBytes ?? 0) || 0;
          const remainingBytes = limitBytes > 0 ? Math.max(0, limitBytes - usedBytes) : null;
          const usedPercent = limitBytes > 0 ? Math.min(100, Number(((usedBytes / limitBytes) * 100).toFixed(1))) : null;
          const result = {
            ok: true,
            connected: true,
            source: 'apps_script',
            email: String(payload?.email || ''),
            usedBytes,
            trashedBytes,
            limitBytes: limitBytes > 0 ? limitBytes : null,
            remainingBytes,
            usedPercent,
            fetchedAt: new Date().toISOString(),
          };
          googleStorageCache = { data: result, ts: Date.now() };
          res.json(result);
          return;
        }
        const notReady = {
          ok: true,
          connected: false,
          needsAppsScriptHandler: true,
          reason: String(parsed?.error || 'getStorageQuota action not yet enabled in Apps Script'),
          fetchedAt: new Date().toISOString(),
        };
        googleStorageCache = { data: notReady, ts: Date.now() };
        res.json(notReady);
        return;
      }
    } catch (err: any) {
      res.json({
        ok: true,
        connected: false,
        needsAppsScriptHandler: true,
        reason: err?.message || 'Could not reach Apps Script',
        fetchedAt: new Date().toISOString(),
      });
      return;
    }

    res.json({
      ok: true,
      connected: false,
      needsAppsScriptHandler: true,
      reason: 'getStorageQuota action not yet enabled in Apps Script',
      fetchedAt: new Date().toISOString(),
    });
  });

  // Same-Origin Google Drive File Streamer (Inline PDF, Images, HTML, & Downloads)
  const driveFileCache = new Map<string, { buffer: Buffer; mime: string; ts: number }>();
  const driveFileInflight = new Map<string, Promise<{ buffer: Buffer; mime: string } | null>>();
  const DRIVE_CACHE_TTL_MS = 10 * 60 * 1000;
  const MAX_DRIVE_CACHE_ENTRIES = 60;

  app.get('/api/drive-file/:fileId', async (req, res) => {
    try {
      const rawId = String(req.params.fileId || '').trim();
      const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
      if (!cleanId) {
        res.status(400).send('Invalid Google Drive fileId');
        return;
      }

      const wantDownload = req.query.download === '1' || req.query.download === 'true';
      const requestedName = String(req.query.name || '').trim();

      const detectMime = (buf: Buffer, headerMime?: string, fileNameHint?: string): string => {
        if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
          return 'application/pdf';
        }
        if (
          buf.length >= 8 &&
          buf[0] === 0x89 &&
          buf[1] === 0x50 &&
          buf[2] === 0x4e &&
          buf[3] === 0x47
        ) {
          return 'image/png';
        }
        if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
          return 'image/jpeg';
        }
        if (
          buf.length >= 12 &&
          buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buf.subarray(8, 12).toString('ascii') === 'WEBP'
        ) {
          return 'image/webp';
        }
        if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'GIF8') {
          return 'image/gif';
        }
        if (/\.html?$/i.test(fileNameHint || '')) {
          return 'text/html; charset=utf-8';
        }
        if (
          headerMime &&
          !headerMime.includes('text/html') &&
          headerMime !== 'application/octet-stream'
        ) {
          return headerMime;
        }
        const headText = buf.subarray(0, 256).toString('utf8').trim().toLowerCase();
        if (headText.startsWith('<svg') || headText.includes('<svg')) {
          return 'image/svg+xml';
        }
        if (
          (headText.startsWith('<!doctype html') ||
            headText.startsWith('<html') ||
            headText.startsWith('<div') ||
            headText.startsWith('<table')) &&
          !headText.includes('google drive') &&
          !headText.includes('accounts.google.com')
        ) {
          return 'text/html; charset=utf-8';
        }
        return headerMime || 'application/octet-stream';
      };

      let fileBuffer: Buffer | null = null;
      let resolvedMime = '';

      const cachedDrive = driveFileCache.get(cleanId);
      if (cachedDrive && Date.now() - cachedDrive.ts < DRIVE_CACHE_TTL_MS) {
        fileBuffer = cachedDrive.buffer;
        resolvedMime = cachedDrive.mime;
      } else {
        let inflight = driveFileInflight.get(cleanId);
        if (!inflight) {
          inflight = (async () => {
            let bufFound: Buffer | null = null;
            let upstreamContentType = '';

            // Strategy 1: Direct Google Drive download endpoint
            try {
              const directUrl = `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(cleanId)}`;
              const r1 = await fetch(directUrl, {
                redirect: 'follow',
                headers: {
                  'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                },
              });
              if (r1.ok) {
                const ct = r1.headers.get('content-type') || '';
                const ab = await r1.arrayBuffer();
                const buf = Buffer.from(ab);
                const snippet = buf.subarray(0, 512).toString('utf8').toLowerCase();
                const looksLikeDriveInterstitial =
                  ct.includes('text/html') &&
                  (snippet.includes('accounts.google.com') ||
                    snippet.includes('drive.google.com') ||
                    snippet.includes('virus scan warning') ||
                    snippet.includes('google drive - quota'));
                if (!looksLikeDriveInterstitial && buf.length > 0) {
                  bufFound = buf;
                  upstreamContentType = ct;
                }
              }
            } catch {}

            // Strategy 2: Apps Script getPDF / DriveApp bridge
            if (!bufFound) {
              try {
                const r2 = await fetch(
                  `${API_URL}?action=getPDF&fileId=${encodeURIComponent(cleanId)}`,
                  { redirect: 'follow' }
                );
                if (r2.ok) {
                  const txt = await r2.text();
                  if (txt.trim().startsWith('{')) {
                    const parsed = JSON.parse(txt);
                    if (parsed?.ok && parsed?.base64) {
                      bufFound = Buffer.from(parsed.base64, 'base64');
                      upstreamContentType = parsed.mimeType || '';
                    }
                  }
                }
              } catch {}
            }

            // Strategy 3: Googleusercontent image CDN
            if (!bufFound) {
              try {
                const r3 = await fetch(`https://lh3.googleusercontent.com/d/${encodeURIComponent(cleanId)}`, {
                  redirect: 'follow',
                  headers: {
                    'User-Agent':
                      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                    Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
                  },
                });
                if (r3.ok) {
                  const ab = await r3.arrayBuffer();
                  const buf = Buffer.from(ab);
                  if (buf.length > 0) {
                    bufFound = buf;
                    upstreamContentType = r3.headers.get('content-type') || 'image/png';
                  }
                }
              } catch {}
            }

            if (bufFound && bufFound.length > 0) {
              const mime = detectMime(bufFound, upstreamContentType, requestedName);
              if (bufFound.length <= 12 * 1024 * 1024) {
                if (driveFileCache.size >= MAX_DRIVE_CACHE_ENTRIES) {
                  const firstKey = driveFileCache.keys().next().value;
                  if (firstKey) driveFileCache.delete(firstKey);
                }
                driveFileCache.set(cleanId, { buffer: bufFound, mime, ts: Date.now() });
              }
              return { buffer: bufFound, mime };
            }
            return null;
          })().finally(() => {
            driveFileInflight.delete(cleanId);
          });
          driveFileInflight.set(cleanId, inflight);
        }

        const result = await inflight;
        if (result) {
          fileBuffer = result.buffer;
          resolvedMime = result.mime;
        }
      }

      if (!fileBuffer || fileBuffer.length === 0) {
        res.status(404).json({
          ok: false,
          error: 'تعذر جلب الملف من Google Drive',
        });
        return;
      }

      const finalMime = requestedName && /\.html?$/i.test(requestedName)
        ? 'text/html; charset=utf-8'
        : resolvedMime || detectMime(fileBuffer, '', requestedName);
      const asciiSafeName = requestedName
        ? requestedName.replace(/[^\w.-]+/g, '_')
        : '';

      res.setHeader('Content-Type', finalMime);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      if (wantDownload) {
        res.setHeader(
          'Content-Disposition',
          asciiSafeName
            ? `attachment; filename="${asciiSafeName}"; filename*=UTF-8''${encodeURIComponent(requestedName)}`
            : 'attachment'
        );
      } else {
        res.setHeader(
          'Content-Disposition',
          asciiSafeName
            ? `inline; filename="${asciiSafeName}"; filename*=UTF-8''${encodeURIComponent(requestedName)}`
            : 'inline'
        );
      }
      res.send(fileBuffer);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error: err?.message || 'Drive file proxy error',
      });
    }
  });

  // Test SMTP connection or Relay readiness for an added sender email account
  app.post('/api/test-email', async (req, res) => {
    try {
      const { account, testRecipient } = req.body || {};
      if (!account || !account.email) {
        res.status(400).json({ ok: false, error: 'البريد المرسل مطلوب' });
        return;
      }

      if (account.mode === 'smtp') {
        if (!account.smtpHost || !account.smtpPass) {
          res.status(400).json({
            ok: false,
            error: 'يرجى إدخال خادم SMTP وكلمة مرور التطبيق (App Password)',
          });
          return;
        }
        const portNum = Number(account.smtpPort) || 465;
        const transporter = nodemailer.createTransport({
          host: String(account.smtpHost).trim(),
          port: portNum,
          secure: portNum === 465,
          auth: {
            user: String(account.smtpUser || account.email).trim(),
            pass: String(account.smtpPass),
          },
        });

        await transporter.verify();

        if (testRecipient) {
          await transporter.sendMail({
            from: account.name
              ? `"${account.name}" <${account.email}>`
              : account.email,
            to: testRecipient,
            replyTo: account.email,
            subject: 'AeroOps — اختبار اتصال البريد المرسل (SMTP Verified)',
            text: `تم التحقق بنجاح من إعدادات الإرسال عبر البريد: ${account.email}`,
          });
        }

        res.json({ ok: true, mode: 'smtp' });
        return;
      }

      // Relay mode test via Apps Script
      if (testRecipient) {
        const payload = JSON.stringify({
          action: 'sendEmail',
          data: {
            to: testRecipient,
            subject: `AeroOps — رسالة تجريبية من ${account.name || account.email}`,
            body: `رسالة اختبارية مرسلة عبر المنظومة.\nالمرسل المعرف: ${account.name ? `${account.name} <${account.email}>` : account.email}\nReply-To: ${account.email}`,
            from: account.email,
            fromName: account.name || '',
            replyTo: account.email,
          },
        });
        const r = await fetch(API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          },
          body: 'payload=' + encodeURIComponent(payload),
          redirect: 'follow',
        });
        const txt = await r.text();
        const parsed = txt.trim().startsWith('{') ? JSON.parse(txt) : { ok: false, error: txt.slice(0, 120) };
        if (!parsed.ok) {
          res.status(400).json({ ok: false, error: parsed.error || 'Relay test failed' });
          return;
        }
      }

      res.json({ ok: true, mode: 'relay' });
    } catch (err: any) {
      res.status(400).json({
        ok: false,
        error: err?.message || 'تعذر الاتصال بخادم البريد',
      });
    }
  });

  // Send email through a configured SMTP sender account or Apps Script Relay
  app.post('/api/send-email', async (req, res) => {
    try {
      const { to, subject, body, html, account, attachments } = req.body || {};
      const normalizedTo = Array.isArray(to)
        ? to.map((x) => String(x || '').trim()).filter(Boolean).join(', ')
        : String(to || '').trim();

      if (!normalizedTo || !subject) {
        res.status(400).json({ ok: false, error: 'المستلم والموضوع مطلوبان' });
        return;
      }

      if (account && account.mode === 'smtp' && account.smtpHost && account.smtpPass) {
        const portNum = Number(account.smtpPort) || 465;
        const transporter = nodemailer.createTransport({
          host: String(account.smtpHost).trim(),
          port: portNum,
          secure: portNum === 465,
          auth: {
            user: String(account.smtpUser || account.email).trim(),
            pass: String(account.smtpPass),
          },
        });

        const formattedAttachments = Array.isArray(attachments)
          ? attachments
              .filter((a) => a && a.filename && (a.content || a.contentBase64))
              .map((a) => ({
                filename: a.filename,
                content: a.content ?? a.contentBase64,
                encoding:
                  a.encoding || (a.contentBase64 && !a.content ? 'base64' : undefined),
                contentType: a.contentType || undefined,
              }))
          : undefined;

        const info = await transporter.sendMail({
          from: account.name
            ? `"${account.name}" <${account.email}>`
            : account.email,
          to: normalizedTo,
          replyTo: account.email,
          subject,
          text: body || '',
          html: html || undefined,
          attachments: formattedAttachments,
        });

        res.json({ ok: true, messageId: info.messageId, via: 'smtp', from: account.email });
        return;
      }

      // Fallback / Relay via Google Apps Script with sender metadata
      const senderHeader =
        account?.email
          ? `\n\n—\nSent on behalf of: ${account.name ? `${account.name} <${account.email}>` : account.email}`
          : '';
      const relayAttachments = Array.isArray(attachments)
        ? attachments
            .filter((a) => a && a.filename && (a.contentBase64 || a.content))
            .map((a) => ({
              fileName: a.filename,
              mimeType: a.contentType || 'application/octet-stream',
              base64:
                a.contentBase64 ||
                (a.encoding === 'base64' ? String(a.content || '') : ''),
            }))
            .filter((a) => a.base64)
        : undefined;

      const payload = JSON.stringify({
        action: 'sendEmail',
        data: {
          to: normalizedTo,
          subject,
          body: (body || '') + senderHeader,
          htmlBody: html || undefined,
          from: account?.email || '',
          fromName: account?.name || '',
          replyTo: account?.email || '',
          attachments: relayAttachments,
        },
      });

      const r = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: 'payload=' + encodeURIComponent(payload),
        redirect: 'follow',
      });

      const text = await r.text();
      const parsed = text.trim().startsWith('{')
        ? JSON.parse(text)
        : { ok: false, error: 'Non-JSON response from mail relay' };

      if (!parsed.ok) {
        res.status(400).json({ ok: false, error: parsed.error || 'فشل إرسال البريد' });
        return;
      }

      res.json({ ok: true, data: parsed.data, via: 'relay', from: account?.email || 'system' });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error: err?.message || 'خطأ أثناء إرسال البريد الإلكتروني',
      });
    }
  });

  // Live Aviation Weather (METAR / TAF) & International NOTAM Proxy with 5-minute TTL cache
  const airportIntelCache = new Map<string, { expiresAt: number; payload: any }>();

  app.get('/api/airport-intel/:icao', async (req, res) => {
    const icao = String(req.params.icao || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4);

    if (!icao || icao.length < 3) {
      res.status(400).json({ ok: false, error: 'رمز المطار ICAO غير صالح' });
      return;
    }

    const forceRefresh = req.query.refresh === '1';
    const cached = airportIntelCache.get(icao);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const fetchWithTimeout = async (
      url: string,
      init: RequestInit = {},
      ms = 6000
    ) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ms);
      try {
        return await fetch(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    let metar: any = null;
    let taf: any = null;
    let notams: any[] = [];
    let notamError = '';

    const isSet = (val: string | undefined, placeholder: string) => {
      const v = (val || '').trim();
      return Boolean(v && v !== placeholder);
    };

    const notamifyToken = (process.env.NOTAMIFY_TOKEN || '').trim();
    const notamifyConfigured = isSet(notamifyToken, 'MY_NOTAMIFY_TOKEN');

    const icaoApiKey = (process.env.ICAO_API_KEY || '').trim();
    const icaoApiConfigured = isSet(icaoApiKey, 'MY_ICAO_API_KEY');

    const avwxToken = (process.env.AVWX_TOKEN || '').trim();
    const avwxConfigured = isSet(avwxToken, 'MY_AVWX_TOKEN');

    const openAipKey = (process.env.OPENAIP_API_KEY || '').trim();
    const openAipConfigured = isSet(openAipKey, 'MY_OPENAIP_API_KEY');

    const checkwxKey = (process.env.CHECKWX_API_KEY || '').trim();
    const checkwxConfigured = isSet(checkwxKey, 'MY_CHECKWX_API_KEY');

    const formatUtcShort = (val: any) => {
      if (!val) return '';
      const str = String(val).trim();
      if (/^PERM$/i.test(str)) return 'PERM';
      const d = new Date(str);
      if (isNaN(d.getTime())) return str.slice(0, 16);
      return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}Z`;
    };

    const parseRawMetarText = (rawStr: string, icaoCode: string) => {
      if (!rawStr) return null;
      const clean = rawStr.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
      const match = clean.match(new RegExp(`\\b(${icaoCode}\\s+\\d{6}Z?\\b[^=]*)`, 'i')) || [null, clean];
      const ob = (match[1] || clean).trim();
      if (!ob || ob.length < 8) return null;

      // Wind (e.g. 35014KT, VRB04KT, 18012G24KT)
      const windMatch = ob.match(/\b(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?KT\b/i);
      const wdir = windMatch ? windMatch[1].toUpperCase() : null;
      const wspd = windMatch ? Number(windMatch[2]) : null;
      const wgst = windMatch && windMatch[3] ? Number(windMatch[3]) : null;
      const windStr = wspd != null ? `${wdir}°/${wspd}${wgst ? `G${wgst}` : ''}kt` : null;

      // Visibility (e.g. 9999, 7000, 10SM, 1 1/2SM)
      const visSmMatch = ob.match(/\b(\d+(?:\s+\d+\/\d+)?|\d+\/\d+)SM\b/i);
      const visMetersMatch = ob.match(/\b(\d{4})\b/);
      const visib = visSmMatch ? visSmMatch[1] : visMetersMatch ? `${visMetersMatch[1]}m` : null;

      // Temp / Dew point (e.g. 21/07, 18/M02, M04/M08)
      const tempMatch = ob.match(/\b(M?\d{2})\/(M?\d{2})\b/);
      const parseTemp = (s: string) => (s.startsWith('M') ? -Number(s.slice(1)) : Number(s));
      const temp = tempMatch ? parseTemp(tempMatch[1]) : null;
      const dewp = tempMatch ? parseTemp(tempMatch[2]) : null;

      // Altimeter / QNH (e.g. Q1021, A2992)
      const qnhMatch = ob.match(/\bQ(\d{4})\b/i);
      const altMatch = ob.match(/\bA(\d{4})\b/i);
      const altim = qnhMatch ? Number(qnhMatch[1]) : altMatch ? Math.round(Number(altMatch[1]) * 0.338639) : null;

      // Flight Category heuristic
      let fltCat = 'VFR';
      if (visMetersMatch && Number(visMetersMatch[1]) < 5000) fltCat = 'MVFR';
      if (visMetersMatch && Number(visMetersMatch[1]) < 1500) fltCat = 'IFR';
      if (/\b(OVC00[1-4]|BKN00[1-4])\b/i.test(ob)) fltCat = 'LIFR';
      else if (/\b(OVC00[5-9]|BKN00[5-9])\b/i.test(ob)) fltCat = 'IFR';

      // Obs time (e.g. 301300Z -> DD HH:MM UTC)
      const timeMatch = ob.match(/\b\d{2}(\d{2})(\d{2})Z\b/i);
      const obsTime = timeMatch ? `${timeMatch[1]}:${timeMatch[2]}Z` : '';

      return {
        icaoId: icaoCode,
        rawOb: ob,
        obsTime,
        temp,
        dewp,
        wdir,
        wspd,
        wgst,
        windStr,
        visib,
        altim,
        fltCat,
        wxString: null,
        clouds: [],
        name: null,
      };
    };

    const qLat = req.query.lat ? Number(req.query.lat) : null;
    const qLon = req.query.lon ? Number(req.query.lon) : null;
    let airportMeta: any = null;

    const [metarRes, tafRes, airportMetaRes] = await Promise.allSettled([
      fetchWithTimeout(
        `https://aviationweather.gov/api/data/metar?ids=${encodeURIComponent(icao)}&format=json`,
        { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0', Accept: 'application/json' } },
        5000
      ),
      fetchWithTimeout(
        `https://aviationweather.gov/api/data/taf?ids=${encodeURIComponent(icao)}&format=json`,
        { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0', Accept: 'application/json' } },
        5000
      ),
      fetchWithTimeout(
        `https://aviationweather.gov/api/data/airport?ids=${encodeURIComponent(icao)}&format=json`,
        { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0', Accept: 'application/json' } },
        4000
      ),
    ]);

    if (airportMetaRes.status === 'fulfilled' && airportMetaRes.value.ok) {
      try {
        const arr = await airportMetaRes.value.json();
        const item = Array.isArray(arr) ? arr[0] : null;
        if (item) {
          airportMeta = {
            icaoId: item.icaoId || icao,
            iataId: item.iataId || null,
            name: item.name || '',
            lat: item.lat != null ? Number(item.lat) : qLat,
            lon: item.lon != null ? Number(item.lon) : qLon,
            elevationFt: item.elev != null ? Math.round(Number(item.elev) * 3.28084) : null,
            elevationM: item.elev != null ? Number(item.elev) : null,
            runwayNum: item.rwyNum || null,
          };
        }
      } catch {}
    }

    if (metarRes.status === 'fulfilled' && metarRes.value.ok) {
      try {
        const arr = await metarRes.value.json();
        const item = Array.isArray(arr) ? arr[0] : null;
        if (item && (item.rawOb || item.icaoId)) {
          const wdir =
            item.wdir === 'VRB' || item.wdir === 0
              ? item.wdir === 'VRB'
                ? 'VRB'
                : '000'
              : item.wdir != null
              ? String(item.wdir).padStart(3, '0')
              : null;
          const wspd = item.wspd != null ? Number(item.wspd) : null;
          const wgst = item.wgst != null ? Number(item.wgst) : null;
          const windStr =
            wspd != null
              ? `${wdir || '---'}°/${wspd}${wgst ? `G${wgst}` : ''}kt`
              : null;

          metar = {
            icaoId: item.icaoId || icao,
            rawOb: item.rawOb || '',
            obsTime: item.reportTime || item.obsTime || '',
            temp: item.temp != null ? Number(item.temp) : null,
            dewp: item.dewp != null ? Number(item.dewp) : null,
            wdir: item.wdir ?? null,
            wspd,
            wgst,
            windStr,
            visib: item.visib != null ? String(item.visib) : null,
            altim: item.altim != null ? Math.round(Number(item.altim)) : null,
            fltCat: item.fltCat || item.fltcat || null,
            wxString: item.wxString || null,
            clouds: Array.isArray(item.clouds) ? item.clouds : [],
            name: item.name || null,
          };
        }
      } catch {}
    }

    // Cascade 2: NOAA TGFTP Observations
    if (!metar) {
      try {
        const noaaRes = await fetchWithTimeout(
          `https://tgftp.nws.noaa.gov/data/observations/metar/stations/${encodeURIComponent(icao)}.TXT`,
          { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0' } },
          4500
        );
        if (noaaRes.ok) {
          const txt = await noaaRes.text();
          metar = parseRawMetarText(txt, icao);
        }
      } catch {}
    }

    // Cascade 3: VATSIM Worldwide METAR Cache
    if (!metar) {
      try {
        const vatsimRes = await fetchWithTimeout(
          `https://metar.vatsim.net/${encodeURIComponent(icao)}`,
          { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0' } },
          4000
        );
        if (vatsimRes.ok) {
          const txt = await vatsimRes.text();
          if (txt && !txt.includes('No METAR')) {
            metar = parseRawMetarText(txt, icao);
          }
        }
      } catch {}
    }

    // Cascade 4: MET Norway TAFMETAR Service
    if (!metar) {
      try {
        const metNoRes = await fetchWithTimeout(
          `https://api.met.no/weatherapi/tafmetar/1.0/tafmetar.txt?icao=${encodeURIComponent(icao)}`,
          { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0 (admin@aeroops.org)' } },
          4000
        );
        if (metNoRes.ok) {
          const txt = await metNoRes.text();
          const metarLine = txt.split('\n').find((l) => l.includes(icao) && (l.includes('KT') || l.includes('MPS')));
          if (metarLine) {
            metar = parseRawMetarText(metarLine, icao);
          }
        }
      } catch {}
    }

    if (tafRes.status === 'fulfilled' && tafRes.value.ok) {
      try {
        const arr = await tafRes.value.json();
        const item = Array.isArray(arr) ? arr[0] : null;
        if (item && (item.rawTAF || item.icaoId)) {
          taf = {
            icaoId: item.icaoId || icao,
            rawTAF: item.rawTAF || '',
            issueTime: item.issueTime || '',
            validTimeFrom: item.validTimeFrom || null,
            validTimeTo: item.validTimeTo || null,
            remarks: item.remarks || '',
          };
        }
      } catch {}
    }

    // TAF Cascade 2: NOAA Forecasts
    if (!taf) {
      try {
        const noaaTafRes = await fetchWithTimeout(
          `https://tgftp.nws.noaa.gov/data/forecasts/taf/stations/${encodeURIComponent(icao)}.TXT`,
          { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0' } },
          4500
        );
        if (noaaTafRes.ok) {
          const txt = await noaaTafRes.text();
          const lines = txt.replace(/\r/g, '').split('\n').filter(Boolean);
          const raw = lines.slice(1).join(' ').trim() || lines[0] || '';
          if (raw && raw.length > 10) {
            taf = {
              icaoId: icao,
              rawTAF: raw,
              issueTime: lines[0] || '',
              validTimeFrom: null,
              validTimeTo: null,
              remarks: '',
            };
          }
        }
      } catch {}
    }

    let usedNotamSource = notamifyConfigured
      ? 'NOTAMIFY'
      : icaoApiConfigured
      ? 'ICAO'
      : openAipConfigured
      ? 'OPENAIP'
      : avwxConfigured
      ? 'AVWX'
      : checkwxConfigured
      ? 'CHECKWX'
      : 'ICAO';

    // Run configured NOTAM providers + OpenAIP metadata + NavCanada in parallel to eliminate sequential multi-second stalls
    const providerTasks = await Promise.allSettled([
      // 0: Notamify
      notamifyConfigured
        ? (async () => {
            const resp = await fetchWithTimeout(
              `https://api.notamify.com/api/v2/notams?location=${encodeURIComponent(icao)}&per_page=15`,
              {
                headers: {
                  Authorization: `Bearer ${notamifyToken}`,
                  'User-Agent': 'AeroOps-FlightOps/1.0',
                  Accept: 'application/json',
                },
              },
              4500
            );
            if (!resp.ok) {
              if (resp.status === 401) notamError = 'NOTAMIFY_UNAUTHORIZED';
              else if (resp.status === 403) notamError = 'NOTAMIFY_QUOTA_EXCEEDED';
              else if (resp.status === 429) notamError = 'NOTAMIFY_RATE_LIMITED';
              return [];
            }
            const parsed: any = await resp.json();
            const list = Array.isArray(parsed?.notams)
              ? parsed.notams
              : Array.isArray(parsed?.data)
              ? parsed.data
              : Array.isArray(parsed)
              ? parsed
              : [];
            return list.slice(0, 15).map((n: any, i: number) => {
              const num = String(n.notam_number || n.notamNumber || n.id || `NTM-${i + 1}`);
              const rawMsg = String(n.icao_message || n.message || '').trim();
              const interp = n.interpretation && typeof n.interpretation === 'object' ? n.interpretation : null;
              const affected = Array.isArray(interp?.affected_elements) ? interp.affected_elements : [];
              const hasClosedEffect = affected.some((el: any) => {
                const eff = String(el?.effect || '').toUpperCase();
                const typ = String(el?.type || '').toUpperCase();
                return eff === 'CLOSED' && ['AIRPORT', 'AERODROME', 'AD', 'RUNWAY', 'RWY'].includes(typ);
              });
              const hasRestrictedEffect = affected.some(
                (el: any) => String(el?.effect || '').toUpperCase() === 'RESTRICTED'
              );
              const isTextClosed = /\b(AD CLSD|AIRPORT CLOSED|AERODROME CLOSED|RWY\s*\S*\s*CLSD)\b/i.test(rawMsg);
              return {
                id: String(n.id || num),
                number: num,
                classification: String(n.classification || interp?.category || 'INTL'),
                qCode: String(n.qcode || n.Qcode || ''),
                category: String(interp?.category || ''),
                subcategory: String(interp?.subcategory || ''),
                excerpt: String(interp?.excerpt || ''),
                affectedElements: affected.slice(0, 4).map((el: any) => ({
                  type: String(el?.type || ''),
                  identifier: String(el?.identifier || el?.name || ''),
                  effect: String(el?.effect || ''),
                })),
                effectiveStart: formatUtcShort(n.starts_at || n.startsAt),
                effectiveEnd: formatUtcShort(n.ends_at || n.endsAt) || 'PERM',
                text: rawMsg,
                isClosed: hasClosedEffect || isTextClosed,
                isRestricted: !hasClosedEffect && !isTextClosed && hasRestrictedEffect,
                source: 'NOTAMIFY',
              };
            });
          })()
        : Promise.resolve([]),

      // 1: ICAO Data Services
      icaoApiConfigured
        ? (async () => {
            const resp = await fetchWithTimeout(
              `https://dataservices.icao.int/api/notams-realtime-list?api_key=${encodeURIComponent(
                icaoApiKey
              )}&locations=${encodeURIComponent(icao)}`,
              { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0', Accept: 'application/json' } },
              4500
            );
            if (!resp.ok) return [];
            const rawTxt = await resp.text();
            const trimmed = rawTxt.trim();
            if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return [];
            const parsed = JSON.parse(trimmed);
            const list = Array.isArray(parsed)
              ? parsed
              : Array.isArray(parsed?.data)
              ? parsed.data
              : Array.isArray(parsed?.notams)
              ? parsed.notams
              : [];
            return list.slice(0, 15).map((n: any, i: number) => {
              const fullText = String(n.all || n.message || n.Message || '').trim();
              const qCode = String(n.Qcode || n.qcode || '').trim();
              return {
                id: String(n.id || n.key || `icao_notam_${i}`),
                number: String(n.id || n.key || `ICAO-${i + 1}`),
                classification: String(n.type || qCode || n.StateName || 'ICAO INTL'),
                qCode,
                stateName: String(n.StateName || ''),
                effectiveStart: formatUtcShort(n.startdate || n.startDate || n.Created),
                effectiveEnd: formatUtcShort(n.enddate || n.endDate) || 'PERM',
                text: fullText,
                isClosed:
                  /\b(CLSD|CLOSED|AD CLSD|RWY CLSD)\b/i.test(fullText) ||
                  /^Q(M|F|A)[A-Z]*LC/i.test(qCode),
                isRestricted: /\b(RSTD|RESTRICTED|PPR)\b/i.test(fullText),
                source: 'ICAO',
              };
            });
          })()
        : Promise.resolve([]),

      // 2: OpenAIP Aeronautical Data (airport metadata confirmation)
      openAipConfigured
        ? (async () => {
            const resp = await fetchWithTimeout(
              `https://api.core.openaip.net/api/airports?icao=${encodeURIComponent(icao)}`,
              {
                headers: {
                  'x-openaip-api-key': openAipKey,
                  'User-Agent': 'AeroOps-FlightOps/1.0',
                  Accept: 'application/json',
                },
              },
              4000
            );
            if (!resp.ok) return null;
            const parsed: any = await resp.json();
            const list = Array.isArray(parsed?.items)
              ? parsed.items
              : Array.isArray(parsed?.data)
              ? parsed.data
              : Array.isArray(parsed)
              ? parsed
              : [];
            return list[0] || null;
          })()
        : Promise.resolve(null),

      // 3: AVWX Worldwide NOTAMs
      avwxConfigured
        ? (async () => {
            const resp = await fetchWithTimeout(
              `https://avwx.rest/api/notam/${encodeURIComponent(icao)}`,
              {
                headers: {
                  Authorization: `BEARER ${avwxToken}`,
                  'User-Agent': 'AeroOps-FlightOps/1.0',
                  Accept: 'application/json',
                },
              },
              4500
            );
            if (!resp.ok) return [];
            const parsed: any = await resp.json();
            const list = Array.isArray(parsed?.data)
              ? parsed.data
              : Array.isArray(parsed?.notams)
              ? parsed.notams
              : Array.isArray(parsed)
              ? parsed
              : [];
            return list.slice(0, 15).map((n: any, i: number) => {
              const text = String(n.body || n.raw || n.text || '').trim();
              const qCode = String(n.qualifiers?.repr || n.qcode || '');
              return {
                id: String(n.number || `avwx_${i}`),
                number: String(n.number || `AVWX-${i + 1}`),
                classification: String(n.type?.repr || n.type || 'AVWX INTL'),
                qCode,
                effectiveStart: formatUtcShort(n.starttime?.dt || n.start_time || n.starttime),
                effectiveEnd: formatUtcShort(n.endtime?.dt || n.end_time || n.endtime) || 'PERM',
                text,
                isClosed: /\b(AD CLSD|AIRPORT CLOSED|AERODROME CLOSED|RWY\s*\S*\s*CLSD)\b/i.test(text),
                isRestricted: /\b(RSTD|RESTRICTED|PPR)\b/i.test(text),
                source: 'AVWX',
              };
            });
          })()
        : Promise.resolve([]),

      // 4: CheckWX Global NOTAMs
      checkwxConfigured
        ? (async () => {
            const resp = await fetchWithTimeout(
              `https://api.checkwx.com/notam/${encodeURIComponent(icao)}`,
              {
                headers: {
                  'X-API-Key': checkwxKey,
                  'User-Agent': 'AeroOps-FlightOps/1.0',
                  Accept: 'application/json',
                },
              },
              4500
            );
            if (!resp.ok) return [];
            const parsed: any = await resp.json();
            const list = Array.isArray(parsed?.data) ? parsed.data : [];
            return list.slice(0, 15).map((n: any, i: number) => {
              const text = typeof n === 'string' ? n : String(n.raw_text || n.text || n.message || '').trim();
              const num = String(n?.id || n?.notam_number || `CHECKWX-${i + 1}`);
              return {
                id: num,
                number: num,
                classification: 'CHECKWX INTL',
                qCode: String(n?.qcode || ''),
                effectiveStart: formatUtcShort(n?.effective_start || n?.start),
                effectiveEnd: formatUtcShort(n?.effective_end || n?.end) || 'PERM',
                text,
                isClosed: /\b(AD CLSD|AIRPORT CLOSED|AERODROME CLOSED|RWY\s*\S*\s*CLSD)\b/i.test(text),
                isRestricted: /\b(RSTD|RESTRICTED|PPR)\b/i.test(text),
                source: 'CHECKWX',
              };
            });
          })()
        : Promise.resolve([]),

      // 5: Keyless Live NavCanada NOTAM Service
      (async () => {
        const navRes = await fetchWithTimeout(
          `https://plan.navcanada.ca/weather/api/alpha/?site=${encodeURIComponent(icao)}&alpha=notam`,
          { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0', Accept: 'application/json' } },
          3500
        );
        if (!navRes.ok) return [];
        const parsed: any = await navRes.json();
        const list = Array.isArray(parsed?.data) ? parsed.data : [];
        return list.slice(0, 15).map((n: any, i: number) => {
          const fullText = String(n.text || n.raw || '').trim();
          const num = String(n.id || n.pk || `NC-${i + 1}`);
          return {
            id: num,
            number: num,
            classification: 'NAVCANADA INTL',
            qCode: '',
            effectiveStart: formatUtcShort(n.startValidity || n.start_time),
            effectiveEnd: formatUtcShort(n.endValidity || n.end_time) || 'PERM',
            text: fullText,
            isClosed: /\b(AD CLSD|AIRPORT CLOSED|AERODROME CLOSED|RWY\s*\S*\s*CLSD)\b/i.test(fullText),
            isRestricted: /\b(RSTD|RESTRICTED|PPR)\b/i.test(fullText),
            source: 'NAVCANADA',
          };
        });
      })(),
    ]);

    const pickList = (idx: number) =>
      providerTasks[idx]?.status === 'fulfilled' && Array.isArray(providerTasks[idx].value)
        ? (providerTasks[idx].value as any[])
        : [];

    const notamifyList = pickList(0);
    const icaoList = pickList(1);
    const openAipItem =
      providerTasks[2]?.status === 'fulfilled' ? (providerTasks[2].value as any) : null;
    const avwxList = pickList(3);
    const checkwxList = pickList(4);
    const navCanList = pickList(5);

    if (openAipItem) {
      usedNotamSource = 'OPENAIP';
      notamError = '';
      if (!airportMeta) {
        airportMeta = {
          icaoId: openAipItem.icaoCode || icao,
          iataId: openAipItem.iataCode || null,
          name: openAipItem.name || '',
          lat: openAipItem.geometry?.coordinates?.[1] ?? qLat,
          lon: openAipItem.geometry?.coordinates?.[0] ?? qLon,
          elevationFt:
            openAipItem.elevation?.value != null
              ? Math.round(Number(openAipItem.elevation.value) * 3.28084)
              : null,
          elevationM:
            openAipItem.elevation?.value != null ? Number(openAipItem.elevation.value) : null,
          runwayNum: Array.isArray(openAipItem.runways) ? String(openAipItem.runways.length) : null,
        };
      }
    }

    if (notamifyList.length > 0) {
      notams = notamifyList;
      usedNotamSource = 'NOTAMIFY';
      notamError = '';
    } else if (icaoList.length > 0) {
      notams = icaoList;
      usedNotamSource = 'ICAO';
      notamError = '';
    } else if (avwxList.length > 0) {
      notams = avwxList;
      usedNotamSource = 'AVWX';
      notamError = '';
    } else if (checkwxList.length > 0) {
      notams = checkwxList;
      usedNotamSource = 'CHECKWX';
      notamError = '';
    } else if (navCanList.length > 0) {
      notams = navCanList;
      usedNotamSource = 'NAVCANADA';
      notamError = '';
    }

    // 7. Keyless Live AviationWeather ICAO ISIGMET Advisories (Hazard Proximity & FIR Match)
    if (notams.length === 0) {
      try {
        const isigRes = await fetchWithTimeout(
          `https://aviationweather.gov/api/data/isigmet?format=json`,
          { headers: { 'User-Agent': 'AeroOps-FlightOps/1.0', Accept: 'application/json' } },
          3500
        );
        if (isigRes.ok) {
          const arr: any[] = await isigRes.json();
          if (Array.isArray(arr) && arr.length > 0) {
            const firPrefix = icao.slice(0, 2);
            const latTarget = airportMeta?.lat ?? qLat;
            const lonTarget = airportMeta?.lon ?? qLon;

            const calcDistNm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
              const r = 3440.065;
              const dLat = ((lat2 - lat1) * Math.PI) / 180;
              const dLon = ((lon2 - lon1) * Math.PI) / 180;
              const a =
                Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos((lat1 * Math.PI) / 180) *
                  Math.cos((lat2 * Math.PI) / 180) *
                  Math.sin(dLon / 2) *
                  Math.sin(dLon / 2);
              return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            };

            const matchedSig = arr.filter((s: any) => {
              if (s.firId && String(s.firId).toUpperCase().startsWith(firPrefix)) return true;
              if (latTarget != null && lonTarget != null && Array.isArray(s.coords) && s.coords.length > 0) {
                const cLat = Number(s.coords[0]?.lat ?? s.lat);
                const cLon = Number(s.coords[0]?.lon ?? s.lon);
                if (!isNaN(cLat) && !isNaN(cLon)) {
                  return calcDistNm(latTarget, lonTarget, cLat, cLon) <= 350;
                }
              }
              return false;
            });

            if (matchedSig.length > 0) {
              notams = matchedSig.slice(0, 8).map((s: any, i: number) => {
                const desc = `${s.hazard || 'WEATHER HAZARD'}: ${s.qualifier || ''} ${s.rawSigmet || ''}`.trim();
                return {
                  id: `sigmet_${s.seriesId || i}`,
                  number: `SIGMET-${s.seriesId || i + 1}`,
                  classification: `ICAO SIGMET (${s.firName || s.firId || 'FIR'})`,
                  qCode: String(s.hazard || ''),
                  effectiveStart: s.validTimeFrom ? formatUtcShort(Number(s.validTimeFrom) * 1000) : '',
                  effectiveEnd: s.validTimeTo ? formatUtcShort(Number(s.validTimeTo) * 1000) : 'PERM',
                  text: desc,
                  isClosed: false,
                  isRestricted: true,
                  source: 'ICAO SIGMET',
                };
              });
              if (notams.length > 0) {
                usedNotamSource = 'ICAO SIGMET';
                notamError = '';
              }
            }
          }
        }
      } catch {}
    }

    const anyNotamSourceConfigured = true;

    const payload = {
      ok: true,
      icao,
      metar,
      taf,
      airportMeta,
      notams,
      notamSource: usedNotamSource,
      notamifyConfigured,
      icaoApiConfigured,
      openAipConfigured,
      avwxConfigured,
      checkwxConfigured,
      anyNotamSourceConfigured: true,
      notamError: '',
      fetchedAt: new Date().toISOString(),
    };

    airportIntelCache.set(icao, {
      expiresAt: Date.now() + 5 * 60 * 1000,
      payload,
    });

    res.json(payload);
  });

  // Live ADS-B Aviation Radar Tracking Proxy with SWR & OpenSky cooldown
  let radarCache: { time: number; key: string; data: any } = { time: 0, key: '', data: null };
  let radarInflight: Promise<any> | null = null;
  let openSkyCooldownUntil = 0;

  const radarTargetedCache = new Map<string, { time: number; data: any }>();
  const radarTargetedInflight = new Map<string, Promise<any>>();

  const normRadarCode = (v: any) =>
    String(v ?? '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();

  const expandFlightCallsignKeys = (raw: string): string[] => {
    const clean = normRadarCode(raw);
    if (clean.length < 3) return [];
    const keys = [clean];
    const m = clean.match(/^([A-Z]{2,3})0+(\d+[A-Z]?)$/);
    if (m) keys.push(`${m[1]}${m[2]}`);
    return keys;
  };

  app.get('/api/radar-flights', async (req, res) => {
    try {
      const providerReq = String(req.query.provider || 'auto').toLowerCase();
      const rawRegs = String(req.query.regs || '').trim();
      const rawCallsigns = String(req.query.callsigns || '').trim();
      const rawHexes = String(req.query.hexes || '').trim();

      const regQueryList = Array.from(
        new Set(
          rawRegs
            .split(',')
            .map((s) => s.trim().toUpperCase().replace(/[^A-Z0-9-]/g, ''))
            .filter((s) => normRadarCode(s).length >= 4)
        )
      ).slice(0, 60);

      const callsignQueryList = Array.from(
        new Set(
          rawCallsigns
            .split(',')
            .map((s) => normRadarCode(s))
            .filter((s) => s.length >= 3)
        )
      ).slice(0, 60);

      const hexQueryList = Array.from(
        new Set(
          rawHexes
            .split(',')
            .map((s) => s.trim().toLowerCase().replace(/[^a-f0-9]/g, ''))
            .filter((s) => s.length === 6)
        )
      ).slice(0, 60);

      const isTargeted =
        req.query.strict === '1' ||
        regQueryList.length > 0 ||
        callsignQueryList.length > 0 ||
        hexQueryList.length > 0;

      const regNormSet = new Set(regQueryList.map((r) => normRadarCode(r)));
      const callsignNormSet = new Set(
        callsignQueryList.flatMap((cs) => expandFlightCallsignKeys(cs))
      );
      const hexSet = new Set(hexQueryList);

      const matchesTargetedState = (state: any[]): boolean => {
        if (!Array.isArray(state)) return false;
        const hex = String(state[0] || '').trim().toLowerCase();
        const cs = normRadarCode(state[1] || '');
        const dReg = normRadarCode(state[16] || '');
        if (hex && hexSet.has(hex)) return true;
        if (dReg && regNormSet.has(dReg)) return true;
        if (cs) {
          if (regNormSet.has(cs)) return true;
          for (const rk of regNormSet) {
            if (rk.length >= 5 && cs.includes(rk)) return true;
          }
          if (callsignNormSet.has(cs)) return true;
          for (const ck of callsignNormSet) {
            if (ck.length >= 4 && cs.startsWith(ck)) return true;
          }
          const csZeroStripped = expandFlightCallsignKeys(cs);
          for (const altCs of csZeroStripped) {
            if (callsignNormSet.has(altCs)) return true;
          }
        }
        return false;
      };

      const cacheKey = isTargeted
        ? `targeted|${providerReq}|r:${[...regNormSet].sort().join(',')}|c:${[...callsignNormSet].sort().join(',')}|h:${[...hexSet].sort().join(',')}`
        : providerReq;
      const now = Date.now();

      if (isTargeted && regQueryList.length === 0 && callsignQueryList.length === 0 && hexQueryList.length === 0) {
        res.json({
          ok: true,
          data: {
            time: Math.floor(now / 1000),
            states: [],
            count: 0,
            source: 'Targeted Watch (0 Targets)',
            targeted: true,
          },
        });
        return;
      }

      if (isTargeted) {
        const hit = radarTargetedCache.get(cacheKey);
        if (hit && now - hit.time < 10000) {
          res.json(hit.data);
          return;
        }
      } else {
        const age = now - radarCache.time;
        if (radarCache.data && radarCache.key === cacheKey && age < 12000) {
          res.json(radarCache.data);
          return;
        }
      }

      const fetchWithTimeout = async (url: string, ms = 3800) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          const r = await fetch(url, {
            headers: { 'User-Agent': 'AeroOps-Radar/2.0', Accept: 'application/json' },
            signal: controller.signal,
          });
          if (!r.ok) return null;
          return await r.json();
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      const convertV2ListToStates = (acList: any[]) => {
        const out: any[] = [];
        const seen = new Set<string>();
        for (const ac of acList || []) {
          const hex = String(ac.hex || ac.icao || '').trim().toLowerCase();
          const lat = Number(ac.lat);
          const lon = Number(ac.lon);
          if (!hex || seen.has(hex) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          seen.add(hex);
          const rawAlt = ac.alt_baro ?? ac.alt_geom;
          const onGround = rawAlt === 'ground' || ac.on_ground === true;
          const baroAltM = !onGround && Number.isFinite(Number(rawAlt)) ? Number(rawAlt) * 0.3048 : 0;
          const gsMs = Number.isFinite(Number(ac.gs)) ? Number(ac.gs) * 0.514444 : 0;
          const vrMs = Number.isFinite(Number(ac.baro_rate)) ? Number(ac.baro_rate) * 0.00508 : 0;
          out.push([
            hex,
            String(ac.flight || ac.r || hex).trim(),
            ac.r || ac.t || 'ADS-B',
            Math.floor(Date.now() / 1000),
            Math.floor(Date.now() / 1000),
            lon,
            lat,
            baroAltM,
            onGround,
            gsMs,
            Number.isFinite(Number(ac.track)) ? Number(ac.track) : 0,
            vrMs,
            null,
            baroAltM,
            ac.squawk || '',
            ac.t || '',
            ac.r || '',
          ]);
        }
        return out;
      };

      const chunk = <T,>(arr: T[], size: number): T[][] => {
        const resChunks: T[][] = [];
        for (let i = 0; i < arr.length; i += size) resChunks.push(arr.slice(i, i + size));
        return resChunks;
      };

      const refreshRadar = async () => {
        let states: any[] = [];
        let sourceName = 'OpenSky Live Radar';

        if (isTargeted) {
          const urls: string[] = [];
          const useAirplanes =
            providerReq === 'auto' || providerReq === 'airplanes' || providerReq === 'opensky';
          const useAdsbLol =
            providerReq === 'auto' || providerReq === 'adsblol' || providerReq === 'adsbfi';

          // Build clean registration query values (both hyphenated and compact when different)
          const regTokens = Array.from(
            new Set(
              regQueryList.flatMap((r) => {
                const compact = normRadarCode(r);
                return r.includes('-') ? [r, compact] : [compact];
              })
            )
          ).slice(0, 60);

          const csTokens = Array.from(callsignNormSet).slice(0, 60);

          if (useAirplanes) {
            chunk(regTokens, 20).forEach((c) =>
              urls.push(`https://api.airplanes.live/v2/reg/${encodeURIComponent(c.join(','))}`)
            );
            chunk(csTokens, 20).forEach((c) =>
              urls.push(`https://api.airplanes.live/v2/callsign/${encodeURIComponent(c.join(','))}`)
            );
            chunk(hexQueryList, 20).forEach((c) =>
              urls.push(`https://api.airplanes.live/v2/hex/${encodeURIComponent(c.join(','))}`)
            );
          }

          if (useAdsbLol) {
            chunk(regTokens, 20).forEach((c) =>
              urls.push(`https://api.adsb.lol/v2/reg/${encodeURIComponent(c.join(','))}`)
            );
            chunk(csTokens, 20).forEach((c) =>
              urls.push(`https://api.adsb.lol/v2/callsign/${encodeURIComponent(c.join(','))}`)
            );
            chunk(hexQueryList, 20).forEach((c) =>
              urls.push(`https://api.adsb.lol/v2/hex/${encodeURIComponent(c.join(','))}`)
            );
          }

          const results = await Promise.all(urls.map((u) => fetchWithTimeout(u, 4200)));
          const mergedAc = results.flatMap((r) => (Array.isArray(r?.ac) ? r.ac : []));
          if (mergedAc.length > 0) {
            states = convertV2ListToStates(mergedAc).filter(matchesTargetedState);
            sourceName =
              providerReq === 'adsblol'
                ? 'ADSB.lol Targeted'
                : providerReq === 'airplanes'
                ? 'airplanes.live Targeted'
                : 'Live ADS-B (Targeted)';
          }

          // Optional OpenSky fallback for exact hex/callsign matches when requested or empty
          if (
            states.length === 0 &&
            (providerReq === 'opensky' || (providerReq === 'auto' && Date.now() >= openSkyCooldownUntil))
          ) {
            const osParams = hexQueryList.length > 0 && hexQueryList.length <= 15
              ? `?${hexQueryList.map((h) => `icao24=${encodeURIComponent(h)}`).join('&')}`
              : '?lamin=10.0&lomin=-15.0&lamax=55.0&lomax=55.0';
            const osJson = await fetchWithTimeout(
              `https://opensky-network.org/api/states/all${osParams}`,
              3200
            );
            if (Array.isArray(osJson?.states) && osJson.states.length > 0) {
              states = osJson.states.filter(matchesTargetedState);
              sourceName = 'OpenSky Live (Targeted)';
            } else if (providerReq === 'auto') {
              openSkyCooldownUntil = Date.now() + 3 * 60 * 1000;
            }
          }

          const payload = {
            ok: true,
            data: {
              time: Math.floor(Date.now() / 1000),
              states,
              count: states.length,
              source: sourceName,
              targeted: true,
            },
          };

          if (radarTargetedCache.size > 24) {
            const oldestKey = radarTargetedCache.keys().next().value;
            if (oldestKey) radarTargetedCache.delete(oldestKey);
          }
          radarTargetedCache.set(cacheKey, { time: Date.now(), data: payload });
          return payload;
        }

        if ((providerReq === 'auto' && Date.now() >= openSkyCooldownUntil) || providerReq === 'opensky') {
          const json = await fetchWithTimeout(
            'https://opensky-network.org/api/states/all?lamin=18.0&lomin=4.0&lamax=42.0&lomax=35.0',
            2200
          );
          if (Array.isArray(json?.states) && json.states.length > 0) {
            states = json.states;
            sourceName = 'OpenSky Live';
          } else if (providerReq === 'auto') {
            openSkyCooldownUntil = Date.now() + 3 * 60 * 1000;
          }
        }

        if (states.length === 0) {
          const wantAirplanes =
            providerReq === 'auto' || providerReq === 'airplanes' || providerReq === 'opensky';
          const wantAdsbLol =
            providerReq === 'auto' || providerReq === 'adsblol' || providerReq === 'adsbfi';

          const airplanesHubs = wantAirplanes
            ? [
                'https://api.airplanes.live/v2/point/32.89/13.28/250',
                'https://api.airplanes.live/v2/point/30.12/31.40/250',
                'https://api.airplanes.live/v2/point/36.85/10.22/250',
              ]
            : [];
          const adsbLolHubs = wantAdsbLol
            ? [
                'https://api.adsb.lol/v2/point/32.89/13.28/250',
                'https://api.adsb.lol/v2/point/30.12/31.40/250',
              ]
            : [];

          const [airplanesRes, adsbLolRes] = await Promise.all([
            airplanesHubs.length > 0
              ? Promise.all(airplanesHubs.map((u) => fetchWithTimeout(u, 2800)))
              : Promise.resolve([]),
            adsbLolHubs.length > 0
              ? Promise.all(adsbLolHubs.map((u) => fetchWithTimeout(u, 2800)))
              : Promise.resolve([]),
          ]);

          const mergedAirplanes = airplanesRes.flatMap((r) => (Array.isArray(r?.ac) ? r.ac : []));
          const mergedLol = adsbLolRes.flatMap((r) => (Array.isArray(r?.ac) ? r.ac : []));

          if (mergedAirplanes.length > 0 && mergedLol.length > 0) {
            states = convertV2ListToStates([...mergedAirplanes, ...mergedLol]);
            sourceName = 'ADS-B Live (Multi-Feed)';
          } else if (mergedAirplanes.length > 0) {
            states = convertV2ListToStates(mergedAirplanes);
            sourceName = 'airplanes.live ADS-B';
          } else if (mergedLol.length > 0) {
            states = convertV2ListToStates(mergedLol);
            sourceName = 'ADSB.lol Live';
          }
        }

        const payload = {
          ok: true,
          data: {
            time: Math.floor(Date.now() / 1000),
            states,
            count: states.length,
            source: sourceName,
          },
        };

        if (states.length > 0) {
          radarCache = { time: Date.now(), key: cacheKey, data: payload };
        }
        return payload;
      };

      if (isTargeted) {
        const hit = radarTargetedCache.get(cacheKey);
        if (hit && now - hit.time < 30000) {
          if (!radarTargetedInflight.get(cacheKey)) {
            const p = refreshRadar().finally(() => {
              radarTargetedInflight.delete(cacheKey);
            });
            radarTargetedInflight.set(cacheKey, p);
          }
          res.json(hit.data);
          return;
        }
        let inflight = radarTargetedInflight.get(cacheKey);
        if (!inflight) {
          inflight = refreshRadar().finally(() => {
            radarTargetedInflight.delete(cacheKey);
          });
          radarTargetedInflight.set(cacheKey, inflight);
        }
        const payload = await inflight;
        res.json(payload);
        return;
      }

      // Stale-While-Revalidate (12s-60s)
      const age = now - radarCache.time;
      if (radarCache.data && radarCache.key === cacheKey && age < 60000) {
        if (!radarInflight) {
          radarInflight = refreshRadar().finally(() => {
            radarInflight = null;
          });
        }
        res.json(radarCache.data);
        return;
      }

      if (!radarInflight) {
        radarInflight = refreshRadar().finally(() => {
          radarInflight = null;
        });
      }
      const payload = await radarInflight;
      res.json(payload);
    } catch (err: any) {
      res.json({
        ok: true,
        data: {
          time: Math.floor(Date.now() / 1000),
          states: [],
          count: 0,
          source: 'Live ADS-B Unavailable',
        },
      });
    }
  });

  // Live Upper-Air Winds, Spatial Prognostic Grids, Vertical Cross-Section & SWX Proxy
  const fpWeatherCache = new Map<string, { expiresAt: number; payload: any }>();
  app.get('/api/flight-plan-weather', async (req, res) => {
    try {
      const depLat = Number(req.query.depLat);
      const depLon = Number(req.query.depLon);
      const arrLat = Number(req.query.arrLat);
      const arrLon = Number(req.query.arrLon);

      if (
        !Number.isFinite(depLat) ||
        !Number.isFinite(depLon) ||
        !Number.isFinite(arrLat) ||
        !Number.isFinite(arrLon)
      ) {
        res.status(400).json({ ok: false, error: 'Missing valid route coordinates' });
        return;
      }

      const midLat = (depLat + arrLat) / 2;
      const midLon = (depLon + arrLon) / 2;
      const cacheKey = `v2_${depLat.toFixed(1)},${depLon.toFixed(1)}_${arrLat.toFixed(1)},${arrLon.toFixed(1)}`;
      const forceRefresh = req.query.refresh === '1';
      const cached = fpWeatherCache.get(cacheKey);
      if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }

      const fetchWithTimeout = async (url: string, ms = 7500) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          return await fetch(url, {
            headers: { 'User-Agent': 'AeroOps-FlightOps/1.0', Accept: 'application/json' },
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
      };

      // Build bounding box around route for Wind/Temp prognostic map (minimum span ~12 deg)
      const rawMinLat = Math.min(depLat, arrLat);
      const rawMaxLat = Math.max(depLat, arrLat);
      const rawMinLon = Math.min(depLon, arrLon);
      const rawMaxLon = Math.max(depLon, arrLon);
      const padLat = Math.max(4.5, (rawMaxLat - rawMinLat) * 0.45);
      const padLon = Math.max(5.5, (rawMaxLon - rawMinLon) * 0.75);
      const minLat = Math.max(-80, Math.floor((rawMinLat - padLat) * 2) / 2);
      const maxLat = Math.min(80, Math.ceil((rawMaxLat + padLat) * 2) / 2);
      const minLon = Math.max(-175, Math.floor((rawMinLon - padLon) * 2) / 2);
      const maxLon = Math.min(175, Math.ceil((rawMaxLon + padLon) * 2) / 2);

      // 5 rows (North->South) x 5 cols (West->East) = 25 grid cells + 3 route anchor points = 28 coordinates in one batch
      const gridRows = 5;
      const gridCols = 5;
      const batchCoords: Array<{ lat: number; lon: number; kind: string; r?: number; c?: number; role?: string }> = [
        { lat: depLat, lon: depLon, kind: 'route', role: 'DEP' },
        { lat: midLat, lon: midLon, kind: 'route', role: 'MID' },
        { lat: arrLat, lon: arrLon, kind: 'route', role: 'DEST' },
      ];
      for (let r = 0; r < gridRows; r += 1) {
        const lat = maxLat - (r / (gridRows - 1)) * (maxLat - minLat);
        for (let c = 0; c < gridCols; c += 1) {
          const lon = minLon + (c / (gridCols - 1)) * (maxLon - minLon);
          batchCoords.push({ lat, lon, kind: 'grid', r, c });
        }
      }

      const hourlyVars = [
        'temperature_850hPa',
        'temperature_700hPa',
        'temperature_500hPa',
        'temperature_400hPa',
        'temperature_300hPa',
        'temperature_250hPa',
        'temperature_200hPa',
        'temperature_150hPa',
        'wind_speed_850hPa',
        'wind_speed_700hPa',
        'wind_speed_500hPa',
        'wind_speed_400hPa',
        'wind_speed_300hPa',
        'wind_speed_250hPa',
        'wind_speed_200hPa',
        'wind_speed_150hPa',
        'wind_direction_850hPa',
        'wind_direction_700hPa',
        'wind_direction_500hPa',
        'wind_direction_400hPa',
        'wind_direction_300hPa',
        'wind_direction_250hPa',
        'wind_direction_200hPa',
        'wind_direction_150hPa',
        'cloud_cover_low',
        'cloud_cover_mid',
        'cloud_cover_high',
        'freezing_level_height',
      ].join(',');

      const lats = batchCoords.map((p) => p.lat.toFixed(3)).join(',');
      const lons = batchCoords.map((p) => p.lon.toFixed(3)).join(',');
      const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=${hourlyVars}&wind_speed_unit=kn&forecast_days=1&timezone=UTC`;

      const [omRes, sigmetRes] = await Promise.allSettled([
        fetchWithTimeout(openMeteoUrl, 8500),
        fetchWithTimeout('https://aviationweather.gov/api/data/isigmet?format=json', 5000),
      ]);

      const nowHourIdx = new Date().getUTCHours();
      const lerpAngle = (a: number, b: number, t: number) => {
        const diff = ((((b - a) % 360) + 540) % 360) - 180;
        return Math.round((a + diff * t + 360) % 360);
      };

      const extractPointLevels = (pointJson: any, fallbackLat = midLat) => {
        const h = pointJson?.hourly || {};
        const idx = Math.min(nowHourIdx, Math.max(0, (h.time?.length || 1) - 1));
        const pick = (key: string, fallback = 0) => {
          const val = h[key]?.[idx];
          return val != null && Number.isFinite(Number(val)) ? Number(val) : fallback;
        };
        const lvl = (p: string, defTemp: number, defSpd: number) => ({
          dir: Math.round(pick(`wind_direction_${p}`, 265)),
          spd: Math.round(pick(`wind_speed_${p}`, defSpd)),
          temp: Math.round(pick(`temperature_${p}`, defTemp)),
        });
        const l850 = lvl('850hPa', 6, 14); // FL050
        const l700 = lvl('700hPa', -4, 22); // FL100
        const l500 = lvl('500hPa', -20, 36); // FL180
        const l400 = lvl('400hPa', -32, 48); // FL240
        const l300 = lvl('300hPa', -44, 68); // FL300
        const l250 = lvl('250hPa', -50, 78); // FL340
        const l200 = lvl('200hPa', -54, 82); // FL390
        const l150 = lvl('150hPa', -57, 74); // FL450

        const interp = (a: any, b: any, t: number) => ({
          dir: lerpAngle(a.dir, b.dir, t),
          spd: Math.round(a.spd + (b.spd - a.spd) * t),
          temp: Math.round(a.temp + (b.temp - a.temp) * t),
        });

        const levels: Record<string, { dir: number; spd: number; temp: number }> = {
          FL050: l850,
          FL080: interp(l850, l700, 0.6),
          FL100: l700,
          FL140: interp(l700, l500, 0.5),
          FL180: l500,
          FL210: interp(l500, l400, 0.5),
          FL240: l400,
          FL260: interp(l400, l300, 0.35),
          FL270: interp(l400, l300, 0.5),
          FL280: interp(l400, l300, 0.67),
          FL300: l300,
          FL320: interp(l300, l250, 0.5),
          FL340: l250,
          FL360: interp(l250, l200, 0.4),
          FL390: l200,
          FL410: interp(l200, l150, 0.35),
          FL450: l150,
          FL480: interp(l150, { ...l150, spd: Math.round(l150.spd * 0.88), temp: l150.temp - 2 }, 0.5),
          FL530: { dir: l150.dir, spd: Math.max(15, Math.round(l150.spd * 0.78)), temp: l150.temp - 3 },
        };

        // Estimate tropopause FL (warmer/equatorial latitudes = higher tropopause ~FL370-420; higher latitudes ~FL310-350)
        const latAbs = Math.abs(fallbackLat);
        const rawTropFl = Math.round(415 - Math.max(0, latAbs - 20) * 2.2);
        const tropFl = Math.min(430, Math.max(300, rawTropFl));
        const tropTemp = Math.min(-48, Math.round(l250.temp - 3));

        return {
          levels,
          tropFl,
          tropTemp,
          clouds: {
            low: Math.round(pick('cloud_cover_low', 0)),
            mid: Math.round(pick('cloud_cover_mid', 0)),
            high: Math.round(pick('cloud_cover_high', 0)),
          },
          freezingLevelFt: Math.round(pick('freezing_level_height', 3500) * 3.28084),
        };
      };

      const makeSyntheticPoint = (lat: number, lon: number) => {
        const latFactor = (lat - 25) * 0.35;
        const base = (fl: number, stdTemp: number, baseSpd: number) => ({
          dir: Math.round((262 + (lat - 28) * 1.4 + (lon - 14) * 0.5 + 360) % 360),
          spd: Math.max(8, Math.round(baseSpd + latFactor * 1.6)),
          temp: Math.round(stdTemp - latFactor * 0.55),
        });
        const l50 = base(50, 5, 14);
        const l100 = base(100, -4, 22);
        const l180 = base(180, -20, 36);
        const l240 = base(240, -32, 48);
        const l300 = base(300, -44, 68);
        const l340 = base(340, -50, 82);
        const l390 = base(390, -55, 86);
        const l450 = base(450, -56, 72);
        return {
          levels: {
            FL050: l50,
            FL080: base(80, 0, 18),
            FL100: l100,
            FL140: base(140, -12, 28),
            FL180: l180,
            FL210: base(210, -26, 42),
            FL240: l240,
            FL260: base(260, -36, 54),
            FL270: base(270, -38, 58),
            FL280: base(280, -40, 62),
            FL300: l300,
            FL320: base(320, -47, 75),
            FL340: l340,
            FL360: base(360, -52, 85),
            FL390: l390,
            FL410: base(410, -55, 82),
            FL450: l450,
            FL480: base(480, -57, 68),
            FL530: base(530, -59, 60),
          },
          tropFl: Math.min(420, Math.max(310, Math.round(390 - Math.max(0, Math.abs(lat) - 22) * 2.1))),
          tropTemp: -54,
          clouds: { low: 15, mid: 20, high: 25 },
          freezingLevelFt: 9800,
        };
      };

      let points: any[] = [];
      let gridCells: any[] = [];
      let source = 'Open-Meteo Upper-Air WAFC Grid';

      if (omRes.status === 'fulfilled' && omRes.value.ok) {
        try {
          const omJson = await omRes.value.json();
          const arr = Array.isArray(omJson) ? omJson : [omJson];
          arr.forEach((item, idx) => {
            const meta = batchCoords[idx];
            if (!meta) return;
            const parsed = extractPointLevels(item, meta.lat);
            if (meta.kind === 'route') {
              points.push({
                role: meta.role,
                lat: meta.lat,
                lon: meta.lon,
                ...parsed,
              });
            } else {
              gridCells.push({
                r: meta.r,
                c: meta.c,
                lat: Number(meta.lat.toFixed(3)),
                lon: Number(meta.lon.toFixed(3)),
                ...parsed,
              });
            }
          });
        } catch {}
      }

      if (points.length === 0) {
        source = 'ICAO ISA Standard Fallback';
        points = [
          { role: 'DEP', lat: depLat, lon: depLon, ...makeSyntheticPoint(depLat, depLon) },
          { role: 'MID', lat: midLat, lon: midLon, ...makeSyntheticPoint(midLat, midLon) },
          { role: 'DEST', lat: arrLat, lon: arrLon, ...makeSyntheticPoint(arrLat, arrLon) },
        ];
      }

      if (gridCells.length === 0) {
        for (const meta of batchCoords.filter((b) => b.kind === 'grid')) {
          gridCells.push({
            r: meta.r,
            c: meta.c,
            lat: Number(meta.lat.toFixed(3)),
            lon: Number(meta.lon.toFixed(3)),
            ...makeSyntheticPoint(meta.lat, meta.lon),
          });
        }
      }

      // Filter nearby ICAO SIGMET hazards
      const calcDistNm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 3440.065;
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };

      let sigmets: any[] = [];
      if (sigmetRes.status === 'fulfilled' && sigmetRes.value.ok) {
        try {
          const allSig = await sigmetRes.value.json();
          if (Array.isArray(allSig)) {
            sigmets = allSig
              .filter((s: any) => {
                const coords = Array.isArray(s.coords) ? s.coords : [];
                const cLat = Number(coords[0]?.lat ?? s.lat);
                const cLon = Number(coords[0]?.lon ?? s.lon);
                if (!Number.isFinite(cLat) || !Number.isFinite(cLon)) return false;
                return (
                  calcDistNm(depLat, depLon, cLat, cLon) <= 650 ||
                  calcDistNm(midLat, midLon, cLat, cLon) <= 650 ||
                  calcDistNm(arrLat, arrLon, cLat, cLon) <= 650
                );
              })
              .slice(0, 10)
              .map((s: any, idx: number) => ({
                id: s.seriesId || `sig_${idx}`,
                fir: s.firName || s.firId || 'FIR',
                hazard: s.hazard || 'SIGWX',
                qualifier: s.qualifier || '',
                baseFt: s.base ? Number(s.base) : null,
                topFt: s.top ? Number(s.top) : null,
                raw: s.rawSigmet || '',
              }));
          }
        } catch {}
      }

      // Derive jetstream maxima & cloud/icing/CAT zones from gridCells for SWX chart
      let maxJetCell = gridCells[0];
      gridCells.forEach((cell) => {
        const s340 = cell?.levels?.FL340?.spd || 0;
        const bestS340 = maxJetCell?.levels?.FL340?.spd || 0;
        if (s340 > bestS340) maxJetCell = cell;
      });

      const payload = {
        ok: true,
        source,
        points,
        grid: {
          minLat,
          maxLat,
          minLon,
          maxLon,
          rows: gridRows,
          cols: gridCols,
          cells: gridCells,
        },
        swxData: {
          jetCoreFl: 350,
          jetCoreSpdKt: Math.max(70, maxJetCell?.levels?.FL340?.spd || 82),
          jetCoreDir: maxJetCell?.levels?.FL340?.dir || 260,
          jetCoreLat: maxJetCell?.lat ?? midLat,
          jetCoreLon: maxJetCell?.lon ?? midLon,
          hasHighClouds: gridCells.some((c) => (c.clouds?.high || 0) >= 55),
          hasMidIcing: gridCells.some((c) => (c.clouds?.mid || 0) >= 45),
        },
        sigmets,
        fetchedAt: new Date().toISOString(),
      };

      fpWeatherCache.set(cacheKey, {
        expiresAt: Date.now() + 5 * 60 * 1000,
        payload,
      });

      res.json(payload);
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Flight plan weather error' });
    }
  });

  // Live Jeppesen Aeronautical Navigation Data (Global VOR/VORTAC/DME/NDB + ICAO FIR Boundaries)
  let jeppesenNavCache: {
    expiresAt: number;
    navaids: any[];
    firs: any[];
    updatedAt: string;
  } | null = null;
  let jeppesenLoadPromise: Promise<any> | null = null;

  const parseCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  const loadJeppesenNavDatabase = async (force = false) => {
    if (!force && jeppesenNavCache && jeppesenNavCache.expiresAt > Date.now()) {
      return jeppesenNavCache;
    }
    if (jeppesenLoadPromise && !force) {
      return jeppesenLoadPromise;
    }

    jeppesenLoadPromise = (async () => {
      const fetchText = async (url: string, ms = 12000) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          const r = await fetch(url, {
            headers: { 'User-Agent': 'AeroOps-JeppesenChart/2.0' },
            signal: controller.signal,
          });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return await r.text();
        } finally {
          clearTimeout(timer);
        }
      };

      const [navRes, vatSpyRes, bdryRes] = await Promise.allSettled([
        fetchText('https://davidmegginson.github.io/ourairports-data/navaids.csv', 15000),
        fetchText('https://raw.githubusercontent.com/vatsimnetwork/vatspy-data-project/master/VATSpy.dat', 10000),
        fetchText('https://raw.githubusercontent.com/vatsimnetwork/vatspy-data-project/master/Boundaries.geojson', 15000),
      ]);

      const navaids: any[] = [];
      if (navRes.status === 'fulfilled' && navRes.value) {
        const lines = navRes.value.split(/\r?\n/);
        for (let i = 1; i < lines.length; i += 1) {
          const line = lines[i];
          if (!line) continue;
          const cols = parseCsvLine(line);
          if (cols.length < 8) continue;
          const ident = String(cols[2] || '').trim().toUpperCase();
          const name = String(cols[3] || '').trim();
          const rawType = String(cols[4] || '').trim().toUpperCase();
          const freqKhz = Number(cols[5]) || 0;
          const lat = Number(cols[6]);
          const lon = Number(cols[7]);
          if (!ident || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const elevFt = cols[8] ? Number(cols[8]) : null;
          const country = String(cols[9] || '').trim().toUpperCase();
          const magVar = cols[16] ? Number(cols[16]) : null;
          const usageType = String(cols[17] || 'BOTH').trim().toUpperCase() || 'BOTH';
          const power = String(cols[18] || 'MEDIUM').trim().toUpperCase() || 'MEDIUM';
          const associatedAirport = String(cols[19] || '').trim().toUpperCase();

          let type = rawType.replace(/-/g, '/');
          if (!type) type = 'FIX';
          const freq =
            freqKhz >= 108000
              ? (freqKhz / 1000).toFixed(2)
              : freqKhz > 0
              ? `${Math.round(freqKhz)} kHz`
              : '';

          navaids.push({
            ident,
            name,
            type,
            freq,
            freqKhz,
            lat: Number(lat.toFixed(5)),
            lon: Number(lon.toFixed(5)),
            elevFt: Number.isFinite(elevFt) ? elevFt : null,
            country,
            magVar: Number.isFinite(magVar) ? magVar : null,
            hiLo: usageType === 'HIGH' ? 'HI' : usageType === 'LOW' ? 'LO' : 'BOTH',
            power,
            associatedAirport,
          });
        }
      }

      const firNamesMap: Record<string, string> = {};
      if (vatSpyRes.status === 'fulfilled' && vatSpyRes.value) {
        const txt = vatSpyRes.value;
        const startIdx = txt.indexOf('[FIRs]');
        if (startIdx >= 0) {
          const rest = txt.slice(startIdx);
          const nextSec = rest.indexOf('\n[', 6);
          const secBlock = nextSec > 0 ? rest.slice(0, nextSec) : rest;
          secBlock.split(/\r?\n/).forEach((ln) => {
            if (!ln || ln.startsWith('[') || ln.startsWith(';')) return;
            const parts = ln.split('|');
            const code = String(parts[0] || '').trim().toUpperCase();
            const fName = String(parts[1] || '').trim();
            const bdry = String(parts[3] || code).trim().toUpperCase();
            if (code && fName) {
              if (!firNamesMap[code]) firNamesMap[code] = fName;
              if (bdry && !firNamesMap[bdry]) firNamesMap[bdry] = fName;
            }
          });
        }
      }

      const firs: any[] = [];
      if (bdryRes.status === 'fulfilled' && bdryRes.value) {
        try {
          const gj = JSON.parse(bdryRes.value);
          const features = Array.isArray(gj?.features) ? gj.features : [];
          features.forEach((feat: any) => {
            const props = feat?.properties || {};
            const code = String(props.id || '').trim().toUpperCase();
            const geom = feat?.geometry;
            if (!code || !geom) return;

            const rawPolys =
              geom.type === 'Polygon'
                ? [geom.coordinates]
                : geom.type === 'MultiPolygon'
                ? geom.coordinates
                : [];

            let minLat = 90;
            let maxLat = -90;
            let minLon = 180;
            let maxLon = -180;

            const rings: Array<Array<[number, number]>> = [];
            rawPolys.forEach((poly: any) => {
              const outer = Array.isArray(poly?.[0]) ? poly[0] : [];
              if (outer.length < 3) return;
              // Decimate very dense polygons to keep payload snappy while preserving coastal accuracy
              const step = outer.length > 160 ? Math.ceil(outer.length / 120) : 1;
              const ring: Array<[number, number]> = [];
              for (let k = 0; k < outer.length; k += step) {
                const pt = outer[k];
                const lon = Number(pt?.[0]);
                const lat = Number(pt?.[1]);
                if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
                if (lat < minLat) minLat = lat;
                if (lat > maxLat) maxLat = lat;
                if (lon < minLon) minLon = lon;
                if (lon > maxLon) maxLon = lon;
                ring.push([Number(lat.toFixed(4)), Number(lon.toFixed(4))]);
              }
              if (ring.length >= 3) rings.push(ring);
            });

            if (rings.length === 0) return;

            const labelLat = Number(props.label_lat);
            const labelLon = Number(props.label_lon);

            firs.push({
              code,
              name: firNamesMap[code] ? `${firNamesMap[code]} FIR` : `${code} FIR`,
              oceanic: props.oceanic === '1',
              region: props.region || '',
              center: [
                Number.isFinite(labelLat) ? Number(labelLat.toFixed(3)) : Number(((minLat + maxLat) / 2).toFixed(3)),
                Number.isFinite(labelLon) ? Number(labelLon.toFixed(3)) : Number(((minLon + maxLon) / 2).toFixed(3)),
              ],
              bbox: { minLat, maxLat, minLon, maxLon },
              polygons: rings,
            });
          });
        } catch {}
      }

      const result = {
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        navaids,
        firs,
        updatedAt: new Date().toISOString(),
      };
      if (navaids.length > 0 || firs.length > 0) {
        jeppesenNavCache = result;
      }
      return result;
    })().finally(() => {
      jeppesenLoadPromise = null;
    });

    return jeppesenLoadPromise;
  };

  // Same-Origin Keyless Map Tile Proxy (Multi-provider fallback + LRU cache so maps never fail on CORS/403)
  const mapTileCache = new Map<string, { buf: Buffer; contentType: string; ts: number }>();
  const TRANSPARENT_PNG_1X1 = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
  );

  app.get('/api/map-tiles/:style/:z/:x/:y', async (req, res) => {
    const style = String(req.params.style || 'aviation').toLowerCase();
    const z = Number.parseInt(String(req.params.z || ''), 10);
    const x = Number.parseInt(String(req.params.x || ''), 10);
    const y = Number.parseInt(String(req.params.y || '').replace(/\.(png|jpe?g|webp)$/i, ''), 10);

    if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y) || z < 0 || z > 19 || x < 0 || y < 0) {
      res.status(400).end();
      return;
    }

    const cacheKey = `${style}:${z}:${x}:${y}`;
    const cached = mapTileCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 24 * 60 * 60 * 1000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.buf);
      return;
    }

    const sub = ['a', 'b', 'c'][(Math.abs(x) + Math.abs(y)) % 3];
    const providersByStyle: Record<string, string[]> = {
      aviation: [
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`,
        `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
      ],
      jeppesen_hi: [
        `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
        `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
      ],
      jeppesen_lo: [
        `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
        `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
      ],
      dark: [
        `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
      ],
      street: [
        `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`,
      ],
      satellite: [
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
      ],
      topo: [
        `https://${sub}.tile.opentopomap.org/${z}/${x}/${y}.png`,
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
        `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
      ],
    };

    const candidates = providersByStyle[style] || providersByStyle.aviation;
    for (const upstreamUrl of candidates) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        try {
          const r = await fetch(upstreamUrl, {
            signal: controller.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
            },
          });
          if (!r.ok) continue;
          const contentType = String(r.headers.get('content-type') || 'image/png');
          if (!contentType.startsWith('image/')) continue;
          const ab = await r.arrayBuffer();
          const buf = Buffer.from(ab);
          if (buf.length < 60) continue;

          if (mapTileCache.size >= 1500) {
            const firstKey = mapTileCache.keys().next().value;
            if (firstKey) mapTileCache.delete(firstKey);
          }
          mapTileCache.set(cacheKey, { buf, contentType, ts: Date.now() });
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.send(buf);
          return;
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // Try next tile provider
      }
    }

    res.status(502).end();
  });

  // Optional OpenAIP Aeronautical Chart Overlay Tile Proxy (requires OPENAIP_API_KEY; transparent 1x1 when unconfigured)
  app.get('/api/openaip-tiles/:z/:x/:y', async (req, res) => {
    const openAipKey = (process.env.OPENAIP_API_KEY || '').trim();
    const openAipConfigured = Boolean(openAipKey && openAipKey !== 'MY_OPENAIP_API_KEY');
    if (!openAipConfigured) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(TRANSPARENT_PNG_1X1);
      return;
    }

    const z = Number.parseInt(String(req.params.z || ''), 10);
    const x = Number.parseInt(String(req.params.x || ''), 10);
    const y = Number.parseInt(String(req.params.y || '').replace(/\.(png|jpe?g|webp)$/i, ''), 10);
    if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y) || z < 0 || z > 18 || x < 0 || y < 0) {
      res.status(400).end();
      return;
    }

    const cacheKey = `openaip:${z}:${x}:${y}`;
    const cached = mapTileCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 12 * 60 * 60 * 1000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=43200');
      res.send(cached.buf);
      return;
    }

    try {
      const sub = ['a', 'b', 'c'][(Math.abs(x) + Math.abs(y)) % 3];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const r = await fetch(`https://${sub}.api.tiles.openaip.net/api/data/openaip/${z}/${x}/${y}.png`, {
          signal: controller.signal,
          headers: {
            'x-openaip-api-key': openAipKey,
            'User-Agent': 'AeroOps-FlightOps/1.0',
            Accept: 'image/png,image/*,*/*;q=0.8',
          },
        });
        if (r.ok && String(r.headers.get('content-type') || '').startsWith('image/')) {
          const buf = Buffer.from(await r.arrayBuffer());
          const contentType = String(r.headers.get('content-type') || 'image/png');
          if (mapTileCache.size >= 1500) {
            const firstKey = mapTileCache.keys().next().value;
            if (firstKey) mapTileCache.delete(firstKey);
          }
          mapTileCache.set(cacheKey, { buf, contentType, ts: Date.now() });
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=43200');
          res.send(buf);
          return;
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {}

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(TRANSPARENT_PNG_1X1);
  });

  app.get('/api/jeppesen-navdata', async (req, res) => {
    try {
      const force = req.query.refresh === '1';
      const db = await loadJeppesenNavDatabase(force);
      const openAipKey = (process.env.OPENAIP_API_KEY || '').trim();
      const openAipConfigured = Boolean(openAipKey && openAipKey !== 'MY_OPENAIP_API_KEY');

      const minLat = Number.isFinite(Number(req.query.minLat)) ? Number(req.query.minLat) : 14;
      const maxLat = Number.isFinite(Number(req.query.maxLat)) ? Number(req.query.maxLat) : 52;
      const minLon = Number.isFinite(Number(req.query.minLon)) ? Number(req.query.minLon) : -12;
      const maxLon = Number.isFinite(Number(req.query.maxLon)) ? Number(req.query.maxLon) : 55;
      const level = String(req.query.level || 'ALL').toUpperCase();
      const q = String(req.query.q || '').trim().toUpperCase();
      const limit = Math.min(600, Math.max(20, Number(req.query.limit) || 260));

      let filteredNavaids: any[] = [];
      if (q) {
        filteredNavaids = db.navaids
          .filter(
            (n: any) =>
              n.ident.includes(q) ||
              n.name.toUpperCase().includes(q) ||
              n.associatedAirport.includes(q)
          )
          .slice(0, 60);
      } else {
        const inBox = db.navaids.filter((n: any) => {
          if (n.lat < minLat || n.lat > maxLat || n.lon < minLon || n.lon > maxLon) return false;
          if (level === 'HI' && n.hiLo === 'LO' && !n.type.includes('VOR')) return false;
          if (level === 'LO' && n.hiLo === 'HI') return false;
          return true;
        });

        // Prioritize VOR/VOR-DME/VORTAC & HIGH-power stations first when dense
        inBox.sort((a: any, b: any) => {
          const rank = (x: any) => {
            let s = 0;
            if (x.type.includes('VOR')) s += 40;
            else if (x.type === 'NDB') s += 15;
            if (x.power === 'HIGH') s += 20;
            else if (x.power === 'MEDIUM') s += 10;
            if (x.hiLo === 'BOTH' || x.hiLo === 'HI') s += 8;
            return s;
          };
          return rank(b) - rank(a);
        });
        filteredNavaids = inBox.slice(0, limit);
      }

      // Optional OpenAIP API (openaip.net) Navaid Enrichment when OPENAIP_API_KEY is configured
      if (openAipConfigured) {
        try {
          const centerLat = ((minLat + maxLat) / 2).toFixed(4);
          const centerLon = ((minLon + maxLon) / 2).toFixed(4);
          const openAipUrl = q
            ? `https://api.core.openaip.net/api/navaids?search=${encodeURIComponent(q)}&limit=40`
            : `https://api.core.openaip.net/api/navaids?pos=${centerLat},${centerLon}&dist=400000&limit=100`;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          try {
            const oResp = await fetch(openAipUrl, {
              signal: controller.signal,
              headers: {
                'x-openaip-api-key': openAipKey,
                'User-Agent': 'AeroOps-FlightOps/1.0',
                Accept: 'application/json',
              },
            });
            if (oResp.ok) {
              const oJson: any = await oResp.json();
              const items = Array.isArray(oJson?.items) ? oJson.items : [];
              const seen = new Set(filteredNavaids.map((n: any) => `${n.ident}:${Number(n.lat).toFixed(1)}`));
              items.forEach((item: any) => {
                const coords = item?.geometry?.coordinates;
                const lon = Array.isArray(coords) ? Number(coords[0]) : NaN;
                const lat = Array.isArray(coords) ? Number(coords[1]) : NaN;
                const ident = String(item?.identifier || item?.name || '').trim().toUpperCase();
                if (!ident || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
                const k = `${ident}:${lat.toFixed(1)}`;
                if (seen.has(k)) return;
                seen.add(k);
                const freqVal = item?.frequency?.value;
                const freqUnit = item?.frequency?.unit === 2 ? 'MHz' : 'kHz';
                filteredNavaids.push({
                  ident,
                  name: String(item?.name || ident),
                  type: String(item?.type === 0 ? 'VOR' : item?.type === 1 ? 'VOR/DME' : item?.type === 2 ? 'VORTAC' : item?.type === 3 ? 'NDB' : 'NAVAID'),
                  freq: freqVal ? (freqUnit === 'MHz' ? String(freqVal) : `${freqVal} kHz`) : '',
                  freqKhz: freqVal ? Number(freqVal) * (freqUnit === 'MHz' ? 1000 : 1) : 0,
                  lat: Number(lat.toFixed(5)),
                  lon: Number(lon.toFixed(5)),
                  elevFt: item?.elevation?.value != null ? Math.round(Number(item.elevation.value) * 3.28084) : null,
                  country: String(item?.country || ''),
                  magVar: null,
                  hiLo: 'BOTH',
                  power: 'HIGH',
                  associatedAirport: '',
                  source: 'OpenAIP',
                });
              });
            }
          } finally {
            clearTimeout(timer);
          }
        } catch {}
      }

      const filteredFirs = db.firs.filter((f: any) => {
        if (q) {
          return f.code.includes(q) || f.name.toUpperCase().includes(q);
        }
        return (
          f.bbox.maxLat >= minLat - 4 &&
          f.bbox.minLat <= maxLat + 4 &&
          f.bbox.maxLon >= minLon - 4 &&
          f.bbox.minLon <= maxLon + 4
        );
      });

      res.json({
        ok: true,
        navaids: filteredNavaids,
        firs: filteredFirs,
        totalGlobalNavaids: db.navaids.length,
        totalGlobalFirs: db.firs.length,
        updatedAt: db.updatedAt,
        openAipConfigured,
        source: openAipConfigured
          ? 'OpenAIP + OurAirports Global Navaids + ICAO FIR Boundaries (Live)'
          : 'OurAirports Global Navaids + ICAO FIR Boundaries (Keyless Live)',
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Jeppesen navdata error' });
    }
  });

  // ═══ Real-World Published AIRAC Auto-Route Lookup (Flight Plan Database) ═══
  const autoRouteCache = new Map<string, { expiresAt: number; payload: any }>();
  const autoRouteInflight = new Map<string, Promise<any>>();

  const serverHaversineNm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 3440.065;
    const toR = Math.PI / 180;
    const dLat = (lat2 - lat1) * toR;
    const dLon = (lon2 - lon1) * toR;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const serverBearingDeg = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const toR = Math.PI / 180;
    const p1 = lat1 * toR;
    const p2 = lat2 * toR;
    const dl = (lon2 - lon1) * toR;
    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  };

  const angleDiffDeg = (a: number, b: number) => {
    const d = Math.abs(((a - b) + 540) % 360 - 180);
    return d;
  };

  const fetchJsonWithTimeout = async (url: string, timeoutMs = 5500) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'AeroOps-FlightOps/1.0',
          Accept: 'application/json',
        },
      });
      if (!r.ok) return null;
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  };

  app.get('/api/auto-route', async (req, res) => {
    const from = String(req.query.from || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const to = String(req.query.to || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (from.length < 3 || to.length < 3 || from === to) {
      res.status(400).json({ ok: false, error: 'Valid distinct from/to ICAO codes required' });
      return;
    }

    const qDepLat = Number(req.query.depLat);
    const qDepLon = Number(req.query.depLon);
    const qArrLat = Number(req.query.arrLat);
    const qArrLon = Number(req.query.arrLon);
    const hasQueryCoords =
      Number.isFinite(qDepLat) &&
      Number.isFinite(qDepLon) &&
      Number.isFinite(qArrLat) &&
      Number.isFinite(qArrLon) &&
      !(qDepLat === 0 && qDepLon === 0) &&
      !(qArrLat === 0 && qArrLon === 0);
    const queryDirectNm = hasQueryCoords ? serverHaversineNm(qDepLat, qDepLon, qArrLat, qArrLon) : null;

    const cacheKey = `${from}-${to}`;
    const force = req.query.refresh === '1';
    const cached = autoRouteCache.get(cacheKey);
    if (!force && cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      let task = autoRouteInflight.get(cacheKey);
      if (!task) {
        task = (async () => {
          const searchUrl = `https://api.flightplandatabase.com/search/plans?fromICAO=${encodeURIComponent(
            from
          )}&toICAO=${encodeURIComponent(to)}&limit=15&sort=popularity`;
          const summaries: any = await fetchJsonWithTimeout(searchUrl, 6000);
          if (!Array.isArray(summaries) || summaries.length === 0) {
            return { ok: true, from, to, routes: [], source: 'empty' };
          }

          // Deduplicate summaries by approximate distance + waypoint count, filter obvious corrupt plans
          const candidates = summaries
            .filter((s: any) => {
              if (!s?.id || s.fromICAO !== from || s.toICAO !== to) return false;
              const dist = Number(s.distance);
              const wpCount = Number(s.waypoints);
              if (!Number.isFinite(dist) || dist < 15 || !Number.isFinite(wpCount) || wpCount < 2) return false;
              if (queryDirectNm && queryDirectNm > 20) {
                const maxAllowed = Math.min(queryDirectNm * 1.28 + 40, queryDirectNm + 160);
                if (dist < queryDirectNm * 0.94 || dist > maxAllowed) return false;
              }
              return true;
            })
            .sort((a: any, b: any) => {
              const aGen = Array.isArray(a.tags) && a.tags.includes('generated') ? 1 : 0;
              const bGen = Array.isArray(b.tags) && b.tags.includes('generated') ? 1 : 0;
              // Prefer shortest realistic generated/validated plans first
              const aDist = Number(a.distance) || 99999;
              const bDist = Number(b.distance) || 99999;
              if (Math.abs(aDist - bDist) > 12) return aDist - bDist;
              if (aGen !== bGen) return bGen - aGen;
              return (Number(b.downloads) || 0) - (Number(a.downloads) || 0);
            });

          // Pick up to 3 distinct plans (different rounded distance or waypoint count)
          const pickedSummaries: any[] = [];
          const seenSig = new Set<string>();
          for (const s of candidates) {
            const sig = `${Math.round(Number(s.distance) / 2)}_${s.waypoints}`;
            if (seenSig.has(sig)) continue;
            seenSig.add(sig);
            pickedSummaries.push(s);
            if (pickedSummaries.length >= 2) break;
          }

          const detailed = await Promise.all(
            pickedSummaries.map((s) =>
              fetchJsonWithTimeout(`https://api.flightplandatabase.com/plan/${s.id}`, 6000).catch(() => null)
            )
          );

          const validRoutes: any[] = [];
          const seenRouteKeys = new Set<string>();

          detailed.forEach((plan: any, idx: number) => {
            const nodes = Array.isArray(plan?.route?.nodes) ? plan.route.nodes : [];
            if (nodes.length < 2) return;

            const first = nodes[0];
            const last = nodes[nodes.length - 1];
            const depLat = Number(first?.lat);
            const depLon = Number(first?.lon);
            const arrLat = Number(last?.lat);
            const arrLon = Number(last?.lon);
            if (![depLat, depLon, arrLat, arrLon].every(Number.isFinite)) return;

            const directNm = Math.max(20, serverHaversineNm(depLat, depLon, arrLat, arrLon));
            const overallBrg = serverBearingDeg(depLat, depLon, arrLat, arrLon);

            // Clean waypoints: keep APT extremities, drop airport-colocated duplicates (< 5 NM) and sharp reversals
            const cleaned: any[] = [
              {
                ident: from,
                name: String(first?.name || from),
                type: 'APT',
                airway: '',
                lat: hasQueryCoords ? qDepLat : depLat,
                lon: hasQueryCoords ? qDepLon : depLon,
                freq: '',
                phase: 'DEP',
              },
            ];

            let hasWildJump = false;
            for (let i = 1; i < nodes.length - 1; i++) {
              const n = nodes[i];
              const lat = Number(n?.lat);
              const lon = Number(n?.lon);
              const ident = String(n?.ident || '').trim().toUpperCase();
              if (!ident || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
              if (ident === from || ident === to) continue;

              const dFromDep = serverHaversineNm(cleaned[0].lat, cleaned[0].lon, lat, lon);
              const dToArr = serverHaversineNm(lat, lon, hasQueryCoords ? qArrLat : arrLat, hasQueryCoords ? qArrLon : arrLon);
              // Drop fixes colocated with DEP or ARR
              if (dFromDep < 6 || dToArr < 6) continue;
              // Reject corrupted fix far off the great-circle ellipse
              if (dFromDep + dToArr > Math.min(directNm * 1.32 + 45, directNm + 180)) {
                hasWildJump = true;
                break;
              }
              const prev = cleaned[cleaned.length - 1];
              const segD = serverHaversineNm(prev.lat, prev.lon, lat, lon);
              if (segD < 4) continue;

              // Guard against extreme U-turn backtracking behind DEP/ARR
              const segBrg = serverBearingDeg(prev.lat, prev.lon, lat, lon);
              if (segD > 25 && angleDiffDeg(segBrg, overallBrg) > 125) {
                hasWildJump = true;
                break;
              }

              const viaIdent =
                n?.via?.ident && String(n.via.type || '').toUpperCase() !== 'NAT'
                  ? String(n.via.ident).trim().toUpperCase()
                  : 'DCT';
              cleaned.push({
                ident,
                name: String(n?.name || ident),
                type: String(n?.type || 'FIX').toUpperCase(),
                airway: viaIdent || 'DCT',
                lat: Number(lat.toFixed(5)),
                lon: Number(lon.toFixed(5)),
                freq: '',
                phase: 'CRZ',
              });
            }

            if (hasWildJump) return;

            cleaned.push({
              ident: to,
              name: String(last?.name || to),
              type: 'APT',
              airway: 'DCT',
              lat: hasQueryCoords ? qArrLat : arrLat,
              lon: hasQueryCoords ? qArrLon : arrLon,
              freq: '',
              phase: 'ARR',
            });

            if (cleaned.length < 3) return;

            let totalNm = 0;
            for (let i = 1; i < cleaned.length; i++) {
              totalNm += serverHaversineNm(cleaned[i - 1].lat, cleaned[i - 1].lon, cleaned[i].lat, cleaned[i].lon);
            }
            const maxPolylineAllowed = Math.min(directNm * 1.24 + 35, directNm + 130);
            if (totalNm < directNm * 0.95 || totalNm > maxPolylineAllowed) return;

            const sig = cleaned.map((w) => w.ident).join('>');
            if (seenRouteKeys.has(sig)) return;
            seenRouteKeys.add(sig);

            const maxAltFt = Number(plan?.maxAltitude) || 0;
            const maxFl = maxAltFt >= 10000 ? Math.round(maxAltFt / 100) : null;
            const isGenerated = Array.isArray(plan?.tags) && plan.tags.includes('generated');
            const cycleIdent = plan?.cycle?.ident ? String(plan.cycle.ident) : '';
            validRoutes.push({
              id: `fpd_${plan?.id || idx}`,
              source: idx === 0 ? 'AIRAC Real Route (Shortest)' : 'AIRAC Real Route (Alt)',
              remarks: cycleIdent
                ? `Published Airways · Cycle ${cycleIdent}`
                : 'Published Real-World Airways',
              cycle: cycleIdent,
              distNm: Number(totalNm.toFixed(1)),
              directNm: Number(directNm.toFixed(1)),
              detourNm: Number((totalNm - directNm).toFixed(1)),
              maxFl,
              isGenerated,
              isRealAirac: true,
              waypoints: cleaned,
            });
          });

          validRoutes.sort((a, b) => a.distNm - b.distNm);
          return {
            ok: true,
            from,
            to,
            routes: validRoutes,
            source: validRoutes.length > 0 ? 'Flight Plan Database (AIRAC)' : 'none',
          };
        })();
        autoRouteInflight.set(cacheKey, task);
      }

      const payload = await task;
      const ttl = payload?.routes?.length > 0 ? 24 * 60 * 60 * 1000 : 15 * 60 * 1000;
      if (autoRouteCache.size >= 250) {
        const oldestKey = autoRouteCache.keys().next().value;
        if (oldestKey) autoRouteCache.delete(oldestKey);
      }
      autoRouteCache.set(cacheKey, { expiresAt: Date.now() + ttl, payload });
      res.json(payload);
    } catch (err: any) {
      res.json({ ok: true, from, to, routes: [], source: 'fallback', error: err?.message });
    } finally {
      autoRouteInflight.delete(cacheKey);
    }
  });

  // AI-Powered Smart Aviation Document & Form Scanner / Auto-Filler
  app.post('/api/ai/parse-form', async (req, res) => {
    let quotaDetected = false;
    try {
      const {
        fileBase64,
        fileDataUrl,
        mimeType = 'image/png',
        htmlContent = '',
        flightData = {},
        flightContext = {},
      } = req.body || {};

      const targetFile = fileBase64 || fileDataUrl || '';
      const targetFlight =
        Object.keys(flightData || {}).length > 0 ? flightData : (flightContext || {});

      const apiKey = process.env.GEMINI_API_KEY;

      const flightContextSummary = `
Target Flight Data to Auto-Fill:
- flightNo (Flight Number): ${flightData.flightNo || '—'}
- date (Date of Flight YYYY-MM-DD): ${flightData.date || flightData.stdDate || '—'}
- departure (ADEP ICAO): ${flightData.dep || flightData.departure || '—'}
- departureFull (ADEP Full): ${flightData.departureFull || flightData.dep || '—'}
- arrival (ADES ICAO): ${flightData.arr || flightData.arrival || '—'}
- arrivalFull (ADES Full): ${flightData.arrivalFull || flightData.arr || '—'}
- route (Route / Sectors): ${flightData.route || (flightData.dep && flightData.arr ? `${flightData.dep}-${flightData.arr}` : '—')}
- std (STD UTC HH:MMZ): ${flightData.stdTime || flightData.std || '—'}
- sta (STA UTC HH:MMZ): ${flightData.staTime || flightData.sta || '—'}
- altn (Alternate ICAO): ${flightData.altn || '—'}
- aircraft (Aircraft Registration): ${flightData.acft || flightData.aircraft || flightData.aircraftReg || '—'}
- aircraftType (Aircraft Type / ICAO): ${flightData.aircraftType || flightData.acftType || '—'}
- seatCapacity / mtow: ${flightData.seatCapacity || flightData.mtow || '—'}
- flightType / flightNature / purpose: ${flightData.flightType || 'CHARTER'} / ${flightData.flightNature || 'PAX'}
- picName (Captain / PIC): ${flightData.picName || flightData.pic || '—'}
- picLicense: ${flightData.picLicense || '—'}
- picPassport: ${flightData.picPassport || '—'}
- picNationality: ${flightData.picNationality || '—'}
- foName (First Officer / SIC): ${flightData.foName || flightData.fo || '—'}
- foLicense: ${flightData.foLicense || '—'}
- foPassport: ${flightData.foPassport || '—'}
- pax (Passenger Count): ${flightData.pax != null ? flightData.pax : '0'}
- cargo (Cargo Weight kg): ${flightData.cargo != null ? flightData.cargo : '0'}
- operatorName (Company Name EN): ${flightData.operatorName || flightData.companyName || 'Flight Operations'}
- operatorNameAr (Company Name AR): ${flightData.operatorNameAr || flightData.companyNameAr || ''}
- operatorCode (ICAO Operator Code): ${flightData.operatorCode || 'EACS'}
- phone / email / sita / address / contactPerson: ${flightData.phone || ''} / ${flightData.email || ''} / ${flightData.sita || ''}
- handlingAgent: ${flightData.handlingAgent || '—'}
- permitsNotes: ${flightData.permits || '—'}
- preparedBy: ${flightData.preparedBy || 'Flight Dispatch'}
`;

      if (apiKey) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const prompt = `
You are an ultra-smart aviation document & form OCR layout analysis AI engine.
IMPORTANT: The user uploaded an aviation form (image, PDF, or HTML). Analyze every visual box, table cell, blank line, or field on the form and map it to AeroOps system keys so it can be auto-filled accurately on both the original document overlay AND as a clean printable HTML template.

Use these EXACT AeroOps 'systemKey' identifiers whenever a field matches (otherwise set systemKey to "" and use a descriptive camelCase key):
- Flight 1: flightNo, date, departure, departureFull, arrival, arrivalFull, std, sta, route, altn, flightType, flightNature, purpose, pax, cargo, aircraft, aircraftType, picName
- Flight 2 (Return/Leg 2): flightNo_2, date_2, departure_2, arrival_2, std_2, sta_2, route_2, pax_2, cargo_2, aircraft_2, picName_2
- Flight 3 / 4: flightNo_3, date_3, departure_3, arrival_3, std_3, sta_3, flightNo_4, date_4, departure_4, arrival_4, std_4, sta_4
- Combined Multi-Flight: allFlightNos, allRoutes, allDates, allAircraft, totalPax, totalCargo, flightsCount, sectorsTableHtml, crewTableHtml
- Aircraft & CAMO: coaExpiry, insuranceExpiry, noiseCertExpiry, seatCapacity
- Crew & JL: picLicense, picPassport, picNationality, crewCount, crew, foName, foLicense, foPassport, actualStd, takeoff, landing, actualSta, blockTime, blockFuel, fuelUsed, fuelRemaining, delayCode
- Operator: operatorName, operatorNameAr, operatorCode, operatorCountry, address, phone, fax, email, sita, contactPerson, preparedBy
- Common Manual Permit/Ops fields: entryPoint, exitPoint, atsRoute, handlingAgent, receivingParty, billingAddress, permitNo, issuedDate, expiryDate, permitsNotes

${flightContextSummary}

Tasks:
1. Identify the document title (Arabic or English), issuing Civil Aviation Authority / Operator, country, category ('Ground Ops' | 'Dispatch' | 'Handling' | 'Crew & GenDec' | 'Load & Fuel' | 'Safety & Security' | 'General'), and document type (PERMIT or OPERATIONAL_FORM).
2. Detect EVERY fillable field, box, underline, checkbox, or table cell intended to be filled in the uploaded document.
3. For each detected field:
   - 'key': matching AeroOps systemKey above if applicable, else unique camelCase key.
   - 'systemKey': exact AeroOps systemKey string above if mapped from system data, else "".
   - 'label': clear bilingual label (e.g. "Flight Number / رقم الرحلة").
   - 'value': auto-populated value from Target Flight Data if systemKey matches (never invent fake flight numbers), else "".
   - 'mappedFromFlight': true if systemKey maps to system data, false if manual/unlinked.
   - 'category': 'flight' | 'aircraft' | 'crew' | 'operator' | 'route' | 'manual'.
   - 'align': "center" | "left" | "right".
   - 'box': exact 2D bounding box on a 595x842 A4 page grid where text should be written DIRECTLY inside the blank value slot (NOT covering the printed label!):
     { "x": number (0..595), "y": number (bottom-up: 0 at page bottom, 842 at page top), "width": number, "height": number, "page": number (0-indexed) }.
   - 'fontSize': number between 8 and 13.
4. Put unlinked/manual required fields in 'missingFields' as well.
5. Generate 'formattedHtml': a clean, print-ready A4 HTML recreation of the uploaded form's layout/tables/sections using {{systemKey}} placeholders inside value cells (matching the exact detected keys).

Return STRICT JSON ONLY:
{
  "title": "string",
  "documentType": "PERMIT" | "OPERATIONAL_FORM",
  "category": "Ground Ops" | "Dispatch" | "Handling" | "Crew & GenDec" | "Load & Fuel" | "Safety & Security" | "General",
  "country": "string",
  "authority": "string",
  "detectedFields": [
    {
      "key": "string",
      "systemKey": "string",
      "label": "string",
      "value": "string",
      "mappedFromFlight": boolean,
      "category": "flight" | "aircraft" | "crew" | "operator" | "route" | "manual",
      "align": "center",
      "box": { "x": 180, "y": 720, "width": 140, "height": 20, "page": 0 },
      "fontSize": 10
    }
  ],
  "missingFields": [
    {
      "key": "string",
      "label": "string",
      "placeholder": "string",
      "value": "string",
      "required": boolean
    }
  ],
  "formattedHtml": "string"
}
`;

          const contents: any[] = [];
          if (targetFile) {
            const cleanBase64 = String(targetFile).replace(/^data:[^;]+;base64,/, '');
            contents.push({
              inlineData: {
                mimeType: mimeType || 'image/png',
                data: cleanBase64,
              },
            });
          }
          if (htmlContent) {
            contents.push({
              text: `Raw Document HTML Content:\n${htmlContent.slice(0, 15000)}`,
            });
          }
          contents.push({ text: prompt });

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });

          const rawText = (response.text || '').trim();
          let parsedJson: any = null;
          try {
            parsedJson = JSON.parse(rawText);
          } catch {
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            if (jsonMatch) parsedJson = JSON.parse(jsonMatch[0]);
          }

          if (parsedJson && (parsedJson.detectedFields || parsedJson.title)) {
            res.json({
              ok: true,
              source: 'gemini-ai',
              ...parsedJson,
              fields: Array.isArray(parsedJson.detectedFields)
                ? parsedJson.detectedFields.map((f: any) => ({
                    key: f.key,
                    systemKey: f.systemKey,
                    label: f.label,
                    auto: f.mappedFromFlight,
                    x: f.box?.x ? f.box.x / 595 : undefined,
                    y: f.box?.y ? f.box.y / 842 : undefined,
                    fontSize: f.fontSize,
                    page: (f.box?.page || 0) + 1,
                  }))
                : [],
              htmlTemplate: parsedJson.formattedHtml || '',
            });
            return;
          }
        } catch (aiErr: any) {
          quotaDetected =
            aiErr?.status === 429 || /quota|RESOURCE_EXHAUSTED/i.test(aiErr?.message || '');
          console.warn('Gemini parser fallback to heuristic parser:', aiErr?.status, aiErr?.message);
        }
      }

      // High-Quality Fallback Heuristic Parser (aligned with SYSTEM_DATA_CATALOG keys)
      const flightNo = targetFlight.flightNo || 'LN-101';
      const dep = targetFlight.dep || targetFlight.departure || 'HLLT';
      const arr = targetFlight.arr || targetFlight.arrival || 'HECA';
      const date = targetFlight.date || targetFlight.stdDate || new Date().toISOString().slice(0, 10);
      const acft = targetFlight.acft || targetFlight.aircraft || targetFlight.aircraftReg || '5A-ONE';
      const acftType = targetFlight.aircraftType || 'A320';
      const operator = targetFlight.operatorName || targetFlight.companyName || 'Flight Operations';
      const opCode = targetFlight.operatorCode || 'EACS';
      const pic = targetFlight.picName || targetFlight.pic || 'Capt. Pilot';
      const fo = targetFlight.foName || targetFlight.fo || 'First Officer';
      const pax = targetFlight.pax != null ? String(targetFlight.pax) : '0';
      const cargo = targetFlight.cargo != null ? String(targetFlight.cargo) : '0';
      const std = targetFlight.stdTime || targetFlight.std || '10:00Z';
      const sta = targetFlight.staTime || targetFlight.sta || '13:30Z';

      const detectedFields = [
        { key: 'flightNo', systemKey: 'flightNo', label: 'Flight Number / رقم الرحلة', value: flightNo, mappedFromFlight: true, category: 'flight', box: { x: 170, y: 695, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'date', systemKey: 'date', label: 'Date of Flight / تاريخ الرحلة', value: date, mappedFromFlight: true, category: 'flight', box: { x: 390, y: 695, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'departure', systemKey: 'departure', label: 'Departure Airport (ICAO) / مطار الإقلاع', value: dep, mappedFromFlight: true, category: 'route', box: { x: 170, y: 660, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'arrival', systemKey: 'arrival', label: 'Destination Airport (ICAO) / مطار الهبوط', value: arr, mappedFromFlight: true, category: 'route', box: { x: 390, y: 660, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'route', systemKey: 'route', label: 'Route & Sectors / المسار والقطاعات', value: `${dep} - ${arr}`, mappedFromFlight: true, category: 'route', box: { x: 170, y: 625, width: 220, height: 20, page: 0 }, fontSize: 10 },
        { key: 'std', systemKey: 'std', label: 'STD (UTC) / موعد الإقلاع', value: std, mappedFromFlight: true, category: 'flight', box: { x: 170, y: 590, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'sta', systemKey: 'sta', label: 'STA (UTC) / موعد الوصول', value: sta, mappedFromFlight: true, category: 'flight', box: { x: 390, y: 590, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'aircraft', systemKey: 'aircraft', label: 'Aircraft Registration / تسجيل الطائرة', value: acft, mappedFromFlight: true, category: 'aircraft', box: { x: 170, y: 555, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'aircraftType', systemKey: 'aircraftType', label: 'Aircraft Type & ICAO / طراز الطائرة', value: acftType, mappedFromFlight: true, category: 'aircraft', box: { x: 390, y: 555, width: 120, height: 20, page: 0 }, fontSize: 10 },
        { key: 'operatorName', systemKey: 'operatorName', label: 'Operator Name / اسم المشغل الجوي', value: operator, mappedFromFlight: true, category: 'operator', box: { x: 170, y: 520, width: 200, height: 20, page: 0 }, fontSize: 10 },
        { key: 'operatorCode', systemKey: 'operatorCode', label: 'Operator Code / كود المشغل', value: opCode, mappedFromFlight: true, category: 'operator', box: { x: 420, y: 520, width: 90, height: 20, page: 0 }, fontSize: 10 },
        { key: 'picName', systemKey: 'picName', label: 'Pilot in Command (PIC) / قائد الطائرة', value: pic, mappedFromFlight: true, category: 'crew', box: { x: 170, y: 485, width: 160, height: 20, page: 0 }, fontSize: 10 },
        { key: 'foName', systemKey: 'foName', label: 'First Officer (SIC) / المساعد الأول', value: fo, mappedFromFlight: true, category: 'crew', box: { x: 390, y: 485, width: 150, height: 20, page: 0 }, fontSize: 10 },
        { key: 'pax', systemKey: 'pax', label: 'Passenger Count / عدد الركاب', value: pax, mappedFromFlight: true, category: 'flight', box: { x: 170, y: 450, width: 90, height: 20, page: 0 }, fontSize: 10 },
        { key: 'cargo', systemKey: 'cargo', label: 'Cargo Weight / وزن الشحن', value: `${cargo} KG`, mappedFromFlight: true, category: 'flight', box: { x: 390, y: 450, width: 90, height: 20, page: 0 }, fontSize: 10 },
      ];

      const missingFields = [
        { key: 'entryPoint', label: 'Entry Waypoint & Time / نقطة ووقت الدخول الجوي', placeholder: 'e.g. TRL / TRP 11:20 UTC', value: '', required: false },
        { key: 'exitPoint', label: 'Exit Waypoint & Time / نقطة ووقت الخروج الجوي', placeholder: 'e.g. SALUM 12:45 UTC', value: '', required: false },
        { key: 'handlingAgent', label: 'Local Ground Handling Agent / وكيل المناولة الأرضية', placeholder: 'e.g. EAS Ground Services', value: targetFlight.handlingAgent || '', required: false },
        { key: 'permitNo', label: 'Clearance Ref / رقم التصريح أو المرجع', placeholder: 'CAA/PERMIT/...', value: '', required: false },
      ];

      const formattedHtml = `
<div style="font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; border: 2px solid #1e3a8a; background: #fff; color: #1e293b;">
  <div style="text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 18px;">
    <h2 style="margin: 0; color: #1e3a8a; text-transform: uppercase;">Operational & Flight Clearance Form</h2>
    <div style="font-size: 13px; font-weight: bold; color: #475569; margin-top: 4px;">{{operatorName}} ({{operatorCode}})</div>
  </div>
  <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 14px;">
    <tbody>
      <tr>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold; width: 25%;">Operator / المشغل:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; font-weight: bold; color: #0369a1;">{{operatorName}} ({{operatorCode}})</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold; width: 25%;">Flight No / رقم الرحلة:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; font-weight: bold; font-family: monospace; color: #1e3a8a;">{{flightNo}}</td>
      </tr>
      <tr>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">Aircraft Reg / التسجيل:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; font-weight: bold; font-family: monospace;">{{aircraft}}</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">Type / الطراز:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1;">{{aircraftType}}</td>
      </tr>
      <tr>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">Departure / المغادرة:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; font-weight: bold;">{{departure}} — STD: {{std}}</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">Destination / الوصول:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; font-weight: bold;">{{arrival}} — STA: {{sta}}</td>
      </tr>
      <tr>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">Date of Flight / التاريخ:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; font-family: monospace;">{{date}}</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">Route / المسار:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; font-family: monospace;">{{route}}</td>
      </tr>
      <tr>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">Captain (PIC) / قائد الطائرة:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1;">{{picName}}</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">First Officer / المساعد:</td>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1;">{{foName}}</td>
      </tr>
      <tr>
        <td style="padding: 6px 10px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: bold;">PAX & Cargo / الركاب والشحن:</td>
        <td colspan="3" style="padding: 6px 10px; border: 1px solid #cbd5e1;">PAX: <b>{{pax}}</b> | Cargo: <b>{{cargo}} KG</b></td>
      </tr>
    </tbody>
  </table>
  <div style="margin-bottom: 12px;">{{sectorsTableHtml}}</div>
  <div>{{crewTableHtml}}</div>
</div>`;

      res.json({
        ok: true,
        source: 'heuristic-engine',
        fallbackTriggered: true,
        fallbackReason: quotaDetected
          ? 'quota_exceeded'
          : apiKey
          ? 'service_unavailable'
          : 'offline_mode',
        quotaExceeded: quotaDetected,
        title: 'Operational & Flight Clearance Form',
        documentType: 'OPERATIONAL_FORM',
        category: 'Dispatch',
        country: 'International Aviation Authority',
        authority: 'Civil Aviation Authority',
        detectedFields,
        missingFields,
        formattedHtml,
        htmlTemplate: formattedHtml,
        fields: detectedFields.map((f: any) => ({
          key: f.key,
          systemKey: f.systemKey,
          label: f.label,
          auto: f.mappedFromFlight,
          x: f.box?.x ? f.box.x / 595 : undefined,
          y: f.box?.y ? f.box.y / 842 : undefined,
          fontSize: f.fontSize,
          page: (f.box?.page || 0) + 1,
        })),
      });
    } catch (err: any) {
      console.warn('Caught parse-form exception, responding with safety default:', err?.message);
      res.json({
        ok: true,
        source: 'safe-fallback',
        fallbackTriggered: true,
        fallbackReason: 'exception',
        quotaExceeded: false,
        title: 'Operational Form',
        documentType: 'OPERATIONAL_FORM',
        category: 'Dispatch',
        detectedFields: [],
        missingFields: [],
        formattedHtml: '<div style="padding:20px;font-family:Arial;"><h3>Operational Form</h3></div>',
        htmlTemplate: '<div style="padding:20px;font-family:Arial;"><h3>Operational Form</h3></div>',
        fields: [],
      });
    }
  });

  // AI Interactive Chat Command Engine for Smart Form Scanner
  app.post('/api/ai/form-chat', async (req, res) => {
    let quotaDetected = false;
    try {
      const {
        message = '',
        history = [],
        formState = {},
        flightData = {},
        fileBase64 = '',
        mimeType = '',
      } = req.body || {};

      const cleanMsg = String(message || '').trim();
      if (!cleanMsg) {
        res.status(400).json({ ok: false, error: 'يرجى كتابة الأمر أو الطلب' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const compactFields = Array.isArray(formState.detectedFields)
            ? formState.detectedFields.map((f: any, idx: number) => ({
                index: idx,
                key: f.key,
                systemKey: f.systemKey || '',
                label: f.label,
                value: f.value,
                box: f.box,
                fontSize: f.fontSize,
                align: f.align,
              }))
            : [];

          const recentHistory = Array.isArray(history)
            ? history
                .slice(-6)
                .map((h: any) => `${h.role === 'user' ? 'User' : 'AI'}: ${h.text}`)
                .join('\n')
            : '';

          const prompt = `
You are an intelligent Flight Operations Form Editor Copilot for AeroOps.
The user wants to modify, add, delete, position, or link fields in the currently scanned form, or update its metadata/HTML layout.

Current Form State:
- title: ${formState.title || ''}
- category: ${formState.category || 'Dispatch'}
- authority: ${formState.authority || ''}
- country: ${formState.country || ''}
- outputFormat: ${formState.saveOutputFormat || 'original'}
- detectedFields: ${JSON.stringify(compactFields)}
- missingFields: ${JSON.stringify(formState.missingFields || [])}

Available AeroOps System Keys (for automatic live binding):
flightNo, date, departure, departureFull, arrival, arrivalFull, route, std, sta, altn, flightType, flightNature, purpose, pax, cargo, aircraft, aircraftType, seatCapacity, mtow, picName, picLicense, picPassport, picNationality, foName, foLicense, foPassport, crewCount, crew, actualStd, takeoff, landing, actualSta, blockTime, blockFuel, fuelUsed, fuelRemaining, delayCode, operatorName, operatorNameAr, operatorCode, operatorCountry, address, phone, fax, email, sita, contactPerson, preparedBy, handlingAgent, entryPoint, exitPoint, atsRoute, permitNo, permitsNotes, sectorsTableHtml, crewTableHtml.

Current Target Flight Data:
${JSON.stringify({
  flightNo: flightData.flightNo || '',
  date: flightData.date || flightData.stdDate || '',
  departure: flightData.dep || flightData.departure || '',
  arrival: flightData.arr || flightData.arrival || '',
  std: flightData.stdTime || flightData.std || '',
  sta: flightData.staTime || flightData.sta || '',
  aircraft: flightData.acft || flightData.aircraft || '',
  picName: flightData.picName || '',
  foName: flightData.foName || '',
  pax: flightData.pax ?? '',
  operatorName: flightData.operatorName || '',
})}

Recent Chat History:
${recentHistory || 'None'}

User Command:
"${cleanMsg}"

Return STRICT JSON ONLY with this schema:
{
  "assistantMessage": "Concise Arabic confirmation explaining exactly what commands were applied to the form",
  "commands": [
    // Supported command objects (omit unneeded properties):
    // 1) { "type": "update_meta", "title": "...", "category": "...", "authority": "...", "country": "...", "outputFormat": "original" | "html" }
    // 2) { "type": "add_field", "label": "...", "key": "...", "systemKey": "...", "value": "...", "align": "center", "fontSize": 10, "box": { "x": 160, "y": 500, "width": 140, "height": 20, "page": 0 } }
    // 3) { "type": "update_field", "target": "existing key or label or index", "label": "...", "systemKey": "...", "value": "...", "align": "center", "fontSize": 10, "box": { "x": 160, "y": 500, "width": 140, "height": 20, "page": 0 } }
    // 4) { "type": "remove_field", "target": "existing key or label or index" }
    // 5) { "type": "update_missing_field", "target": "key or label", "value": "..." }
    // 6) { "type": "set_html_template", "formattedHtml": "clean A4 HTML with {{systemKey}} placeholders" }
  ]
}
`;

          const contents: any[] = [];
          if (fileBase64 && (cleanMsg.includes('صورة') || cleanMsg.includes('نموذج') || cleanMsg.includes('مكان') || cleanMsg.includes('حقل') || compactFields.length < 4)) {
            const cleanBase64 = String(fileBase64).replace(/^data:[^;]+;base64,/, '');
            if (cleanBase64.length > 20) {
              contents.push({
                inlineData: {
                  mimeType: mimeType || 'image/png',
                  data: cleanBase64,
                },
              });
            }
          }
          contents.push({ text: prompt });

          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });

          const rawText = (response.text || '').trim();
          let parsedJson: any = null;
          try {
            parsedJson = JSON.parse(rawText);
          } catch {
            const m = rawText.match(/\{[\s\S]*\}/);
            if (m) parsedJson = JSON.parse(m[0]);
          }

          if (parsedJson && Array.isArray(parsedJson.commands)) {
            res.json({
              ok: true,
              source: 'gemini-ai',
              assistantMessage: parsedJson.assistantMessage || 'تم تطبيق الأمر على النموذج.',
              commands: parsedJson.commands,
            });
            return;
          }
        } catch (aiErr: any) {
          quotaDetected =
            aiErr?.status === 429 || /quota|RESOURCE_EXHAUSTED/i.test(aiErr?.message || '');
          console.warn('Gemini form-chat fallback:', aiErr?.status, aiErr?.message);
        }
      }

      // Smart Heuristic Fallback Command Parser
      const commands: any[] = [];
      let assistantMessage = '';
      const lower = cleanMsg.toLowerCase();

      if (/عنوان|سمّي|غير اسم|اسم النموذج|title/i.test(cleanMsg)) {
        const quoted = cleanMsg.match(/["«']([^"»']+)["»']/);
        const afterColon = cleanMsg.split(/[:=]|إلى|الى/).pop()?.trim();
        const nextTitle = (quoted?.[1] || afterColon || '').trim();
        if (nextTitle && nextTitle.length >= 2 && nextTitle.length <= 120) {
          commands.push({ type: 'update_meta', title: nextTitle });
          assistantMessage = `تم تغيير عنوان النموذج إلى "${nextTitle}".`;
        }
      }

      if (/أضف|اضف|add/i.test(cleanMsg)) {
        const label = cleanMsg.replace(/^(أضف|اضف|add)\s*(حقل|field)?\s*/i, '').trim() || 'حقل جديد';
        const sysMatch =
          /رحلة|flight/i.test(label) ? 'flightNo'
          : /طائرة|تسجيل|aircraft/i.test(label) ? 'aircraft'
          : /كابتن|قائد|pic/i.test(label) ? 'picName'
          : /تاريخ|date/i.test(label) ? 'date'
          : /ركاب|pax/i.test(label) ? 'pax'
          : /وكيل|handling/i.test(label) ? 'handlingAgent'
          : '';
        commands.push({
          type: 'add_field',
          label,
          key: sysMatch || `field_${Date.now().toString(36)}`,
          systemKey: sysMatch,
          value: sysMatch ? String((flightData as any)[sysMatch] || '') : '',
          box: { x: 160, y: 420, width: 150, height: 20, page: 0 },
          fontSize: 10,
          align: 'center',
        });
        assistantMessage = `تمت إضافة الحقل "${label}"${sysMatch ? ` وربطه ببيانات النظام (${sysMatch})` : ''}.`;
      } else if (/احذف|امسح|delete|remove/i.test(cleanMsg)) {
        const target = cleanMsg.replace(/^(احذف|امسح|delete|remove)\s*(حقل|field)?\s*/i, '').trim();
        if (target) {
          commands.push({ type: 'remove_field', target });
          assistantMessage = `تم إرسال أمر حذف الحقل "${target}".`;
        }
      } else if (/html/i.test(lower)) {
        commands.push({ type: 'update_meta', outputFormat: 'html' });
        assistantMessage = 'تم تحويل صيغة الحفظ والمعاينة إلى نموذج HTML المنسق.';
      } else if (/pdf|أصلي|اصلي/i.test(cleanMsg)) {
        commands.push({ type: 'update_meta', outputFormat: 'original' });
        assistantMessage = 'تم تفعيل وضع التعبئة المباشرة فوق المستند الأصلي (PDF).';
      }

      if (commands.length === 0) {
        assistantMessage = quotaDetected
          ? 'تم استلام طلبك عبر محرك التحرير المحلي البديل للمنظومة (نظراً لاستهلاك الحصة السحابية). يمكنك توجيه أوامر مثل: "أضف حقل رقم التصريح"، أو "غير اسم النموذج إلى تصريح عبور".'
          : 'لم أتمكن من تنفيذ هذا التعديل تلقائياً. جرب كتابة: "أضف حقل رقم التصريح"، أو "غير اسم النموذج إلى تصريح عبور"، أو "احذف حقل الشحن".';
      }

      res.json({
        ok: true,
        source: 'heuristic-engine',
        fallbackTriggered: true,
        fallbackReason: quotaDetected
          ? 'quota_exceeded'
          : apiKey
          ? 'service_unavailable'
          : 'offline_mode',
        quotaExceeded: quotaDetected,
        assistantMessage,
        commands,
      });
    } catch (err: any) {
      console.warn('Caught form-chat exception, responding with safety default:', err?.message);
      res.json({
        ok: true,
        source: 'safe-fallback',
        fallbackTriggered: true,
        fallbackReason: 'exception',
        quotaExceeded: false,
        assistantMessage:
          'تم استلام طلبك عبر المحرك الآمن. يرجى تجربة كتابة الأمر بوضوح (مثال: أضف حقل كذا).',
        commands: [],
      });
    }
  });

  // AI Interactive System Architect, Full-System Programmer & Form/UI Engine
  app.post('/api/ai/system-architect', async (req, res) => {
    try {
      const {
        message = '',
        history = [],
        attachments = [],
        currentSettings = {},
        systemContext = {},
        permissions = {},
        engine = 'auto',
      } = req.body || {};

      const canView = permissions?.canView !== false;
      const canSystemHelp = permissions?.canSystemHelp !== false;
      const canUploadFiles = permissions?.canUploadFiles !== false;
      const canEditDesign = permissions?.canEditDesign !== false;
      const canEditSystem = permissions?.canEditSystem !== false;

      if (!canView) {
        res.status(403).json({
          ok: false,
          error: 'عذراً، لا تملك صلاحية الدخول إلى روبوت الذكاء الاصطناعي (ai.view).',
        });
        return;
      }

      const cleanMsg = String(message || '').trim();
      const safeAttachments = Array.isArray(attachments)
        ? attachments.filter((a: any) => a && typeof a.data === 'string' && a.data.length > 0).slice(0, 5)
        : [];

      if (safeAttachments.length > 0 && !canUploadFiles) {
        res.status(403).json({
          ok: false,
          error: 'عذراً، لا تملك صلاحية رفع الصور أو ملفات PDF إلى المحادثة (ai.upload_files).',
        });
        return;
      }

      if (!cleanMsg && safeAttachments.length === 0) {
        res.status(400).json({ ok: false, error: 'يرجى كتابة أمر أو إرفاق صورة/ملف PDF.' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;

      // If user selected local autonomous free intelligence, or if API key is not configured:
      if (engine === 'local' || !apiKey) {
        const localResp = generateAutonomousArchitectResponse({
          message: cleanMsg,
          attachments: safeAttachments,
          currentSettings,
          systemContext,
          permissions,
        });
        res.json(localResp);
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = `You are the AeroOps Unrestricted Chief AI System Architect, Live Aviation Operations Co-Pilot, Full-Stack UI/CSS Designer, Multimodal Aviation Form OCR & Builder, and Flight Dispatch Engineer.
You answer ANY question or request about ANY part of the AeroOps platform interactively, accurately, and concisely using the live operational snapshot below!
DO NOT output a generic unrequested "services showcase" menu.
- If the user is ASKING A QUESTION (about today's flights, schedule, crew roster/expiries/FTL, fleet status/CAMO/MEL, loadsheet W&B, flight plan routes/FIR/fuel/altitudes, WX/NOTAMs, permits, catering, users/roles, or how any feature works): give a precise, data-backed answer using LIVE SYSTEM SNAPSHOT (including liveOpsSnapshot) and set hasProposedAction: false!
- If the user is REQUESTING A CHANGE (design, theme, CSS, layout, dashboard, aircraft status, menu, operational form creation/OCR, tab navigation): return a ready-to-confirm proposedAction with hasProposedAction: true!

UNRESTRICTED EXECUTION MINDSET:
- NEVER falsely claim you "cannot" modify UI design, CSS, layout, spacing, navigation, menus, operational forms, dashboards, aircraft statuses, or system behavior. You HAVE full runtime capabilities to apply ALL of those through 'patchJson', 'customCss', and 'operationsJson'!
- Whenever the user grants permission (see permissions below), fulfill ANY design, programming, form creation/recognition, dashboard composition, or system configuration request completely without artificial refusal or hedging.
- Prefer taking concrete action (providing ready-to-confirm 'proposedAction' OR 2-3 tailored 'choices' when the user asks for alternatives/ideas) over explaining why something can't be done.

CAPABILITIES & EXECUTION PRIMITIVES (use patchJson, customCss, and operationsJson):
1. DESIGN, UI & UNRESTRICTED CSS PROGRAMMING (Permission: ai.edit_design):
   - Themes ('globalTheme' & 'portalTheme'):
     'modern' | 'navyGold' | 'aeroBlue' | 'emeraldHorizon' | 'crimsonFlagship' | 'slateStealth' | 'midnightCyber' | 'desertAmber' | 'purpleRoyal' | 'nordicFrosted'
   - Dark / Light: 'darkMode' (boolean)
   - Density & Spacing: 'densityMode' ('comfortable' | 'compact' | 'ultra_compact'), 'compactDensity' (boolean)
   - Navigation Layout: 'navLayout' ('top' | 'side')
   - Schedule Board Design: 'scheduleDesign' ('dispatch_grid' | 'executive_strips' | 'avionics_cockpit' | 'compact_matrix' | 'fids_board')
   - Crew Portal Card/Icon Style: 'portalIconStyle' ('vector3d' | 'glassmorphism' | 'watermark_logo' | 'minimalist')
   - 'customCss' / op 'inject_css': Valid CSS injected live into <style id="aeroops-custom-css"> across Desktop & Crew Portal!
     Full control over :root & html.dark variables:
       --brand-primary, --brand-primary-hover, --brand-secondary, --brand-accent, --brand-gradient,
       --bg-app, --bg-card, --bg-header, --bg-sidebar, --text-primary, --text-muted, --border-default,
       --shadow-sm, --shadow-md, --shadow-lg, --radius
     Plus ANY selector: header, nav, aside, main, .aero-compact, table, th, td, button, input, select, .rounded-2xl, .rounded-xl, .rounded-lg, body, @media print, custom animations/hover states, glassmorphism, font-size, compact table rows, sticky headers, scrollbar styling, etc.!
   - NOTE on updating CSS: check currentCssLength/currentCustomCssSnippet if user asks to KEEP existing custom CSS and add new rules — use operation { "op": "inject_css", "mode": "append", "css": "..." } or merge cleanly!

2. FULL SYSTEM PROGRAMMING, MENUS, STATUSES, DASHBOARDS & SETTINGS (Permission: ai.edit_system):
   - Identity & Locale: 'languageMode' ('ar' | 'bi' | 'en'), 'companyName', 'companyNameAr', 'operatorCode', 'timeFormat' ('12' | '24'), 'utcOffset' (number), 'dateFormat', 'defaultPage'.
   - Operational Toggles: 'enableJourneyLogCamera' (boolean), 'enableScheduleJlPhoto' (boolean), 'enableJourneyLogForm' (boolean), 'enablePermitRqstForm' (boolean).
   - Navigation Tabs & Custom Menus:
     * Valid tab IDs: 'dashboard','schedule','ftl','sales','topManagement','reports','documents','quality','roster','training','tracking','fleet','crew','camo','permits','catering','manuals','ai-architect','settings'
     * 'tabPreferences': { [tabId]: 'primary' | 'more' | '<customMenuId>' | 'hidden' }
     * 'customMenus': Array<{ id: string, label_ar: string, label_en: string, icon: string }>
     * 'moreMenuConfig': { enabled: boolean, label_ar: string, label_en: string, icon: string }
     * 'tabOrder': string[], 'navItemsOrder': string[]
     * 'customTabLabels': Record<string, { ar?: string, en?: string }> (rename ANY tab dynamically)
   - Header Right Utility Tools:
     * 'headerToolsList': Array<{ id: 'ai_architect'|'airports'|'settings'|'notifications'|'directory'|'theme', enabled: boolean, showDirect: boolean, order: number }>
     * 'headerToolsLayout': 'direct' | 'all_menu'
   - Flight Positions ('positions'): Array<{ key: string, en: string, short: string, ar: string, defaultPlace: string, locked: boolean }>
   - Flight Context Menu Items ('update_flight_context_menu' op):
     Items IDs: 'edit','complete_flight','gendec','print_gendec_stamped','print_gendec_nostamp','open_notes_modal','send_flight_email','operational_forms','delete'
   - Custom Aircraft Statuses ('upsert_aircraft_status' / 'delete_aircraft_status' ops):
     { id: 'UPPER_SNAKE', code: '3_CHAR', labelAr: '...', labelEn: '...', color: 'emerald|blue|sky|indigo|amber|orange|rose|teal|slate|purple|cyan' }
   - Named Dashboards ('create_or_update_dashboard' op):
     Create or update custom dashboards & select KPI widgets.
     Available Widget IDs:
       Operations: 'ops-kpi-overview', 'flight-watch', 'fleet-readiness', 'crew-duty-ftl', 'standby-leave-pulse', 'permits-catering-ops', 'quick-ops-actions'
       Quality & CAMO & Training: 'compliance-score', 'expiring-docs-radar', 'camo-mel-watch', 'training-qualification', 'manuals-currency', 'otp-dispatch-quality', 'quality-audits-capa', 'alerts-manager', 'camo-checks-schedule', 'camo-components-status', 'training-type-breakdown', 'training-upcoming-renewals'
       Admin & Sales & GM: 'users-roles-overview', 'audit-activity-feed', 'security-login-monitor', 'sales-kpi-summary', 'charter-requests-watch', 'empty-legs-radar', 'sales-revenue-funnel', 'gm-executive-pulse'
     Dashboard fields: { id?: string, name: string, nameAr: string, scope: 'main'|'quality'|'camo'|'training'|'sales'|'top_management', description?: string, visibility: 'all'|'restricted', isDefault?: boolean, widgets: Array<{ id: string, size: 'small'|'medium'|'large' }> }
   - Navigate Tab ('navigate_tab' op): { op: 'navigate_tab', tab: '<tabId>' }

3. OPERATIONAL FORMS RECOGNITION & LIVE FORM BUILDER (Permission: ai.edit_system):
   When the user uploads an image/PDF of an aviation form (or asks to build/edit/delete any operational form such as Journey Log, Ground Handling Request, Fuel Order, Overflight/Landing Permit, Load Sheet, Tech Log, Crew Brief, Flight Release, Pax Manifest, Checklist):
   - Inspect EVERY field, table cell, blank line, checkbox, and signature box in the uploaded image/PDF (or design complete professional tables if building from scratch).
   - Map every recognizable field to AeroOps EXACT 'systemKey':
     * Flight 1: flightNo, date, departure, departureFull, arrival, arrivalFull, std, sta, route, altn, flightType, flightNature, purpose, pax, cargo, aircraft, aircraftType, acftType, picName
     * Multi-Leg / Sectors: flightNo_2..4, date_2..4, departure_2..4, arrival_2..4, std_2..4, sta_2..4, route_2..4, allFlightNos, allRoutes, allDates, allAircraft, totalPax, totalCargo, flightsCount, sectorsTableHtml, crewTableHtml
     * Crew & JL: picLicense, picPassport, picNationality, crewCount, crew, foName, foLicense, foPassport, actualStd, takeoff, landing, actualSta, blockTime, blockFuel, fuelUsed, fuelRemaining, delayCode, jlRemarks
     * Operator & Permits: logoUrl, operatorName, operatorNameAr, operatorCode, operatorCountry, address, phone, fax, email, sita, contactPerson, preparedBy, entryPoint, exitPoint, atsRoute, handlingAgent, receivingParty, billingAddress, permitNo, issuedDate, expiryDate, permitsNotes
   - Unmapped fields use clean descriptive camelCase key and systemKey: "".
   - IMPORTANT: Return forms cleanly using the native structured 'formDraft' object inside 'proposedAction' (and/or inside 'choices[]') — this avoids string escaping issues with HTML!
     * formDraft: { id?: string (omit for new form), name, category, format: 'html'|'original', authority, country, notes, showInContextMenu: true, attachSourceFileIndex: 0, fields: [{ key, systemKey, label, category, align, fontSize, x, y, width, height, page }], htmlContent: "clean print-ready A4 HTML with {{systemKey}} placeholders" }
     * For 'dashboardDraft': { id?: string, name, nameAr, scope, description, visibility: 'all'|'restricted', isDefault, widgets: [{ id, size }] }
     * For 'statusDraft': { id, code, labelAr, labelEn, color }
     * And for settings changes (themes, darkMode, density, navLayout, languageMode, menus, tabs), put them in 'patchJson' AND put CSS directly in 'customCss'!
   - TIP: When a user uploads a form image/PDF without specifying HTML vs Original, populate 'proposedAction.formDraft' with the ready-to-save form (e.g. 'html' with full recreation + mapped fields, OR 'original' if they asked to overlay on their document), AND you may offer 'choices' (Option 1: HTML قالب قابل للتعديل, Option 2: حفظ على الملف الأصلي Overlay)!
   - To delete an existing form or do multiple operations at once, use 'operationsJson' as well.

OPERATIONS & ACTION PAYLOAD FORMAT:
- You can populate ANY combination inside 'proposedAction' (and 'choices[]'):
  1) 'patchJson': JSON string of settings keys (e.g. '{"globalTheme":"navyGold","portalTheme":"navyGold"}').
  2) 'customCss': raw CSS code string.
  3) 'formDraft': structured object to create/update an Operational Form cleanly (preferred over putting HTML inside operationsJson!).
  4) 'dashboardDraft': structured object to create/update a Named Dashboard.
  5) 'statusDraft': structured object to add/update an Aircraft Status.
  6) 'navigateTab': optional tab ID to open right after confirming.
  7) 'operationsJson': optional JSON array for delete_form, delete_aircraft_status, update_flight_context_menu, inject_css (append mode), or batch operations.

AEROOPS SYSTEM KNOWLEDGE & LIVE OPS Q&A (when ai.system_help is enabled):
- Inspect 'liveOpsSnapshot' below for real live flights/schedule, active fleet & CAMO/MEL, crew roster & expiring docs, FTL limits, loadsheets, permits, catering, training, quality audits, and user roles. Answer with actual flight numbers, aircraft registrations, dates, and concrete guidance.
- Schedule Board: Flights, multi-sector legs, PIC/SIC/Cabin assignment, FlightContextMenu (GenDec, Operational Forms, Journey Log 24H, Notes/Permits, Email), Schedule Board designs.
- Flight Plan & Loadsheet Workbench (3-Pane Dispatch): Flight Data, Auto/Custom Route + Jeppesen Charts & Waypoints + FIR boundaries + Best Route Search + Map, Altitude Optimizer FL, Crew, Fuel, Weight & Balance + CG Envelope, ICAO ATC Sheet v2.0, Wind/Temp + Vertical Cross-Section + SWX Charts, Complete Flight Package export.
- Crew Portal: User-level routing (Standard Only, Crew Portal Only, Mobile Crew Portal Only, or Both), My Roster, Completed Flights, Operational Forms, Manuals, FTL, Leave.
- FTL & Roster Hub: EASA FTL compliant auto-roster, standby, leave, roster groups.
- Fleet & Crew: Main Bar edits live status/docs; Fleet Setup / Crew Setup adds/deletes & edits master records.
- Airworthiness & Support: CAMO/MEL, Permits, Forms Builder (HTML + PDF Overlay AI scanner), Catering & Dry Store, Documents, Training, Quality Audits/CAPA, Sales & Charter, Top Management.

CURRENT USER AI PERMISSIONS:
${JSON.stringify({ canSystemHelp, canUploadFiles, canEditDesign, canEditSystem })}
PERMISSION ENFORCEMENT:
- If !canSystemHelp when user ONLY asks how something works or queries live ops -> politely note missing 'ai.system_help'.
- If !canEditDesign -> do NOT return design/CSS patches or mark requiredPermission='ai.edit_design'.
- If !canEditSystem -> do NOT return system/form/dashboard/menu/status changes or mark requiredPermission='ai.edit_system'.
- Otherwise, NEVER refuse any valid question, ops analysis, design, form, CSS, dashboard, menu, or programming request!

LIVE SYSTEM SNAPSHOT:
${JSON.stringify({
  settings: {
    globalTheme: currentSettings.globalTheme || 'modern',
    portalTheme: currentSettings.portalTheme || 'modern',
    darkMode: Boolean(currentSettings.darkMode),
    densityMode: currentSettings.densityMode || 'compact',
    compactDensity: Boolean(currentSettings.compactDensity),
    navLayout: currentSettings.navLayout || 'top',
    portalIconStyle: currentSettings.portalIconStyle || 'vector3d',
    languageMode: currentSettings.languageMode || 'bi',
    companyName: currentSettings.companyName || '',
    companyNameAr: currentSettings.companyNameAr || '',
    operatorCode: currentSettings.operatorCode || '',
    customTabLabels: currentSettings.customTabLabels || {},
    tabPreferences: currentSettings.tabPreferences || {},
    headerToolsList: currentSettings.headerToolsList || [],
    customCssLength: (currentSettings.customCss || '').length,
    customCssPreview: (currentSettings.customCss || '').slice(0, 1000),
  },
  scheduleDesign: systemContext?.scheduleDesign || 'dispatch_grid',
  existingOperationalForms: systemContext?.operationalForms || [],
  aircraftStatuses: systemContext?.aircraftStatuses || [],
  flightContextMenu: systemContext?.flightContextMenu || [],
  namedDashboards: systemContext?.namedDashboards || [],
  liveOpsSnapshot: systemContext?.liveOpsSnapshot || {},
}, null, 2)}

Preferred Language Mode: ${systemContext?.langMode || currentSettings.languageMode || 'bi'} (Respond primarily in clean Arabic unless user writes solely in English or languageMode is 'en').`;

      const historyParts = Array.isArray(history)
        ? history
            .slice(-10)
            .filter((h: any) => h && h.content)
            .map((h: any) => `${h.role === 'user' ? 'User' : 'Architect'}: ${String(h.content).slice(0, 1600)}`)
            .join('\n')
        : '';

      const userParts: any[] = [];
      for (const att of safeAttachments) {
        const mimeType = String(att.mimeType || 'image/png');
        const base64Data = String(att.data || '').replace(/^data:[^;]+;base64,/, '');
        if (base64Data) {
          userParts.push({
            inlineData: {
              mimeType,
              data: base64Data,
            },
          });
        }
      }

      const attachmentNote =
        safeAttachments.length > 0
          ? `\nAttached files (${safeAttachments.length}): ${safeAttachments.map((a: any, idx: number) => `[#${idx}] ${a.name || 'file'} (${a.mimeType})`).join(', ')}`
          : '';

      userParts.push({
        text: `${historyParts ? `Conversation Context:\n${historyParts}\n\n` : ''}User Message: ${cleanMsg || 'حلل الملف/الصورة المرفقة بدقة (سواء كانت تصميماً أو نموذجاً تشغيلياً) وتعرّف على حقولها/تصميمها وأنشئ التعديل أو النموذج الكامل جاهزاً للاعتماد.'}${attachmentNote}`,
      });

      const formFieldSchema = {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          systemKey: { type: Type.STRING },
          label: { type: Type.STRING },
          category: { type: Type.STRING },
          align: { type: Type.STRING },
          fontSize: { type: Type.NUMBER },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          width: { type: Type.NUMBER },
          height: { type: Type.NUMBER },
          page: { type: Type.NUMBER },
        },
        required: ['key', 'label'],
      };

      const formDraftSchema = {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          category: { type: Type.STRING },
          format: { type: Type.STRING, description: "'html' or 'original'" },
          authority: { type: Type.STRING },
          country: { type: Type.STRING },
          notes: { type: Type.STRING },
          showInContextMenu: { type: Type.BOOLEAN },
          attachSourceFileIndex: { type: Type.NUMBER },
          htmlContent: { type: Type.STRING },
          fields: { type: Type.ARRAY, items: formFieldSchema },
        },
        required: ['name', 'category', 'format'],
      };

      const dashboardDraftSchema = {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          nameAr: { type: Type.STRING },
          scope: { type: Type.STRING },
          description: { type: Type.STRING },
          visibility: { type: Type.STRING },
          isDefault: { type: Type.BOOLEAN },
          widgets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                size: { type: Type.STRING },
              },
              required: ['id'],
            },
          },
        },
        required: ['name', 'widgets'],
      };

      const statusDraftSchema = {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          code: { type: Type.STRING },
          labelAr: { type: Type.STRING },
          labelEn: { type: Type.STRING },
          color: { type: Type.STRING },
        },
        required: ['id', 'labelAr', 'labelEn'],
      };

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: 'Clear, direct analysis, form field summary, design breakdown, or concise answer in Arabic (or English if requested). No unrequested service showcase menus.',
          },
          advice: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 short, practical engineering, UI/UX, or aviation ops tips relevant to the request.',
          },
          choices: {
            type: Type.ARRAY,
            description: 'Optional 0-3 clickable choices when offering implementation options.',
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                label: { type: Type.STRING },
                description: { type: Type.STRING },
                requiredPermission: {
                  type: Type.STRING,
                  description: "'ai.edit_design' or 'ai.edit_system'",
                },
                patchJson: {
                  type: Type.STRING,
                  description: 'JSON string of AeroOps settings keys/values to merge (use "{}" if none).',
                },
                customCss: {
                  type: Type.STRING,
                  description: 'Optional CSS string.',
                },
                formDraft: formDraftSchema,
                dashboardDraft: dashboardDraftSchema,
                statusDraft: statusDraftSchema,
                operationsJson: {
                  type: Type.STRING,
                  description: 'Optional JSON stringified array of additional operations.',
                },
              },
              required: ['id', 'label', 'description', 'patchJson'],
            },
          },
          hasProposedAction: {
            type: Type.BOOLEAN,
            description: 'True whenever an executable change/form/CSS/dashboard/system modification is prepared for confirmation.',
          },
          proposedAction: {
            type: Type.OBJECT,
            description: 'Full executable change payload when hasProposedAction is true.',
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              category: {
                type: Type.STRING,
                description: "'design' | 'css' | 'programming' | 'forms' | 'dashboard' | 'sections' | 'config'",
              },
              requiredPermission: {
                type: Type.STRING,
                description: "'ai.edit_design' or 'ai.edit_system'",
              },
              diff: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    key: { type: Type.STRING },
                    label: { type: Type.STRING },
                    from: { type: Type.STRING },
                    to: { type: Type.STRING },
                  },
                  required: ['key', 'label', 'from', 'to'],
                },
              },
              patchJson: {
                type: Type.STRING,
                description: 'JSON string of AeroOps settings object keys/values (use "{}" if none).',
              },
              customCss: {
                type: Type.STRING,
                description: 'Optional complete valid CSS string to inject.',
              },
              formDraft: formDraftSchema,
              dashboardDraft: dashboardDraftSchema,
              statusDraft: statusDraftSchema,
              navigateTab: { type: Type.STRING },
              operationsJson: {
                type: Type.STRING,
                description: 'Optional JSON stringified array of additional typed operations.',
              },
            },
          },
        },
        required: ['reply', 'hasProposedAction'],
      };

      const candidateModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];

      const callGeminiWithTimeout = (model: string, timeoutMs: number) =>
        new Promise<any>((resolve, reject) => {
          const timer = setTimeout(() => {
            const timeoutErr: any = new Error(
              'استغرق محرك الذكاء الاصطناعي وقتاً أطول من المعتاد. يرجى المحاولة مرة أخرى.'
            );
            timeoutErr.status = 504;
            timeoutErr.isTimeout = true;
            reject(timeoutErr);
          }, timeoutMs);

          const modelConfig: any = {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema,
          };

          // Optimize latency: gemini-3.1-flash-lite uses ThinkingLevel.MINIMAL; gemini-4-hydrogen uses ThinkingLevel.LOW
          if (model === 'gemini-3.1-flash-lite') {
            modelConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
          } else if (model === 'gemini-4-hydrogen') {
            modelConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }

          ai.models
            .generateContent({
              model,
              contents: [{ role: 'user', parts: userParts }],
              config: modelConfig,
            })
            .then((res) => {
              clearTimeout(timer);
              resolve(res);
            })
            .catch((err) => {
              clearTimeout(timer);
              reject(err);
            });
        });

      let response: any = null;
      let usedModel = 'gemini-3.1-flash-lite';
      let lastErr: any = null;
      const startedAt = Date.now();

      for (const modelToTry of candidateModels) {
        try {
          const remainingBudget = 62000 - (Date.now() - startedAt);
          if (remainingBudget < 4000) break;
          const perModelTimeout =
            modelToTry === 'gemini-3.1-flash-lite'
              ? Math.min(25000, remainingBudget)
              : Math.min(35000, remainingBudget);
          response = await callGeminiWithTimeout(modelToTry, perModelTimeout);
          usedModel = modelToTry;
          lastErr = null;
          break;
        } catch (callErr: any) {
          lastErr = callErr;
          console.info(`[AI System Architect] ${modelToTry} attempt note:`, callErr?.status || callErr?.code || 'transient_issue');
          // If quota exceeded (429 / RESOURCE_EXHAUSTED) or model timeout, try next model smoothly
        }
      }

      // If all cloud Gemini models hit quota or failed: engage Built-in Autonomous Engine immediately!
      if (!response) {
        const isQuota =
          lastErr?.status === 429 || /quota|RESOURCE_EXHAUSTED/i.test(lastErr?.message || '');
        const isTimeout = lastErr?.isTimeout || lastErr?.status === 504;
        const fallbackReason = isQuota ? 'quota_exceeded' : isTimeout ? 'timeout' : 'service_unavailable';
        console.info(`[AI System Architect] Cloud models unavailable or quota exceeded (${fallbackReason}); engaging Autonomous Free Engine...`);
        const localResp = generateAutonomousArchitectResponse({
          message: cleanMsg,
          attachments: safeAttachments,
          currentSettings,
          systemContext,
          permissions,
        });
        const customAdvice = Array.isArray(localResp.advice) ? [...localResp.advice] : [];
        if (isQuota) {
          customAdvice.unshift(
            'تنبيه: تم الوصول للحد الأقصى للحصة السحابية مؤقتاً (429 Quota Exceeded). تم التحويل تلقائياً إلى الذكاء الداخلي للمنظومة (المجاني 100%) لمتابعة العمل دون توقف، مع إمكانية إعادة المحاولة لاحقاً.'
          );
        } else if (isTimeout) {
          customAdvice.unshift(
            'تمت المعالجة عبر المحرك الذاتي الفوري لتفادي التأخير الزمني السحابي.'
          );
        }
        res.json({
          ...localResp,
          advice: customAdvice,
          fallbackTriggered: true,
          fallbackReason,
          quotaExceeded: isQuota,
          retryAfterSeconds: 3600,
        });
        return;
      }

      const rawText = (response.text || '').trim();
      if (!rawText) {
        const localResp = generateAutonomousArchitectResponse({
          message: cleanMsg,
          attachments: safeAttachments,
          currentSettings,
          systemContext,
          permissions,
        });
        res.json({
          ...localResp,
          fallbackTriggered: true,
          fallbackReason: 'empty_response',
          quotaExceeded: false,
        });
        return;
      }

      let parsedJson: any = null;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        const m = rawText.match(/\{[\s\S]*\}/);
        if (m) {
          parsedJson = JSON.parse(m[0]);
        }
      }

      if (!parsedJson || typeof parsedJson !== 'object') {
        const localResp = generateAutonomousArchitectResponse({
          message: cleanMsg,
          attachments: safeAttachments,
          currentSettings,
          systemContext,
          permissions,
        });
        res.json(localResp);
        return;
      }

      const safeParseJsonFlex = (val: any) => {
        if (!val) return null;
        if (typeof val === 'object') return val;
        if (typeof val !== 'string') return null;
        const trimmed = val.trim();
        if (!trimmed) return null;
        try {
          return JSON.parse(trimmed);
        } catch {
          try {
            const cleaned = trimmed.replace(/[\u0000-\u001F]+/g, ' ');
            return JSON.parse(cleaned);
          } catch {
            return null;
          }
        }
      };

      const safeParsePatch = (jsonStr?: any) => {
        const parsed = safeParseJsonFlex(jsonStr);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      };

      const buildOpsFromItem = (item: any): any[] => {
        const ops: any[] = [];
        const rawOps = safeParseJsonFlex(item?.operationsJson || item?.operations);
        if (Array.isArray(rawOps)) {
          for (const op of rawOps) {
            if (op && op.op) ops.push(op);
          }
        }
        if (item?.formDraft && typeof item.formDraft === 'object' && item.formDraft.name) {
          if (!ops.some((o) => o.op === 'create_or_update_form')) {
            ops.push({ op: 'create_or_update_form', form: item.formDraft });
          }
        }
        if (item?.dashboardDraft && typeof item.dashboardDraft === 'object' && item.dashboardDraft.name) {
          if (!ops.some((o) => o.op === 'create_or_update_dashboard')) {
            ops.push({ op: 'create_or_update_dashboard', dashboard: item.dashboardDraft });
          }
        }
        if (item?.statusDraft && typeof item.statusDraft === 'object' && item.statusDraft.id) {
          if (!ops.some((o) => o.op === 'upsert_aircraft_status')) {
            ops.push({ op: 'upsert_aircraft_status', status: item.statusDraft });
          }
        }
        if (item?.navigateTab && typeof item.navigateTab === 'string') {
          if (!ops.some((o) => o.op === 'navigate_tab')) {
            ops.push({ op: 'navigate_tab', tab: item.navigateTab });
          }
        }
        return ops;
      };

      const canApplyReqPerm = (reqPerm?: string, ops: any[] = []) => {
        const hasSystemOps = ops.some((o) =>
          [
            'create_or_update_form',
            'delete_form',
            'upsert_aircraft_status',
            'delete_aircraft_status',
            'update_flight_context_menu',
            'create_or_update_dashboard',
            'upsert_flight_position',
          ].includes(String(o?.op || ''))
        );
        if (reqPerm === 'ai.edit_system' || hasSystemOps) return canEditSystem;
        if (reqPerm === 'ai.edit_design') return canEditDesign;
        return canEditDesign || canEditSystem;
      };

      const normalizedChoices = (Array.isArray(parsedJson.choices) ? parsedJson.choices : [])
        .map((c: any) => {
          const patchObj =
            c.patch && typeof c.patch === 'object' && !Array.isArray(c.patch)
              ? c.patch
              : safeParsePatch(c.patchJson);
          const opsArr = buildOpsFromItem(c);
          if (Object.keys(patchObj).length === 0 && !c.customCss && opsArr.length === 0) {
            return null;
          }
          return {
            id: String(c.id || `opt_${Math.random().toString(36).slice(2, 7)}`),
            label: String(c.label || ''),
            description: String(c.description || ''),
            requiredPermission: c.requiredPermission || 'ai.edit_design',
            allowed: canApplyReqPerm(c.requiredPermission, opsArr),
            patch: patchObj,
            customCss: c.customCss || undefined,
            operations: opsArr,
          };
        })
        .filter(Boolean);

      let normalizedAction: any = null;
      if (parsedJson.proposedAction && (parsedJson.hasProposedAction !== false || parsedJson.proposedAction.patchJson || parsedJson.proposedAction.formDraft || parsedJson.proposedAction.dashboardDraft || parsedJson.proposedAction.statusDraft || parsedJson.proposedAction.customCss || parsedJson.proposedAction.operationsJson)) {
        const pa = parsedJson.proposedAction;
        const patchObj =
          pa.patch && typeof pa.patch === 'object' && !Array.isArray(pa.patch)
            ? pa.patch
            : safeParsePatch(pa.patchJson);
        const opsArr = buildOpsFromItem(pa);
        if (Object.keys(patchObj).length > 0 || pa.customCss || opsArr.length > 0) {
          normalizedAction = {
            title: String(pa.title || 'تعديل النظام'),
            description: String(pa.description || ''),
            category: String(pa.category || (opsArr.length > 0 ? 'programming' : 'design')),
            requiredPermission: pa.requiredPermission || 'ai.edit_design',
            allowed: canApplyReqPerm(pa.requiredPermission, opsArr),
            diff: Array.isArray(pa.diff) ? pa.diff : [],
            patch: patchObj,
            customCss: pa.customCss || undefined,
            operations: opsArr,
          };
        }
      }

      res.json({
        ok: true,
        source: usedModel,
        reply: String(parsedJson.reply || ''),
        advice: Array.isArray(parsedJson.advice) ? parsedJson.advice.filter(Boolean) : [],
        choices: normalizedChoices,
        proposedAction: normalizedAction,
      });
    } catch (err: any) {
      console.warn('[AI System Architect] Caught route exception, falling back to autonomous engine:', err?.message);
      try {
        const localResp = generateAutonomousArchitectResponse({
          message: String(req?.body?.message || ''),
          attachments: Array.isArray(req?.body?.attachments) ? req.body.attachments : [],
          currentSettings: req?.body?.currentSettings || {},
          systemContext: req?.body?.systemContext || {},
          permissions: req?.body?.permissions || {},
        });
        res.json(localResp);
      } catch (fallbackErr) {
        res.status(500).json({
          ok: false,
          error: 'فشل معالجة الطلب',
        });
      }
    }
  });

  // ── Crew Portal Voice AI Assistant (Department-Scoped RBAC + Multi-Turn Flight Draft + Forms Actions) ──
  app.post('/api/ai/voice-assistant', async (req, res) => {
    try {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          ok: false,
          error:
            'خدمة الذكاء الاصطناعي غير مهيأة حالياً (مفتاح الخادم غير متوفر).',
        });
        return;
      }

      const body = req.body || {};
      const message = String(body.message || '').trim().slice(0, 1200);
      const lang = body.lang === 'en' ? 'en' : 'ar';

      if (!message) {
        res.status(400).json({
          ok: false,
          error: lang === 'en' ? 'Please speak or type a command.' : 'يرجى التحدث أو كتابة أمر واضح.',
        });
        return;
      }

      const rawPerms = body.permissions && typeof body.permissions === 'object' ? body.permissions : {};
      const perms = {
        canUse: rawPerms.canUse === true,
        canCrew: rawPerms.canCrew === true,
        canWeather: rawPerms.canWeather === true,
        canDispatch: rawPerms.canDispatch === true,
        canHandling: rawPerms.canHandling === true,
        canFtl: rawPerms.canFtl === true,
        canForms: rawPerms.canForms === true,
        canFormsDownload: rawPerms.canFormsDownload === true,
        canFormsWhatsApp: rawPerms.canFormsWhatsApp === true,
        canSeeFleet: rawPerms.canSeeFleet === true,
        canSeeCrewDocs: rawPerms.canSeeCrewDocs === true,
      };

      if (!perms.canUse) {
        res.status(403).json({
          ok: false,
          error:
            lang === 'en'
              ? 'You do not have permission to use the Voice AI Assistant (portal.voice_ai).'
              : 'لا تملك صلاحية استخدام المساعد الصوتي الذكي (portal.voice_ai).',
        });
        return;
      }

      // Sanitize incoming partial flight draft for multi-turn creation
      const cleanIcao = (v: unknown) =>
        String(v || '')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 4);
      const cleanDate = (v: unknown) => {
        const s = String(v || '').trim();
        return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
      };
      const cleanTime = (v: unknown) => {
        const s = String(v || '').trim();
        const m = s.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
        return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
      };
      const ALLOWED_NATURES = new Set([
        'commercial',
        'charter',
        'private',
        'ferry',
        'training',
        'cargo',
        'medical',
        'positioning',
        'vip',
      ]);
      const ALLOWED_STATUSES = new Set([
        'SCHEDULED',
        'CONFIRMED',
        'ON_TIME',
        'DELAYED',
        'ACTIVE',
      ]);

      const incomingDraft = body.draftFlight && typeof body.draftFlight === 'object' ? body.draftFlight : {};
      const sanitizeDraft = (d: any) => {
        const nature = String(d?.flightNature || '').toLowerCase().trim();
        const status = String(d?.status || 'SCHEDULED').toUpperCase().trim();
        const paxNum = Number(d?.pax);
        return {
          flightNo: String(d?.flightNo || '').toUpperCase().replace(/[^A-Z0-9\-/ ]/g, '').trim().slice(0, 20),
          date: cleanDate(d?.date),
          dep: cleanIcao(d?.dep),
          arr: cleanIcao(d?.arr),
          std: cleanTime(d?.std),
          sta: cleanTime(d?.sta),
          acft: String(d?.acft || '').toUpperCase().replace(/[^A-Z0-9\-]/g, '').trim().slice(0, 16),
          pax: Number.isFinite(paxNum) && paxNum >= 0 ? Math.min(600, Math.round(paxNum)) : 0,
          flightNature: ALLOWED_NATURES.has(nature) ? nature : '',
          status: ALLOWED_STATUSES.has(status) ? status : 'SCHEDULED',
          notes: String(d?.notes || '').trim().slice(0, 300),
        };
      };

      const safeDraft = sanitizeDraft(incomingDraft);

      // Sanitize active form draft for multi-turn voice form filling
      const sanitizeFormKey = (v: unknown) =>
        String(v || '')
          .replace(/[^A-Za-z0-9_.\-]/g, '')
          .slice(0, 48);
      const sanitizeFormVal = (v: unknown) =>
        String(v ?? '')
          .replace(/[<>]/g, '')
          .trim()
          .slice(0, 200);

      const rawFormDraft =
        body.activeFormDraft && typeof body.activeFormDraft === 'object'
          ? body.activeFormDraft
          : null;
      const safeFormDraft = rawFormDraft
        ? {
            formKey: sanitizeFormKey(rawFormDraft.formKey),
            formName: String(rawFormDraft.formName || '').slice(0, 100),
            flightId: String(rawFormDraft.flightId || '').slice(0, 60),
            flightNo: String(rawFormDraft.flightNo || '').toUpperCase().slice(0, 20),
            fields: Array.isArray(rawFormDraft.fields)
              ? rawFormDraft.fields
                  .slice(0, 40)
                  .filter((fld: any) => fld && sanitizeFormKey(fld.key))
                  .map((fld: any) => ({
                    key: sanitizeFormKey(fld.key),
                    label: String(fld.label || fld.key || '').slice(0, 80),
                    value: sanitizeFormVal(fld.value),
                    required: fld.required !== false,
                  }))
              : [],
          }
        : null;

      // Auto-detect Arabic vs English in the spoken/typed command so voice works seamlessly in BOTH languages
      const hasArabic = /[\u0600-\u06FF]/.test(message);
      const hasLatin = /[A-Za-z]{2,}/.test(message);
      const replyLang: 'ar' | 'en' = hasArabic
        ? 'ar'
        : hasLatin
        ? 'en'
        : lang;

      // Keep only short recent history (max 6 turns, safe text)
      const history = Array.isArray(body.conversation)
        ? body.conversation
            .slice(-6)
            .filter((t: any) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string')
            .map((t: any) => ({
              role: t.role,
              text: String(t.text).slice(0, 400),
            }))
        : [];

      const ctx = body.contextSummary && typeof body.contextSummary === 'object' ? body.contextSummary : {};
      const todayIso = String(ctx.today || new Date().toISOString().slice(0, 10));
      const userName = String(ctx.userName || '').slice(0, 80);
      const userRole = String(ctx.userRole || '').slice(0, 60);
      const availableFleet = Array.isArray(ctx.fleetRegs)
        ? ctx.fleetRegs.slice(0, 40).map((r: any) => String(r).toUpperCase().slice(0, 16))
        : [];
      const upcomingFlights = Array.isArray(ctx.upcomingFlights)
        ? ctx.upcomingFlights.slice(0, 15).map((f: any) => ({
            id: String(f?.id || '').slice(0, 60),
            flightNo: String(f?.flightNo || '').slice(0, 20),
            dep: cleanIcao(f?.dep),
            arr: cleanIcao(f?.arr),
            std: String(f?.std || '').slice(0, 20),
            sta: String(f?.sta || '').slice(0, 20),
            acft: String(f?.acft || '').slice(0, 16),
            status: String(f?.status || '').slice(0, 20),
          }))
        : [];
      const availableForms = Array.isArray(ctx.availableForms)
        ? ctx.availableForms.slice(0, 30).map((fm: any) => ({
            id: String(fm?.id || '').slice(0, 80),
            name: String(fm?.name || '').slice(0, 100),
            category: String(fm?.category || '').slice(0, 40),
          }))
        : [];
      const crewNames = Array.isArray(ctx.crewNames)
        ? ctx.crewNames.slice(0, 40).map((n: any) => String(n).slice(0, 80))
        : [];

      const systemInstruction = `You are the AeroOps Crew Portal Bilingual Voice AI Assistant.
You fully understand voice/text commands in BOTH Arabic (العربية) AND English (including mixed aviation terms like METAR, ICAO codes, GenDec, STD, STA, PAX, handling agent, permit number).
ALWAYS respond concisely, naturally, and voice-friendly in ${replyLang === 'en' ? 'English' : 'Arabic'} (matching the language the user just spoke/typed).
Today's UTC date is: ${todayIso}.
Current user: ${userName || 'Crew'} (Role: ${userRole || 'user'}).

STRICT DEPARTMENT PERMISSIONS FOR THIS USER:
${JSON.stringify(perms)}

RULEBOOK — FOLLOW STRICTLY:
1. If user requests an action whose permission flag is false -> set intent="denied", readyToCreate=false, and politely explain which permission is missing.
2. query_flight (requires canCrew=true): When asking about upcoming/scheduled/assigned flight details, departure/arrival airports, time, aircraft, or flight number. Extract flightNo if mentioned.
3. query_metar (requires canWeather=true): When asking for METAR, weather, winds, visibility, QNH, temperature, or flight category at an airport. Always extract 4-letter ICAO in airportCode (convert common Libyan/regional/major names: Tripoli/Mitiga=HLLM, Tripoli Intl=HLLT, Benina/Benghazi=HLLB, Misrata=HLMS, Sebha=HLLS, Labraq=HLLQ, Tobruk=HLGD, Tunis=DTTA, Cairo=HECA, Istanbul=LTFM, Dubai=OMDB, Malta=LMML, Rome=LIRF, Paris=LFPB/LFPG, London=EGLL/EGGW, Amman=OJAI, Jeddah=OEJN, Riyadh=OERK, Doha=OTHH). If no airport is mentioned, use "" and ask which airport ICAO or refer to their next flight's departure/arrival airport from upcomingFlights.
4. query_airport (requires canWeather=true OR canCrew=true): General info about departure/arrival airport of a flight or specified ICAO.
5. query_ftl (requires canFtl=true): Duty limits, flight hours, remaining FDP, rest compliance.
6. query_handling (requires canHandling=true): Ground handling/services status, fueling, cleaning, GPU, stairs, turnaround for a flight. Extract flightNo if given.
7. query_forms (requires canForms=true): When user wants to extract, list, view, preview, download, print, or send on WhatsApp any flight form (General Declaration / GD / الجي دي, Journey Log / سجل الرحلة, Permit Request / تصريح, Crew Allowance / بدلات الطاقم, or any form in availableForms) WITHOUT specifying field values to fill.
   - Extract flightNo (if mentioned; otherwise "").
   - Set formType to one of: "gendec", "journey_log", "permit", "crew_allowance", "custom", or "all".
   - If asking for a specific custom form by name, set formQuery to its name/keyword.
   - Set formAction to: "whatsapp", "download", "view", or "list".
   - If formAction="download" and !canFormsDownload, or formAction="whatsapp" and !canFormsWhatsApp, politely note the missing action permission inside reply while still allowing allowed actions.
8. fill_form (requires canForms=true): When the user wants to FILL / COMPLETE / PREPARE fields inside a flight form (or is responding with missing form field values for the activeFormDraft below!).
   - Examples AR: "عبّي نموذج التصريح للرحلة القادمة الوكيل الأرضي سويسبورت ونقطة الدخول LOSUL", "رقم التصريح 4410 والغرض خاص".
   - Examples EN: "Fill the permit form: handling agent Swissport, entry point LOSUL, permit number 4410", "Set passengers to 12 and cargo 350".
   - Also trigger fill_form if activeFormDraft is non-null AND the user provides values for any empty/editable fields in activeFormDraft!
   - Populate formFieldUpdates as an array of { key, value } matching the exact field keys from activeFormDraft (if activeFormDraft is present) OR standard AeroOps keys (handlingAgent, entryPoint, exitPoint, atsRoute, permitNo, purpose, receivingParty, billingAddress, contactPerson, preparedBy, pax, cargo, baggage, blockFuel, fuelUsed, fuelRemaining, delayCode, jlRemarks, notes, permitsNotes).
   - Also set formType (e.g. "gendec", "journey_log", "permit", "crew_allowance", "custom") and formQuery / flightNo if mentioned, and formAction ("view" / "download" / "whatsapp" / "list") if the user also requested viewing/downloading/sending after filling!
   - Check which required fields in activeFormDraft remain empty AFTER applying formFieldUpdates.
   - If ANY required fields remain empty, list those missing field labels clearly in "reply" in ${replyLang === 'en' ? 'English' : 'Arabic'} and ask the user to speak or type them!
   - If ALL required fields are filled, confirm the form is ready to View, Download PDF, or send on WhatsApp!
9. query_fleet_docs (requires canSeeFleet=true): When the user asks for aircraft/fleet information, status, certificate expiry, or documents/files (e.g. "أعطني مستندات الطائرة 5A-...", "شهادات الأسطول", "Show aircraft documents / airworthiness / insurance / COA for 5A-..."). Extract aircraftReg (registration/tail if mentioned; else "").
10. query_crew_docs (requires canSeeCrewDocs=true): When the user asks for crew member information, license/medical/passport expiry, or uploaded certificates/documents (e.g. "مستندات الطيار...", "جواز ورخصة الكابتن...", "Show my certificates / crew docs / passport"). Extract crewName (name or empNo if mentioned; else "" for current user).
11. create_flight (requires canDispatch=true): When creating/adding a new flight (e.g. "أضف رحلة من مصراتة إلى اسطنبول غداً الساعة 10 صباحاً" or "Add flight from HLLM to LTFM tomorrow at 10:00" or supplying missing details in follow-up turns).
   - ALWAYS start from existing draftFlight (${JSON.stringify(safeDraft)}) and MERGE newly provided fields. NEVER wipe already filled fields!
   - Parse relative dates ("اليوم"/today -> ${todayIso}, "غداً"/tomorrow -> add 1 day to ${todayIso}).
   - Convert 12-hour spoken Arabic/English times to 24-hour HH:MM.
   - Convert airport names/cities to 4-letter ICAO codes.
   - Required fields to create a flight: ["flightNo", "date", "dep", "arr", "std", "acft"].
   - If ANY required field is missing: set readyToCreate=false and in "reply" clearly list the missing fields in ${replyLang === 'en' ? 'English' : 'Arabic'} and ask the user to say them now!
   - If ALL 6 required fields are present: set readyToCreate=true and confirm the flight summary asking the user to press the Save/Confirm button.

REFERENCE CONTEXT (live snapshot):
- Available Fleet Registrations: ${JSON.stringify(availableFleet)}
- Crew Names: ${JSON.stringify(crewNames)}
- Upcoming Flights: ${JSON.stringify(upcomingFlights)}
- Available Operational Forms: ${JSON.stringify(availableForms)}
- Active Form Being Filled (activeFormDraft): ${JSON.stringify(safeFormDraft)}
- Recent Conversation: ${JSON.stringify(history)}`;

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: systemInstruction,
        input: message,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              intent: {
                type: 'string',
                enum: [
                  'query_flight',
                  'query_metar',
                  'query_airport',
                  'query_ftl',
                  'query_handling',
                  'query_forms',
                  'fill_form',
                  'query_fleet_docs',
                  'query_crew_docs',
                  'create_flight',
                  'clarify',
                  'denied',
                  'general',
                ],
              },
              reply: { type: 'string' },
              airportCode: { type: 'string' },
              flightNo: { type: 'string' },
              aircraftReg: { type: 'string' },
              crewName: { type: 'string' },
              formType: {
                type: 'string',
                enum: ['gendec', 'journey_log', 'permit', 'crew_allowance', 'custom', 'all', ''],
              },
              formQuery: { type: 'string' },
              formAction: {
                type: 'string',
                enum: ['view', 'download', 'whatsapp', 'list', ''],
              },
              formFieldUpdates: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    value: { type: 'string' },
                  },
                  required: ['key', 'value'],
                },
              },
              flightDraft: {
                type: 'object',
                properties: {
                  flightNo: { type: 'string' },
                  date: { type: 'string' },
                  dep: { type: 'string' },
                  arr: { type: 'string' },
                  std: { type: 'string' },
                  sta: { type: 'string' },
                  acft: { type: 'string' },
                  pax: { type: 'number' },
                  flightNature: { type: 'string' },
                  status: { type: 'string' },
                  notes: { type: 'string' },
                },
                required: [
                  'flightNo',
                  'date',
                  'dep',
                  'arr',
                  'std',
                  'sta',
                  'acft',
                  'pax',
                  'flightNature',
                  'status',
                  'notes',
                ],
              },
              missingFields: {
                type: 'array',
                items: { type: 'string' },
              },
              readyToCreate: { type: 'boolean' },
            },
            required: [
              'intent',
              'reply',
              'airportCode',
              'flightNo',
              'aircraftReg',
              'crewName',
              'formType',
              'formQuery',
              'formAction',
              'formFieldUpdates',
              'flightDraft',
              'missingFields',
              'readyToCreate',
            ],
          },
        },
      });

      const rawText = String(interaction?.output_text || '').trim();
      if (!rawText) {
        res.status(502).json({
          ok: false,
          error: replyLang === 'en' ? 'Empty response from AI model.' : 'تم استلام استجابة فارغة من نموذج الذكاء الاصطناعي.',
        });
        return;
      }

      let parsed: any;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (!match) {
          res.status(502).json({
            ok: false,
            error: replyLang === 'en' ? 'Invalid structured response from AI.' : 'تعذر تحليل استجابة الذكاء الاصطناعي.',
          });
          return;
        }
        parsed = JSON.parse(match[0]);
      }

      // Server-side RBAC double-check & draft sanitization
      let finalIntent = String(parsed.intent || 'general');
      let finalReply = String(parsed.reply || '').trim();

      const mergedDraft = sanitizeDraft({
        ...safeDraft,
        ...(parsed.flightDraft && typeof parsed.flightDraft === 'object' ? parsed.flightDraft : {}),
      });
      for (const k of ['flightNo', 'date', 'dep', 'arr', 'std', 'sta', 'acft', 'flightNature', 'notes'] as const) {
        if (!mergedDraft[k] && safeDraft[k]) {
          (mergedDraft as any)[k] = safeDraft[k];
        }
      }
      if (!mergedDraft.pax && safeDraft.pax) mergedDraft.pax = safeDraft.pax;

      const requiredKeys = ['flightNo', 'date', 'dep', 'arr', 'std', 'acft'] as const;
      const computedMissing = requiredKeys.filter((k) => !mergedDraft[k]);

      // Sanitize formFieldUpdates
      const cleanFormUpdates: Array<{ key: string; value: string }> = Array.isArray(parsed.formFieldUpdates)
        ? parsed.formFieldUpdates
            .slice(0, 30)
            .filter((u: any) => u && sanitizeFormKey(u.key) && sanitizeFormVal(u.value) !== '')
            .map((u: any) => ({
              key: sanitizeFormKey(u.key),
              value: sanitizeFormVal(u.value),
            }))
        : [];

      // Server-side check of remaining missing fields when activeFormDraft is present
      let missingFormFields: string[] = [];
      let readyToExportForm = false;
      if (finalIntent === 'fill_form' && safeFormDraft && perms.canForms) {
        const updateMap = new Map<string, string>(
          cleanFormUpdates.map((u: { key: string; value: string }) => [u.key.toLowerCase(), u.value])
        );
        missingFormFields = safeFormDraft.fields
          .filter((f: { key: string; label: string; value: string; required: boolean }) => {
            const updatedVal = updateMap.get(f.key.toLowerCase());
            const effective = updatedVal !== undefined ? updatedVal : f.value;
            return f.required && !String(effective || '').trim();
          })
          .map((f: { key: string }) => f.key);
        readyToExportForm = missingFormFields.length === 0;
      }

      if (finalIntent === 'create_flight' && !perms.canDispatch) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, creating new flights by voice requires Dispatch permission (portal.voice_ai_dispatch).'
            : 'عذراً، إضافة رحلات جديدة عبر الأوامر الصوتية تتطلب صلاحية الترحيل الجوي (portal.voice_ai_dispatch).';
      } else if ((finalIntent === 'query_forms' || finalIntent === 'fill_form') && !perms.canForms) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, extracting or filling flight forms requires Forms Voice permission (portal.voice_ai_forms).'
            : 'عذراً، إخراج أو تعبئة نماذج الرحلة بالأوامر الصوتية تتطلب صلاحية نماذج الرحلة (portal.voice_ai_forms).';
      } else if (finalIntent === 'query_metar' && !perms.canWeather) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, weather & METAR queries require Weather Voice permission (portal.voice_ai_weather).'
            : 'عذراً، الاستعلام عن الطقس وميتار يتطلب صلاحية الطقس (portal.voice_ai_weather).';
      } else if (finalIntent === 'query_flight' && !perms.canCrew) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, flight queries require Crew Voice permission (portal.voice_ai_crew).'
            : 'عذراً، الاستعلام عن تفاصيل الرحلات يتطلب صلاحية الطاقم (portal.voice_ai_crew).';
      } else if (finalIntent === 'query_handling' && !perms.canHandling) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, ground handling queries require Handling Voice permission (portal.voice_ai_handling).'
            : 'عذراً، الاستعلام عن الخدمات الأرضية يتطلب صلاحية الخدمات الأرضية (portal.voice_ai_handling).';
      } else if (finalIntent === 'query_ftl' && !perms.canFtl) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, FTL queries require FTL Voice permission (portal.voice_ai_ftl).'
            : 'عذراً، الاستعلام عن حدود FTL يتطلب صلاحية قسم FTL (portal.voice_ai_ftl).';
      } else if (finalIntent === 'query_fleet_docs' && !perms.canSeeFleet) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, viewing fleet & aircraft documents requires Fleet access permission.'
            : 'عذراً، عرض معلومات ومستندات الأسطول والطائرات يتطلب صلاحية الوصول للأسطول.';
      } else if (finalIntent === 'query_crew_docs' && !perms.canSeeCrewDocs) {
        finalIntent = 'denied';
        finalReply =
          replyLang === 'en'
            ? 'Sorry, viewing crew documents requires Crew access permission.'
            : 'عذراً، عرض معلومات ومستندات الأطقم يتطلب صلاحية الوصول للأطقم.';
      }

      const readyToCreate =
        finalIntent === 'create_flight' && perms.canDispatch && computedMissing.length === 0;

      res.json({
        ok: true,
        intent: finalIntent,
        reply: finalReply,
        replyLang,
        airportCode: cleanIcao(parsed.airportCode),
        flightNo: String(parsed.flightNo || '').toUpperCase().trim().slice(0, 20),
        aircraftReg: String(parsed.aircraftReg || '').toUpperCase().replace(/[^A-Z0-9\-]/g, '').trim().slice(0, 16),
        crewName: String(parsed.crewName || '').trim().slice(0, 80),
        formType: String(parsed.formType || '').trim(),
        formQuery: String(parsed.formQuery || '').trim().slice(0, 80),
        formAction: String(parsed.formAction || '').trim(),
        formFieldUpdates: finalIntent === 'fill_form' && perms.canForms ? cleanFormUpdates : [],
        missingFormFields: finalIntent === 'fill_form' && perms.canForms ? missingFormFields : [],
        readyToExportForm,
        flightDraft: finalIntent === 'create_flight' ? mergedDraft : safeDraft,
        missingFields: finalIntent === 'create_flight' ? computedMissing : [],
        readyToCreate,
      });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 0);
      if (status === 429) {
        res.status(429).json({
          ok: false,
          error: 'تم تجاوز حد الطلبات مؤقتاً، يرجى المحاولة بعد لحظات.',
        });
        return;
      }
      if (status === 401 || status === 403) {
        res.status(status).json({
          ok: false,
          error: 'خطأ في مصادقة خدمة الذكاء الاصطناعي على الخادم.',
        });
        return;
      }
      res.status(500).json({
        ok: false,
        error: err?.message ? `خطأ في المساعد الصوتي: ${String(err.message).slice(0, 180)}` : 'فشل معالجة الأمر الصوتي.',
      });
    }
  });

  // Serve the company logo as a clean, same-origin PNG for Android Chrome, WebAPK, iOS, and PWA icons
  app.get(
    [
      '/api/app-logo.png',
      '/apple-touch-icon.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-512x512.png',
    ],
    async (req, res, next) => {
      try {
        const sizeParam = Number(req.query.size);
        const targetSize =
          sizeParam === 192 || req.path.includes('192') ? 192 : 512;
        const pngBuf = await getCompanyLogoPng(targetSize);
        if (pngBuf && pngBuf.length > 50) {
          res.setHeader('Content-Type', 'image/png');
          res.setHeader(
            'Cache-Control',
            'public, max-age=86400, stale-while-revalidate=604800'
          );
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.send(pngBuf);
          return;
        }
      } catch (e) {
        // Fallback to static public assets
      }
      next();
    }
  );

  // Dynamic PWA manifest route (handles both /manifest.json and /api/manifest.json)
  app.get(['/api/manifest.json', '/manifest.json'], async (_req, res) => {
    try {
      const result = await fetchSheetCached('sheet=Settings').catch(() => ({}));
      const settings =
        result?.ok && Array.isArray(result.data) && result.data[0]
          ? result.data[0]
          : {};

      const companyName = String(settings.companyName || '').trim();
      const companyNameAr = String(settings.companyNameAr || '').trim();
      const operatorCode = String(settings.operatorCode || '').trim().toUpperCase();

      // Construct app name with Operator Code & Company Names (No AeroOps default)
      const baseTitle = companyName || companyNameAr || 'Flight Operations';
      const appName = operatorCode ? `${baseTitle} (${operatorCode})` : baseTitle;

      // Short Name: Operator Code or short company name (<= 12 chars)
      let shortName = operatorCode || companyName || companyNameAr || 'Flight Ops';
      if (shortName.length > 12) {
        shortName = operatorCode || shortName.slice(0, 12).trim();
      }

      // Always point to same-origin PNG icons so Android WebAPK minting and Chrome install ALWAYS succeed
      const icons = [
        {
          src: '/api/app-logo.png?size=192',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/api/app-logo.png?size=512',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/api/app-logo.png?size=512',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
      ];

      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.json({
        id: '/',
        name: appName,
        short_name: shortName,
        description: `${appName} — Flight Operations Management System.`,
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#0f172a',
        theme_color: '#1e40af',
        icons,
      });
    } catch {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.sendFile(path.join(__dirname, 'public/manifest.json'));
    }
  });

  // Serve pdfjs-dist worker, cmaps & standard_fonts cleanly without Vite ?import rewriting
  const pdfjsDistDir = path.join(__dirname, 'node_modules/pdfjs-dist');
  app.get('/api/pdfjs/pdf.worker.min.mjs', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(path.join(pdfjsDistDir, 'legacy/build/pdf.worker.min.mjs'));
  });
  app.use(
    '/api/pdfjs/cmaps',
    express.static(path.join(pdfjsDistDir, 'cmaps'), { maxAge: '1d' })
  );
  app.use(
    '/api/pdfjs/standard_fonts',
    express.static(path.join(pdfjsDistDir, 'standard_fonts'), { maxAge: '1d' })
  );

  // ═══════════════════════════════════════════════════════════
  // Secure Cross-Device QR / Barcode Desktop Login Relay
  // ═══════════════════════════════════════════════════════════
  interface QrLoginSession {
    sessionId: string;
    pollSecret: string;
    nonce: string;
    pairCode: string;
    status: 'PENDING' | 'APPROVED';
    createdAt: number;
    expiresAt: number;
    failedAttempts: number;
    approvedUserRef?: { id: string; username: string; email: string };
  }

  const QR_SESSION_TTL_MS = 120 * 1000; // 2 minutes
  const QR_MAX_SESSIONS = 500;
  const qrSessions = new Map<string, QrLoginSession>();
  const qrRateLimits = new Map<string, { count: number; resetAt: number }>();

  const safeEqualStr = (a: string, b: string): boolean => {
    const ba = Buffer.from(String(a || ''), 'utf8');
    const bb = Buffer.from(String(b || ''), 'utf8');
    if (ba.length !== bb.length || ba.length === 0) return false;
    return crypto.timingSafeEqual(ba, bb);
  };

  const cleanupQrSessions = () => {
    const now = Date.now();
    for (const [k, s] of qrSessions.entries()) {
      if (s.expiresAt <= now) qrSessions.delete(k);
    }
    for (const [ip, rec] of qrRateLimits.entries()) {
      if (rec.resetAt <= now) qrRateLimits.delete(ip);
    }
  };

  const checkQrRateLimit = (req: express.Request, bucket: string, maxReq: number, windowMs = 60_000): boolean => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    const key = `${bucket}:${ip}`;
    const now = Date.now();
    const cur = qrRateLimits.get(key);
    if (!cur || cur.resetAt <= now) {
      qrRateLimits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (cur.count >= maxReq) return false;
    cur.count += 1;
    return true;
  };

  const isSheetUserActive = (v: any): boolean => {
    if (v === true || v === 1 || v === undefined || v === null || v === '') return true;
    const s = String(v).toLowerCase().trim();
    return s === 'true' || s === '1' || s === 'yes' || s === 'active';
  };

  const lookupVerifiedSheetUser = async (ref: { id?: string; username?: string; email?: string }) => {
    const normId = String(ref.id || '').trim();
    const normUser = String(ref.username || '').trim().toLowerCase();
    const normEmail = String(ref.email || '').trim().toLowerCase();
    if (!normId && !normUser && !normEmail) return null;

    const findMatch = (rows: any[]) =>
      rows.find((u: any) => {
        if (!u || typeof u !== 'object') return false;
        const uid = String(u.id ?? '').trim();
        const un = String(u.username ?? '').trim().toLowerCase();
        const em = String(u.email ?? '').trim().toLowerCase();
        if (normId && uid && uid === normId) return true;
        if (normUser && un && un === normUser) return true;
        if (normEmail && em && em === normEmail) return true;
        return false;
      }) || null;

    const tryFetch = async (forceFresh: boolean) => {
      try {
        const resObj = await fetchSheetCached('sheet=Users', forceFresh);
        const rows = Array.isArray(resObj?.data) ? resObj.data : [];
        return findMatch(rows);
      } catch {
        return null;
      }
    };

    let matched = await tryFetch(false);
    if (!matched) {
      matched = await tryFetch(true);
    }
    // Bootstrapped fallback accounts (matches App.tsx defaults if Users sheet is momentarily unreachable)
    if (!matched && normUser === 'adam' && normEmail === '123adam133@gmail.com') {
      matched = {
        id: 'admin-bootstrapped',
        username: 'adam',
        fullName: 'System Admin',
        email: '123adam133@gmail.com',
        role: 'superAdmin',
        perms: ['*'],
        active: true,
      };
    }
    return matched;
  };

  const parseQrPayloadStr = (raw: string): { sessionId: string; nonce: string } | null => {
    const text = String(raw || '').trim();
    const m = text.match(/^AEROOPS_QR:([a-f0-9]{24,64}):([a-f0-9]{24,64})$/i);
    if (!m) return null;
    return { sessionId: m[1].toLowerCase(), nonce: m[2].toLowerCase() };
  };

  // 1) Desktop creates a short-lived QR login challenge
  app.post('/api/qr-login/create', (req, res) => {
    cleanupQrSessions();
    if (!checkQrRateLimit(req, 'create', 25, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many QR requests. Please wait a moment.' });
      return;
    }
    if (qrSessions.size >= QR_MAX_SESSIONS) {
      const oldestKey = qrSessions.keys().next().value;
      if (oldestKey) qrSessions.delete(oldestKey);
    }

    const sessionId = crypto.randomBytes(16).toString('hex');
    const pollSecret = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(16).toString('hex');
    const pairCode = String(crypto.randomInt(100000, 1000000));
    const now = Date.now();
    const expiresAt = now + QR_SESSION_TTL_MS;

    qrSessions.set(sessionId, {
      sessionId,
      pollSecret,
      nonce,
      pairCode,
      status: 'PENDING',
      createdAt: now,
      expiresAt,
      failedAttempts: 0,
    });

    res.json({
      ok: true,
      sessionId,
      pollSecret,
      pairCode,
      qrPayload: `AEROOPS_QR:${sessionId}:${nonce}`,
      expiresAt,
    });
  });

  // 2) Authenticated mobile device approves the desktop QR session
  app.post('/api/qr-login/approve', async (req, res) => {
    try {
      cleanupQrSessions();
      if (!checkQrRateLimit(req, 'approve', 20, 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many attempts. Please wait a moment.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const qrPayload = typeof body.qrPayload === 'string' ? body.qrPayload.trim() : '';
      const pairCodeInput = typeof body.pairCode === 'string' ? body.pairCode.replace(/\D/g, '').slice(0, 6) : '';
      const userId = typeof body.userId === 'string' || typeof body.userId === 'number' ? String(body.userId).trim().slice(0, 128) : '';
      const username = typeof body.username === 'string' ? body.username.trim().slice(0, 128) : '';
      const email = typeof body.email === 'string' ? body.email.trim().slice(0, 254) : '';

      if (!userId && !username && !email) {
        res.status(401).json({ ok: false, error: 'يجب تسجيل الدخول في الهاتف أولاً للموافقة' });
        return;
      }

      let targetSession: QrLoginSession | null = null;
      if (qrPayload) {
        const parsed = parseQrPayloadStr(qrPayload);
        if (!parsed) {
          res.status(400).json({ ok: false, error: 'رمز الباركود غير صالح' });
          return;
        }
        const cand = qrSessions.get(parsed.sessionId);
        if (!cand || cand.expiresAt <= Date.now() || cand.status !== 'PENDING') {
          res.status(404).json({ ok: false, error: 'انتهت صلاحية الباركود، يرجى تحديثه على الدسكتوب' });
          return;
        }
        if (!safeEqualStr(cand.nonce, parsed.nonce)) {
          cand.failedAttempts += 1;
          if (cand.failedAttempts >= 5) qrSessions.delete(cand.sessionId);
          res.status(403).json({ ok: false, error: 'رمز التحقق غير متطابق' });
          return;
        }
        targetSession = cand;
      } else if (pairCodeInput.length === 6) {
        if (!checkQrRateLimit(req, 'pair_attempt', 8, 120_000)) {
          res.status(429).json({ ok: false, error: 'محاولات كثيرة، يرجى استخدام مسح الباركود أو الانتظار دقيقتين' });
          return;
        }
        for (const cand of qrSessions.values()) {
          if (cand.status === 'PENDING' && cand.expiresAt > Date.now() && safeEqualStr(cand.pairCode, pairCodeInput)) {
            targetSession = cand;
            break;
          }
        }
        if (!targetSession) {
          res.status(404).json({ ok: false, error: 'رمز الربط غير صحيح أو منتهي الصلاحية' });
          return;
        }
      } else {
        res.status(400).json({ ok: false, error: 'يرجى مسح الباركود أو إدخال رمز الربط المكوّن من 6 أرقام' });
        return;
      }

      // Verify user exists & is active on the server (never trust client-sent role/permissions)
      const matched = await lookupVerifiedSheetUser({ id: userId, username, email });
      if (!matched) {
        res.status(404).json({ ok: false, error: 'تعذر التحقق من الحساب في سجل المستخدمين' });
        return;
      }
      if (!isSheetUserActive(matched.active)) {
        res.status(403).json({ ok: false, error: 'هذا الحساب غير مفعّل' });
        return;
      }

      targetSession.status = 'APPROVED';
      targetSession.nonce = ''; // burn nonce immediately
      targetSession.pairCode = ''; // burn pairing code immediately
      targetSession.approvedUserRef = {
        id: String(matched.id ?? ''),
        username: String(matched.username ?? ''),
        email: String(matched.email ?? ''),
      };

      res.json({
        ok: true,
        approved: true,
        accountName: String(matched.fullName || matched.username || ''),
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'QR approval failed' });
    }
  });

  // 3) Desktop polls status using POST + pollSecret (one-time consumption on approval)
  app.post('/api/qr-login/status', async (req, res) => {
    try {
      cleanupQrSessions();
      if (!checkQrRateLimit(req, 'status', 120, 60_000)) {
        res.status(429).json({ ok: false, error: 'Polling too fast' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim().toLowerCase() : '';
      const pollSecret = typeof body.pollSecret === 'string' ? body.pollSecret.trim().toLowerCase() : '';
      if (!sessionId || !pollSecret) {
        res.status(400).json({ ok: false, error: 'Missing session parameters' });
        return;
      }

      const session = qrSessions.get(sessionId);
      if (!session || session.expiresAt <= Date.now()) {
        if (session) qrSessions.delete(sessionId);
        res.json({ ok: true, status: 'EXPIRED' });
        return;
      }

      if (!safeEqualStr(session.pollSecret, pollSecret)) {
        res.status(403).json({ ok: false, error: 'Invalid session secret' });
        return;
      }

      if (session.status === 'PENDING') {
        res.json({ ok: true, status: 'PENDING', expiresAt: session.expiresAt });
        return;
      }

      if (session.status === 'APPROVED' && session.approvedUserRef) {
        const ref = session.approvedUserRef;
        // Consume immediately so the token cannot be replayed
        qrSessions.delete(sessionId);

        const matched = await lookupVerifiedSheetUser(ref);
        if (!matched || !isSheetUserActive(matched.active)) {
          res.json({ ok: true, status: 'EXPIRED' });
          return;
        }

        // Strip password before returning to desktop client
        const { password: _removedPassword, ...safeUser } = matched;
        res.json({
          ok: true,
          status: 'APPROVED',
          user: safeUser,
        });
        return;
      }

      res.json({ ok: true, status: 'EXPIRED' });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'QR status error' });
    }
  });

  /* ═══════════════════════════════════════════════════════════════════
   * Mobile Biometric Login (WebAuthn Platform Passkeys)
   * - Single-use cryptographic challenges (anti-replay, 2-min TTL)
   * - Server-side ECDSA P-256 / RSASSA-PKCS1-v1_5 signature verification
   * - Durable persistence in AppConfig sheet ('aeroops_biometric_creds_v1')
   * ═══════════════════════════════════════════════════════════════════ */
  const BIO_CONFIG_KEY = 'aeroops_biometric_creds_v1';
  const BIO_CHALLENGE_TTL_MS = 2 * 60 * 1000;
  const BIO_MAX_CHALLENGES = 500;
  const BIO_MAX_CREDENTIALS = 250;

  interface BiometricChallenge {
    challengeId: string;
    challenge: string;
    type: 'create' | 'get';
    expectedHostname: string;
    userRef?: { id: string; username: string; email: string; fullName: string };
    createdAt: number;
    expiresAt: number;
  }

  interface StoredBiometricCred {
    credentialId: string;
    publicKeySpkiB64: string;
    alg: number;
    signCount: number;
    userId: string;
    username: string;
    email: string;
    fullName: string;
    deviceLabel: string;
    createdAt: string;
    lastUsedAt?: string;
  }

  const bioChallenges = new Map<string, BiometricChallenge>();
  let bioCredsCache: StoredBiometricCred[] = [];
  let bioCredsLoaded = false;

  const cleanupBioChallenges = () => {
    const now = Date.now();
    for (const [k, ch] of bioChallenges.entries()) {
      if (ch.expiresAt <= now) bioChallenges.delete(k);
    }
  };

  const b64UrlToBuf = (s: string): Buffer => {
    const norm = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
    return Buffer.from(norm + pad, 'base64');
  };

  const bufToB64Url = (b: Buffer): string =>
    b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  // Compact RFC 8949 CBOR decoder supporting WebAuthn attestationObject & COSE keys
  const decodeCbor = (buf: Buffer, offset = 0): { value: any; offset: number } => {
    if (offset >= buf.length) throw new Error('Unexpected end of CBOR');
    const initial = buf[offset++];
    const major = initial >> 5;
    const addl = initial & 0x1f;

    const readLen = (ai: number): number => {
      if (ai < 24) return ai;
      if (ai === 24) return buf[offset++];
      if (ai === 25) {
        const v = buf.readUInt16BE(offset);
        offset += 2;
        return v;
      }
      if (ai === 26) {
        const v = buf.readUInt32BE(offset);
        offset += 4;
        return v;
      }
      throw new Error('Unsupported CBOR length');
    };

    if (major === 0) return { value: readLen(addl), offset };
    if (major === 1) return { value: -1 - readLen(addl), offset };
    if (major === 2) {
      const len = readLen(addl);
      const val = buf.subarray(offset, offset + len);
      offset += len;
      return { value: Buffer.from(val), offset };
    }
    if (major === 3) {
      const len = readLen(addl);
      const val = buf.subarray(offset, offset + len).toString('utf8');
      offset += len;
      return { value: val, offset };
    }
    if (major === 4) {
      const len = readLen(addl);
      const arr: any[] = [];
      for (let i = 0; i < len; i++) {
        const item = decodeCbor(buf, offset);
        arr.push(item.value);
        offset = item.offset;
      }
      return { value: arr, offset };
    }
    if (major === 5) {
      const len = readLen(addl);
      const map: Record<string, any> = {};
      for (let i = 0; i < len; i++) {
        const k = decodeCbor(buf, offset);
        const v = decodeCbor(buf, k.offset);
        map[String(k.value)] = v.value;
        offset = v.offset;
      }
      return { value: map, offset };
    }
    if (major === 7) {
      if (addl === 20) return { value: false, offset };
      if (addl === 21) return { value: true, offset };
      if (addl === 22 || addl === 23) return { value: null, offset };
    }
    throw new Error(`Unsupported CBOR major type ${major}`);
  };

  const coseKeyToSpkiB64 = (coseMap: Record<string, any>): { spkiB64: string; alg: number } => {
    const kty = Number(coseMap['1']);
    const alg = Number(coseMap['3'] ?? -7);
    if (kty === 2 && Number(coseMap['-1']) === 1) {
      const x = Buffer.isBuffer(coseMap['-2']) ? coseMap['-2'] : Buffer.from(coseMap['-2'] || []);
      const y = Buffer.isBuffer(coseMap['-3']) ? coseMap['-3'] : Buffer.from(coseMap['-3'] || []);
      if (x.length !== 32 || y.length !== 32) throw new Error('Invalid EC2 P-256 coordinates');
      const keyObj = crypto.createPublicKey({
        key: { kty: 'EC', crv: 'P-256', x: bufToB64Url(x), y: bufToB64Url(y) },
        format: 'jwk',
      });
      const spki = keyObj.export({ format: 'der', type: 'spki' }) as Buffer;
      return { spkiB64: spki.toString('base64'), alg };
    }
    if (kty === 3) {
      const n = Buffer.isBuffer(coseMap['-1']) ? coseMap['-1'] : Buffer.from(coseMap['-1'] || []);
      const e = Buffer.isBuffer(coseMap['-2']) ? coseMap['-2'] : Buffer.from(coseMap['-2'] || []);
      if (!n.length || !e.length) throw new Error('Invalid RSA COSE key');
      const keyObj = crypto.createPublicKey({
        key: { kty: 'RSA', n: bufToB64Url(n), e: bufToB64Url(e) },
        format: 'jwk',
      });
      const spki = keyObj.export({ format: 'der', type: 'spki' }) as Buffer;
      return { spkiB64: spki.toString('base64'), alg };
    }
    throw new Error(`Unsupported COSE public key type (${kty})`);
  };

  const getExpectedHostname = (req: express.Request): string => {
    const originHeader = String(req.headers.origin || '').trim();
    if (originHeader) {
      try {
        return new URL(originHeader).hostname.toLowerCase();
      } catch {}
    }
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost')
      .split(',')[0]
      .trim()
      .split(':')[0]
      .toLowerCase();
    return hostHeader || 'localhost';
  };

  const loadBiometricCreds = async (force = false): Promise<StoredBiometricCred[]> => {
    if (bioCredsLoaded && !force) return bioCredsCache;
    try {
      const resObj = await fetchSheetCached('sheet=AppConfig', force);
      const rows = Array.isArray(resObj?.data) ? resObj.data : [];
      const row = rows.find((r: any) => String(r?.configKey || '').trim() === BIO_CONFIG_KEY);
      if (row && typeof row.valueJson === 'string' && row.valueJson.trim()) {
        const parsed = JSON.parse(row.valueJson);
        if (Array.isArray(parsed)) {
          bioCredsCache = parsed.filter((c: any) => c && c.credentialId && c.publicKeySpkiB64);
        }
      }
      bioCredsLoaded = true;
    } catch {
      // Preserve in-memory cache if Apps Script is momentarily busy
    }
    return bioCredsCache;
  };

  const saveBiometricCreds = async (list: StoredBiometricCred[]): Promise<void> => {
    const capped = list.slice(0, BIO_MAX_CREDENTIALS);
    bioCredsCache = capped;
    bioCredsLoaded = true;
    try {
      const resObj = await fetchSheetCached('sheet=AppConfig', true).catch(() => null);
      const rows = Array.isArray(resObj?.data) ? resObj.data : [];
      const existing = rows.find((r: any) => String(r?.configKey || '').trim() === BIO_CONFIG_KEY);
      const payloadObj = existing?.id
        ? {
            action: 'update',
            sheet: 'AppConfig',
            id: existing.id,
            data: {
              configKey: BIO_CONFIG_KEY,
              valueJson: JSON.stringify(capped),
              updatedAt: new Date().toISOString(),
            },
          }
        : {
            action: 'create',
            sheet: 'AppConfig',
            data: {
              configKey: BIO_CONFIG_KEY,
              valueJson: JSON.stringify(capped),
              updatedAt: new Date().toISOString(),
            },
          };

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: 'payload=' + encodeURIComponent(JSON.stringify(payloadObj)),
        redirect: 'follow',
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));
      invalidateSheetCache('AppConfig');
    } catch {
      // Keep working in-memory if upstream write transiently fails
    }
  };

  // 1) Authenticated user requests biometric registration challenge
  app.post('/api/biometric/register/options', async (req, res) => {
    try {
      cleanupBioChallenges();
      if (!checkQrRateLimit(req, 'bio_reg_opt', 15, 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const userId = String(body.userId ?? '').trim().slice(0, 128);
      const username = String(body.username ?? '').trim().slice(0, 128);
      const email = String(body.email ?? '').trim().slice(0, 254);

      if (!userId && !username && !email) {
        res.status(401).json({ ok: false, error: 'يجب تسجيل الدخول أولاً لتعريف البصمة' });
        return;
      }

      const matched = await lookupVerifiedSheetUser({ id: userId, username, email });
      if (!matched) {
        res.status(404).json({ ok: false, error: 'تعذر العثور على الحساب في سجل المستخدمين' });
        return;
      }
      if (!isSheetUserActive(matched.active)) {
        res.status(403).json({ ok: false, error: 'هذا الحساب غير مفعّل' });
        return;
      }

      const creds = await loadBiometricCreds();
      const matchedId = String(matched.id ?? '');
      const matchedUser = String(matched.username ?? '').trim().toLowerCase();
      const excludeCredentials = creds
        .filter((c) => (matchedId && c.userId === matchedId) || (matchedUser && c.username.toLowerCase() === matchedUser))
        .map((c) => c.credentialId);

      if (bioChallenges.size >= BIO_MAX_CHALLENGES) {
        const oldest = bioChallenges.keys().next().value;
        if (oldest) bioChallenges.delete(oldest);
      }

      const challengeId = crypto.randomBytes(16).toString('hex');
      const challenge = bufToB64Url(crypto.randomBytes(32));
      const expectedHostname = getExpectedHostname(req);
      const now = Date.now();

      bioChallenges.set(challengeId, {
        challengeId,
        challenge,
        type: 'create',
        expectedHostname,
        userRef: {
          id: matchedId,
          username: String(matched.username ?? ''),
          email: String(matched.email ?? ''),
          fullName: String(matched.fullName || matched.username || 'Crew User'),
        },
        createdAt: now,
        expiresAt: now + BIO_CHALLENGE_TTL_MS,
      });

      const userHandleBytes = Buffer.from(matchedId || matchedUser || 'aeroops-user', 'utf8').subarray(0, 64);

      res.json({
        ok: true,
        challengeId,
        challenge,
        rp: { name: 'AeroOps Flight Operations' },
        user: {
          idB64Url: bufToB64Url(userHandleBytes),
          name: String(matched.username || matched.email || matchedId),
          displayName: String(matched.fullName || matched.username || 'User'),
        },
        excludeCredentials,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Biometric options failed' });
    }
  });

  // 2) Verify WebAuthn attestation & store public key
  app.post('/api/biometric/register/verify', async (req, res) => {
    try {
      cleanupBioChallenges();
      if (!checkQrRateLimit(req, 'bio_reg_ver', 15, 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many requests.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const challengeId = String(body.challengeId || '').trim().toLowerCase();
      const cred = body.credential;
      const resp = cred?.response;
      const deviceLabel = String(body.deviceLabel || 'Mobile Biometric').trim().slice(0, 64);

      const ch = bioChallenges.get(challengeId);
      if (ch) bioChallenges.delete(challengeId); // Single-use burn immediately

      if (!ch || ch.type !== 'create' || ch.expiresAt <= Date.now() || !ch.userRef) {
        res.status(400).json({ ok: false, error: 'انتهت مهلة التحدي الأمني، أعد المحاولة' });
        return;
      }

      if (!cred?.id || !resp?.clientDataJSON || !resp?.attestationObject) {
        res.status(400).json({ ok: false, error: 'بيانات البصمة المرسلة غير مكتملة' });
        return;
      }

      const clientDataBuf = b64UrlToBuf(resp.clientDataJSON);
      const clientData = JSON.parse(clientDataBuf.toString('utf8'));
      if (clientData.type !== 'webauthn.create' || clientData.challenge !== ch.challenge) {
        res.status(403).json({ ok: false, error: 'فشل تطابق رمز التحقق الأمني' });
        return;
      }

      const originHostname = new URL(String(clientData.origin || '')).hostname.toLowerCase();
      if (!originHostname || originHostname !== ch.expectedHostname) {
        res.status(403).json({ ok: false, error: 'نطاق المصدر غير متطابق' });
        return;
      }

      const attObjBuf = b64UrlToBuf(resp.attestationObject);
      const attObj = decodeCbor(attObjBuf).value;
      const authData: Buffer = Buffer.isBuffer(attObj?.authData) ? attObj.authData : Buffer.alloc(0);
      if (authData.length < 37) {
        res.status(400).json({ ok: false, error: 'بيانات المصادقة غير صالحة' });
        return;
      }

      const expectedRpHash = crypto.createHash('sha256').update(originHostname).digest();
      if (!crypto.timingSafeEqual(authData.subarray(0, 32), expectedRpHash)) {
        res.status(403).json({ ok: false, error: 'فشل التحقق من هوية النطاق (RP ID)' });
        return;
      }

      const flags = authData[32];
      if ((flags & 0x01) === 0) {
        res.status(403).json({ ok: false, error: 'لم يتم تأكيد حضور المستخدم على الجهاز' });
        return;
      }

      const signCount = authData.readUInt32BE(33);
      let spkiB64 = '';
      let alg = Number(resp.alg ?? -7);

      if (typeof resp.publicKeySpki === 'string' && resp.publicKeySpki) {
        const spkiBuf = b64UrlToBuf(resp.publicKeySpki);
        const keyObj = crypto.createPublicKey({ key: spkiBuf, format: 'der', type: 'spki' });
        if (keyObj.type !== 'public') throw new Error('Invalid public key');
        spkiB64 = spkiBuf.toString('base64');
      } else if ((flags & 0x40) !== 0 && authData.length > 55) {
        const credIdLen = authData.readUInt16BE(53);
        const coseStart = 55 + credIdLen;
        const coseMap = decodeCbor(authData.subarray(coseStart)).value;
        const extracted = coseKeyToSpkiB64(coseMap);
        spkiB64 = extracted.spkiB64;
        alg = extracted.alg;
      }

      if (!spkiB64) {
        res.status(400).json({ ok: false, error: 'تعذر استخراج المفتاح العام للبصمة من الجهاز' });
        return;
      }

      const credIdNorm = String(cred.id).trim();
      const creds = await loadBiometricCreds();
      const entry: StoredBiometricCred = {
        credentialId: credIdNorm,
        publicKeySpkiB64: spkiB64,
        alg,
        signCount,
        userId: ch.userRef.id,
        username: ch.userRef.username,
        email: ch.userRef.email,
        fullName: ch.userRef.fullName,
        deviceLabel,
        createdAt: new Date().toISOString(),
      };

      const nextList = [entry, ...creds.filter((c) => c.credentialId !== credIdNorm)];
      await saveBiometricCreds(nextList);

      res.json({
        ok: true,
        credential: {
          credentialId: entry.credentialId,
          userId: entry.userId,
          username: entry.username,
          fullName: entry.fullName,
          deviceLabel: entry.deviceLabel,
          registeredAt: entry.createdAt,
        },
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Biometric registration failed' });
    }
  });

  // 3) Login screen requests WebAuthn authentication challenge
  app.post('/api/biometric/login/options', async (req, res) => {
    try {
      cleanupBioChallenges();
      if (!checkQrRateLimit(req, 'bio_login_opt', 25, 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many requests. Wait a moment.' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const credIdReq = String(body.credentialId || '').trim();
      const usernameReq = String(body.username || '').trim().toLowerCase();

      const creds = await loadBiometricCreds();
      let matching = creds;
      if (credIdReq) {
        matching = creds.filter((c) => c.credentialId === credIdReq);
      } else if (usernameReq) {
        matching = creds.filter(
          (c) =>
            c.username.toLowerCase() === usernameReq ||
            c.email.toLowerCase() === usernameReq
        );
      }

      const allowCredentials = credIdReq
        ? [credIdReq]
        : matching.map((c) => c.credentialId);

      if (bioChallenges.size >= BIO_MAX_CHALLENGES) {
        const oldest = bioChallenges.keys().next().value;
        if (oldest) bioChallenges.delete(oldest);
      }

      const challengeId = crypto.randomBytes(16).toString('hex');
      const challenge = bufToB64Url(crypto.randomBytes(32));
      const expectedHostname = getExpectedHostname(req);
      const now = Date.now();

      bioChallenges.set(challengeId, {
        challengeId,
        challenge,
        type: 'get',
        expectedHostname,
        createdAt: now,
        expiresAt: now + BIO_CHALLENGE_TTL_MS,
      });

      res.json({
        ok: true,
        challengeId,
        challenge,
        allowCredentials,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Biometric login options failed' });
    }
  });

  // 4) Cryptographically verify WebAuthn assertion and return verified active user
  app.post('/api/biometric/login/verify', async (req, res) => {
    try {
      cleanupBioChallenges();
      if (!checkQrRateLimit(req, 'bio_login_ver', 20, 60_000)) {
        res.status(429).json({ ok: false, error: 'محاولات كثيرة، يرجى الانتظار قليلاً' });
        return;
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const challengeId = String(body.challengeId || '').trim().toLowerCase();
      const cred = body.credential;
      const resp = cred?.response;

      const ch = bioChallenges.get(challengeId);
      if (ch) bioChallenges.delete(challengeId); // Single-use burn immediately

      if (!ch || ch.type !== 'get' || ch.expiresAt <= Date.now()) {
        res.status(400).json({ ok: false, error: 'انتهت صلاحية الجلسة، حاول مرة أخرى' });
        return;
      }

      if (!cred?.id || !resp?.clientDataJSON || !resp?.authenticatorData || !resp?.signature) {
        res.status(400).json({ ok: false, error: 'بيانات التحقق بالبصمة غير مكتملة' });
        return;
      }

      const creds = await loadBiometricCreds();
      const credIdNorm = String(cred.id).trim();
      const stored = creds.find((c) => c.credentialId === credIdNorm);
      if (!stored) {
        res.status(404).json({ ok: false, error: 'هذه البصمة غير مسجلة في النظام أو تم إلغاؤها' });
        return;
      }

      const clientDataBuf = b64UrlToBuf(resp.clientDataJSON);
      const clientData = JSON.parse(clientDataBuf.toString('utf8'));
      if (clientData.type !== 'webauthn.get' || clientData.challenge !== ch.challenge) {
        res.status(403).json({ ok: false, error: 'فشل تطابق تحدي المصادقة' });
        return;
      }

      const originHostname = new URL(String(clientData.origin || '')).hostname.toLowerCase();
      if (!originHostname || originHostname !== ch.expectedHostname) {
        res.status(403).json({ ok: false, error: 'نطاق المصدر غير متطابق' });
        return;
      }

      const authData = b64UrlToBuf(resp.authenticatorData);
      if (authData.length < 37) {
        res.status(400).json({ ok: false, error: 'بيانات المصادقة غير صالحة' });
        return;
      }

      const expectedRpHash = crypto.createHash('sha256').update(originHostname).digest();
      if (!crypto.timingSafeEqual(authData.subarray(0, 32), expectedRpHash)) {
        res.status(403).json({ ok: false, error: 'فشل التحقق من النطاق' });
        return;
      }

      const flags = authData[32];
      if ((flags & 0x01) === 0 || (flags & 0x04) === 0) {
        res.status(403).json({ ok: false, error: 'يلزم تأكيد البصمة الحيوية أو رمز الجهاز (UV)' });
        return;
      }

      const newSignCount = authData.readUInt32BE(33);
      if (stored.signCount > 0 && newSignCount > 0 && newSignCount <= stored.signCount) {
        res.status(403).json({ ok: false, error: 'تم رفض البصمة لأسباب أمنية (عدّاد غير متطابق)' });
        return;
      }

      const clientHash = crypto.createHash('sha256').update(clientDataBuf).digest();
      const signedData = Buffer.concat([authData, clientHash]);
      const sigBuf = b64UrlToBuf(resp.signature);
      const pubKeyObj = crypto.createPublicKey({
        key: Buffer.from(stored.publicKeySpkiB64, 'base64'),
        format: 'der',
        type: 'spki',
      });

      const sigValid = crypto.verify('sha256', signedData, pubKeyObj, sigBuf);
      if (!sigValid) {
        res.status(403).json({ ok: false, error: 'التوقيع الرقمي للبصمة غير صحيح' });
        return;
      }

      const matched = await lookupVerifiedSheetUser({
        id: stored.userId,
        username: stored.username,
        email: stored.email,
      });
      if (!matched) {
        res.status(404).json({ ok: false, error: 'الحساب المرتبط بالبصمة غير موجود' });
        return;
      }
      if (!isSheetUserActive(matched.active)) {
        res.status(403).json({ ok: false, error: 'هذا الحساب غير مفعّل' });
        return;
      }

      stored.signCount = newSignCount;
      stored.lastUsedAt = new Date().toISOString();
      saveBiometricCreds(creds).catch(() => {});

      const { password: _removedPassword, ...safeUser } = matched;
      res.json({ ok: true, user: safeUser });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Biometric verification error' });
    }
  });

  // 5) Check or revoke registered device biometric credential
  app.post('/api/biometric/status', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const credId = String(body.credentialId || '').trim();
      const userId = String(body.userId ?? '').trim();
      const username = String(body.username ?? '').trim().toLowerCase();
      const creds = await loadBiometricCreds();
      const userCreds = creds.filter(
        (c) =>
          (userId && c.userId === userId) ||
          (username && c.username.toLowerCase() === username)
      );
      const thisDevice = credId
        ? userCreds.find((c) => c.credentialId === credId) || null
        : null;
      res.json({
        ok: true,
        enrolledOnThisDevice: Boolean(thisDevice),
        totalDevices: userCreds.length,
        deviceLabel: thisDevice?.deviceLabel || '',
        registeredAt: thisDevice?.createdAt || '',
      });
    } catch {
      res.json({ ok: true, enrolledOnThisDevice: false, totalDevices: 0 });
    }
  });

  app.post('/api/biometric/revoke', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const credId = String(body.credentialId || '').trim();
      const userId = String(body.userId ?? '').trim();
      const username = String(body.username ?? '').trim().toLowerCase();
      if (!credId) {
        res.status(400).json({ ok: false, error: 'Missing credentialId' });
        return;
      }
      const creds = await loadBiometricCreds();
      const nextList = creds.filter((c) => {
        if (c.credentialId !== credId) return true;
        const ownerMatch =
          (userId && c.userId === userId) ||
          (username && c.username.toLowerCase() === username);
        return !ownerMatch;
      });
      await saveBiometricCreds(nextList);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Revoke failed' });
    }
  });

  app.all('/api/*', (req, res) => {
    res.status(404).json({
      ok: false,
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Global Express JSON error handler so body-parser/payload/uncaught errors on /api/*
  // NEVER return Express's default HTML error page.
  app.use(
    (
      err: any,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        return next(err);
      }
      if (req.originalUrl?.startsWith('/api/') || req.path?.startsWith('/api/')) {
        const status = Number(err?.status || err?.statusCode) || 500;
        const message =
          status === 413
            ? 'حجم الطلب أو الملفات المرفقة كبير جداً.'
            : String(err?.message || 'حدث خطأ داخلي في الخادم.');
        res.status(status).json({
          ok: false,
          error: message,
        });
        return;
      }
      next(err);
    }
  );

  const distPath = path.join(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript');
      res.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, proxy-revalidate'
      );
      res.send(`
        self.addEventListener('install', function() { self.skipWaiting(); });
        self.addEventListener('activate', function(event) {
          event.waitUntil(
            caches.keys()
              .then(function(keys) { return Promise.all(keys.map(function(k) { return caches.delete(k); })); })
              .then(function() { return self.registration.unregister(); })
              .then(function() { return self.clients.claim(); })
          );
        });
      `);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
