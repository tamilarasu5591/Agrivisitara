import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as XLSX from 'xlsx';

export const SEED_DATA_DIR = path.resolve(process.cwd(), 'data');
export const IS_VERCEL = Boolean(process.env.VERCEL);
export const DATA_DIR = IS_VERCEL ? path.join('/tmp', 'agrivistara_data') : SEED_DATA_DIR;
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const EXCEL_DB_PATH = path.join(DATA_DIR, 'agrivistara_db.xlsx');

export const TABLE_NAMES = [
  'users',
  'market_commodities',
  'market_prices',
  'market_audit_logs',
  'disease_predictions',
  'schemes',
  'scheme_update_logs',
  'rental_listings',
  'rental_bookings',
  'rental_reports',
  'chat_history',
  'weather_cache',
  'admin_logs',
] as const;

export type TableName = (typeof TABLE_NAMES)[number];

const TABLE_SCHEMAS: Record<TableName, string[]> = {
  users: [
    'uid', 'name', 'email', 'phone', 'passwordHash', 'role', 'state', 'district',
    'village', 'preferredLanguage', 'crops', 'landArea', 'landAreaUnit',
    'profileImageUrl', 'profileComplete', 'createdAt', 'updatedAt',
  ],
  market_commodities: [
    'commodityId', 'name', 'category', 'varieties', 'active', 'createdAt', 'updatedAt',
  ],
  market_prices: [
    'priceId', 'commodityId', 'commodityName', 'varietyId', 'varietyName',
    'state', 'district', 'market', 'minPrice', 'maxPrice', 'modalPrice',
    'unit', 'currency', 'priceDate', 'source', 'sourceType', 'enteredBy',
    'published', 'createdAt', 'updatedAt',
  ],
  market_audit_logs: [
    'logId', 'adminId', 'adminName', 'action', 'priceId', 'previousValue',
    'newValue', 'reason', 'timestamp',
  ],
  disease_predictions: [
    'predictionId', 'farmerId', 'crop', 'disease', 'isHealthy', 'status',
    'confidence', 'severity', 'topPredictions', 'symptoms', 'precautions',
    'treatment', 'modelVersion', 'disclaimer', 'createdAt',
  ],
  schemes: [
    'schemeId', 'name', 'shortDescription', 'category', 'department', 'states',
    'description', 'objectives', 'benefits', 'eligibility', 'eligibleCrops',
    'documents', 'applicationProcess', 'applicationUrl', 'sourceUrl',
    'contactInfo', 'faqs', 'status', 'createdAt', 'publishedAt',
    'lastVerifiedAt', 'nextReviewAt', 'sourceCheckResult', 'deadline',
    'reviewIntervalDays',
  ],
  scheme_update_logs: [
    'logId', 'schemeId', 'schemeName', 'action', 'changedFields',
    'previousValues', 'newValues', 'source', 'reviewedBy', 'reviewedAt', 'createdAt',
  ],
  rental_listings: [
    'listingId', 'ownerId', 'ownerName', 'ownerPhone', 'category',
    'equipmentName', 'brand', 'model', 'manufacturingYear', 'condition',
    'fuelType', 'description', 'images', 'location', 'pricing', 'availability',
    'contactPreferences', 'approvalStatus', 'views', 'createdAt', 'updatedAt',
  ],
  rental_bookings: [
    'bookingId', 'listingId', 'equipmentName', 'ownerId', 'ownerName',
    'renterId', 'renterName', 'renterPhone', 'startDate', 'startTime',
    'endDate', 'endTime', 'duration', 'rate', 'rateUnit', 'estimatedTotal',
    'securityDeposit', 'specialRequirements', 'status', 'statusHistory',
    'createdAt', 'updatedAt',
  ],
  rental_reports: [
    'reportId', 'listingId', 'equipmentName', 'reporterId', 'reporterName',
    'reason', 'details', 'status', 'createdAt',
  ],
  chat_history: [
    'conversationId', 'farmerId', 'title', 'language', 'messages',
    'createdAt', 'updatedAt',
  ],
  weather_cache: [
    'locationKey', 'latitude', 'longitude', 'name', 'currentWeather',
    'forecast', 'advisories', 'fetchedAt',
  ],
  admin_logs: [
    'logId', 'adminId', 'adminName', 'action', 'targetType', 'targetId',
    'previousValue', 'newValue', 'timestamp',
  ],
};

// JSON-serialized columns so complex objects survive CSV/Excel round-trips cleanly
const JSON_COLUMNS = new Set([
  'crops', 'varieties', 'topPredictions', 'symptoms', 'precautions', 'treatment',
  'states', 'objectives', 'benefits', 'eligibility', 'eligibleCrops', 'documents',
  'applicationProcess', 'contactInfo', 'faqs', 'changedFields', 'previousValues',
  'newValues', 'previousValue', 'newValue', 'images', 'location', 'pricing',
  'availability', 'contactPreferences', 'duration', 'statusHistory', 'messages',
  'currentWeather', 'forecast', 'advisories',
]);

const BOOL_COLUMNS = new Set(['active', 'published', 'isHealthy', 'profileComplete']);
const NUM_COLUMNS = new Set([
  'landArea', 'minPrice', 'maxPrice', 'modalPrice', 'confidence',
  'reviewIntervalDays', 'manufacturingYear', 'views', 'rate',
  'estimatedTotal', 'securityDeposit', 'latitude', 'longitude',
]);

function seedWritableDataDirIfNeeded() {
  if (!IS_VERCEL || !fs.existsSync(SEED_DATA_DIR)) return;
  for (const entry of fs.readdirSync(SEED_DATA_DIR, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const dest = path.join(DATA_DIR, entry.name);
    if (!fs.existsSync(dest)) {
      fs.copyFileSync(path.join(SEED_DATA_DIR, entry.name), dest);
    }
  }
}

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  seedWritableDataDirIfNeeded();
}

export function getCsvPath(table: TableName): string {
  return path.join(DATA_DIR, `${table}.csv`);
}

export function escapeCsvCell(value: unknown, preventFormulaInjection = false): string {
  let str = value === undefined || value === null ? '' : String(value);
  if (preventFormulaInjection && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\r') {
      // ignore CR, handle LF
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function serializeValue(key: string, val: unknown): string {
  if (val === undefined || val === null) return '';
  if (JSON_COLUMNS.has(key)) return JSON.stringify(val);
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

function deserializeValue(key: string, raw: string): unknown {
  if (raw === '' || raw === undefined || raw === null) {
    if (JSON_COLUMNS.has(key)) return key === 'location' || key === 'pricing' || key === 'availability' || key === 'contactPreferences' || key === 'benefits' || key === 'eligibility' || key === 'contactInfo' || key === 'duration' || key === 'currentWeather' || key === 'forecast' || key === 'treatment' ? {} : [];
    if (BOOL_COLUMNS.has(key)) return false;
    if (NUM_COLUMNS.has(key)) return 0;
    return null;
  }
  if (JSON_COLUMNS.has(key)) {
    try { return JSON.parse(raw); } catch { return raw; }
  }
  if (BOOL_COLUMNS.has(key)) return raw === 'true' || raw === '1';
  if (NUM_COLUMNS.has(key)) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  return raw;
}

function atomicWrite(filePath: string, data: string | Buffer) {
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, data);
  fs.renameSync(tmpPath, filePath);
}

// In-memory mirror synced synchronously to CSV + debounced Excel workbook
const store: Record<TableName, Record<string, any>[]> = {} as any;
let excelDirty = false;
let excelTimer: NodeJS.Timeout | null = null;

export function syncExcelWorkbookNow() {
  ensureDirs();
  const wb = XLSX.utils.book_new();
  for (const table of TABLE_NAMES) {
    const cols = TABLE_SCHEMAS[table];
    const rows = (store[table] || []).map((rec) => {
      const flat: Record<string, string> = {};
      for (const col of cols) {
        let cell = serializeValue(col, rec[col]);
        // Excel cell limit is 32767 characters
        if (cell.length > 32000) cell = cell.slice(0, 32000);
        flat[col] = cell;
      }
      return flat;
    });
    const ws = XLSX.utils.json_to_sheet(rows, { header: cols });
    const sheetName = table.slice(0, 31); // Excel max sheet name length
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  atomicWrite(EXCEL_DB_PATH, buffer);
  excelDirty = false;
}

export function flushExcelIfDirty() {
  if (excelTimer) {
    clearTimeout(excelTimer);
    excelTimer = null;
  }
  if (excelDirty) {
    syncExcelWorkbookNow();
  }
}

function scheduleExcelSync() {
  excelDirty = true;
  if (excelTimer) clearTimeout(excelTimer);
  excelTimer = setTimeout(() => {
    try { syncExcelWorkbookNow(); } catch (err) { console.error('Excel sync error:', err); }
  }, 400);
  excelTimer.unref();
}

function writeCsvTable(table: TableName) {
  ensureDirs();
  const cols = TABLE_SCHEMAS[table];
  const rows = store[table] || [];
  const lines = [
    cols.join(','),
    ...rows.map((r) => cols.map((c) => escapeCsvCell(serializeValue(c, r[c]), false)).join(',')),
  ];
  atomicWrite(getCsvPath(table), lines.join('\n') + '\n');
  scheduleExcelSync();
}

export function exportTableCsv(table: TableName): string {
  const cols = TABLE_SCHEMAS[table];
  const rows = store[table] || [];
  // Strip passwordHash from any exported user table!
  const safeCols = table === 'users' ? cols.filter((c) => c !== 'passwordHash') : cols;
  const lines = [
    safeCols.join(','),
    ...rows.map((r) => safeCols.map((c) => escapeCsvCell(serializeValue(c, r[c]), true)).join(',')),
  ];
  return lines.join('\n') + '\n';
}

export function getTable<T = Record<string, any>>(table: TableName): T[] {
  return (store[table] || []) as T[];
}

export function setTable(table: TableName, rows: Record<string, any>[]) {
  store[table] = rows;
  writeCsvTable(table);
}

export function insertRow(table: TableName, row: Record<string, any>) {
  if (!store[table]) store[table] = [];
  store[table].push(row);
  writeCsvTable(table);
  return row;
}

export function updateRow(
  table: TableName,
  predicate: (r: Record<string, any>) => boolean,
  updater: (r: Record<string, any>) => Record<string, any>
): Record<string, any> | null {
  const rows = store[table] || [];
  const idx = rows.findIndex(predicate);
  if (idx === -1) return null;
  rows[idx] = updater({ ...rows[idx] });
  writeCsvTable(table);
  return rows[idx];
}

export function deleteRows(table: TableName, predicate: (r: Record<string, any>) => boolean): number {
  const rows = store[table] || [];
  const kept = rows.filter((r) => !predicate(r));
  const removed = rows.length - kept.length;
  if (removed > 0) {
    store[table] = kept;
    writeCsvTable(table);
  }
  return removed;
}

export function getStorageStats() {
  ensureDirs();
  const excelExists = fs.existsSync(EXCEL_DB_PATH);
  const excelSize = excelExists ? fs.statSync(EXCEL_DB_PATH).size : 0;
  const tables = TABLE_NAMES.map((name) => {
    const csvPath = getCsvPath(name);
    const exists = fs.existsSync(csvPath);
    const stat = exists ? fs.statSync(csvPath) : null;
    return {
      table: name,
      rows: (store[name] || []).length,
      sizeBytes: stat?.size || 0,
      updatedAt: stat?.mtime.toISOString() || null,
      fileName: `${name}.csv`,
    };
  });
  return {
    storageEngine: 'Excel (.xlsx) & CSV',
    workbookFile: 'agrivistara_db.xlsx',
    workbookSizeBytes: excelSize,
    pendingExcelSync: excelDirty,
    tables,
  };
}

export function readCsvFromRootIfPresent(): Record<string, any>[] {
  const srcPath = path.resolve(process.cwd(), 'ProductPriceIndex.csv');
  if (!fs.existsSync(srcPath)) return [];
  const raw = fs.readFileSync(srcPath, 'utf-8');
  const parsed = parseCsv(raw);
  if (parsed.length < 2) return [];
  const USD_TO_INR = 83.5; // Documented fixed conversion rate for imported USD index data
  const results: Record<string, any>[] = [];
  const seenCrops = new Map<string, number>();

  for (let i = parsed.length - 1; i >= 1 && results.length < 40; i--) {
    const row = parsed[i];
    if (row.length < 7) continue;
    const cropName = row[0].trim();
    const count = seenCrops.get(cropName) || 0;
    if (count >= 4) continue;
    seenCrops.set(cropName, count + 1);

    const parseMoney = (s: string) => {
      const n = Number.parseFloat(String(s).replace(/[$,\s]/g, ''));
      return Number.isFinite(n) ? n : 0;
    };
    const farmUsd = parseMoney(row[1]);
    const atlUsd = parseMoney(row[2]);
    const nyUsd = parseMoney(row[5]);
    if (farmUsd <= 0) continue;

    // Convert $/lb-style index into realistic ₹/quintal benchmark (× 83.5 × 20 scaled clearly)
    const minInr = Math.round(farmUsd * USD_TO_INR * 15);
    const modalInr = Math.round(((atlUsd || farmUsd * 1.4) * USD_TO_INR * 15));
    const maxInr = Math.round(((nyUsd || farmUsd * 1.8) * USD_TO_INR * 15));
    const dayOffset = results.length % 14;
    const d = new Date();
    d.setDate(d.getDate() - dayOffset);

    results.push({
      priceId: `px_csv_${i}`,
      commodityId: cropName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      commodityName: cropName,
      varietyId: 'standard',
      varietyName: 'Standard',
      state: 'National Index',
      district: 'Reference Benchmark',
      market: 'ProductPriceIndex Reference',
      minPrice: Math.min(minInr, modalInr),
      maxPrice: Math.max(maxInr, modalInr),
      modalPrice: modalInr,
      unit: 'per_quintal',
      currency: 'INR',
      priceDate: d.toISOString().slice(0, 10),
      source: 'ProductPriceIndex.csv (USD→INR @ ₹83.50)',
      sourceType: 'demo',
      enteredBy: 'system_seed',
      published: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }
  return results;
}

function seedInitialData() {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const daysAgo = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  };

  if ((store.market_commodities || []).length === 0) {
    store.market_commodities = [
      { commodityId: 'tomato', name: 'Tomato', category: 'VEGETABLES', varieties: [{ id: 'hybrid', name: 'Hybrid' }, { id: 'local', name: 'Country (Naatu)' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'onion', name: 'Onion', category: 'VEGETABLES', varieties: [{ id: 'red_bellary', name: 'Red Bellary' }, { id: 'small_shallot', name: 'Small Shallot' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'potato', name: 'Potato', category: 'VEGETABLES', varieties: [{ id: 'jyoti', name: 'Jyoti' }, { id: 'kufri', name: 'Kufri' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'chilli', name: 'Green Chilli', category: 'VEGETABLES', varieties: [{ id: 'guntur', name: 'Guntur Sannam' }, { id: 'local', name: 'Local Green' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'brinjal', name: 'Brinjal', category: 'VEGETABLES', varieties: [{ id: 'purple_round', name: 'Purple Round' }, { id: 'long_green', name: 'Long Green' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'banana', name: 'Banana', category: 'FRUITS', varieties: [{ id: 'robusta', name: 'Robusta' }, { id: 'nendran', name: 'Nendran' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'mango', name: 'Mango', category: 'FRUITS', varieties: [{ id: 'alphonso', name: 'Alphonso' }, { id: 'banganapalli', name: 'Banganapalli' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'rice', name: 'Rice (Paddy)', category: 'OTHER', varieties: [{ id: 'sona_masoori', name: 'Sona Masoori' }, { id: 'ponni', name: 'Ponni' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'wheat', name: 'Wheat', category: 'OTHER', varieties: [{ id: 'sharbati', name: 'Sharbati' }, { id: 'hd2967', name: 'HD-2967' }], active: true, createdAt: now, updatedAt: now },
      { commodityId: 'cotton', name: 'Cotton', category: 'OTHER', varieties: [{ id: 'long_staple', name: 'Long Staple' }], active: true, createdAt: now, updatedAt: now },
    ];
    writeCsvTable('market_commodities');
  }

  if ((store.market_prices || []).length === 0) {
    const seededIndianPrices = [
      // Tomato trend across 7 days & multiple markets
      { priceId: 'px_101', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Tamil Nadu', district: 'Coimbatore', market: 'Coimbatore Main Market', minPrice: 1100, maxPrice: 1600, modalPrice: 1350, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_102', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Tamil Nadu', district: 'Madurai', market: 'Mattuthavani Market', minPrice: 1050, maxPrice: 1500, modalPrice: 1280, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_103', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Karnataka', district: 'Bengaluru Rural', market: 'Kolar APMC', minPrice: 1200, maxPrice: 1750, modalPrice: 1480, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_104', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Tamil Nadu', district: 'Coimbatore', market: 'Coimbatore Main Market', minPrice: 1000, maxPrice: 1480, modalPrice: 1220, unit: 'per_quintal', currency: 'INR', priceDate: daysAgo(2), source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_105', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Tamil Nadu', district: 'Coimbatore', market: 'Coimbatore Main Market', minPrice: 950, maxPrice: 1400, modalPrice: 1180, unit: 'per_quintal', currency: 'INR', priceDate: daysAgo(5), source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_106', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Tamil Nadu', district: 'Coimbatore', market: 'Coimbatore Main Market', minPrice: 900, maxPrice: 1320, modalPrice: 1100, unit: 'per_quintal', currency: 'INR', priceDate: daysAgo(12), source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_107', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Karnataka', district: 'Bengaluru Rural', market: 'Kolar APMC', minPrice: 1120, maxPrice: 1620, modalPrice: 1360, unit: 'per_quintal', currency: 'INR', priceDate: daysAgo(3), source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_108', commodityId: 'tomato', commodityName: 'Tomato', varietyId: 'hybrid', varietyName: 'Hybrid', state: 'Karnataka', district: 'Bengaluru Rural', market: 'Kolar APMC', minPrice: 1050, maxPrice: 1500, modalPrice: 1290, unit: 'per_quintal', currency: 'INR', priceDate: daysAgo(6), source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      // Other key Indian commodities
      { priceId: 'px_109', commodityId: 'onion', commodityName: 'Onion', varietyId: 'red_bellary', varietyName: 'Red Bellary', state: 'Maharashtra', district: 'Nashik', market: 'Lasalgaon APMC', minPrice: 1650, maxPrice: 2300, modalPrice: 1980, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_110', commodityId: 'onion', commodityName: 'Onion', varietyId: 'red_bellary', varietyName: 'Red Bellary', state: 'Maharashtra', district: 'Nashik', market: 'Lasalgaon APMC', minPrice: 1520, maxPrice: 2180, modalPrice: 1850, unit: 'per_quintal', currency: 'INR', priceDate: daysAgo(4), source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_111', commodityId: 'potato', commodityName: 'Potato', varietyId: 'jyoti', varietyName: 'Jyoti', state: 'Uttar Pradesh', district: 'Agra', market: 'Agra Mandi', minPrice: 1200, maxPrice: 1650, modalPrice: 1420, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_112', commodityId: 'chilli', commodityName: 'Green Chilli', varietyId: 'guntur', varietyName: 'Guntur Sannam', state: 'Andhra Pradesh', district: 'Guntur', market: 'Guntur Mirchi Yard', minPrice: 3200, maxPrice: 4400, modalPrice: 3850, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_113', commodityId: 'brinjal', commodityName: 'Brinjal', varietyId: 'purple_round', varietyName: 'Purple Round', state: 'Tamil Nadu', district: 'Erode', market: 'Erode Uzhavar Sandhai', minPrice: 1400, maxPrice: 2050, modalPrice: 1720, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_114', commodityId: 'banana', commodityName: 'Banana', varietyId: 'robusta', varietyName: 'Robusta', state: 'Tamil Nadu', district: 'Tiruchirappalli', market: 'Trichy Gandhi Market', minPrice: 1800, maxPrice: 2450, modalPrice: 2100, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_115', commodityId: 'mango', commodityName: 'Mango', varietyId: 'alphonso', varietyName: 'Alphonso', state: 'Maharashtra', district: 'Ratnagiri', market: 'Ratnagiri APMC', minPrice: 6800, maxPrice: 9200, modalPrice: 8000, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_116', commodityId: 'rice', commodityName: 'Rice (Paddy)', varietyId: 'ponni', varietyName: 'Ponni', state: 'Tamil Nadu', district: 'Thanjavur', market: 'Thanjavur Regulated Market', minPrice: 2150, maxPrice: 2550, modalPrice: 2380, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_117', commodityId: 'wheat', commodityName: 'Wheat', varietyId: 'sharbati', varietyName: 'Sharbati', state: 'Madhya Pradesh', district: 'Indore', market: 'Indore Grain Mandi', minPrice: 2300, maxPrice: 2850, modalPrice: 2620, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
      { priceId: 'px_118', commodityId: 'cotton', commodityName: 'Cotton', varietyId: 'long_staple', varietyName: 'Long Staple', state: 'Gujarat', district: 'Rajkot', market: 'Rajkot APMC', minPrice: 6700, maxPrice: 7450, modalPrice: 7100, unit: 'per_quintal', currency: 'INR', priceDate: today, source: 'sample_data', sourceType: 'demo', enteredBy: 'system_seed', published: true, createdAt: now, updatedAt: now },
    ];
    const fromCsv = readCsvFromRootIfPresent();
    store.market_prices = [...seededIndianPrices, ...fromCsv];
    writeCsvTable('market_prices');
  }

  if ((store.schemes || []).length === 0) {
    const nextWeek = new Date(Date.now() + 7 * 86400_000).toISOString();
    const soon = new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10);
    store.schemes = [
      {
        schemeId: 'pm_kisan',
        name: 'PM-KISAN Samman Nidhi',
        shortDescription: 'Direct income support of ₹6,000 per year to eligible landholding farmer families in three installments.',
        category: 'central',
        department: 'Ministry of Agriculture & Farmers Welfare',
        states: ['ALL'],
        description: 'Pradhan Mantri Kisan Samman Nidhi provides annual financial assistance directly to eligible farmers’ Aadhaar-linked bank accounts to support seasonal cultivation expenses.',
        objectives: ['Supplement financial needs of farmer families', 'Ensure timely input procurement before sowing'],
        benefits: { financial: '₹6,000 per year in three equal ₹2,000 installments', other: ['Direct Benefit Transfer (DBT)', 'Zero intermediary deductions'] },
        eligibility: { criteria: ['Indian citizen with cultivable landholding', 'Active Aadhaar-linked bank account', 'e-KYC completed'], exclusions: ['Institutional landholders', 'Income tax payers', 'Retired pensioners drawing ₹10,000+/month'], maxLandholding: 100 },
        eligibleCrops: [],
        documents: ['Aadhaar Card', 'Land ownership record (Patta/Chitta/RoR)', 'Bank passbook'],
        applicationProcess: ['Visit pmkisan.gov.in or your nearest CSC centre', 'Complete Farmer Registration and e-KYC', 'Submit landholding verification details'],
        applicationUrl: 'https://pmkisan.gov.in',
        sourceUrl: 'https://pmkisan.gov.in',
        contactInfo: { phone: '155261 / 1800-115-526', email: 'pmkisan-ict@gov.in' },
        faqs: [
          { question: 'Is e-KYC mandatory?', answer: 'Yes, e-KYC must be completed on the PM-KISAN portal or via biometric verification at a CSC centre.' },
          { question: 'How many installments are paid each year?', answer: 'Three installments of ₹2,000 each every four months.' },
        ],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'verified',
        deadline: null,
        reviewIntervalDays: 7,
      },
      {
        schemeId: 'pmfby',
        name: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
        shortDescription: 'Low-premium comprehensive crop insurance protecting against natural calamities, pests, and post-harvest losses.',
        category: 'central',
        department: 'Ministry of Agriculture & Farmers Welfare',
        states: ['ALL'],
        description: 'PMFBY offers affordable insurance coverage against non-preventable natural risks from pre-sowing to post-harvest stages for notified crops.',
        objectives: ['Stabilize farmer income during crop failure', 'Encourage adoption of modern agricultural practices'],
        benefits: { financial: 'Farmer premium capped at 2% (Kharif), 1.5% (Rabi), and 5% (Horticultural/Commercial)', other: ['Covers drought, flood, cyclone, hailstorm, and localized calamities'] },
        eligibility: { criteria: ['Farmers growing notified crops in notified areas', 'Includes sharecroppers and tenant farmers'], exclusions: ['Losses due to war or preventable negligence'], maxLandholding: 100 },
        eligibleCrops: ['Rice', 'Wheat', 'Cotton', 'Maize', 'Tomato', 'Onion', 'Potato'],
        documents: ['Aadhaar Card', 'Bank account details', 'Sowing certificate / land record'],
        applicationProcess: ['Visit pmfby.gov.in or nearest bank/CSC', 'Select state, season, and notified crop', 'Pay nominal farmer share premium before cutoff'],
        applicationUrl: 'https://pmfby.gov.in',
        sourceUrl: 'https://pmfby.gov.in',
        contactInfo: { phone: '14447', email: 'help.agri-insurance@gov.in' },
        faqs: [{ question: 'How do I report crop loss?', answer: 'Report localized calamities within 72 hours via the Crop Insurance App or helpline 14447.' }],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'verified',
        deadline: soon,
        reviewIntervalDays: 7,
      },
      {
        schemeId: 'kcc',
        name: 'Kisan Credit Card (KCC)',
        shortDescription: 'Short-term crop and working capital credit at subsidized interest rates with flexible repayment.',
        category: 'central',
        department: 'Department of Financial Services & NABARD',
        states: ['ALL'],
        description: 'KCC gives timely access to short-term production credit for seeds, fertilizers, pesticides, and post-harvest expenses.',
        objectives: ['Reduce reliance on informal moneylenders', 'Provide flexible revolving agricultural credit'],
        benefits: { financial: 'Effective interest rate down to 4% per annum with timely repayment incentive', other: ['Covers crop cultivation, animal husbandry, and fisheries'] },
        eligibility: { criteria: ['Owner cultivators, tenant farmers, and SHG/JLG members'], exclusions: ['Defaulters with existing non-performing agricultural loans'], maxLandholding: 100 },
        eligibleCrops: [],
        documents: ['Filled KCC application form', 'Aadhaar / PAN ID proof', 'Land records and cropping pattern'],
        applicationProcess: ['Apply through your bank branch or PM-KISAN portal KCC tab', 'Complete verification of land and crop estimate', 'Receive KCC RuPay card and credit limit'],
        applicationUrl: 'https://www.myscheme.gov.in/schemes/kcc',
        sourceUrl: 'https://www.myscheme.gov.in/schemes/kcc',
        contactInfo: { phone: '1800-180-1551', email: 'kisanhelp@gov.in' },
        faqs: [{ question: 'Is collateral needed for small loans?', answer: 'No collateral is generally required for short-term agricultural loans up to ₹1.60 lakh.' }],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'verified',
        deadline: null,
        reviewIntervalDays: 14,
      },
      {
        schemeId: 'soil_health_card',
        name: 'Soil Health Card Scheme',
        shortDescription: 'Free laboratory soil testing with tailored crop-wise NPK and micronutrient recommendations.',
        category: 'central',
        department: 'Department of Agriculture & Farmers Welfare',
        states: ['ALL'],
        description: 'Issues crop-wise nutrient status cards every two years so farmers can apply balanced fertilizer doses and reduce input costs.',
        objectives: ['Improve soil fertility sustainably', 'Prevent overuse of urea and chemical inputs'],
        benefits: { financial: 'Free soil sampling and nutrient testing report', other: ['Covers N, P, K, pH, EC, Organic Carbon, and micronutrients'] },
        eligibility: { criteria: ['All Indian farmers cultivating agricultural land'], exclusions: [], maxLandholding: 100 },
        eligibleCrops: [],
        documents: ['Aadhaar Card', 'Farm survey number'],
        applicationProcess: ['Contact local agriculture extension officer or KVK', 'Provide soil sample from your plot', 'Download the report on soilhealth.dac.gov.in'],
        applicationUrl: 'https://soilhealth.dac.gov.in',
        sourceUrl: 'https://soilhealth.dac.gov.in',
        contactInfo: { phone: '1800-180-1551', email: 'helpdesk-soil@gov.in' },
        faqs: [{ question: 'How often should soil be tested?', answer: 'Once every 2 years before the main sowing season.' }],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'verified',
        deadline: null,
        reviewIntervalDays: 30,
      },
      {
        schemeId: 'pmksy_micro_irrigation',
        name: 'PM Krishi Sinchayee Yojana (Per Drop More Crop)',
        shortDescription: 'Financial subsidy for installing drip and sprinkler micro-irrigation systems.',
        category: 'central',
        department: 'Ministry of Agriculture & Farmers Welfare',
        states: ['ALL'],
        description: 'Supports water-saving precision irrigation technologies to increase crop yield per drop of water.',
        objectives: ['Expand micro-irrigation coverage', 'Lower farm electricity and water costs'],
        benefits: { financial: 'Up to 55% subsidy for small & marginal farmers and 45% for others (varies by state)', other: ['Additional state top-up subsidies available in select states'] },
        eligibility: { criteria: ['Farmers with assured irrigation water source', 'Landholding up to 5 hectares for maximum subsidy tier'], exclusions: [], maxLandholding: 5 },
        eligibleCrops: ['Tomato', 'Onion', 'Banana', 'Cotton', 'Mango', 'Chilli', 'Grapes'],
        documents: ['Aadhaar Card', 'Land record (Chitta/Patta/7-12)', 'Bank passbook', 'Quotation from approved vendor'],
        applicationProcess: ['Apply through your state horticulture/micro-irrigation portal', 'Field inspection by horticulture officer', 'Install system and receive subsidy via DBT'],
        applicationUrl: 'https://pmksy.gov.in',
        sourceUrl: 'https://pmksy.gov.in',
        contactInfo: { phone: '1800-180-1551', email: 'pmksy-help@gov.in' },
        faqs: [{ question: 'Can vegetable growers apply?', answer: 'Yes, horticultural and row crops are strongly prioritized under drip irrigation.' }],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'needs_verification',
        deadline: soon,
        reviewIntervalDays: 7,
      },
      {
        schemeId: 'tn_micro_irrigation',
        name: 'Tamil Nadu Kalaignarin All Village Integrated Agri Programme',
        shortDescription: 'State-level support for irrigation, farm ponds, quality seedlings, and value addition in Tamil Nadu.',
        category: 'state',
        department: 'Department of Agriculture, Government of Tamil Nadu',
        states: ['Tamil Nadu'],
        description: 'Holistic village-level agricultural development program supporting small and marginal farmers in Tamil Nadu with inputs, micro-irrigation, and direct market infrastructure.',
        objectives: ['Boost cultivable area and productivity across Tamil Nadu villages', 'Strengthen local Uzhavar Sandhai direct sales'],
        benefits: { financial: 'Subsidized seedlings, farm implements, and enhanced state micro-irrigation subsidy up to 100% for eligible small/marginal farmers', other: ['Village-level extension support'] },
        eligibility: { criteria: ['Resident farmers of Tamil Nadu', 'Registered on the Uzhavan app / portal'], exclusions: [], maxLandholding: 5 },
        eligibleCrops: ['Rice', 'Banana', 'Tomato', 'Onion', 'Coconut', 'Cotton'],
        documents: ['Uzhavan ID / Aadhaar', 'Chitta & Adangal', 'Smart Ration Card', 'Bank passbook'],
        applicationProcess: ['Register through Uzhavan app or Block Agricultural Extension Centre', 'Select eligible component and upload documents', 'Approval and subsidy release by block officer'],
        applicationUrl: 'https://www.tnagrisnet.tn.gov.in',
        sourceUrl: 'https://www.tnagrisnet.tn.gov.in',
        contactInfo: { phone: '1800-425-1661', email: 'agrisnet@tn.gov.in' },
        faqs: [{ question: 'Where can I apply offline?', answer: 'At your nearest Block Agricultural Extension Centre (AEC).' }],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'verified',
        deadline: null,
        reviewIntervalDays: 14,
      },
      {
        schemeId: 'mh_mahadbt_krishi',
        name: 'MahaDBT Agricultural Mechanization & Irrigation',
        shortDescription: 'Subsidies on tractors, power tillers, sprayers, and drip irrigation for Maharashtra farmers.',
        category: 'state',
        department: 'Department of Agriculture, Government of Maharashtra',
        states: ['Maharashtra'],
        description: 'Unified DBT portal for Maharashtra farmers covering agricultural machinery, micro-irrigation, horticulture, and polyhouse subsidies.',
        objectives: ['Streamline subsidy delivery directly to bank accounts', 'Promote mechanization for small holdings'],
        benefits: { financial: '25% to 50% subsidy on approved machinery and micro-irrigation components', other: ['Transparent lottery-based allocation'] },
        eligibility: { criteria: ['Resident farmers of Maharashtra with 7/12 extract'], exclusions: [], maxLandholding: 10 },
        eligibleCrops: ['Onion', 'Cotton', 'Mango', 'Grapes', 'Sugarcane', 'Tomato'],
        documents: ['Aadhaar Card', '7/12 & 8A land extract', 'Bank passbook'],
        applicationProcess: ['Register on mahadbt.maharashtra.gov.in', 'Apply under Farmer Schemes tab', 'Upload invoice after selection'],
        applicationUrl: 'https://mahadbt.maharashtra.gov.in',
        sourceUrl: 'https://mahadbt.maharashtra.gov.in',
        contactInfo: { phone: '022-49150800', email: 'support@mahadbt.gov.in' },
        faqs: [],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'needs_verification',
        deadline: null,
        reviewIntervalDays: 14,
      },
      {
        schemeId: 'enam_digital',
        name: 'e-NAM (National Agriculture Market)',
        shortDescription: 'Pan-India electronic trading portal linking APMC mandis for transparent competitive bidding.',
        category: 'central',
        department: 'SFAC / Ministry of Agriculture & Farmers Welfare',
        states: ['ALL'],
        description: 'e-NAM enables farmers to discover real-time prices across linked mandis and sell produce through transparent online auctions.',
        objectives: ['Improve price discovery for farmers', 'Enable direct digital payment to bank accounts'],
        benefits: { financial: 'Free farmer registration and transparent price auctioning', other: ['Quality assaying at linked mandis', 'Direct online payment'] },
        eligibility: { criteria: ['Any farmer selling at an e-NAM integrated APMC mandi'], exclusions: [], maxLandholding: 100 },
        eligibleCrops: [],
        documents: ['Aadhaar / Voter ID', 'Bank account passbook with IFSC', 'Mobile number'],
        applicationProcess: ['Register free at enam.gov.in or mandi gate', 'Bring graded produce for assaying', 'Accept winning online bid and receive payment'],
        applicationUrl: 'https://www.enam.gov.in',
        sourceUrl: 'https://www.enam.gov.in',
        contactInfo: { phone: '1800-270-0224', email: 'enam.helpdesk@gmail.com' },
        faqs: [],
        status: 'active',
        createdAt: now,
        publishedAt: now,
        lastVerifiedAt: now,
        nextReviewAt: nextWeek,
        sourceCheckResult: 'verified',
        deadline: null,
        reviewIntervalDays: 30,
      },
    ];
    writeCsvTable('schemes');
  }

  if ((store.rental_listings || []).length === 0) {
    const availUntil = new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10);
    store.rental_listings = [
      {
        listingId: 'rent_demo_tractor',
        ownerId: 'system_demo_owner_1',
        ownerName: 'Ramesh Kumar',
        ownerPhone: '+91-9876543210',
        category: 'tractor',
        equipmentName: 'Mahindra 575 DI XP Plus',
        brand: 'Mahindra',
        model: '575 DI',
        manufacturingYear: 2022,
        condition: 'excellent',
        fuelType: 'diesel',
        description: 'Well-maintained 47 HP utility tractor ideal for paddy puddling, ploughing, and trolley haulage. Rotavator attachment available on request.',
        images: ['/images/equipment_tractor.jpg'],
        location: { state: 'Tamil Nadu', district: 'Coimbatore', village: 'Pollachi', pincode: '642001', coordinates: { lat: 10.6549, lon: 77.0082 } },
        pricing: { rate: 650, unit: 'hour', securityDeposit: 2000, minRentalPeriod: 3, minRentalUnit: 'hours', maxRentalPeriod: 15, maxRentalUnit: 'days', deliveryAvailable: true, deliveryCharge: 400 },
        availability: { availableFrom: today, availableUntil: availUntil, blockedDates: [] },
        contactPreferences: { allowPhone: true, allowWhatsApp: true, allowInApp: true },
        approvalStatus: 'approved',
        views: 42,
        createdAt: now,
        updatedAt: now,
      },
      {
        listingId: 'rent_demo_harvester',
        ownerId: 'system_demo_owner_2',
        ownerName: 'Harpreet Singh',
        ownerPhone: '+91-9811223344',
        category: 'harvester',
        equipmentName: 'Compact Multi-Crop Combine Harvester',
        brand: 'Kartar',
        model: '4000',
        manufacturingYear: 2021,
        condition: 'good',
        fuelType: 'diesel',
        description: 'Efficient combine harvester suited for wheat and paddy harvesting with low grain breakage and trained operator option.',
        images: ['/images/equipment_harvester.jpg'],
        location: { state: 'Punjab', district: 'Ludhiana', village: 'Khanna', pincode: '141401', coordinates: { lat: 30.7056, lon: 76.2194 } },
        pricing: { rate: 4500, unit: 'day', securityDeposit: 5000, minRentalPeriod: 1, minRentalUnit: 'days', maxRentalPeriod: 14, maxRentalUnit: 'days', deliveryAvailable: true, deliveryCharge: 800 },
        availability: { availableFrom: today, availableUntil: availUntil, blockedDates: [] },
        contactPreferences: { allowPhone: true, allowWhatsApp: true, allowInApp: true },
        approvalStatus: 'approved',
        views: 31,
        createdAt: now,
        updatedAt: now,
      },
    ];
    writeCsvTable('rental_listings');
  }

  // Ensure every table CSV file exists even when empty
  for (const table of TABLE_NAMES) {
    if (!fs.existsSync(getCsvPath(table))) {
      store[table] = store[table] || [];
      writeCsvTable(table);
    }
  }
}

export function initExcelDb() {
  ensureDirs();
  for (const table of TABLE_NAMES) {
    const csvPath = getCsvPath(table);
    if (fs.existsSync(csvPath)) {
      const raw = fs.readFileSync(csvPath, 'utf-8');
      const parsed = parseCsv(raw);
      if (parsed.length >= 2) {
        const headers = parsed[0];
        store[table] = parsed.slice(1).map((cols) => {
          const obj: Record<string, any> = {};
          headers.forEach((h, idx) => {
            obj[h] = deserializeValue(h, cols[idx] ?? '');
          });
          return obj;
        });
      } else {
        store[table] = [];
      }
    } else {
      store[table] = [];
    }
  }
  seedInitialData();
  syncExcelWorkbookNow();
  console.log(
    `Excel/CSV DB ready: ${EXCEL_DB_PATH} (${store.market_prices.length} prices, ${store.schemes.length} schemes, ${store.rental_listings.length} rentals)`
  );
}
