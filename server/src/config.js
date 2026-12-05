import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '../..');

const envPath = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const rawDbPath = process.env.DB_PATH || './data/opsledger.db';
export const DB_PATH = path.isAbsolute(rawDbPath)
  ? rawDbPath
  : path.resolve(ROOT_DIR, rawDbPath);

export const PORT = Number(process.env.PORT || 3100);
export const ADMIN_USER = process.env.ADMIN_USER || 'admin';
export const ADMIN_PASS = process.env.ADMIN_PASS || 'OpsLedger@2026';
export const JWT_SECRET_ENV = process.env.JWT_SECRET || '';
export const AGENT_TOKEN_ENV = process.env.AGENT_TOKEN || '';
export const WEBHOOK_URL_ENV = process.env.WEBHOOK_URL || '';
export const WEB_DIST_DIR = path.join(ROOT_DIR, 'web', 'dist');
