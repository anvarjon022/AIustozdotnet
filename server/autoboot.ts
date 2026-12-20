import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  decryptString,
  encryptString,
  getEncryptionKeySource,
  isEncryptedEnvelope,
} from './crypto.ts';
import {
  detectAppBaseUrl,
  getAsiaTashkentTimeHHMM,
  isWithinQuietHours,
} from './integrations.ts';
import { redactSecrets } from './security.ts';
import {
  getTelegramBotToken,
  registerTelegramWebhook,
  sendTelegramMessage,
  syncTelegramCommands,
} from './telegram.ts';

interface RuntimeState {
  generatedWebhookSecret?: string;
  generatedSchedulerToken?: string;
  webhookRegisteredUrl?: string;
  commandsSyncedAt?: string;
  lastSchedulerSlot?: string;
}

export interface AutoBootStatus {
  secretsAutoManaged: boolean;
  encryptionAtRest: boolean;
  encryptionKeySource: 'env' | 'keyfile' | 'memory';
  webhookSecretReady: boolean;
  schedulerTokenReady: boolean;
  schedulerDaemonActive: boolean;
  webhookAutoRegistered: boolean;
  webhookRegisteredUrl: string;
  commandsSynced: boolean;
  commandsSyncedAt: string;
  lastSchedulerSlot: string;
}

const DATA_DIR = path.resolve(process.env.AXON_DATA_DIR || path.join(process.cwd(), 'data'));
const STATE_FILE = path.join(DATA_DIR, 'runtime-state.json');

const SCHEDULE_MESSAGES_UZ: Record<string, string> = {
  '08:00': 'Ertalabki brifing va kunlik maqsadlar vaqti. /today buyrug\'ini yuboring.',
  '08:30': 'Oldingi dars bo\'yicha takrorlash va SM-2 kartalar vaqti. /cards ni oching.',
  '09:00': 'Yangi darsni boshlash vaqti. /lesson buyrug\'ini yuboring.',
  '10:00': 'Amaliy kodlash mashg\'uloti vaqti. /task ni oching.',
  '11:00': 'Topshiriqni tekshirish va topshirish vaqti. /submit yoki /review ishlating.',
  '14:00': 'Algoritm masalalari vaqti (Big O, qidirish, saralash).',
  '15:00': 'GitHub loyiha ustida ishlash vaqti. /github bilan holatni ko\'ring.',
  '16:00': 'AI Code Review va xatolarni tuzatish vaqti. /review dan foydalaning.',
  '17:00': 'Mustaqil topshiriq va Feynman tushuntirish vaqti. /feynman ni sinab ko\'ring.',
  '19:00': 'Intervyuga tayyorgarlik vaqti. /interview bilan mashq qiling.',
  '20:00': 'Karyera va loyiha g\'oyalari vaqti. /jobs va /ideas buyruqlarini tekshiring.',
  '21:00': 'Kunlik baholash va imtihon vaqti. /test ni ishga tushiring.',
  '22:00': 'Kunlik hisobot va ertangi reja. Yaxshi dam oling!',
};

let state: RuntimeState = {};
let secretsAutoManaged = false;
let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let lastAttemptedWebhookUrl = '';
let registeringWebhook = false;
let syncingCommands = false;

function getTashkentDateKey(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function loadState(): RuntimeState {
  try {
    if (!fs.existsSync(STATE_FILE)) return {};
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (isEncryptedEnvelope(parsed)) {
      const jsonStr = decryptString(parsed);
      const inner = JSON.parse(jsonStr);
      return inner && typeof inner === 'object' ? (inner as RuntimeState) : {};
    }
    // Legacy plaintext runtime state detected — upgrade immediately to AES-256-GCM at rest
    if (parsed && typeof parsed === 'object') {
      const migrated = parsed as RuntimeState;
      saveState(migrated);
      return migrated;
    }
    return {};
  } catch {
    return {};
  }
}

function saveState(next: RuntimeState): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const envelope = encryptString(JSON.stringify(next));
    fs.writeFileSync(STATE_FILE, JSON.stringify(envelope, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('AutoBoot state persistence skipped:', redactSecrets(err instanceof Error ? err.message : String(err)));
  }
}

function isPublicHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Generates and persists internal cryptographic secrets automatically when omitted from env,
 * so the owner never has to manually invent webhook or scheduler tokens.
 */
export function ensureRuntimeSecrets(): void {
  state = loadState();
  let dirty = false;

  if (!(process.env.TELEGRAM_WEBHOOK_SECRET || '').trim()) {
    if (!state.generatedWebhookSecret || state.generatedWebhookSecret.length < 32) {
      state.generatedWebhookSecret = crypto.randomBytes(32).toString('hex');
      dirty = true;
    }
    process.env.TELEGRAM_WEBHOOK_SECRET = state.generatedWebhookSecret;
    secretsAutoManaged = true;
  }

  if (!(process.env.SCHEDULER_AUTH_TOKEN || '').trim()) {
    if (!state.generatedSchedulerToken || state.generatedSchedulerToken.length < 32) {
      state.generatedSchedulerToken = crypto.randomBytes(32).toString('hex');
      dirty = true;
    }
    process.env.SCHEDULER_AUTH_TOKEN = state.generatedSchedulerToken;
    secretsAutoManaged = true;
  }

  if (dirty) {
    saveState(state);
  }
}

/**
 * Automatically syncs Telegram menu commands and registers the HTTPS webhook
 * once per unique public HTTPS base URL. Safe to invoke on boot and on incoming requests.
 */
export function tryAutoRegisterTelegram(candidateBaseUrl?: string): void {
  if (!getTelegramBotToken()) return;

  if (!state.commandsSyncedAt && !syncingCommands) {
    syncingCommands = true;
    syncTelegramCommands()
      .then((res) => {
        if (res.ok) {
          state.commandsSyncedAt = new Date().toISOString();
          saveState(state);
          console.log('AutoBoot: Telegram command menu synced automatically.');
        }
      })
      .catch((err) => {
        console.warn('AutoBoot command sync skipped:', redactSecrets(err instanceof Error ? err.message : String(err)));
      })
      .finally(() => {
        syncingCommands = false;
      });
  }

  const resolvedUrl = (candidateBaseUrl || detectAppBaseUrl().url || '').trim().replace(/\/+$/, '');
  if (!isPublicHttpsUrl(resolvedUrl)) return;
  if (state.webhookRegisteredUrl === `${resolvedUrl}/api/telegram/webhook`) return;
  if (lastAttemptedWebhookUrl === resolvedUrl || registeringWebhook) return;

  lastAttemptedWebhookUrl = resolvedUrl;
  registeringWebhook = true;
  registerTelegramWebhook(resolvedUrl)
    .then((res) => {
      if (res.ok && res.webhookUrl) {
        state.webhookRegisteredUrl = res.webhookUrl;
        saveState(state);
        console.log(`AutoBoot: Telegram webhook registered at ${res.webhookUrl}`);
      } else if (res.error) {
        // Allow retry later if transient
        lastAttemptedWebhookUrl = '';
        console.warn('AutoBoot webhook registration skipped:', redactSecrets(res.error));
      }
    })
    .catch((err) => {
      lastAttemptedWebhookUrl = '';
      console.warn('AutoBoot webhook registration error:', redactSecrets(err instanceof Error ? err.message : String(err)));
    })
    .finally(() => {
      registeringWebhook = false;
    });
}

/**
 * Runs an internal Asia/Tashkent daily schedule loop inside Node.js so the owner
 * does not need to configure Ubuntu cron or Cloud Scheduler manually.
 */
export function startInternalSchedulerDaemon(): void {
  if (schedulerTimer) return;

  const tick = async () => {
    const ownerChatId = (process.env.OWNER_TELEGRAM_ID || '').split(',')[0].trim();
    if (!ownerChatId || !getTelegramBotToken()) return;

    const now = new Date();
    const hhmm = getAsiaTashkentTimeHHMM(now);
    const message = SCHEDULE_MESSAGES_UZ[hhmm];
    if (!message) return;

    // Respect default quiet hours (23:00 - 07:30 Asia/Tashkent)
    if (isWithinQuietHours(hhmm, '23:00', '07:30')) return;

    const slotKey = `${getTashkentDateKey(now)} ${hhmm}`;
    if (state.lastSchedulerSlot === slotKey) return;

    state.lastSchedulerSlot = slotKey;
    saveState(state);

    try {
      await sendTelegramMessage(ownerChatId, `⏰ AXON Mentor AI (${hhmm}, Toshkent):\n${message}`);
    } catch (err) {
      console.warn('AutoBoot scheduler notify skipped:', redactSecrets(err instanceof Error ? err.message : String(err)));
    }
  };

  // Check every 30 seconds to reliably hit each minute boundary without drift
  schedulerTimer = setInterval(() => {
    void tick();
  }, 30_000);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}

export function getAutoBootStatus(): AutoBootStatus {
  return {
    secretsAutoManaged,
    encryptionAtRest: true,
    encryptionKeySource: getEncryptionKeySource(),
    webhookSecretReady: Boolean((process.env.TELEGRAM_WEBHOOK_SECRET || '').trim()),
    schedulerTokenReady: Boolean((process.env.SCHEDULER_AUTH_TOKEN || '').trim()),
    schedulerDaemonActive: Boolean(schedulerTimer),
    webhookAutoRegistered: Boolean(state.webhookRegisteredUrl),
    webhookRegisteredUrl: state.webhookRegisteredUrl || '',
    commandsSynced: Boolean(state.commandsSyncedAt),
    commandsSyncedAt: state.commandsSyncedAt || '',
    lastSchedulerSlot: state.lastSchedulerSlot || '',
  };
}
