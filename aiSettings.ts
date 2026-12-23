import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_GEMINI_MODEL = 'gemini-helium';

// Salvesta seaded andmekausta (docker volume), et need säiliksid uuendustel; loe vajadusel ka vanast asukohast.
const DATA_DIR = process.env.AI_SETTINGS_DIR || process.env.DATA_DIR || path.join(__dirname, 'data');
const LEGACY_FILE = path.join(__dirname, 'ai_settings.json');
const NEW_FILE = path.join(DATA_DIR, 'ai_settings.json');

function readSettingsFile(): Record<string, any> {
  const file = fs.existsSync(NEW_FILE) ? NEW_FILE : fs.existsSync(LEGACY_FILE) ? LEGACY_FILE : '';
  if (!file) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    console.error('Error reading AI settings file:', e);
    return {};
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function getGlobalApiKey(): string {
  const data = readSettingsFile();
  if (typeof data.GEMINI_API_KEY === 'string' && data.GEMINI_API_KEY.trim()) {
    return data.GEMINI_API_KEY.trim();
  }
  return (process.env.GEMINI_API_KEY || '').trim();
}

export function getGlobalModel(): string {
  const data = readSettingsFile();
  if (typeof data.GEMINI_MODEL === 'string' && data.GEMINI_MODEL.trim()) {
    return data.GEMINI_MODEL.trim();
  }
  return (process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL;
}

export function getAiKeyStatus(): {
  hasKey: boolean;
  maskedKey: string;
  source: 'admin' | 'env' | 'none';
  model: string;
} {
  const data = readSettingsFile();
  const savedKey = typeof data.GEMINI_API_KEY === 'string' ? data.GEMINI_API_KEY.trim() : '';
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = getGlobalModel();

  if (savedKey) {
    return { hasKey: true, maskedKey: maskApiKey(savedKey), source: 'admin', model };
  }
  if (envKey) {
    return { hasKey: true, maskedKey: maskApiKey(envKey), source: 'env', model };
  }
  return { hasKey: false, maskedKey: '', source: 'none', model };
}

export function setGlobalSettings(input: { key?: string; model?: string; clearKey?: boolean }): void {
  const data = readSettingsFile();
  if (input.clearKey) {
    delete data.GEMINI_API_KEY;
  } else if (typeof input.key === 'string' && input.key.trim()) {
    data.GEMINI_API_KEY = input.key.trim();
  }
  if (typeof input.model === 'string' && input.model.trim()) {
    data.GEMINI_MODEL = input.model.trim().replace(/^models\//, '');
  }
  fs.mkdirSync(path.dirname(NEW_FILE), { recursive: true });
  const tmp = `${NEW_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, NEW_FILE);
}
