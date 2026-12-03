import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import dotenv from 'dotenv';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const PORT = 3000;
const OWNER_ADMIN_EMAIL = (process.env.NOX_ADMIN_EMAIL || 'shahidulislamsi1982@gmail.com').trim().toLowerCase();

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(configPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = parsed.projectId;
    }
  } catch {
    // Ignore malformed config; token verification will fail closed
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : {});
const adminAuth = getAuth(adminApp);

const STORAGE_ROOT = path.resolve(process.cwd(), 'server-storage');
const APKS_DIR = path.resolve(STORAGE_ROOT, 'apks');
const ASSETS_DIR = path.resolve(STORAGE_ROOT, 'assets');
const TEMP_DIR = path.resolve(STORAGE_ROOT, 'tmp');

fs.mkdirSync(APKS_DIR, { recursive: true });
fs.mkdirSync(ASSETS_DIR, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

interface AdminRequest extends Request {
  adminUid?: string;
}

interface ApkMeta {
  fileId: string;
  fileName: string;
  sha256: string;
  sizeBytes: number;
  uploadedAt: string;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_\-]{6,128}$/;
const SAFE_ASSET_REGEX = /^[a-zA-Z0-9_\-]{6,128}\.(png|jpg|webp)$/;

function sanitizeDownloadName(rawName: string): string {
  const base = path.basename(rawName || 'app-release.apk').replace(/[^a-zA-Z0-9._\-]/g, '_');
  return base.toLowerCase().endsWith('.apk') ? base : `${base}.apk`;
}

function detectImageType(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function isZipApkHeader(filePath: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, header, 0, 4, 0);
    return (
      bytesRead === 4 &&
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      header[2] === 0x03 &&
      header[3] === 0x04
    );
  } finally {
    fs.closeSync(fd);
  }
}

function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    const isVerified = decoded.email_verified === true;
    if (!isVerified || !email || email !== OWNER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Administrator access denied.' });
      return;
    }
    req.adminUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

const apkUpload = multer({
  dest: TEMP_DIR,
  limits: { fileSize: 250 * 1024 * 1024 },
});

const assetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Server-side admin verification endpoint (never leaks admin email or credentials)
  app.get('/api/admin/verify', requireAdmin, (_req: AdminRequest, res: Response) => {
    res.json({ authorized: true });
  });

  // Protected APK binary upload with magic-byte validation and SHA-256 digest
  app.post(
    '/api/admin/upload-apk',
    requireAdmin,
    apkUpload.single('apk'),
    async (req: AdminRequest, res: Response) => {
      const uploaded = req.file;
      if (!uploaded) {
        res.status(400).json({ error: 'APK file is required.' });
        return;
      }

      const tempPath = path.resolve(uploaded.path);
      if (!tempPath.startsWith(TEMP_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      try {
        const lowerName = (uploaded.originalname || '').toLowerCase();
        if (!lowerName.endsWith('.apk') || !isZipApkHeader(tempPath)) {
          fs.unlinkSync(tempPath);
          res.status(400).json({ error: 'Invalid file format. Please upload a valid Android .apk archive.' });
          return;
        }

        const fileId = `apk_${crypto.randomUUID().replace(/-/g, '')}`;
        const sha256 = await computeFileSha256(tempPath);
        const safeName = sanitizeDownloadName(uploaded.originalname);

        const targetApkPath = path.resolve(APKS_DIR, `${fileId}.apk`);
        const targetMetaPath = path.resolve(APKS_DIR, `${fileId}.meta.json`);
        if (
          !targetApkPath.startsWith(APKS_DIR + path.sep) ||
          !targetMetaPath.startsWith(APKS_DIR + path.sep)
        ) {
          fs.unlinkSync(tempPath);
          res.status(400).json({ error: 'Invalid storage target.' });
          return;
        }

        fs.renameSync(tempPath, targetApkPath);
        const meta: ApkMeta = {
          fileId,
          fileName: safeName,
          sha256,
          sizeBytes: uploaded.size,
          uploadedAt: new Date().toISOString(),
        };
        fs.writeFileSync(targetMetaPath, JSON.stringify(meta), 'utf-8');

        res.json({
          fileId: meta.fileId,
          fileName: meta.fileName,
          sizeBytes: meta.sizeBytes,
          sha256: meta.sha256,
        });
      } catch {
        if (fs.existsSync(tempPath)) {
          fs.unlinkSync(tempPath);
        }
        res.status(500).json({ error: 'Failed to process APK upload.' });
      }
    }
  );

  // Protected Icon / Screenshot asset upload
  app.post(
    '/api/admin/upload-asset',
    requireAdmin,
    assetUpload.single('asset'),
    (req: AdminRequest, res: Response) => {
      const uploaded = req.file;
      if (!uploaded || !uploaded.buffer) {
        res.status(400).json({ error: 'Image asset file is required.' });
        return;
      }

      const detectedExt = detectImageType(uploaded.buffer);
      if (!detectedExt) {
        res.status(400).json({ error: 'Only PNG, JPEG, and WebP images are supported.' });
        return;
      }

      const assetId = `img_${crypto.randomUUID().replace(/-/g, '')}`;
      const assetFileName = `${assetId}.${detectedExt}`;
      const targetPath = path.resolve(ASSETS_DIR, assetFileName);
      if (!targetPath.startsWith(ASSETS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid asset target.' });
        return;
      }

      fs.writeFileSync(targetPath, uploaded.buffer);
      res.json({
        assetId,
        url: `/api/assets/${assetFileName}`,
      });
    }
  );

  // Protected APK binary deletion when admin removes an app
  app.delete('/api/admin/apk/:fileId', requireAdmin, (req: AdminRequest, res: Response) => {
    const fileId = String(req.params.fileId || '');
    if (!SAFE_ID_REGEX.test(fileId)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }

    const apkPath = path.resolve(APKS_DIR, `${fileId}.apk`);
    const metaPath = path.resolve(APKS_DIR, `${fileId}.meta.json`);
    if (apkPath.startsWith(APKS_DIR + path.sep) && fs.existsSync(apkPath)) {
      fs.unlinkSync(apkPath);
    }
    if (metaPath.startsWith(APKS_DIR + path.sep) && fs.existsSync(metaPath)) {
      fs.unlinkSync(metaPath);
    }
    res.json({ deleted: true });
  });

  // Public asset delivery (strictly confined & filename-validated)
  app.get('/api/assets/:assetFileName', (req: Request, res: Response) => {
    const assetFileName = String(req.params.assetFileName || '');
    if (!SAFE_ASSET_REGEX.test(assetFileName)) {
      res.status(400).json({ error: 'Invalid asset request.' });
      return;
    }

    const resolved = path.resolve(ASSETS_DIR, assetFileName);
    if (!resolved.startsWith(ASSETS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }

    const ext = path.extname(assetFileName).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Real APK download with HTTP Range support (Pause/Resume) & SHA-256 header
  app.get('/api/download/:fileId', (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '');
    if (!SAFE_ID_REGEX.test(fileId)) {
      res.status(400).json({ error: 'Invalid package identifier.' });
      return;
    }

    const apkPath = path.resolve(APKS_DIR, `${fileId}.apk`);
    const metaPath = path.resolve(APKS_DIR, `${fileId}.meta.json`);
    if (
      !apkPath.startsWith(APKS_DIR + path.sep) ||
      !metaPath.startsWith(APKS_DIR + path.sep) ||
      !fs.existsSync(apkPath) ||
      !fs.existsSync(metaPath)
    ) {
      res.status(404).json({ error: 'APK binary not found.' });
      return;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as ApkMeta;
    const stat = fs.statSync(apkPath);
    const totalSize = stat.size;

    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Checksum-SHA256', meta.sha256);
    res.setHeader('Content-Disposition', `attachment; filename="${sanitizeDownloadName(meta.fileName)}"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, X-Checksum-SHA256');

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
      if (start >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(apkPath, { start, end }).pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(apkPath).pipe(res);
  });

  // Vite middleware in dev / static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NOX STORE server listening on port ${PORT}`);
  });
}

startServer();
