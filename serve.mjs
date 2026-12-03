/**
 * خادم محلي بسيط لمنصة مراقبة الجودة — كاك بنك
 * التشغيل:  node serve.mjs   ثم فتح http://127.0.0.1:8787
 * لا يحتاج أي حزم خارجية.
 */
import { createServer } from 'node:http';
import { readFile, stat, writeFile, unlink } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = join(ROOT, 'data');
const MODEL_FILE_DIR = join(DATA_DIR, 'model-files');
const MAX_MODEL_FILE_BYTES = 10 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

await mkdir(MODEL_FILE_DIR, { recursive: true });
const databasePath = join(DATA_DIR, 'quality-platform.db');
const database = new DatabaseSync(databasePath);
database.exec(`
  CREATE TABLE IF NOT EXISTS app_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS branches (
    id TEXT PRIMARY KEY,
    code TEXT,
    name TEXT NOT NULL,
    city TEXT,
    manager TEXT,
    type TEXT,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS atms (
    id TEXT PRIMARY KEY,
    code TEXT,
    branch_id TEXT,
    area TEXT,
    latitude REAL,
    longitude REAL,
    status TEXT,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS models (
    id TEXT PRIMARY KEY,
    code TEXT,
    title TEXT NOT NULL,
    category TEXT,
    scope TEXT,
    owner TEXT,
    version TEXT,
    status TEXT,
    review_date TEXT,
    next_review TEXT,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS complaints (
    id TEXT PRIMARY KEY,
    reference_number TEXT,
    branch_id TEXT,
    complaint_type TEXT,
    status TEXT,
    created_date TEXT,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS findings (
    id TEXT PRIMARY KEY,
    branch_id TEXT,
    severity TEXT,
    status TEXT,
    created_date TEXT,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS evaluations (
    id TEXT PRIMARY KEY,
    branch_id TEXT,
    period TEXT,
    score REAL,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS inspections (
    id TEXT PRIMARY KEY,
    branch_id TEXT,
    visit_date TEXT,
    score REAL,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS surveys (
    id TEXT PRIMARY KEY,
    branch_id TEXT,
    survey_date TEXT,
    score REAL,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS kpi_values (
    id TEXT PRIMARY KEY,
    kpi TEXT,
    branch_id TEXT,
    month TEXT,
    value REAL,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
    title TEXT,
    course_date TEXT,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    meeting_date TEXT,
    title TEXT,
    status TEXT,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    entity TEXT,
    entity_id TEXT,
    username TEXT,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    branch_id TEXT,
    title TEXT
  );
  CREATE TABLE IF NOT EXISTS role_permissions (
    role TEXT PRIMARY KEY,
    permissions TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  )
`);

const ROLE_PERMISSIONS = {
  admin: ['write', 'complaints.write', 'meetings', 'settings', 'export'],
  quality: ['write', 'complaints.write', 'meetings', 'settings', 'export'],
  committee: ['meetings', 'export'],
  branch: ['complaints.write', 'export'],
  viewer: ['export']
};

const passwordHash = (password) => {
  const salt = randomBytes(16).toString('hex');
  const key = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${key}`;
};

const verifyPassword = (password, encoded) => {
  const parts = String(encoded || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const actual = scryptSync(password, parts[1], 64);
  const expected = Buffer.from(parts[2], 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const sessionMap = new Map();

function syncUsers(payload) {
  if (!payload || !Array.isArray(payload.users)) return;
  const seen = new Set();
  const upsert = database.prepare(`
    INSERT INTO users (id, name, username, password_hash, role, branch_id, title)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, username=excluded.username, role=excluded.role,
      branch_id=excluded.branch_id, title=excluded.title
  `);
  for (const user of payload.users) {
    if (!user || !user.id || !user.username) continue;
    seen.add(user.id);
    const existing = database.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id);
    let hash = existing?.password_hash;
    if (!hash || (user.password && !verifyPassword(String(user.password), hash))) {
      hash = passwordHash(String(user.password || randomBytes(12).toString('hex')));
    }
    upsert.run(user.id, user.name || user.username, user.username, hash, user.role || 'viewer', user.branchId || null, user.title || null);
  }

  const existingUsers = database.prepare('SELECT id FROM users').all();
  const remove = database.prepare('DELETE FROM users WHERE id = ?');
  for (const existing of existingUsers) {
    if (!seen.has(existing.id)) remove.run(existing.id);
  }
}

function syncPermissions() {
  const upsert = database.prepare(`
    INSERT INTO role_permissions (role, permissions)
    VALUES (?, ?)
    ON CONFLICT(role) DO UPDATE SET permissions=excluded.permissions
  `);
  for (const [role, permissions] of Object.entries(ROLE_PERMISSIONS)) {
    upsert.run(role, JSON.stringify(permissions));
  }
}

function syncDomainTables(payload) {
  if (!payload) return;

  const settings = payload.settings || {};
  database.prepare(`
    INSERT INTO settings (id, payload, updated_at)
    VALUES (1, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at
  `).run(JSON.stringify(settings));

  const syncCollection = (table, rows, columns, aliases = {}) => {
    if (!Array.isArray(rows)) return;
    const ids = new Set(rows.map(row => row.id).filter(Boolean));
    const existing = database.prepare(`SELECT id FROM ${table}`).all();
    const remove = database.prepare(`DELETE FROM ${table} WHERE id = ?`);
    for (const row of existing) if (!ids.has(row.id)) remove.run(row.id);

    const placeholders = columns.map(() => '?').join(', ');
    const update = columns.map(column => `${column}=excluded.${column}`).join(', ');
    const upsert = database.prepare(`
      INSERT INTO ${table} (id, ${columns.join(', ')}, payload, updated_at)
      VALUES (?, ${placeholders}, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET ${update}, payload=excluded.payload, updated_at=excluded.updated_at
    `);
    for (const row of rows) {
      if (!row.id) continue;
      const values = columns.map(column => {
        const sourceNames = aliases[column] || [column];
        for (const sourceName of sourceNames) {
          if (row[sourceName] !== undefined && row[sourceName] !== null) return row[sourceName];
        }
        return null;
      });
      upsert.run(row.id, ...values, JSON.stringify(row));
    }
  };

  syncCollection('branches', payload.branches, ['code', 'name', 'city', 'manager', 'type']);
  syncCollection('atms', payload.atms,
    ['code', 'branch_id', 'area', 'latitude', 'longitude', 'status'],
    { branch_id: ['branchId'], latitude: ['latitude'], longitude: ['longitude'], status: ['status'] });
  syncCollection('models', payload.models,
    ['code', 'title', 'category', 'scope', 'owner', 'version', 'status', 'review_date', 'next_review'],
    { review_date: ['reviewDate'], next_review: ['nextReview'] });
  syncCollection('complaints', payload.complaints,
    ['reference_number', 'branch_id', 'complaint_type', 'status', 'created_date'],
    { reference_number: ['ref', 'reference', 'referenceNumber'], branch_id: ['branchId'], complaint_type: ['type'], created_date: ['date', 'createdAt'] });
  syncCollection('findings', payload.findings,
    ['branch_id', 'severity', 'status', 'created_date'],
    { branch_id: ['branchId'], created_date: ['date', 'detectedDate', 'createdAt'] });
  syncCollection('evaluations', payload.evaluations,
    ['branch_id', 'period', 'score'],
    { branch_id: ['branchId'], period: ['month', 'period'], score: ['total', 'score'] });
  syncCollection('inspections', payload.inspections,
    ['branch_id', 'visit_date', 'score'],
    { branch_id: ['branchId'], visit_date: ['date', 'visitDate'], score: ['total', 'score'] });
  syncCollection('surveys', payload.surveys,
    ['branch_id', 'survey_date', 'score'],
    { branch_id: ['branchId'], survey_date: ['date'], score: ['avgScore', 'score'] });
  syncCollection('kpi_values', payload.kpiValues,
    ['kpi', 'branch_id', 'month', 'value'],
    { branch_id: ['branchId'], kpi: ['kpiId', 'kpi'], month: ['month'], value: ['value'] });
  syncCollection('courses', payload.courses,
    ['title', 'course_date'],
    { title: ['title', 'name'], course_date: ['date', 'startDate'] });
  syncCollection('meetings', payload.meetings,
    ['meeting_date', 'title', 'status'],
    { meeting_date: ['date'], title: ['title', 'name'], status: ['status'] });
}

function authenticatedUser(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  let session = sessionMap.get(token);
  if (!session) {
    const stored = database.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?').get(token);
    if (stored) session = { userId: stored.user_id, expiresAt: stored.expires_at };
  }
  if (!session || session.expiresAt < Date.now()) {
    if (session) sessionMap.delete(token);
    database.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return database.prepare('SELECT id, name, role FROM users WHERE id = ?').get(session.userId) || null;
}

function canManageModels(user) {
  if (!user) return false;
  const row = database.prepare('SELECT permissions FROM role_permissions WHERE role = ?').get(user.role);
  const permissions = row ? JSON.parse(row.permissions) : [];
  return permissions.includes('settings') || permissions.includes('write');
}

function collectModelFileIds(payload) {
  const ids = new Set();
  for (const model of payload?.models || []) {
    for (const attachment of model?.attachments || []) {
      if (attachment?.id) ids.add(attachment.id);
    }
  }
  return ids;
}

async function savePlatformPayload(payload, action = 'database-save', details = 'تم حفظ نسخة البيانات في قاعدة SQLite المخصصة') {
  const previousRow = database.prepare('SELECT payload FROM app_state WHERE id = 1').get();
  const previousPayload = previousRow ? JSON.parse(previousRow.payload) : null;
  syncUsers(payload);
  syncDomainTables(payload);
  const safePayload = JSON.parse(JSON.stringify(payload));
  if (Array.isArray(safePayload.users)) {
    safePayload.users.forEach((user) => { delete user.password; });
  }
  database.prepare(`
    INSERT INTO app_state (id, payload, updated_at)
    VALUES (1, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
  `).run(JSON.stringify(safePayload));
  database.prepare(`
    INSERT INTO audit_log (action, entity, details)
    VALUES (?, ?, ?)
  `).run(action, 'platform', details);

  const retainedFiles = collectModelFileIds(safePayload);
  for (const oldId of collectModelFileIds(previousPayload || {})) {
    if (!retainedFiles.has(oldId) && /^[0-9a-f-]{36}$/i.test(oldId)) {
      for (const extension of ['.pdf', '.doc', '.docx', '.odt']) {
        try { await unlink(join(MODEL_FILE_DIR, oldId + extension)); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
  }
}

async function readJsonBody(req, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error('Payload too large');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch (error) {
    error.statusCode = 400;
    throw error;
  }
}

function loadModel(modelId) {
  const row = database.prepare('SELECT payload FROM app_state WHERE id = 1').get();
  if (!row) return null;
  const payload = JSON.parse(row.payload);
  const model = (payload.models || []).find((item) => item.id === modelId);
  return model ? { payload, model } : null;
}

syncPermissions();

const existingState = database.prepare('SELECT payload FROM app_state WHERE id = 1').get();
if (existingState) {
  const existingPayload = JSON.parse(existingState.payload);
  syncUsers(existingPayload);
  syncDomainTables(existingPayload);
}

const server = createServer(async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');

    if (req.url === '/api/auth/login' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      let credentials;
      try { credentials = JSON.parse(body); }
      catch (error) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Invalid JSON' })); return; }

      const row = database.prepare('SELECT payload FROM app_state WHERE id = 1').get();
      if (row) syncUsers(JSON.parse(row.payload));

      const user = database.prepare(`
        SELECT id, name, username, password_hash, role, branch_id, title
        FROM users WHERE lower(username) = lower(?)
      `).get(String(credentials.username || '').trim());

      if (!user || !verifyPassword(String(credentials.password || ''), user.password_hash)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }));
        return;
      }

      const token = randomUUID() + randomBytes(16).toString('hex');
      const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
      sessionMap.set(token, { userId: user.id, expiresAt });
      database.prepare('INSERT OR REPLACE INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, user.id, expiresAt);

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        token,
        user: { id: user.id, name: user.name, username: user.username, role: user.role, branchId: user.branch_id, title: user.title }
      }));
      return;
    }

    if (req.url === '/api/auth/session' && req.method === 'GET') {
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      let session = sessionMap.get(token);
      if (!session) {
        const storedSession = database.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?').get(token);
        if (storedSession) session = { userId: storedSession.user_id, expiresAt: storedSession.expires_at };
      }
      if (!session || session.expiresAt < Date.now()) {
        if (session) sessionMap.delete(token);
        database.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Session expired' }));
        return;
      }
      const user = database.prepare(`
        SELECT id, name, username, role, branch_id, title
        FROM users WHERE id = ?
      `).get(session.userId);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'User not found' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        user: { id: user.id, name: user.name, username: user.username, role: user.role, branchId: user.branch_id, title: user.title }
      }));
      return;
    }

    if (req.url === '/api/auth/permissions' && req.method === 'GET') {
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      let session = sessionMap.get(token);
      if (!session) {
        const storedSession = database.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?').get(token);
        if (storedSession) session = { userId: storedSession.user_id, expiresAt: storedSession.expires_at };
      }
      if (!session || session.expiresAt < Date.now()) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Session required' }));
        return;
      }
      const user = database.prepare('SELECT role FROM users WHERE id = ?').get(session.userId);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'User not found' }));
        return;
      }
      const row = database.prepare('SELECT permissions FROM role_permissions WHERE role = ?').get(user.role);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ role: user.role, permissions: row ? JSON.parse(row.permissions) : [] }));
      return;
    }

    if (req.url === '/api/auth/logout' && req.method === 'POST') {
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
      sessionMap.delete(token);
      database.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const requestUrl = new URL(req.url || '/', 'http://localhost');
    const modelFileMatch = requestUrl.pathname.match(/^\/api\/models\/([^/]+)\/attachments(?:\/([^/]+))?$/);
    if (modelFileMatch) {
      let modelId, attachmentId;
      try {
        modelId = decodeURIComponent(modelFileMatch[1]);
        attachmentId = modelFileMatch[2] ? decodeURIComponent(modelFileMatch[2]) : '';
      } catch (error) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'مسار الملف غير صالح' })); return;
      }
      if (!/^[\w-]{1,120}$/.test(modelId) || (attachmentId && !/^[0-9a-f-]{36}$/i.test(attachmentId))) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'معرّف الوثيقة أو الملف غير صالح' })); return;
      }
      const user = authenticatedUser(req);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'يلزم تسجيل الدخول للوصول إلى ملفات الوثائق' }));
        return;
      }

      if (req.method === 'POST' && !attachmentId) {
        if (!canManageModels(user)) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'رفع ملفات الوثائق متاح لمسؤولي النظام والجودة فقط' }));
          return;
        }
        let body;
        try { body = await readJsonBody(req, 15 * 1024 * 1024); }
        catch (error) {
          res.writeHead(error.statusCode || 400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: error.statusCode === 413 ? 'حجم الطلب أكبر من المسموح' : 'بيانات الملف غير صالحة' }));
          return;
        }
        const originalName = String(body?.name || '').trim();
        const extension = extname(originalName).toLowerCase();
        const allowedExtensions = ['.pdf', '.doc', '.docx', '.odt'];
        const safeName = originalName
          .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
          .replace(/\s+/g, ' ')
          .slice(0, 180);
        const encoded = String(body?.data || '');
        if (!safeName || !allowedExtensions.includes(extension) ||
            !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'الملف يجب أن يكون Word أو PDF صالحًا' }));
          return;
        }
        const bytes = Buffer.from(encoded, 'base64');
        if (!bytes.length || bytes.length > MAX_MODEL_FILE_BYTES || bytes.toString('base64') !== encoded) {
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'حجم الملف غير صالح أو يتجاوز 10 ميغابايت' }));
          return;
        }
        const isPdf = extension === '.pdf' && bytes.subarray(0, 5).toString('ascii') === '%PDF-';
        const isWord = extension === '.doc' && bytes.subarray(0, 8).equals(Buffer.from('D0CF11E0A1B11AE1', 'hex'));
        const isZipDocument = ['.docx', '.odt'].includes(extension) &&
          bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b &&
          [0x03, 0x05, 0x07].includes(bytes[2]) && [0x04, 0x06, 0x08].includes(bytes[3]);
        if (!isPdf && !isWord && !isZipDocument) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'محتوى الملف لا يطابق امتداد Word أو PDF المحدد' }));
          return;
        }
        const found = loadModel(modelId);
        if (!found) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'الوثيقة غير موجودة' }));
          return;
        }
        const attachments = Array.isArray(found.model.attachments) ? found.model.attachments : [];
        if (attachments.length >= 30) {
          res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'لا يمكن إرفاق أكثر من 30 ملفًا للوثيقة' }));
          return;
        }
        const id = randomUUID();
        const attachment = {
          id, name: safeName, extension, size: bytes.length,
          contentType: extension === '.pdf' ? 'application/pdf' :
            (extension === '.doc' ? 'application/msword' :
              (extension === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.oasis.opendocument.text')),
          uploadedAt: new Date().toISOString(),
          uploadedBy: user.name
        };
        const diskPath = join(MODEL_FILE_DIR, id + extension);
        try {
          await writeFile(diskPath, bytes, { flag: 'wx' });
          found.model.attachments = attachments.concat(attachment);
          await savePlatformPayload(found.payload, 'model-file-upload', `إرفاق ملف بوثيقة ${found.model.code || found.model.id}`);
        } catch (error) {
          try { await unlink(diskPath); } catch (cleanupError) { if (cleanupError.code !== 'ENOENT') console.error(cleanupError); }
          throw error;
        }
        res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ attachment }));
        return;
      }

      const found = loadModel(modelId);
      if (!found) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'الوثيقة غير موجودة' }));
        return;
      }
      const attachments = Array.isArray(found.model.attachments) ? found.model.attachments : [];
      const attachment = attachments.find((item) => item.id === attachmentId);
      if (!attachmentId || !attachment) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'الملف المرفق غير موجود' }));
        return;
      }

      if (req.method === 'GET') {
        if (!['.pdf', '.doc', '.docx', '.odt'].includes(attachment.extension)) {
          res.writeHead(404); res.end(); return;
        }
        const bytes = await readFile(join(MODEL_FILE_DIR, attachment.id + attachment.extension));
        const fallbackName = attachment.extension.replace('.', 'document.');
        res.writeHead(200, {
          'Content-Type': attachment.contentType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(attachment.name)}`,
          'Content-Length': bytes.length,
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(bytes);
        return;
      }

      if (req.method === 'DELETE') {
        if (!canManageModels(user)) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'تعديل ملفات الوثائق متاح لمسؤولي النظام والجودة فقط' }));
          return;
        }
        found.model.attachments = attachments.filter((item) => item.id !== attachmentId);
        await savePlatformPayload(found.payload, 'model-file-delete', `حذف ملف من وثيقة ${found.model.code || found.model.id}`);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      res.writeHead(405, { Allow: 'GET, POST, DELETE' });
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    if (req.url === '/api/database') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');

      if (req.method === 'GET') {
        const row = database.prepare('SELECT payload FROM app_state WHERE id = 1').get();
        if (!row) { res.writeHead(404); res.end(JSON.stringify({ error: 'Database is empty' })); return; }
        const payload = JSON.parse(row.payload);
        syncUsers(payload);
        syncDomainTables(payload);
        res.writeHead(200);
        res.end(row.payload);
        return;
      }

      if (req.method === 'PUT') {
        const user = authenticatedUser(req);
        if (!user) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'يلزم تسجيل الدخول لحفظ بيانات المنصة' }));
          return;
        }
        const permissionRow = database.prepare('SELECT permissions FROM role_permissions WHERE role = ?').get(user.role);
        const permissions = permissionRow ? JSON.parse(permissionRow.permissions) : [];
        if (!permissions.some((permission) => ['settings', 'write', 'complaints.write', 'meetings'].includes(permission))) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'ليس لديك صلاحية تعديل بيانات المنصة' }));
          return;
        }
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 20 * 1024 * 1024) {
            res.writeHead(413); res.end(JSON.stringify({ error: 'Payload too large' })); return;
          }
        }
        let payload;
        try { payload = JSON.parse(body); }
        catch (error) { res.writeHead(400); res.end(JSON.stringify({ error: 'Invalid JSON' })); return; }
        if (!payload || payload.v !== 2) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Invalid platform data' })); return;
        }

        const existingRow = database.prepare('SELECT payload FROM app_state WHERE id = 1').get();
        const existingPayload = existingRow ? JSON.parse(existingRow.payload) : null;
        const existingModels = Array.isArray(existingPayload?.models) ? existingPayload.models : [];
        const incomingModels = Array.isArray(payload.models) ? payload.models : [];
        if (JSON.stringify(incomingModels) !== JSON.stringify(existingModels) && !canManageModels(user)) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'تعديل نماذج العمل والسياسات متاح لمسؤولي النظام والجودة فقط' }));
          return;
        }

        await savePlatformPayload(payload);
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      res.writeHead(405, { Allow: 'GET, PUT' });
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    let rel = (url === '/' || url === '/quality-assurance-platform')
      ? '/index.html'
      : url;
    const filePath = normalize(join(ROOT, rel));
    if (!filePath.startsWith(normalize(ROOT + sep)) && normalize(filePath) !== normalize(ROOT)) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    if (filePath.startsWith(normalize(DATA_DIR + sep))) {
      res.writeHead(404); res.end('Not found'); return;
    }
    const info = await stat(filePath);
    if (info.isDirectory()) { res.writeHead(302, { Location: rel + '/index.html' }); res.end(); return; }
    const body = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Content-Length': body.length
    });
    res.end(body);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<div style="font-family:Tahoma;direction:rtl;padding:30px">الصفحة غير موجودة — <a href="/">العودة إلى المنصة</a></div>');
  }
});

server.listen(PORT, HOST, () => {
  const link = `http://${HOST}:${PORT}/`;
  console.log('\n==============================================');
  console.log('  منصة مراقبة الجودة — كاك بنك');
  console.log('  تعمل الآن على: ' + link);
  console.log('  للإيقاف: Ctrl + C');
  console.log('==============================================\n');
  try {
    if (process.platform === 'win32') exec(`start "" "${link}"`, () => { });
    else if (process.platform === 'darwin') exec(`open "${link}"`, () => { });
  } catch (e) {
    console.log('  افتح الرابط أعلاه يدويًا في المتصفح.');
  }
});
