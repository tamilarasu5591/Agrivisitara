import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import {
  DATA_DIR,
  UPLOADS_DIR,
  EXCEL_DB_PATH,
  TABLE_NAMES,
  type TableName,
  initExcelDb,
  getTable,
  insertRow,
  updateRow,
  deleteRows,
  exportTableCsv,
  getStorageStats,
  syncExcelWorkbookNow,
  flushExcelIfDirty,
  parseCsv,
} from './server/excelDb.ts';
import {
  analyzePlantDiseaseWithAI,
  chatWithAIAdvisor,
  detectImageFormatAndSize,
  fetchOpenMeteo,
  geocodeOpenMeteo,
  retrieveKnowledgeSnippets,
  validateSafeUrl,
} from './server/services.ts';
import {
  TRAINING_CSV_PATH,
  getPublicModelInfo,
  loadDiseaseModel,
  predictFromSymptoms,
  trainDiseaseModel,
  SYMPTOM_KEYS,
  type SymptomKey,
} from './server/diseaseMl.ts';

initExcelDb();
loadDiseaseModel();

const app = express();
const isProd = process.env.NODE_ENV === 'production';
const PORT = isProd ? Number(process.env.PORT) || 3000 : 3000;
const HOST = '0.0.0.0';

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));

// --- Security helpers ---
interface AuthUser {
  uid: string;
  role: 'farmer' | 'admin';
  email: string;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function sanitizeText(val: unknown, maxLen = 200): string {
  return String(val ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizePublicUser(u: Record<string, any>) {
  const { passwordHash, ...rest } = u;
  return rest;
}

function signToken(payload: AuthUser): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + TOKEN_TTL_MS }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    if (!parsed?.uid || !parsed?.exp || Date.now() > Number(parsed.exp)) return null;
    return {
      uid: String(parsed.uid),
      role: parsed.role === 'admin' ? 'admin' : 'farmer',
      email: String(parsed.email || ''),
      name: String(parsed.name || ''),
    };
  } catch {
    return null;
  }
}

function parseBearer(req: Request): AuthUser | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7).trim());
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = parseBearer(req);
  if (!user) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }
  req.user = user;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const user = parseBearer(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  req.user = user;
  next();
}

// Simple in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${keyPrefix}:${req.ip || 'anon'}:${req.user?.uid || ''}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    bucket.count++;
    next();
  };
}

function logAdminAction(
  admin: AuthUser,
  action: string,
  targetType: string,
  targetId: string,
  previousValue: unknown,
  newValue: unknown
) {
  insertRow('admin_logs', {
    logId: `adm_${crypto.randomBytes(6).toString('hex')}`,
    adminId: admin.uid,
    adminName: admin.name,
    action,
    targetType,
    targetId,
    previousValue: previousValue ?? {},
    newValue: newValue ?? {},
    timestamp: new Date().toISOString(),
  });
}

function safeCompareSecret(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Multer setup (memory storage; magic-byte & dimension verified before saving/forwarding)
const uploadDisease = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function saveValidatedUpload(buffer: Buffer): string {
  const info = detectImageFormatAndSize(buffer);
  if (!info) {
    throw new Error('Only valid JPG, PNG, or WebP images are allowed.');
  }
  const ext = info.mime === 'image/png' ? 'png' : info.mime === 'image/webp' ? 'webp' : 'jpg';
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const target = path.resolve(UPLOADS_DIR, fileName);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(target, buffer);
  return `/api/uploads/${fileName}`;
}

// Serve uploaded images safely
app.get('/api/uploads/:filename', (req, res) => {
  const name = path.basename(String(req.params.filename || ''));
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(name)) {
    return res.status(404).send('Not found');
  }
  const filePath = path.resolve(UPLOADS_DIR, name);
  if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
    return res.status(404).send('Not found');
  }
  return res.sendFile(filePath);
});

// Block direct HTTP access to server files, data dir, configs
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (
    p.startsWith('/data/') ||
    p.startsWith('/server/') ||
    p === '/server.ts' ||
    p === '/package.json' ||
    p === '/bun.lock' ||
    p === '/metadata.json' ||
    p.endsWith('.csv') ||
    p.endsWith('.xlsx') ||
    p.endsWith('.sqlite')
  ) {
    return res.status(404).send('Not found');
  }
  next();
});

// =========================================================================
// 1. AUTHENTICATION & PROFILE ROUTES (Excel/CSV backed, HMAC Bearer token)
// =========================================================================
app.get('/api/auth/admin-status', (_req, res) => {
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const users = getTable('users');
  const adminExists = users.some((u) => u.role === 'admin');
  return res.json({
    envConfigured,
    adminExists,
    needsSetup: !envConfigured && !adminExists,
  });
});

app.post('/api/auth/register', rateLimit('register', 20, 60_000), async (req, res) => {
  try {
    const name = sanitizeText(req.body?.name, 80);
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const phone = sanitizeText(req.body?.phone, 20).replace(/[^0-9]/g, '');
    const password = String(req.body?.password ?? '');
    const preferredLanguage = sanitizeText(req.body?.preferredLanguage || 'English', 40);

    if (name.length < 2) return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (phone.length !== 10 || !/^[6-9]\d{9}$/.test(phone)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const users = getTable('users');
    if (users.some((u) => u.email === email || u.phone === phone)) {
      return res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
    }

    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(password, 10);
    const user = {
      uid: `usr_${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      phone,
      passwordHash,
      role: 'farmer', // Always farmer — never accept client-sent role
      state: '',
      district: '',
      village: '',
      preferredLanguage,
      crops: [],
      landArea: 0,
      landAreaUnit: 'acres',
      profileImageUrl: null,
      profileComplete: false,
      createdAt: now,
      updatedAt: now,
    };
    insertRow('users', user);

    const token = signToken({ uid: user.uid, role: 'farmer', email: user.email, name: user.name });
    return res.status(201).json({
      token,
      isNewUser: true,
      user: sanitizePublicUser(user),
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Registration failed.' });
  }
});

app.post('/api/auth/login', rateLimit('login', 20, 60_000), async (req, res) => {
  try {
    const identifier = sanitizeText(req.body?.identifier || req.body?.email || req.body?.phone, 120).toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Please enter your email or mobile number and password.' });
    }

    const rawDigits = identifier.replace(/[^0-9]/g, '');
    const cleanPhone = rawDigits.length === 12 && rawDigits.startsWith('91') ? rawDigits.slice(2) : rawDigits;
    const users = getTable('users');
    if (users.length === 0) {
      return res.status(401).json({
        error: 'No farmer accounts exist yet. Use the Register tab to create an account, or use the Admin tab for administrator sign-in.',
      });
    }
    const user = users.find((u) => u.email === identifier || (cleanPhone && u.phone === cleanPhone));
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    const ok = await bcrypt.compare(password, String(user.passwordHash));
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = signToken({
      uid: user.uid,
      role: user.role === 'admin' ? 'admin' : 'farmer',
      email: user.email,
      name: user.name,
    });
    return res.json({
      token,
      isNewUser: !user.profileComplete,
      user: sanitizePublicUser(user),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed.' });
  }
});

// First-run admin claim (locks itself once claimed or when ADMIN_PASSCODE is configured)
app.post('/api/auth/admin-claim', rateLimit('admin_claim', 10, 60_000), async (req, res) => {
  try {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      return res.status(403).json({ error: 'Admin passcode is managed via server environment settings.' });
    }
    const users = getTable('users');
    if (users.some((u) => u.role === 'admin')) {
      return res.status(403).json({ error: 'Admin account has already been set up.' });
    }
    const name = sanitizeText(req.body?.name || 'AgriVistara Admin', 80);
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid admin email.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
    }
    if (users.some((u) => u.email === email)) {
      return res.status(409).json({ error: 'That email is already registered as a farmer account.' });
    }

    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(password, 10);
    const admin = {
      uid: `adm_${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      phone: '',
      passwordHash,
      role: 'admin',
      state: 'Tamil Nadu',
      district: 'Coimbatore',
      village: 'HQ',
      preferredLanguage: 'English',
      crops: [],
      landArea: 0,
      landAreaUnit: 'acres',
      profileImageUrl: null,
      profileComplete: true,
      createdAt: now,
      updatedAt: now,
    };
    insertRow('users', admin);
    const token = signToken({ uid: admin.uid, role: 'admin', email: admin.email, name: admin.name });
    return res.status(201).json({ token, user: sanitizePublicUser(admin) });
  } catch (err) {
    console.error('Admin claim error:', err);
    return res.status(500).json({ error: 'Could not complete admin setup.' });
  }
});

app.post('/api/auth/admin-login', rateLimit('admin_login', 15, 60_000), async (req, res) => {
  try {
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const password = String(req.body?.password ?? '');
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      if (envEmail && email && email !== envEmail) {
        return res.status(401).json({ error: 'Invalid admin credentials.' });
      }
      if (!password.trim() || !safeCompareSecret(password.trim(), envPasscode)) {
        return res.status(401).json({ error: 'Invalid admin passcode. Check ADMIN_PASSCODE in Settings > Secrets.' });
      }
      const adminUser = {
        uid: 'env_admin',
        name: 'Administrator',
        email: envEmail || email || 'admin@agrivistara.local',
        role: 'admin' as const,
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        village: 'HQ',
        preferredLanguage: 'English',
        crops: [],
        landArea: 0,
        landAreaUnit: 'acres',
        profileComplete: true,
      };
      const token = signToken({ uid: adminUser.uid, role: 'admin', email: adminUser.email, name: adminUser.name });
      return res.json({ token, user: adminUser });
    }

    if (!email || !password) {
      return res.status(400).json({ error: 'Admin email and password are required.' });
    }
    const admin = getTable('users').find((u) => u.role === 'admin' && u.email === email);
    if (!admin || !(await bcrypt.compare(password, String(admin.passwordHash)))) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }
    const token = signToken({ uid: admin.uid, role: 'admin', email: admin.email, name: admin.name });
    return res.json({ token, user: sanitizePublicUser(admin) });
  } catch (err) {
    console.error('Admin login error:', err);
    return res.status(500).json({ error: 'Admin login failed.' });
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  if (req.user!.uid === 'env_admin') {
    return res.json({
      user: {
        uid: 'env_admin',
        name: 'Administrator',
        email: req.user!.email,
        role: 'admin',
        state: 'Tamil Nadu',
        district: 'Coimbatore',
        village: 'HQ',
        preferredLanguage: 'English',
        crops: [],
        landArea: 0,
        landAreaUnit: 'acres',
        profileComplete: true,
      },
    });
  }
  const user = getTable('users').find((u) => u.uid === req.user!.uid);
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  return res.json({ user: sanitizePublicUser(user) });
});

app.post('/api/auth/profile', requireAuth, (req, res) => {
  if (req.user!.uid === 'env_admin') {
    return res.status(400).json({ error: 'Environment admin profile is read-only.' });
  }
  const name = sanitizeText(req.body?.name, 80);
  const phone = sanitizeText(req.body?.phone, 20).replace(/[^0-9]/g, '');
  const state = sanitizeText(req.body?.state, 80);
  const district = sanitizeText(req.body?.district, 80);
  const village = sanitizeText(req.body?.village, 100);
  const preferredLanguage = sanitizeText(req.body?.preferredLanguage || 'English', 40);
  const landArea = Number(req.body?.landArea);
  const landAreaUnit = req.body?.landAreaUnit === 'hectares' ? 'hectares' : 'acres';
  const crops = Array.isArray(req.body?.crops)
    ? req.body.crops.map((c: unknown) => sanitizeText(c, 40)).filter(Boolean).slice(0, 15)
    : [];

  if (name.length < 2) return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
  if (phone.length < 10) return res.status(400).json({ error: 'Mobile number must be 10 digits.' });
  if (!state || !district || !village) {
    return res.status(400).json({ error: 'State, district, and village are required.' });
  }
  if (!Number.isFinite(landArea) || landArea <= 0) {
    return res.status(400).json({ error: 'Please enter a valid positive landholding area.' });
  }
  if (crops.length === 0) {
    return res.status(400).json({ error: 'Select at least one primary crop.' });
  }

  const updated = updateRow(
    'users',
    (u) => u.uid === req.user!.uid,
    (u) => ({
      ...u,
      name,
      phone,
      state,
      district,
      village,
      preferredLanguage,
      landArea,
      landAreaUnit,
      crops,
      profileComplete: true,
      updatedAt: new Date().toISOString(),
    })
  );

  if (!updated) return res.status(404).json({ error: 'User not found.' });
  return res.json({ user: sanitizePublicUser(updated) });
});

app.post('/api/auth/change-password', requireAuth, rateLimit('change_password', 15, 60_000), async (req, res) => {
  try {
    if (req.user!.uid === 'env_admin') {
      return res.status(400).json({
        error: 'Environment admin passcode is managed in Settings > Secrets under ADMIN_PASSCODE.',
      });
    }
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }
    const user = getTable('users').find((u) => u.uid === req.user!.uid);
    if (!user || !user.passwordHash) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    const minLen = user.role === 'admin' ? 8 : 6;
    if (newPassword.length < minLen) {
      return res.status(400).json({ error: `New password must be at least ${minLen} characters.` });
    }
    const ok = await bcrypt.compare(currentPassword, String(user.passwordHash));
    if (!ok) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    updateRow(
      'users',
      (u) => u.uid === req.user!.uid,
      (u) => ({ ...u, passwordHash, updatedAt: new Date().toISOString() })
    );
    return res.json({ updated: true, message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ error: 'Could not update password.' });
  }
});

app.post('/api/auth/avatar', requireAuth, uploadImage.single('image'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Please select an image file.' });
    const url = saveValidatedUpload(req.file.buffer);
    const updated = updateRow(
      'users',
      (u) => u.uid === req.user!.uid,
      (u) => ({ ...u, profileImageUrl: url, updatedAt: new Date().toISOString() })
    );
    return res.json({ url, user: updated ? sanitizePublicUser(updated) : null });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Avatar upload failed.' });
  }
});

// =========================================================================
// 2. SOIL CROP ADVISORY (preserved from original AgriVistara)
// =========================================================================
app.post('/api/recommend', (req, res) => {
  const rawValues = [req.body?.N, req.body?.P, req.body?.K, req.body?.ph];
  if (rawValues.some((v) => v === undefined || v === null || String(v).trim() === '')) {
    return res.status(400).json({ error: 'Please fill in N, P, K, and soil pH values.' });
  }
  const [n, p, k, ph] = rawValues.map(Number);
  if (![n, p, k, ph].every(Number.isFinite) || n < 0 || p < 0 || k < 0 || ph < 0 || ph > 14) {
    return res.status(400).json({ error: 'Enter non-negative NPK values and pH between 0 and 14.' });
  }

  let recommendedCrop = 'Maize';
  let confidence = '86%';
  let season = 'Kharif / Rabi';
  let advice = 'Well-drained soil with split nitrogen application gives reliable yield.';

  if (n >= 80 && p >= 40 && k >= 40 && ph >= 5.5 && ph <= 7.0) {
    recommendedCrop = 'Rice (Paddy)';
    confidence = '94%';
    season = 'Kharif';
    advice = 'Maintain 2–5 cm shallow standing water during active vegetative growth.';
  } else if (n >= 100 && p >= 40 && k >= 20 && ph >= 6.0 && ph <= 7.5) {
    recommendedCrop = 'Cotton';
    confidence = '91%';
    season = 'Kharif';
    advice = 'Monitor early for bollworm and leaf curl virus; avoid waterlogging.';
  } else if (n >= 60 && p >= 40 && k >= 40 && ph >= 6.0 && ph <= 7.5) {
    recommendedCrop = 'Wheat';
    confidence = '90%';
    season = 'Rabi';
    advice = 'Ensure timely irrigation at Crown Root Initiation (21 days after sowing).';
  } else if (k >= 100 && ph >= 5.5 && ph <= 7.0) {
    recommendedCrop = 'Potato';
    confidence = '89%';
    season = 'Rabi';
    advice = 'Loose potassium-rich soil supports tuber development; hill up rows neatly.';
  } else if (p >= 60 && k >= 60 && ph >= 5.5 && ph <= 6.8) {
    recommendedCrop = 'Tomato';
    confidence = '88%';
    season = 'Year-round (mild climate)';
    advice = 'Stake plants and use drip irrigation to reduce fungal leaf blight risk.';
  } else if (n < 40 && ph >= 6.0 && ph <= 7.5) {
    recommendedCrop = 'Chickpea (Pulses)';
    confidence = '87%';
    season = 'Rabi';
    advice = 'Nitrogen-fixing legumes perform well in lower-nitrogen soils with good drainage.';
  } else if (ph < 5.5) {
    recommendedCrop = 'Tea / Acid-tolerant crops';
    confidence = '84%';
    season = 'Perennial';
    advice = 'Soil is acidic; consider soil testing for agricultural lime before row crops.';
  } else if (ph > 7.5) {
    recommendedCrop = 'Barley / Mustard';
    confidence = '85%';
    season = 'Rabi';
    advice = 'Alkaline soils suit barley or mustard; organic compost helps buffer pH over time.';
  }

  return res.json({ recommendedCrop, confidence, season, advice });
});

// =========================================================================
// 3. PLANT DISEASE DETECTION (ML Ensemble + OpenAI/Gemini Vision + CSV history)
// =========================================================================
const DISEASE_CLASSES = [
  'Tomato — Healthy, Early Blight, Late Blight, Bacterial Spot, Leaf Mold, Septoria, Spider Mites, Target Spot, Mosaic Virus, Yellow Leaf Curl',
  'Potato — Healthy, Early Blight, Late Blight',
  'Brinjal — Healthy, Bacterial Wilt, Leaf Spot',
  'Chilli — Healthy, Leaf Curl, Anthracnose',
  'Rice — Healthy, Bacterial Blight, Blast, Brown Spot, Tungro',
  'Maize — Healthy, Common Rust, Northern Leaf Blight, Gray Leaf Spot',
  'Cotton — Healthy, Bacterial Blight, Leaf Curl Virus',
  'Mango — Healthy, Anthracnose, Powdery Mildew',
  'Banana — Healthy, Panama Disease, Sigatoka',
  'Grapes — Healthy, Black Rot, Esca, Leaf Blight',
];

app.get('/api/disease/classes', (_req, res) => {
  return res.json({ classes: DISEASE_CLASSES });
});

app.get('/api/disease/model-info', (_req, res) => {
  const info = getPublicModelInfo();
  if (!info) {
    return res.status(404).json({ error: 'ML model has not been trained yet.' });
  }
  return res.json(info);
});

app.post('/api/disease/predict-symptoms', rateLimit('disease_ml', 40, 60_000), (req, res) => {
  try {
    const rawSymptoms = req.body?.symptoms && typeof req.body.symptoms === 'object' ? req.body.symptoms : {};
    const symptoms: Partial<Record<SymptomKey, number>> = {};
    for (const sk of SYMPTOM_KEYS) {
      if (rawSymptoms[sk]) symptoms[sk] = 1;
    }
    const crop = sanitizeText(req.body?.crop || 'General', 40);
    const leafColor = sanitizeText(req.body?.leafColor || 'green', 20);
    const symptomText = sanitizeText(req.body?.symptomText || '', 300);
    const tempC = req.body?.tempC !== undefined && req.body?.tempC !== '' ? Number(req.body.tempC) : undefined;
    const humidityPct =
      req.body?.humidityPct !== undefined && req.body?.humidityPct !== '' ? Number(req.body.humidityPct) : undefined;
    const rainfallMm =
      req.body?.rainfallMm !== undefined && req.body?.rainfallMm !== '' ? Number(req.body.rainfallMm) : undefined;
    const soilPh = req.body?.soilPh !== undefined && req.body?.soilPh !== '' ? Number(req.body.soilPh) : undefined;

    const result = predictFromSymptoms({
      crop,
      leafColor,
      symptoms,
      symptomText,
      tempC: Number.isFinite(tempC) ? tempC : undefined,
      humidityPct: Number.isFinite(humidityPct) ? humidityPct : undefined,
      rainfallMm: Number.isFinite(rainfallMm) ? rainfallMm : undefined,
      soilPh: Number.isFinite(soilPh) ? soilPh : undefined,
    });

    const predictionId = `ml_${crypto.randomBytes(6).toString('hex')}`;
    const timestamp = new Date().toISOString();
    const record = {
      predictionId,
      farmerId: parseBearer(req)?.uid || 'guest',
      status: result.confidence < 0.5 ? 'uncertain' : result.confidence < 0.7 ? 'low_confidence' : 'confident',
      crop: result.crop,
      disease: result.disease,
      isHealthy: result.isHealthy,
      confidence: result.confidence,
      severity: result.severity,
      topPredictions: result.topPredictions,
      symptoms: result.symptoms,
      precautions: result.precautions,
      treatment: {
        organic: result.organicTreatments,
        chemical: result.chemicalTreatments,
        source: `AgriVistara ML (${result.modelVersion}, 12,000-row structured symptom model)`,
      },
      modelVersion: result.modelVersion,
      disclaimer:
        'Predicted by the local Softmax + Naive Bayes ML model trained on 12,000 structured agronomic symptom rows (not raw camera photographs). Confirm with your local KVK officer before applying chemical treatments.',
      createdAt: timestamp,
    };

    if (parseBearer(req)) {
      insertRow('disease_predictions', record);
    }
    return res.json(record);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'ML symptom prediction failed.' });
  }
});

app.post('/api/disease/train', requireAdmin, rateLimit('disease_train', 3, 60_000), (req, res) => {
  try {
    const epochs = Math.min(200, Math.max(20, Number(req.body?.epochs) || 120));
    const regenerate = Boolean(req.body?.regenerateDataset);
    const model = trainDiseaseModel(epochs, regenerate);
    logAdminAction(req.user!, 'RETRAIN_DISEASE_ML', 'disease_ml_model', model.modelVersion, null, {
      rows: model.datasetRows,
      epochs: model.epochs,
      ensembleTestAccuracy: model.metrics.ensembleTestAccuracy,
      macroF1: model.metrics.macroF1,
    });
    return res.json(getPublicModelInfo());
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Model training failed.' });
  }
});

app.get('/api/admin/storage/training-dataset', requireAdmin, (_req, res) => {
  if (!fs.existsSync(TRAINING_CSV_PATH)) {
    return res.status(404).json({ error: 'Training dataset CSV not found.' });
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="disease_training_dataset.csv"');
  return res.sendFile(TRAINING_CSV_PATH);
});

app.post(
  '/api/disease/predict',
  requireAuth,
  rateLimit('disease', 15, 60_000),
  uploadDisease.single('image'),
  async (req, res) => {
    try {
      let buffer: Buffer | null = null;
      if (req.file?.buffer) {
        buffer = req.file.buffer;
      } else if (typeof req.body?.image === 'string' && req.body.image.length > 0) {
        const cleaned = req.body.image.replace(/^data:image\/[a-z+]+;base64,/i, '');
        buffer = Buffer.from(cleaned, 'base64');
      }

      if (!buffer || buffer.length === 0) {
        return res.status(400).json({ error: 'Please upload a valid plant leaf image (JPG, PNG, or WebP).' });
      }
      if (buffer.length > 10 * 1024 * 1024) {
        return res.status(413).json({ error: 'Image must be 10 MB or smaller.' });
      }

      const info = detectImageFormatAndSize(buffer);
      if (!info) {
        return res.status(400).json({ error: 'Unsupported or corrupted image file. Use JPG, PNG, or WebP.' });
      }
      if (info.width < 100 || info.height < 100 || info.width > 4096 || info.height > 4096) {
        return res.status(400).json({ error: 'Image dimensions must be between 100×100 and 4096×4096 pixels.' });
      }

      const cropHint = sanitizeText(req.body?.crop, 60);
      const { result, provider, model } = await analyzePlantDiseaseWithAI({
        base64: buffer.toString('base64'),
        mimeType: info.mime,
        cropHint: cropHint || undefined,
      });

      const confidence = Math.max(0, Math.min(1, Number(result.confidence) || 0));
      const predictionId = `pred_${crypto.randomBytes(6).toString('hex')}`;
      const timestamp = new Date().toISOString();
      const providerLabel = provider === 'openai' ? 'OpenAI Vision' : 'Gemini Vision';
      const disclaimer =
        `This is an advisory analysis powered by ${providerLabel}. Consult your local agricultural extension officer or KVK for confirmation before applying treatments.`;

      if (confidence < 0.5) {
        const uncertain = {
          predictionId,
          farmerId: req.user!.uid,
          status: 'uncertain',
          crop: sanitizeText(result.crop || cropHint || 'Unknown', 60),
          disease: 'Unable to identify confidently',
          isHealthy: false,
          confidence,
          severity: 'none',
          message: 'Unable to identify confidently. Please try:',
          suggestions: [
            'Upload a clearer photograph with bright natural lighting',
            'Ensure the affected leaf fills most of the frame',
            'Try photographing from a closer angle without blur',
            'Consult a local agricultural expert for confirmation',
          ],
          topPredictions: Array.isArray(result.topPredictions) ? result.topPredictions.slice(0, 3) : [],
          symptoms: [],
          precautions: [],
          treatment: { organic: [], chemical: [], source: 'ICAR Advisory' },
          modelVersion: model,
          disclaimer,
          createdAt: timestamp,
        };
        insertRow('disease_predictions', uncertain);
        return res.json(uncertain);
      }

      const record = {
        predictionId,
        farmerId: req.user!.uid,
        status: confidence < 0.7 ? 'low_confidence' : 'confident',
        crop: sanitizeText(result.crop || cropHint || 'Plant', 60),
        disease: sanitizeText(result.disease || 'Unknown', 100),
        isHealthy: Boolean(result.isHealthy),
        confidence,
        severity: sanitizeText(result.severity || 'moderate', 30),
        topPredictions: Array.isArray(result.topPredictions) ? result.topPredictions.slice(0, 4) : [],
        symptoms: Array.isArray(result.symptoms) ? result.symptoms.slice(0, 8) : [],
        precautions: Array.isArray(result.precautions) ? result.precautions.slice(0, 8) : [],
        treatment: {
          organic: Array.isArray(result.organicTreatments) ? result.organicTreatments.slice(0, 8) : [],
          chemical: Array.isArray(result.chemicalTreatments) ? result.chemicalTreatments.slice(0, 8) : [],
          source: `ICAR Advisory / ${providerLabel}`,
        },
        modelVersion: model,
        disclaimer,
        createdAt: timestamp,
      };
      insertRow('disease_predictions', record);
      return res.json(record);
    } catch (err: any) {
      console.error('Disease predict error:', err);
      const msg = String(err?.message || 'Failed to analyze image.');
      const status =
        msg.includes('No AI API key is configured') || msg.includes('OPENAI_API_KEY') || msg.includes('GEMINI_API_KEY')
          ? 503
          : msg.includes('HTTP 429') || msg.toLowerCase().includes('quota exceeded')
            ? 429
            : 502;
      return res.status(status).json({ error: msg });
    }
  }
);

app.get('/api/disease/history', requireAuth, (req, res) => {
  const cropFilter = sanitizeText(req.query.crop, 60).toLowerCase();
  const rows = getTable('disease_predictions')
    .filter((r) => (req.user!.role === 'admin' || r.farmerId === req.user!.uid))
    .filter((r) => (!cropFilter || String(r.crop || '').toLowerCase().includes(cropFilter)))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 100);
  return res.json({ items: rows });
});

app.delete('/api/disease/history/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const removed = deleteRows(
    'disease_predictions',
    (r) => r.predictionId === id && (r.farmerId === req.user!.uid || req.user!.role === 'admin')
  );
  if (!removed) return res.status(404).json({ error: 'Record not found.' });
  return res.json({ deleted: true });
});

// =========================================================================
// 4. WEATHER API (Live Open-Meteo + 30-min Excel/CSV Cache)
// =========================================================================
const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;

async function getWeatherWithCache(lat: number, lon: number, name?: string) {
  const key = `${lat.toFixed(2)}:${lon.toFixed(2)}`;
  const cached = getTable('weather_cache').find((r) => r.locationKey === key);
  if (cached && cached.fetchedAt) {
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (age >= 0 && age < WEATHER_CACHE_TTL_MS) {
      return {
        location: { latitude: lat, longitude: lon, name: cached.name || name || 'Selected Location', country: 'India' },
        current: cached.currentWeather,
        daily: cached.forecast?.daily || null,
        dailyForecast: cached.forecast?.dailyForecast || [],
        hourlyForecast: cached.forecast?.hourlyForecast || [],
        advisories: cached.advisories || [],
        fetchedAt: cached.fetchedAt,
        cached: true,
        attribution: 'Weather data by Open-Meteo',
      };
    }
  }

  const fresh = await fetchOpenMeteo(lat, lon, name);
  const cacheEntry = {
    locationKey: key,
    latitude: lat,
    longitude: lon,
    name: fresh.location.name,
    currentWeather: fresh.current,
    forecast: {
      daily: fresh.daily,
      dailyForecast: fresh.dailyForecast,
      hourlyForecast: fresh.hourlyForecast,
    },
    advisories: fresh.advisories,
    fetchedAt: fresh.fetchedAt,
  };

  const existing = updateRow('weather_cache', (r) => r.locationKey === key, () => cacheEntry);
  if (!existing) insertRow('weather_cache', cacheEntry);

  return { ...fresh, cached: false };
}

app.get('/api/weather/geocode', async (req, res) => {
  const query = sanitizeText(req.query.query, 80);
  if (query.length < 2) return res.json({ results: [] });
  try {
    const results = await geocodeOpenMeteo(query);
    return res.json({ results });
  } catch (err: any) {
    console.error('Geocode error:', err);
    return res.status(502).json({ error: 'Unable to search locations right now.' });
  }
});

app.get('/api/weather/current', async (req, res) => {
  const lat = Number(req.query.lat ?? 11.0168);
  const lon = Number(req.query.lon ?? 76.9558);
  const name = sanitizeText(req.query.name || 'Coimbatore', 80);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.status(400).json({ error: 'Invalid latitude or longitude.' });
  }
  try {
    const data = await getWeatherWithCache(lat, lon, name);
    return res.json(data);
  } catch (err: any) {
    console.error('Weather error:', err);
    return res.status(502).json({ error: 'Unable to reach Open-Meteo weather service. Please try again.' });
  }
});

app.get('/api/weather/forecast', async (req, res) => {
  const lat = Number(req.query.lat ?? 11.0168);
  const lon = Number(req.query.lon ?? 76.9558);
  const name = sanitizeText(req.query.name || 'Coimbatore', 80);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: 'Invalid coordinates.' });
  }
  try {
    const data = await getWeatherWithCache(lat, lon, name);
    return res.json(data);
  } catch (err: any) {
    return res.status(502).json({ error: 'Unable to fetch forecast from Open-Meteo.' });
  }
});

// =========================================================================
// 5. MARKET INTELLIGENCE (INR + Excel/CSV + Admin Audit Logs)
// =========================================================================
app.get('/api/market/commodities', (_req, res) => {
  const rows = getTable('market_commodities');
  return res.json({ items: rows });
});

app.get('/api/market/prices', (req, res) => {
  const includeUnpublished = req.query.all === 'true' && parseBearer(req)?.role === 'admin';
  const search = sanitizeText(req.query.search, 80).toLowerCase();
  const state = sanitizeText(req.query.state, 60).toLowerCase();
  const commodityId = sanitizeText(req.query.commodityId, 60).toLowerCase();
  const category = sanitizeText(req.query.category, 30).toUpperCase();

  const commoditiesById = new Map(getTable('market_commodities').map((c) => [String(c.commodityId), c]));

  let rows = getTable('market_prices').filter((r) => includeUnpublished || r.published === true);
  if (commodityId) rows = rows.filter((r) => String(r.commodityId).toLowerCase() === commodityId);
  if (state) rows = rows.filter((r) => String(r.state).toLowerCase() === state);
  if (category && category !== 'ALL') {
    rows = rows.filter((r) => commoditiesById.get(String(r.commodityId))?.category === category);
  }
  if (search) {
    rows = rows.filter((r) =>
      `${r.commodityName} ${r.varietyName} ${r.market} ${r.district} ${r.state}`.toLowerCase().includes(search)
    );
  }

  const sourceRank = (r: Record<string, any>) => {
    if (r.sourceType === 'official_api') return 0;
    if (r.sourceType === 'manual_entry') return 1;
    if (r.state && r.state !== 'National Index') return 2;
    return 3;
  };
  rows.sort(
    (a, b) =>
      String(b.priceDate).localeCompare(String(a.priceDate)) ||
      sourceRank(a) - sourceRank(b) ||
      String(b.updatedAt).localeCompare(String(a.updatedAt))
  );
  return res.json({ items: rows.slice(0, 200), total: rows.length, currency: 'INR' });
});

app.get('/api/market/trends', (req, res) => {
  const commodityId = sanitizeText(req.query.commodityId || 'tomato', 60).toLowerCase();
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
  const cutoff = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);

  const rows = getTable('market_prices')
    .filter((r) => r.published && String(r.commodityId).toLowerCase() === commodityId && String(r.priceDate) >= cutoff)
    .sort((a, b) => String(a.priceDate).localeCompare(String(b.priceDate)));

  return res.json({ commodityId, days, points: rows });
});

// Admin market routes
app.post('/api/admin/market/commodity', requireAdmin, (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const category = ['FRUITS', 'VEGETABLES', 'OTHER'].includes(req.body?.category) ? req.body.category : 'VEGETABLES';
  const varietiesRaw = Array.isArray(req.body?.varieties) ? req.body.varieties : [];
  if (!name) return res.status(400).json({ error: 'Commodity name is required.' });

  const commodityId = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  if (getTable('market_commodities').some((c) => c.commodityId === commodityId)) {
    return res.status(409).json({ error: 'Commodity already exists.' });
  }
  const now = new Date().toISOString();
  const varieties = varietiesRaw
    .map((v: any) => {
      const vName = sanitizeText(typeof v === 'string' ? v : v?.name, 60);
      return vName ? { id: vName.toLowerCase().replace(/[^a-z0-9]+/g, '_'), name: vName } : null;
    })
    .filter(Boolean);

  const item = {
    commodityId,
    name,
    category,
    varieties: varieties.length ? varieties : [{ id: 'standard', name: 'Standard' }],
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  insertRow('market_commodities', item);
  logAdminAction(req.user!, 'CREATE_COMMODITY', 'market_commodities', commodityId, null, item);
  return res.status(201).json({ item });
});

app.put('/api/admin/market/commodity/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const prev = getTable('market_commodities').find((c) => c.commodityId === id);
  if (!prev) return res.status(404).json({ error: 'Commodity not found.' });

  const updated = updateRow(
    'market_commodities',
    (c) => c.commodityId === id,
    (c) => ({
      ...c,
      name: req.body?.name ? sanitizeText(req.body.name, 80) : c.name,
      category: ['FRUITS', 'VEGETABLES', 'OTHER'].includes(req.body?.category) ? req.body.category : c.category,
      active: typeof req.body?.active === 'boolean' ? req.body.active : c.active,
      varieties: Array.isArray(req.body?.varieties)
        ? req.body.varieties
            .map((v: any) => {
              const vName = sanitizeText(typeof v === 'string' ? v : v?.name, 60);
              return vName ? { id: vName.toLowerCase().replace(/[^a-z0-9]+/g, '_'), name: vName } : null;
            })
            .filter(Boolean)
        : c.varieties,
      updatedAt: new Date().toISOString(),
    })
  );
  logAdminAction(req.user!, 'UPDATE_COMMODITY', 'market_commodities', id, prev, updated);
  return res.json({ item: updated });
});

app.delete('/api/admin/market/commodity/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  if (getTable('market_prices').some((p) => p.commodityId === id)) {
    return res.status(400).json({ error: 'Cannot delete commodity with associated price records.' });
  }
  const removed = deleteRows('market_commodities', (c) => c.commodityId === id);
  if (!removed) return res.status(404).json({ error: 'Commodity not found.' });
  logAdminAction(req.user!, 'DELETE_COMMODITY', 'market_commodities', id, null, null);
  return res.json({ deleted: true });
});

app.post('/api/admin/market/prices', requireAdmin, (req, res) => {
  const commodityId = sanitizeText(req.body?.commodityId, 60);
  const commodity = getTable('market_commodities').find((c) => c.commodityId === commodityId);
  if (!commodity) return res.status(400).json({ error: 'Select a valid commodity.' });

  const minPrice = Number(req.body?.minPrice);
  const maxPrice = Number(req.body?.maxPrice);
  const modalPrice = Number(req.body?.modalPrice);
  if (![minPrice, maxPrice, modalPrice].every((n) => Number.isFinite(n) && n > 0)) {
    return res.status(400).json({ error: 'Prices must be positive numbers.' });
  }
  if (minPrice > maxPrice) {
    return res.status(400).json({ error: 'Minimum price cannot exceed maximum price.' });
  }
  if (modalPrice < minPrice || modalPrice > maxPrice) {
    return res.status(400).json({ error: 'Modal price must be between minimum and maximum price.' });
  }
  const state = sanitizeText(req.body?.state, 60);
  const district = sanitizeText(req.body?.district, 60);
  const market = sanitizeText(req.body?.market, 100);
  if (!state || !district || !market) {
    return res.status(400).json({ error: 'State, district, and market name are required.' });
  }

  const now = new Date().toISOString();
  const varietyId = sanitizeText(req.body?.varietyId || 'standard', 60);
  const matchedVariety = (commodity.varieties || []).find((v: any) => v.id === varietyId);

  const item = {
    priceId: `px_${crypto.randomBytes(6).toString('hex')}`,
    commodityId,
    commodityName: commodity.name,
    varietyId,
    varietyName: matchedVariety?.name || sanitizeText(req.body?.varietyName || 'Standard', 60),
    state,
    district,
    market,
    minPrice,
    maxPrice,
    modalPrice,
    unit: req.body?.unit === 'per_kg' ? 'per_kg' : 'per_quintal',
    currency: 'INR',
    priceDate: sanitizeText(req.body?.priceDate || now.slice(0, 10), 20),
    source: 'admin_manual',
    sourceType: 'manual_entry',
    enteredBy: req.user!.uid,
    published: req.body?.published !== false,
    createdAt: now,
    updatedAt: now,
  };
  insertRow('market_prices', item);
  insertRow('market_audit_logs', {
    logId: `mal_${crypto.randomBytes(6).toString('hex')}`,
    adminId: req.user!.uid,
    adminName: req.user!.name,
    action: 'CREATE_PRICE',
    priceId: item.priceId,
    previousValue: {},
    newValue: item,
    reason: sanitizeText(req.body?.reason || 'Manual market update', 200),
    timestamp: now,
  });
  return res.status(201).json({ item });
});

app.put('/api/admin/market/prices/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const prev = getTable('market_prices').find((p) => p.priceId === id);
  if (!prev) return res.status(404).json({ error: 'Price record not found.' });

  const minPrice = req.body?.minPrice !== undefined ? Number(req.body.minPrice) : prev.minPrice;
  const maxPrice = req.body?.maxPrice !== undefined ? Number(req.body.maxPrice) : prev.maxPrice;
  const modalPrice = req.body?.modalPrice !== undefined ? Number(req.body.modalPrice) : prev.modalPrice;
  if (
    ![minPrice, maxPrice, modalPrice].every((n) => Number.isFinite(n) && n > 0) ||
    minPrice > maxPrice ||
    modalPrice < minPrice ||
    modalPrice > maxPrice
  ) {
    return res.status(400).json({ error: 'Invalid price range. Ensure min <= modal <= max and all values are positive.' });
  }

  const now = new Date().toISOString();
  const updated = updateRow(
    'market_prices',
    (p) => p.priceId === id,
    (p) => ({
      ...p,
      minPrice,
      maxPrice,
      modalPrice,
      market: req.body?.market ? sanitizeText(req.body.market, 100) : p.market,
      published: typeof req.body?.published === 'boolean' ? req.body.published : p.published,
      updatedAt: now,
    })
  );
  insertRow('market_audit_logs', {
    logId: `mal_${crypto.randomBytes(6).toString('hex')}`,
    adminId: req.user!.uid,
    adminName: req.user!.name,
    action: 'UPDATE_PRICE',
    priceId: id,
    previousValue: prev,
    newValue: updated,
    reason: sanitizeText(req.body?.reason || 'Admin edit', 200),
    timestamp: now,
  });
  return res.json({ item: updated });
});

app.delete('/api/admin/market/prices/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const prev = getTable('market_prices').find((p) => p.priceId === id);
  if (!prev) return res.status(404).json({ error: 'Price record not found.' });
  deleteRows('market_prices', (p) => p.priceId === id);
  insertRow('market_audit_logs', {
    logId: `mal_${crypto.randomBytes(6).toString('hex')}`,
    adminId: req.user!.uid,
    adminName: req.user!.name,
    action: 'DELETE_PRICE',
    priceId: id,
    previousValue: prev,
    newValue: {},
    reason: sanitizeText(req.body?.reason || 'Admin deletion', 200),
    timestamp: new Date().toISOString(),
  });
  return res.json({ deleted: true });
});

app.get('/api/admin/market/audit-logs', requireAdmin, (_req, res) => {
  const logs = getTable('market_audit_logs').sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, 100);
  return res.json({ items: logs });
});

app.post('/api/admin/market/import', requireAdmin, (req, res) => {
  const csvText = String(req.body?.csv || '');
  if (!csvText.trim()) return res.status(400).json({ error: 'CSV content is required.' });
  const parsed = parseCsv(csvText);
  if (parsed.length < 2) return res.status(400).json({ error: 'CSV must include a header row and at least one data row.' });
  const headers = parsed[0].map((h) => h.trim().toLowerCase());
  const now = new Date().toISOString();
  let imported = 0;

  for (let i = 1; i < parsed.length && i <= 500; i++) {
    const row = parsed[i];
    const getCol = (name: string) => {
      const idx = headers.indexOf(name);
      return idx >= 0 ? (row[idx] || '').trim() : '';
    };
    const commodityName = sanitizeText(getCol('commodityname') || getCol('commodity'), 60);
    const modalPrice = Number(getCol('modalprice') || getCol('price'));
    if (!commodityName || !Number.isFinite(modalPrice) || modalPrice <= 0) continue;
    const minPrice = Number(getCol('minprice')) || modalPrice;
    const maxPrice = Number(getCol('maxprice')) || modalPrice;
    insertRow('market_prices', {
      priceId: `px_imp_${crypto.randomBytes(5).toString('hex')}`,
      commodityId: commodityName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      commodityName,
      varietyId: 'standard',
      varietyName: sanitizeText(getCol('varietyname') || getCol('variety') || 'Standard', 60),
      state: sanitizeText(getCol('state') || 'Tamil Nadu', 60),
      district: sanitizeText(getCol('district') || 'General', 60),
      market: sanitizeText(getCol('market') || 'Bulk Import Mandi', 100),
      minPrice,
      maxPrice,
      modalPrice,
      unit: getCol('unit') === 'per_kg' ? 'per_kg' : 'per_quintal',
      currency: 'INR',
      priceDate: sanitizeText(getCol('pricedate') || now.slice(0, 10), 20),
      source: 'admin_csv_import',
      sourceType: 'manual_entry',
      enteredBy: req.user!.uid,
      published: true,
      createdAt: now,
      updatedAt: now,
    });
    imported++;
  }
  logAdminAction(req.user!, 'BULK_IMPORT_PRICES', 'market_prices', 'csv', null, { imported });
  return res.json({ imported });
});

app.post('/api/admin/market/sync-gov', requireAdmin, async (req, res) => {
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'DATA_GOV_IN_API_KEY is not configured. Add it in Settings > Secrets to sync live AGMARKNET prices.',
    });
  }
  try {
    const url = new URL('https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070');
    url.searchParams.set('api-key', apiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '50');
    const r = await fetch(url.toString());
    if (!r.ok) throw new Error(`data.gov.in returned HTTP ${r.status}`);
    const payload: any = await r.json();
    const records = Array.isArray(payload?.records) ? payload.records : [];
    const now = new Date().toISOString();
    let added = 0;

    for (const rec of records) {
      const commodityName = sanitizeText(rec.commodity, 60);
      const modalPrice = Number(rec.modal_price);
      if (!commodityName || !Number.isFinite(modalPrice) || modalPrice <= 0) continue;
      insertRow('market_prices', {
        priceId: `px_gov_${crypto.randomBytes(5).toString('hex')}`,
        commodityId: commodityName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        commodityName,
        varietyId: sanitizeText(rec.variety || 'standard', 40).toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        varietyName: sanitizeText(rec.variety || 'Standard', 60),
        state: sanitizeText(rec.state, 60),
        district: sanitizeText(rec.district, 60),
        market: sanitizeText(rec.market, 100),
        minPrice: Number(rec.min_price) || modalPrice,
        maxPrice: Number(rec.max_price) || modalPrice,
        modalPrice,
        unit: 'per_quintal',
        currency: 'INR',
        priceDate: sanitizeText(rec.arrival_date || now.slice(0, 10), 20),
        source: 'data.gov.in',
        sourceType: 'official_api',
        enteredBy: req.user!.uid,
        published: true,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    }
    return res.json({ synced: added });
  } catch (err: any) {
    return res.status(502).json({ error: err?.message || 'Failed to sync from data.gov.in.' });
  }
});

app.get('/api/admin/market/export', requireAdmin, (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="market_prices.csv"');
  return res.send(exportTableCsv('market_prices'));
});

app.get('/api/market/export', (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="agrivistara_market_prices_inr.csv"');
  return res.send(exportTableCsv('market_prices'));
});

// =========================================================================
// 6. AI ADVISOR CHATBOT (OpenAI/Gemini + Context-Injected + Excel/CSV History)
// =========================================================================
app.post('/api/chat', requireAuth, rateLimit('chat', 25, 60_000), async (req, res) => {
  try {
    const message = sanitizeText(req.body?.message, 1500);
    if (!message) return res.status(400).json({ error: 'Message cannot be empty.' });

    const language = sanitizeText(req.body?.language || 'English', 40);
    const convId = sanitizeText(req.body?.conversationId, 60) || `conv_${crypto.randomBytes(6).toString('hex')}`;

    const userRecord = getTable('users').find((u) => u.uid === req.user!.uid);
    const kbSnippets = retrieveKnowledgeSnippets(message, 3);

    // Optional live weather context from cache (prefer farmer's district, else most recently fetched)
    const weatherEntries = getTable('weather_cache');
    const districtMatch = userRecord?.district
      ? weatherEntries.find((w) => String(w.name || '').toLowerCase().includes(String(userRecord.district).toLowerCase()))
      : null;
    const latestWeather =
      districtMatch ||
      [...weatherEntries].sort((a, b) => String(b.fetchedAt || '').localeCompare(String(a.fetchedAt || '')))[0];
    const weatherSummary = latestWeather
      ? `${latestWeather.name}: ${latestWeather.currentWeather?.temperature}°C, ${latestWeather.currentWeather?.condition}, humidity ${latestWeather.currentWeather?.humidity}%`
      : 'No cached weather yet';

    // Recent disease detection context
    const lastScan = getTable('disease_predictions')
      .filter((d) => d.farmerId === req.user!.uid)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    const diseaseSummary = lastScan
      ? `${lastScan.crop} — ${lastScan.disease} (${Math.round(Number(lastScan.confidence) * 100)}% confidence)`
      : 'No recent scans';

    // Recent market summary for matching crop
    const marketRows = getTable('market_prices')
      .filter((p) => p.published && message.toLowerCase().includes(String(p.commodityName).toLowerCase()))
      .slice(0, 3);
    const marketSummary = marketRows.length
      ? marketRows.map((p) => `${p.commodityName} at ${p.market}: ₹${p.modalPrice}/${p.unit === 'per_kg' ? 'kg' : 'quintal'}`).join('; ')
      : '';

    const existingConv = getTable('chat_history').find(
      (c) => c.conversationId === convId && c.farmerId === req.user!.uid
    );
    const history: { role: 'user' | 'model'; content: string; timestamp: string }[] = Array.isArray(existingConv?.messages)
      ? existingConv.messages
      : [];

    const aiReply = await chatWithAIAdvisor({
      message,
      history,
      farmerContext: {
        name: userRecord?.name || req.user!.name,
        location: userRecord?.district ? `${userRecord.village || ''} ${userRecord.district}, ${userRecord.state}`.trim() : 'India',
        crops: Array.isArray(userRecord?.crops) ? userRecord.crops : [],
        language: language || userRecord?.preferredLanguage || 'English',
        weatherSummary,
        diseaseSummary,
        marketSummary,
        kbSnippets: kbSnippets.map((s) => ({ title: s.title, content: s.content })),
      },
    });

    const now = new Date().toISOString();
    const updatedMessages = [
      ...history,
      { role: 'user' as const, content: message, timestamp: now },
      { role: 'model' as const, content: aiReply.response, timestamp: now },
    ].slice(-40);

    if (existingConv) {
      updateRow(
        'chat_history',
        (c) => c.conversationId === convId && c.farmerId === req.user!.uid,
        (c) => ({ ...c, messages: updatedMessages, language, updatedAt: now })
      );
    } else {
      insertRow('chat_history', {
        conversationId: convId,
        farmerId: req.user!.uid,
        title: message.slice(0, 60),
        language,
        messages: updatedMessages,
        createdAt: now,
        updatedAt: now,
      });
    }

    const sources: { type: string; reference: string }[] = kbSnippets.map((s) => ({
      type: 'knowledge_base',
      reference: s.title,
    }));
    if (latestWeather) sources.push({ type: 'weather', reference: `${latestWeather.name} (Open-Meteo cache)` });
    if (marketRows.length) sources.push({ type: 'market', reference: `${marketRows[0].commodityName} INR records` });

    return res.json({
      conversationId: convId,
      response: aiReply.response,
      suggestedFollowUps: aiReply.suggestedFollowUps || [],
      sources,
    });
  } catch (err: any) {
    console.error('AI chat error:', err);
    const msg = String(err?.message || 'Unable to generate AI response.');
    const status =
      msg.includes('No AI API key is configured') || msg.includes('OPENAI_API_KEY') || msg.includes('GEMINI_API_KEY')
        ? 503
        : msg.includes('HTTP 429') || msg.toLowerCase().includes('quota exceeded')
          ? 429
          : 502;
    return res.status(status).json({ error: msg });
  }
});

app.get('/api/chat/history', requireAuth, (req, res) => {
  const rows = getTable('chat_history')
    .filter((c) => c.farmerId === req.user!.uid)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return res.json({ items: rows });
});

app.delete('/api/chat/history/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const removed = deleteRows('chat_history', (c) => c.conversationId === id && c.farmerId === req.user!.uid);
  if (!removed) return res.status(404).json({ error: 'Conversation not found.' });
  return res.json({ deleted: true });
});

// =========================================================================
// 7. GOVERNMENT SCHEMES
// =========================================================================
app.get('/api/schemes', (req, res) => {
  const isAdmin = parseBearer(req)?.role === 'admin';
  const showAll = req.query.all === 'true' && isAdmin;
  const search = sanitizeText(req.query.search, 80).toLowerCase();
  const category = sanitizeText(req.query.category, 30).toLowerCase();
  const state = sanitizeText(req.query.state, 60);

  let rows = getTable('schemes').filter((s) => showAll || s.status === 'active');
  if (category && category !== 'all') rows = rows.filter((s) => s.category === category);
  if (state && state !== 'ALL') {
    rows = rows.filter((s) => Array.isArray(s.states) && (s.states.includes('ALL') || s.states.includes(state)));
  }
  if (search) {
    rows = rows.filter((s) => `${s.name} ${s.shortDescription} ${s.department}`.toLowerCase().includes(search));
  }
  return res.json({ items: rows });
});

app.get('/api/schemes/recommended', requireAuth, (req, res) => {
  const user = getTable('users').find((u) => u.uid === req.user!.uid);
  const all = getTable('schemes').filter((s) => s.status === 'active');
  if (!user) return res.json({ items: all.slice(0, 4) });

  const recommended = all.filter((s) => {
    const stateMatch = Array.isArray(s.states) && (s.states.includes('ALL') || !user.state || s.states.includes(user.state));
    const maxLand = Number(s.eligibility?.maxLandholding || 0);
    const areaInHa = user.landAreaUnit === 'hectares' ? Number(user.landArea || 0) : Number(user.landArea || 0) * 0.4047;
    const landMatch = !maxLand || areaInHa <= maxLand;
    const eligCrops: string[] = Array.isArray(s.eligibleCrops) ? s.eligibleCrops : [];
    const userCrops: string[] = Array.isArray(user.crops) ? user.crops : [];
    const cropMatch = eligCrops.length === 0 || userCrops.length === 0 || eligCrops.some((c) => userCrops.some((u) => u.toLowerCase() === c.toLowerCase()));
    return stateMatch && landMatch && cropMatch;
  });

  return res.json({ items: recommended });
});

app.get('/api/schemes/:id', (req, res) => {
  const viewer = parseBearer(req);
  const s = getTable('schemes').find((x) => x.schemeId === req.params.id);
  if (!s || (s.status !== 'active' && viewer?.role !== 'admin')) {
    return res.status(404).json({ error: 'Scheme not found.' });
  }
  return res.json({ item: s });
});

app.post('/api/admin/schemes', requireAdmin, (req, res) => {
  const name = sanitizeText(req.body?.name, 140);
  const shortDescription = sanitizeText(req.body?.shortDescription, 300);
  if (!name || !shortDescription) {
    return res.status(400).json({ error: 'Scheme name and short description are required.' });
  }
  const now = new Date().toISOString();
  const item = {
    schemeId: `sch_${crypto.randomBytes(5).toString('hex')}`,
    name,
    shortDescription,
    category: req.body?.category === 'state' ? 'state' : 'central',
    department: sanitizeText(req.body?.department || 'Ministry of Agriculture', 120),
    states: Array.isArray(req.body?.states) && req.body.states.length ? req.body.states.map((s: unknown) => sanitizeText(s, 60)) : ['ALL'],
    description: sanitizeText(req.body?.description || shortDescription, 1500),
    objectives: Array.isArray(req.body?.objectives) ? req.body.objectives.map((x: unknown) => sanitizeText(x, 200)).filter(Boolean) : [],
    benefits: { financial: sanitizeText(req.body?.financialBenefit || '', 200), other: [] },
    eligibility: { criteria: Array.isArray(req.body?.criteria) ? req.body.criteria.map((x: unknown) => sanitizeText(x, 200)).filter(Boolean) : [], exclusions: [], maxLandholding: Number(req.body?.maxLandholding) || 100 },
    eligibleCrops: Array.isArray(req.body?.eligibleCrops) ? req.body.eligibleCrops : [],
    documents: Array.isArray(req.body?.documents) ? req.body.documents.map((x: unknown) => sanitizeText(x, 120)).filter(Boolean) : ['Aadhaar Card', 'Land Record'],
    applicationProcess: Array.isArray(req.body?.applicationProcess) ? req.body.applicationProcess.map((x: unknown) => sanitizeText(x, 200)).filter(Boolean) : ['Visit official portal'],
    applicationUrl: validateSafeUrl(req.body?.applicationUrl),
    sourceUrl: validateSafeUrl(req.body?.sourceUrl || req.body?.applicationUrl),
    contactInfo: { phone: sanitizeText(req.body?.phone || '', 40), email: sanitizeText(req.body?.email || '', 80) },
    faqs: [],
    status: req.body?.status === 'draft' ? 'draft' : 'active',
    createdAt: now,
    publishedAt: now,
    lastVerifiedAt: now,
    nextReviewAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    sourceCheckResult: 'verified',
    deadline: req.body?.deadline ? sanitizeText(req.body.deadline, 20) : null,
    reviewIntervalDays: 7,
  };
  insertRow('schemes', item);
  insertRow('scheme_update_logs', {
    logId: `sul_${crypto.randomBytes(5).toString('hex')}`,
    schemeId: item.schemeId,
    schemeName: item.name,
    action: 'CREATE',
    changedFields: ['all'],
    previousValues: {},
    newValues: item,
    source: 'admin_manual',
    reviewedBy: req.user!.name,
    reviewedAt: now,
    createdAt: now,
  });
  return res.status(201).json({ item });
});

app.post('/api/admin/schemes/:id/verify', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const now = new Date().toISOString();
  const updated = updateRow('schemes', (s) => s.schemeId === id, (s) => ({
    ...s,
    lastVerifiedAt: now,
    nextReviewAt: new Date(Date.now() + (Number(s.reviewIntervalDays) || 7) * 86400_000).toISOString(),
    sourceCheckResult: 'verified',
  }));
  if (!updated) return res.status(404).json({ error: 'Scheme not found.' });
  insertRow('scheme_update_logs', {
    logId: `sul_${crypto.randomBytes(5).toString('hex')}`,
    schemeId: id,
    schemeName: updated.name,
    action: 'VERIFY',
    changedFields: ['lastVerifiedAt', 'sourceCheckResult'],
    previousValues: {},
    newValues: { sourceCheckResult: 'verified', lastVerifiedAt: now },
    source: 'manual_review',
    reviewedBy: req.user!.name,
    reviewedAt: now,
    createdAt: now,
  });
  return res.json({ item: updated });
});

app.post('/api/admin/schemes/:id/publish', requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const updated = updateRow('schemes', (s) => s.schemeId === id, (s) => ({
    ...s,
    status: s.status === 'active' ? 'draft' : 'active',
  }));
  if (!updated) return res.status(404).json({ error: 'Scheme not found.' });
  return res.json({ item: updated });
});

app.delete('/api/admin/schemes/:id', requireAdmin, (req, res) => {
  const removed = deleteRows('schemes', (s) => s.schemeId === req.params.id);
  if (!removed) return res.status(404).json({ error: 'Scheme not found.' });
  return res.json({ deleted: true });
});

app.get('/api/admin/schemes/pending', requireAdmin, (_req, res) => {
  const items = getTable('schemes').filter((s) => s.sourceCheckResult !== 'verified');
  return res.json({ items });
});

// =========================================================================
// 8. EQUIPMENT & VEHICLE RENTAL MARKETPLACE (Double-booking prevention)
// =========================================================================
function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

function getDateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const cur = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  let guard = 0;
  while (cur <= last && guard < 120) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return out;
}

function sanitizeListingForViewer(l: Record<string, any>, viewer: AuthUser | null) {
  // Hide owner phone from anonymous visitors
  if (!viewer) {
    return { ...l, ownerPhone: 'Sign in to view contact' };
  }
  return l;
}

app.get('/api/rentals', (req, res) => {
  const viewer = parseBearer(req);
  const showAll = req.query.all === 'true' && viewer?.role === 'admin';
  const search = sanitizeText(req.query.search, 80).toLowerCase();
  const category = sanitizeText(req.query.category, 40).toLowerCase();
  const state = sanitizeText(req.query.state, 60).toLowerCase();
  const maxRate = Number(req.query.maxRate || 0);

  let items = getTable('rental_listings').filter((l) => showAll || l.approvalStatus === 'approved');
  if (category && category !== 'all') items = items.filter((l) => String(l.category).toLowerCase() === category);
  if (state) items = items.filter((l) => String(l.location?.state || '').toLowerCase() === state);
  if (maxRate > 0) items = items.filter((l) => Number(l.pricing?.rate || 0) <= maxRate);
  if (search) {
    items = items.filter((l) =>
      `${l.equipmentName} ${l.brand} ${l.category} ${l.location?.district} ${l.location?.village} ${l.location?.state}`
        .toLowerCase()
        .includes(search)
    );
  }
  items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return res.json({ items: items.map((l) => sanitizeListingForViewer(l, viewer)) });
});

app.get('/api/rentals/my-listings', requireAuth, (req, res) => {
  const items = getTable('rental_listings').filter((l) => l.ownerId === req.user!.uid);
  return res.json({ items });
});

app.get('/api/rentals/my-bookings', requireAuth, (req, res) => {
  const all = getTable('rental_bookings');
  const myRequests = all.filter((b) => b.renterId === req.user!.uid);
  const incomingRequests = all.filter((b) => b.ownerId === req.user!.uid);
  return res.json({ myRequests, incomingRequests });
});

app.get('/api/rentals/:id', (req, res) => {
  const viewer = parseBearer(req);
  const listing = getTable('rental_listings').find((l) => l.listingId === req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const canViewUnapproved = viewer && (viewer.role === 'admin' || viewer.uid === listing.ownerId);
  if (listing.approvalStatus !== 'approved' && !canViewUnapproved) {
    return res.status(404).json({ error: 'Listing not found.' });
  }
  if (listing.approvalStatus === 'approved') {
    updateRow('rental_listings', (l) => l.listingId === req.params.id, (l) => ({ ...l, views: (Number(l.views) || 0) + 1 }));
  }
  return res.json({ item: sanitizeListingForViewer(listing, viewer) });
});

app.post('/api/rentals/upload-image', requireAuth, uploadImage.single('image'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Please select an image.' });
    const url = saveValidatedUpload(req.file.buffer);
    return res.json({ url });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Image upload failed.' });
  }
});

app.post('/api/rentals', requireAuth, (req, res) => {
  const owner = getTable('users').find((u) => u.uid === req.user!.uid);
  const equipmentName = sanitizeText(req.body?.equipmentName, 100);
  const brand = sanitizeText(req.body?.brand, 60);
  const model = sanitizeText(req.body?.model, 60);
  const description = sanitizeText(req.body?.description, 500);
  const category = sanitizeText(req.body?.category || 'tractor', 40).toLowerCase();
  const rate = Number(req.body?.pricing?.rate);
  if (!equipmentName || !brand || !description || !Number.isFinite(rate) || rate <= 0) {
    return res.status(400).json({ error: 'Equipment name, brand, description, and a valid rental rate are required.' });
  }
  const pincode = sanitizeText(req.body?.location?.pincode, 10).replace(/[^0-9]/g, '');
  if (pincode.length !== 6) {
    return res.status(400).json({ error: 'Please enter a valid 6-digit Indian pincode.' });
  }

  const now = new Date().toISOString();
  const safeImages = Array.isArray(req.body?.images)
    ? req.body.images
        .map((u: unknown) => String(u ?? ''))
        .filter((u: string) => u.startsWith('/api/uploads/') || u.startsWith('/images/'))
        .slice(0, 5)
    : [];

  const listing = {
    listingId: `rent_${crypto.randomBytes(6).toString('hex')}`,
    ownerId: req.user!.uid,
    ownerName: owner?.name || req.user!.name,
    ownerPhone: owner?.phone || 'Contact via app',
    category,
    equipmentName,
    brand,
    model,
    manufacturingYear: Number(req.body?.manufacturingYear) || 2022,
    condition: ['excellent', 'good', 'fair'].includes(req.body?.condition) ? req.body.condition : 'good',
    fuelType: sanitizeText(req.body?.fuelType || 'diesel', 30),
    description,
    images: safeImages.length ? safeImages : [category === 'harvester' ? '/images/equipment_harvester.jpg' : '/images/equipment_tractor.jpg'],
    location: {
      state: sanitizeText(req.body?.location?.state, 60),
      district: sanitizeText(req.body?.location?.district, 60),
      village: sanitizeText(req.body?.location?.village, 80),
      pincode,
      coordinates: { lat: 0, lon: 0 },
    },
    pricing: {
      rate,
      unit: ['hour', 'day', 'week'].includes(req.body?.pricing?.unit) ? req.body.pricing.unit : 'day',
      securityDeposit: Math.max(0, Number(req.body?.pricing?.securityDeposit) || 0),
      minRentalPeriod: Math.max(1, Number(req.body?.pricing?.minRentalPeriod) || 1),
      minRentalUnit: sanitizeText(req.body?.pricing?.minRentalUnit || 'days', 20),
      maxRentalPeriod: Math.max(1, Number(req.body?.pricing?.maxRentalPeriod) || 30),
      maxRentalUnit: sanitizeText(req.body?.pricing?.maxRentalUnit || 'days', 20),
      deliveryAvailable: Boolean(req.body?.pricing?.deliveryAvailable),
      deliveryCharge: Math.max(0, Number(req.body?.pricing?.deliveryCharge) || 0),
    },
    availability: {
      availableFrom: sanitizeText(req.body?.availability?.availableFrom || now.slice(0, 10), 20),
      availableUntil: sanitizeText(req.body?.availability?.availableUntil || new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10), 20),
      blockedDates: [],
    },
    contactPreferences: {
      allowPhone: req.body?.contactPreferences?.allowPhone !== false,
      allowWhatsApp: Boolean(req.body?.contactPreferences?.allowWhatsApp),
      allowInApp: true,
    },
    approvalStatus: 'approved', // Immediately discoverable; admins can pause/reject from /admin/rentals
    views: 0,
    createdAt: now,
    updatedAt: now,
  };
  insertRow('rental_listings', listing);
  return res.status(201).json({ item: listing });
});

app.delete('/api/rentals/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const removed = deleteRows('rental_listings', (l) => l.listingId === id && (l.ownerId === req.user!.uid || req.user!.role === 'admin'));
  if (!removed) return res.status(404).json({ error: 'Listing not found.' });
  deleteRows('rental_bookings', (b) => b.listingId === id);
  deleteRows('rental_reports', (r) => r.listingId === id);
  return res.json({ deleted: true });
});

app.post('/api/rentals/:id/booking', requireAuth, (req, res) => {
  const listing = getTable('rental_listings').find((l) => l.listingId === req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.ownerId === req.user!.uid) {
    return res.status(400).json({ error: 'You cannot book your own equipment listing.' });
  }

  const startDate = sanitizeText(req.body?.startDate, 20);
  const endDate = sanitizeText(req.body?.endDate, 20);
  const startTime = sanitizeText(req.body?.startTime || '08:00', 10);
  const endTime = sanitizeText(req.body?.endTime || '18:00', 10);
  if (!startDate || !endDate || endDate < startDate) {
    return res.status(400).json({ error: 'Please select valid start and end dates.' });
  }

  // Prevent double booking against blockedDates & accepted/confirmed/ongoing bookings
  const blocked: string[] = Array.isArray(listing.availability?.blockedDates) ? listing.availability.blockedDates : [];
  const requestedDates = getDateRange(startDate, endDate);
  if (requestedDates.some((d) => blocked.includes(d))) {
    return res.status(409).json({ error: 'Selected dates are already booked for this equipment.' });
  }
  const overlapping = getTable('rental_bookings').some(
    (b) =>
      b.listingId === listing.listingId &&
      ['accepted', 'confirmed', 'ongoing'].includes(b.status) &&
      datesOverlap(startDate, endDate, b.startDate, b.endDate)
  );
  if (overlapping) {
    return res.status(409).json({ error: 'Requested dates overlap with an existing confirmed booking.' });
  }

  const unit = listing.pricing?.unit || 'day';
  const rate = Number(listing.pricing?.rate || 0);
  const minPeriod = Number(listing.pricing?.minRentalPeriod || 1);
  let value = 1;
  if (unit === 'hour') {
    const startDt = new Date(`${startDate}T${startTime}:00`);
    const endDt = new Date(`${endDate}T${endTime}:00`);
    const diffHours = Math.max(1, Math.ceil((endDt.getTime() - startDt.getTime()) / 3600_000));
    value = Math.max(diffHours, minPeriod);
  } else if (unit === 'week') {
    const weeks = Math.max(1, Math.ceil(requestedDates.length / 7));
    value = Math.max(weeks, minPeriod);
  } else {
    value = Math.max(requestedDates.length, minPeriod);
  }

  const renter = getTable('users').find((u) => u.uid === req.user!.uid);
  const now = new Date().toISOString();
  const booking = {
    bookingId: `book_${crypto.randomBytes(6).toString('hex')}`,
    listingId: listing.listingId,
    equipmentName: listing.equipmentName,
    ownerId: listing.ownerId,
    ownerName: listing.ownerName,
    renterId: req.user!.uid,
    renterName: renter?.name || req.user!.name,
    renterPhone: renter?.phone || 'Contact via app',
    startDate,
    startTime,
    endDate,
    endTime,
    duration: { value, unit: `${unit}${value > 1 ? 's' : ''}` },
    rate,
    rateUnit: unit,
    estimatedTotal: value * rate,
    securityDeposit: Number(listing.pricing?.securityDeposit || 0),
    specialRequirements: sanitizeText(req.body?.specialRequirements, 300),
    status: 'pending',
    statusHistory: [{ status: 'pending', timestamp: now }],
    createdAt: now,
    updatedAt: now,
  };
  insertRow('rental_bookings', booking);
  return res.status(201).json({ item: booking });
});

app.put('/api/rentals/bookings/:id/status', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const nextStatus = sanitizeText(req.body?.status, 30);
  const allowed = ['accepted', 'rejected', 'confirmed', 'cancelled', 'completed'];
  if (!allowed.includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid booking status.' });
  }

  const booking = getTable('rental_bookings').find((b) => b.bookingId === id);
  if (!booking) return res.status(404).json({ error: 'Booking not found.' });

  const isOwner = booking.ownerId === req.user!.uid;
  const isRenter = booking.renterId === req.user!.uid;
  const isAdmin = req.user!.role === 'admin';
  if (!isOwner && !isRenter && !isAdmin) {
    return res.status(403).json({ error: 'Not authorized to update this booking.' });
  }
  if ((nextStatus === 'accepted' || nextStatus === 'rejected' || nextStatus === 'confirmed' || nextStatus === 'completed') && !isOwner && !isAdmin) {
    return res.status(403).json({ error: 'Only the equipment owner can update this booking status.' });
  }
  if (nextStatus === 'cancelled' && !isRenter && !isOwner && !isAdmin) {
    return res.status(403).json({ error: 'Not authorized to cancel this booking.' });
  }

  if (nextStatus === 'accepted' || nextStatus === 'confirmed') {
    const listing = getTable('rental_listings').find((l) => l.listingId === booking.listingId);
    const conflict = getTable('rental_bookings').some(
      (b) =>
        b.bookingId !== id &&
        b.listingId === booking.listingId &&
        ['accepted', 'confirmed', 'ongoing'].includes(b.status) &&
        datesOverlap(booking.startDate, booking.endDate, b.startDate, b.endDate)
    );
    if (conflict) {
      return res.status(409).json({ error: 'Cannot accept: overlaps with another accepted booking.' });
    }
    if (listing) {
      const range = getDateRange(booking.startDate, booking.endDate);
      const merged = Array.from(new Set([...(listing.availability?.blockedDates || []), ...range]));
      updateRow('rental_listings', (l) => l.listingId === listing.listingId, (l) => ({
        ...l,
        availability: { ...l.availability, blockedDates: merged },
        updatedAt: new Date().toISOString(),
      }));
    }
  } else if (nextStatus === 'cancelled' || nextStatus === 'rejected') {
    const listing = getTable('rental_listings').find((l) => l.listingId === booking.listingId);
    if (listing && Array.isArray(listing.availability?.blockedDates) && listing.availability.blockedDates.length > 0) {
      const activeOthers = getTable('rental_bookings').filter(
        (b) =>
          b.bookingId !== id &&
          b.listingId === booking.listingId &&
          ['accepted', 'confirmed', 'ongoing'].includes(b.status)
      );
      const stillBlocked = new Set<string>();
      for (const other of activeOthers) {
        for (const d of getDateRange(other.startDate, other.endDate)) stillBlocked.add(d);
      }
      const releaseSet = new Set(getDateRange(booking.startDate, booking.endDate));
      const updatedBlocked = listing.availability.blockedDates.filter(
        (d: string) => !releaseSet.has(d) || stillBlocked.has(d)
      );
      updateRow('rental_listings', (l) => l.listingId === listing.listingId, (l) => ({
        ...l,
        availability: { ...l.availability, blockedDates: updatedBlocked },
        updatedAt: new Date().toISOString(),
      }));
    }
  }

  const now = new Date().toISOString();
  const updated = updateRow('rental_bookings', (b) => b.bookingId === id, (b) => ({
    ...b,
    status: nextStatus,
    statusHistory: [...(Array.isArray(b.statusHistory) ? b.statusHistory : []), { status: nextStatus, timestamp: now }],
    updatedAt: now,
  }));
  return res.json({ item: updated });
});

app.post('/api/rentals/:id/report', requireAuth, (req, res) => {
  const listing = getTable('rental_listings').find((l) => l.listingId === req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const reason = sanitizeText(req.body?.reason, 120);
  if (!reason) return res.status(400).json({ error: 'Please select a reason.' });
  const report = {
    reportId: `rep_${crypto.randomBytes(5).toString('hex')}`,
    listingId: listing.listingId,
    equipmentName: listing.equipmentName,
    reporterId: req.user!.uid,
    reporterName: req.user!.name,
    reason,
    details: sanitizeText(req.body?.details, 400),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  insertRow('rental_reports', report);
  return res.status(201).json({ item: report });
});

// Admin rentals
app.get('/api/admin/rentals', requireAdmin, (_req, res) => {
  return res.json({
    listings: getTable('rental_listings'),
    bookings: getTable('rental_bookings'),
    reports: getTable('rental_reports'),
  });
});

app.put('/api/admin/rentals/:id/approve', requireAdmin, (req, res) => {
  const updated = updateRow('rental_listings', (l) => l.listingId === req.params.id, (l) => ({
    ...l,
    approvalStatus: 'approved',
    updatedAt: new Date().toISOString(),
  }));
  if (!updated) return res.status(404).json({ error: 'Listing not found.' });
  logAdminAction(req.user!, 'APPROVE_RENTAL', 'rental_listings', String(req.params.id), null, { approvalStatus: 'approved' });
  return res.json({ item: updated });
});

app.put('/api/admin/rentals/:id/reject', requireAdmin, (req, res) => {
  const updated = updateRow('rental_listings', (l) => l.listingId === req.params.id, (l) => ({
    ...l,
    approvalStatus: 'rejected',
    updatedAt: new Date().toISOString(),
  }));
  if (!updated) return res.status(404).json({ error: 'Listing not found.' });
  logAdminAction(req.user!, 'REJECT_RENTAL', 'rental_listings', String(req.params.id), null, { approvalStatus: 'rejected' });
  return res.json({ item: updated });
});

// =========================================================================
// 9. ADMIN EXCEL / CSV STORAGE MANAGER
// =========================================================================
app.get('/api/admin/storage/stats', requireAdmin, (_req, res) => {
  return res.json(getStorageStats());
});

app.get('/api/admin/storage/preview/:table', requireAdmin, (req, res) => {
  const table = String(req.params.table) as TableName;
  if (!TABLE_NAMES.includes(table)) return res.status(404).json({ error: 'Table not found.' });
  const rows = getTable(table).slice(0, 50).map((r) => (table === 'users' ? sanitizePublicUser(r) : r));
  return res.json({ table, rows, total: getTable(table).length });
});

app.get('/api/admin/storage/export/:table', requireAdmin, (req, res) => {
  const table = String(req.params.table) as TableName;
  if (!TABLE_NAMES.includes(table)) return res.status(404).json({ error: 'Table not found.' });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${table}.csv"`);
  return res.send(exportTableCsv(table));
});

app.get('/api/admin/storage/workbook', requireAdmin, (_req, res) => {
  syncExcelWorkbookNow();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="agrivistara_db.xlsx"');
  return res.sendFile(EXCEL_DB_PATH);
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  return res.json({
    users: getTable('users').length,
    commodities: getTable('market_commodities').length,
    prices: getTable('market_prices').length,
    scans: getTable('disease_predictions').length,
    schemes: getTable('schemes').length,
    pendingSchemes: getTable('schemes').filter((s) => s.sourceCheckResult !== 'verified').length,
    rentals: getTable('rental_listings').length,
    bookings: getTable('rental_bookings').length,
    openReports: getTable('rental_reports').filter((r) => r.status === 'open').length,
    logs: getTable('admin_logs').sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))).slice(0, 20),
  });
});

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const items = getTable('users')
    .map((u) => sanitizePublicUser(u))
    .sort((a, b) => {
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (b.role === 'admin' && a.role !== 'admin') return 1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  return res.json({
    items,
    envAdminConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
  });
});

app.post('/api/admin/users/:uid/reset-password', requireAdmin, rateLimit('admin_reset_password', 20, 60_000), async (req, res) => {
  try {
    const uid = String(req.params.uid || '').trim();
    const newPassword = String(req.body?.newPassword ?? '');
    if (!uid) return res.status(400).json({ error: 'User ID is required.' });
    if (uid === 'env_admin') {
      return res.status(400).json({
        error: 'Environment admin passcode must be updated in Settings > Secrets under ADMIN_PASSCODE.',
      });
    }
    const target = getTable('users').find((u) => u.uid === uid);
    if (!target) return res.status(404).json({ error: 'Account not found.' });
    const minLen = target.role === 'admin' ? 8 : 6;
    if (newPassword.length < minLen) {
      return res.status(400).json({ error: `New password must be at least ${minLen} characters.` });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const now = new Date().toISOString();
    updateRow(
      'users',
      (u) => u.uid === uid,
      (u) => ({ ...u, passwordHash, updatedAt: now })
    );
    logAdminAction(req.user!, 'RESET_PASSWORD', 'user', uid, {}, { role: target.role, resetAt: now });
    return res.json({ updated: true, message: `Password reset for ${target.email || target.name}.` });
  } catch (err) {
    console.error('Admin reset password error:', err);
    return res.status(500).json({ error: 'Could not reset password.' });
  }
});

// Unknown API routes return JSON 404
app.use('/api', (_req, res) => {
  return res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds the allowed size limit.' : err.message;
    return res.status(status).json({ error: msg });
  }
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && (err as any)?.status === 400)) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload exceeds the allowed size limit.' });
  }
  console.error('Server error:', err);
  return res.status(500).json({ error: 'Internal server error.' });
});

// --- Frontend Mounting (Vite dev middleware or built dist/client) ---
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Prevent Vite 8's dev client from attempting a blocked ws://*:24678 connection in proxy previews
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(patched);
      } catch (err) {
        return next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const clientDir = path.resolve(process.cwd(), 'dist', 'client');
    app.use(express.static(clientDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`AgriVistara running at http://${HOST}:${PORT} (Excel/CSV storage in ${DATA_DIR})`);
  });

  server.on('error', (err) => {
    console.error('Server failed to start:', err);
    process.exit(1);
  });

  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => {
      try { flushExcelIfDirty(); } catch {}
      try { server.closeAllConnections?.(); } catch {}
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 300).unref();
    });
  }
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
