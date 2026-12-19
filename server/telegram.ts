import { redactSecrets, isTelegramUserAllowed, timingSafeEqualStr } from './security.ts';
import {
  analyzeMultimodalWithGemini,
  runFeynmanEvaluation,
  runOrchestratedAgents,
  runStructuredCodeReview,
} from './agents.ts';
import { fetchGithubPortfolioSummary, formatAsiaTashkentNow } from './integrations.ts';
import { calculateSM2Next, MASTERY_THRESHOLD_PERCENT } from './pedagogy.ts';

const TELEGRAM_MAX_LENGTH = 3900;

// In-memory deduplication ring buffer (backed by Firestore processedTelegramUpdates when Admin DB is connected)
const processedUpdates = new Set<number>();
const MAX_DEDUP_CACHE = 500;

export function markUpdateProcessed(updateId: number): boolean {
  if (processedUpdates.has(updateId)) return false;
  if (processedUpdates.size >= MAX_DEDUP_CACHE) {
    const first = processedUpdates.values().next().value;
    if (typeof first === 'number') processedUpdates.delete(first);
  }
  processedUpdates.add(updateId);
  return true;
}

export function splitTelegramMessage(text: string, maxLen = TELEGRAM_MAX_LENGTH): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > maxLen) {
    let splitIdx = remaining.lastIndexOf('\n\n', maxLen);
    if (splitIdx < maxLen * 0.4) {
      splitIdx = remaining.lastIndexOf('\n', maxLen);
    }
    if (splitIdx < maxLen * 0.4) {
      splitIdx = maxLen;
    }
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

export function getTelegramBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

export function getTelegramWebhookSecret(): string {
  return (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
}

export function verifyWebhookSecretHeader(headerVal: string | undefined): boolean {
  const configured = getTelegramWebhookSecret();
  if (!configured) return false;
  return timingSafeEqualStr(headerVal || '', configured);
}

async function telegramApiCall<T = unknown>(
  method: string,
  body?: Record<string, unknown>,
  retries = 3,
): Promise<T> {
  const token = getTelegramBotToken();
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured.');
  }
  const url = `https://api.telegram.org/bot${token}/${method}`;
  let attempt = 0;

  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const json = (await res.json()) as { ok: boolean; result?: T; description?: string; parameters?: { retry_after?: number } };

      if (res.status === 429 && attempt < retries) {
        const waitSec = Math.min(10, json.parameters?.retry_after || 2);
        await new Promise((r) => setTimeout(r, waitSec * 1000));
        attempt += 1;
        continue;
      }
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt)));
        attempt += 1;
        continue;
      }
      if (!json.ok) {
        throw new Error(redactSecrets(json.description || `Telegram API error (${res.status})`));
      }
      return json.result as T;
    } finally {
      clearTimeout(timer);
    }
  }
}

export async function testTelegramConnection(): Promise<{
  ok: boolean;
  username?: string;
  firstName?: string;
  webhookConfigured?: boolean;
  webhookUrl?: string;
  pendingUpdateCount?: number;
  lastErrorMessage?: string;
  error?: string;
}> {
  if (!getTelegramBotToken()) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured in server secrets.' };
  }
  try {
    const me = await telegramApiCall<{ username?: string; first_name?: string }>('getMe');
    const info = await telegramApiCall<{
      url?: string;
      pending_update_count?: number;
      last_error_message?: string;
    }>('getWebhookInfo');
    return {
      ok: true,
      username: me.username,
      firstName: me.first_name,
      webhookConfigured: Boolean(info.url),
      webhookUrl: info.url || '',
      pendingUpdateCount: info.pending_update_count ?? 0,
      lastErrorMessage: info.last_error_message ? redactSecrets(info.last_error_message) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: redactSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function removeTelegramWebhook(): Promise<{ ok: boolean; error?: string }> {
  if (!getTelegramBotToken()) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured.' };
  }
  try {
    await telegramApiCall('deleteWebhook', { drop_pending_updates: false });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: redactSecrets(err instanceof Error ? err.message : String(err)) };
  }
}

export async function registerTelegramWebhook(baseUrl: string): Promise<{ ok: boolean; webhookUrl?: string; error?: string }> {
  const secret = getTelegramWebhookSecret();
  if (!getTelegramBotToken()) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured.' };
  }
  if (!secret || secret.length < 16) {
    return { ok: false, error: 'TELEGRAM_WEBHOOK_SECRET must be at least 16 characters.' };
  }
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const webhookUrl = `${cleanBase}/api/telegram/webhook`;
  try {
    await telegramApiCall('setWebhook', {
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    });
    return { ok: true, webhookUrl };
  } catch (err) {
    return {
      ok: false,
      error: redactSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function syncTelegramCommands(): Promise<{ ok: boolean; count?: number; error?: string }> {
  if (!getTelegramBotToken()) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not configured.' };
  }
  const commands = Object.entries(TELEGRAM_COMMANDS_UZ).map(([cmd, description]) => ({
    command: cmd.replace(/^\//, '').toLowerCase().slice(0, 32),
    description: description.slice(0, 256),
  }));
  try {
    await telegramApiCall('setMyCommands', { commands });
    return { ok: true, count: commands.length };
  } catch (err) {
    return { ok: false, error: redactSecrets(err instanceof Error ? err.message : String(err)) };
  }
}

export async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  options?: {
    replyMarkup?: Record<string, unknown>;
    parseMode?: 'Markdown' | 'MarkdownV2' | 'HTML';
  },
): Promise<void> {
  const chunks = splitTelegramMessage(text);
  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text: chunks[i],
      disable_web_page_preview: true,
    };
    if (options?.parseMode) {
      payload.parse_mode = options.parseMode;
    }
    if (isLast && options?.replyMarkup) {
      payload.reply_markup = options.replyMarkup;
    }
    try {
      await telegramApiCall('sendMessage', payload);
    } catch (err) {
      // Fallback without parse_mode if Markdown entity escaping fails
      if (options?.parseMode) {
        delete payload.parse_mode;
        await telegramApiCall('sendMessage', payload);
      } else {
        throw err;
      }
    }
  }
}

async function downloadTelegramFileBase64(fileId: string): Promise<{ data: string; mimeType: string }> {
  const token = getTelegramBotToken();
  const fileInfo = await telegramApiCall<{ file_path?: string }>('getFile', { file_id: fileId });
  if (!fileInfo.file_path) {
    throw new Error('Telegram file path unavailable.');
  }
  const fileUrl = `https://api.telegram.org/file/bot${token}/${fileInfo.file_path}`;
  const res = await fetch(fileUrl);
  if (!res.ok) throw new Error('Failed to download Telegram media file.');
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > 6 * 1024 * 1024) {
    throw new Error('File exceeds 6MB analysis limit.');
  }
  const lower = fileInfo.file_path.toLowerCase();
  let mimeType = res.headers.get('content-type') || 'application/octet-stream';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) mimeType = 'audio/ogg';
  else if (lower.endsWith('.mp3')) mimeType = 'audio/mp3';
  else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) mimeType = 'image/jpeg';
  else if (lower.endsWith('.png')) mimeType = 'image/png';
  else if (lower.endsWith('.cs') || lower.endsWith('.txt')) mimeType = 'text/plain';
  return { data: buffer.toString('base64'), mimeType };
}

export const MAIN_REPLY_KEYBOARD = {
  keyboard: [
    [{ text: '/today' }, { text: '/lesson' }, { text: '/cards' }],
    [{ text: '/review' }, { text: '/feynman' }, { text: '/interview' }],
    [{ text: '/hint' }, { text: '/progress' }, { text: '/help' }],
  ],
  resize_keyboard: true,
};

export const TELEGRAM_COMMANDS_UZ: Record<string, string> = {
  '/start': 'Tizimni ishga tushirish',
  '/today': 'Bugungi o\'quv reja (Asia/Tashkent)',
  '/lesson': 'Joriy C#/.NET dars',
  '/task': 'Joriy amaliy topshiriq',
  '/submit': 'Topshiriq yoki kod yuborish',
  '/review': 'AI kod tekshiruvi (Hint-first; yakuniy diff uchun: /review final <kod>)',
  '/hint': 'Bosqichli Sokratik ishora (Hint 1 -> 2 -> 3)',
  '/feynman': 'Feynman texnikasi: mavzuni o\'z so\'zingiz bilan tushuntiring',
  '/cards': 'SM-2 takrorlash flesh-kartalari (0–5 baholash)',
  '/interview': 'Mock .NET Backend intervyu savoli',
  '/test': 'Bilimni tekshirish testi (85% mastery darvozasi)',
  '/exam': 'Modul imtihoni (85%+ talab qilinadi)',
  '/mentor': 'Shaxsiy AI ustoz bilan suhbat',
  '/github': 'GitHub portfolio holati (anvarjon022)',
  '/ideas': 'Kunlik loyiha g\'oyasi',
  '/jobs': 'Dasturchi vakansiyalari',
  '/progress': 'O\'quv statistikasi',
  '/focus': 'Fokus sessiyasini boshlash',
  '/schedule': 'Kunlik jadval (08:00–22:00)',
  '/motivation': 'Kontekstual motivatsiya',
  '/strict': 'Qat\'iy intizom rejimi',
  '/pause': 'Bildirishnomalarni vaqtincha to\'xtatish',
  '/resume': 'O\'qishni davom ettirish',
  '/settings': 'Shaxsiy sozlamalar',
  '/help': 'Yordam markazi',
};

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from?: { id: number; first_name?: string; username?: string };
    chat: { id: number; type: string };
    text?: string;
    caption?: string;
    voice?: { file_id: string; duration?: number };
    document?: { file_id: string; file_name?: string; mime_type?: string };
    photo?: Array<{ file_id: string; width: number; height: number }>;
  };
  callback_query?: {
    id: string;
    from: { id: number; first_name?: string };
    message?: { chat: { id: number }; message_id: number };
    data?: string;
  };
}

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<{
  status: 'processed' | 'duplicate' | 'rejected_unauthorized';
  command?: string;
}> {
  if (!markUpdateProcessed(update.update_id)) {
    return { status: 'duplicate' };
  }

  const fromId = update.message?.from?.id ?? update.callback_query?.from?.id;
  const chatId = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;

  if (!isTelegramUserAllowed(fromId)) {
    if (chatId) {
      await sendTelegramMessage(
        chatId,
        'Kechirasiz, ushbu AXON Mentor AI bot faqat tasdiqlangan egasi uchun ishlaydi.',
      ).catch(() => undefined);
    }
    return { status: 'rejected_unauthorized' };
  }

  if (!chatId) return { status: 'processed' };

  // Handle inline button callbacks
  if (update.callback_query) {
    await telegramApiCall('answerCallbackQuery', {
      callback_query_id: update.callback_query.id,
    }).catch(() => undefined);

    const data = update.callback_query.data || '';
    if (data.startsWith('cmd:')) {
      const syntheticCmd = data.slice(4);
      await dispatchTelegramCommand(chatId, syntheticCmd, '');
      return { status: 'processed', command: syntheticCmd };
    }
    if (data.startsWith('sm2:')) {
      const q = Math.max(0, Math.min(5, Number(data.slice(4)) || 0));
      const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
      const next = calculateSM2Next({ repetitions: 1, intervalDays: 1, easeFactor: 2.5, lapses: 0 }, q, todayKey);
      const label =
        q < 3
          ? 'Qayta takrorlash rejimiga tushdi (ertaga yana chiqadi).'
          : `Yaxshi! Keyingi takrorlash: ${next.intervalDays} kundan keyin (${next.dueDate}).`;
      await sendTelegramMessage(
        chatId,
        `SM-2 baho: ${q}/5 · Ease Factor: ${next.easeFactor}\n${label}\n\nNavbatdagi karta uchun /cards yuboring yoki veb paneldagi Flesh-kartalar bo'limidan foydalaning.`,
      );
      return { status: 'processed', command: 'sm2_rate' };
    }
    return { status: 'processed' };
  }

  const msg = update.message;
  if (!msg) return { status: 'processed' };

  // Handle voice message
  if (msg.voice) {
    await sendTelegramMessage(chatId, 'Ovozli xabaringiz tahlil qilinmoqda...');
    try {
      const { data, mimeType } = await downloadTelegramFileBase64(msg.voice.file_id);
      const result = await analyzeMultimodalWithGemini({
        base64Data: data,
        mimeType,
        prompt: 'Foydalanuvchining ovozli savolini tinglab, C#/.NET mentor sifatida o\'zbek tilida aniq javob bering.',
        language: 'uz',
      });
      await sendTelegramMessage(chatId, result.text);
    } catch (err) {
      await sendTelegramMessage(
        chatId,
        `Ovozli xabarni tahlil qilib bo'lmadi: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
      );
    }
    return { status: 'processed', command: 'voice' };
  }

  // Handle screenshot photo
  if (msg.photo && msg.photo.length > 0) {
    const largest = msg.photo[msg.photo.length - 1];
    await sendTelegramMessage(chatId, 'Skrinshot tahlil qilinmoqda...');
    try {
      const { data, mimeType } = await downloadTelegramFileBase64(largest.file_id);
      const result = await analyzeMultimodalWithGemini({
        base64Data: data,
        mimeType,
        prompt:
          msg.caption ||
          'Ushbu kod/xatolik skrinshotini o\'zbek tilida tahlil qiling, xato sababini va yechim uchun bosqichma-bosqich yo\'nalish bering.',
        language: 'uz',
      });
      await sendTelegramMessage(chatId, result.text);
    } catch (err) {
      await sendTelegramMessage(
        chatId,
        `Skrinshot tahlilida xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
      );
    }
    return { status: 'processed', command: 'photo' };
  }

  // Handle uploaded C# or text document
  if (msg.document) {
    const fileName = msg.document.file_name || 'file';
    if (fileName.endsWith('.cs') || fileName.endsWith('.txt') || fileName.endsWith('.json')) {
      await sendTelegramMessage(chatId, `${fileName} fayli statik AI tahlilidan o'tkazilmoqda...`);
      try {
        const { data } = await downloadTelegramFileBase64(msg.document.file_id);
        const code = Buffer.from(data, 'base64').toString('utf8');
        const review = await runStructuredCodeReview({
          code,
          language: 'uz',
          assignmentTitle: fileName,
        });
        const formatted = [
          `Kod tekshiruvi: ${fileName}`,
          `Ball: ${review.score}/100 · Holat: ${review.verdict}`,
          `Eslatma: ${review.sandboxNote}`,
          review.strengths.length ? `\nKuchli tomonlar:\n- ${review.strengths.join('\n- ')}` : '',
          review.criticalErrors.length ? `\nMuhim xatolar:\n- ${review.criticalErrors.join('\n- ')}` : '',
          review.improvements.length ? `\nYaxshilash takliflari:\n- ${review.improvements.join('\n- ')}` : '',
          review.hints.length ? `\nMaslahatlar:\n- ${review.hints.join('\n- ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        await sendTelegramMessage(chatId, formatted);
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Fayl tahlilida xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      return { status: 'processed', command: 'document' };
    }
  }

  const text = (msg.text || '').trim();
  if (!text) return { status: 'processed' };

  if (text.startsWith('/')) {
    const spaceIdx = text.indexOf(' ');
    const rawCmd = (spaceIdx === -1 ? text : text.slice(0, spaceIdx)).toLowerCase();
    const cmd = rawCmd.includes('@') ? rawCmd.split('@')[0] : rawCmd;
    const args = spaceIdx === -1 ? '' : text.slice(spaceIdx + 1).trim();
    await dispatchTelegramCommand(chatId, cmd, args);
    return { status: 'processed', command: cmd };
  }

  // Regular free-form mentor conversation routed via AI Orchestrator
  try {
    const res = await runOrchestratedAgents({
      message: text,
      channel: 'telegram',
      language: 'uz',
    });
    const footer = `\n\nAgent: ${res.selectedAgents.map((a) => a.name).join(', ')}`;
    await sendTelegramMessage(chatId, `${res.reply}${footer}`);
  } catch (err) {
    await sendTelegramMessage(
      chatId,
      `AI javob berishda xatolik yuz berdi: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
    );
  }
  return { status: 'processed', command: 'chat' };
}

async function dispatchTelegramCommand(chatId: number, cmd: string, args: string): Promise<void> {
  switch (cmd) {
    case '/start':
      await sendTelegramMessage(
        chatId,
        [
          'Assalomu alaykum, Anvarjon! AXON Mentor AI tizimiga xush kelibsiz.',
          '',
          `Toshkent vaqti: ${formatAsiaTashkentNow()}`,
          'Maqsad: C# va .NET Backend Engineer darajasiga chiqish (21 kunlik intensiv dastur).',
          '',
          'Quyidagi tugmalar yoki /help buyrug\'i orqali boshlashingiz mumkin.',
        ].join('\n'),
        {
          replyMarkup: {
            inline_keyboard: [
              [
                { text: 'Bugungi reja', callback_data: 'cmd:/today' },
                { text: 'Joriy dars', callback_data: 'cmd:/lesson' },
              ],
              [
                { text: 'GitHub holati', callback_data: 'cmd:/github' },
                { text: 'AI Mentor', callback_data: 'cmd:/mentor' },
              ],
            ],
          },
        },
      );
      break;

    case '/help': {
      const list = Object.entries(TELEGRAM_COMMANDS_UZ)
        .map(([k, v]) => `${k} — ${v}`)
        .join('\n');
      await sendTelegramMessage(
        chatId,
        `AXON Mentor AI buyruqlari:\n\n${list}\n\nBundan tashqari, istalgan C# kod, .cs fayl, ovozli xabar yoki skrinshot yuborishingiz mumkin.`,
        { replyMarkup: MAIN_REPLY_KEYBOARD },
      );
      break;
    }

    case '/today':
    case '/schedule':
      await sendTelegramMessage(
        chatId,
        [
          `Bugungi jadval (${formatAsiaTashkentNow()}, Asia/Tashkent):`,
          '',
          '08:00 — Ertalabki brifing va kunlik maqsadlar',
          '08:30 — Oldingi darsni tekshirish',
          '09:00 — Yangi dars (C# / .NET)',
          '10:00 — Amaliy kod yozish',
          '11:00 — Topshiriqni tekshirish',
          '12:00 — Tushlik tanaffusi',
          '14:00 — Algoritm masalalari',
          '15:00 — GitHub loyiha rivojlantirish',
          '16:00 — AI kod tekshiruvi',
          '17:00 — Mustaqil topshiriq',
          '19:00 — Intervyuga tayyorgarlik',
          '20:00 — Vakansiyalar va loyiha g\'oyalari',
          '21:00 — Kunlik baholash',
          '22:00 — Kunlik hisobot va ertangi reja',
          '',
          'Jadvalni veb boshqaruv panelida tahrirlashingiz mumkin.',
        ].join('\n'),
      );
      break;

    case '/review': {
      if (!args) {
        await sendTelegramMessage(
          chatId,
          'C# kodingizni `/review <kod>` ko\'rinishida yuboring (avval Sokratik ishora beradi) yoki mustaqil urinishdan keyin `/review final <kod>` bilan diff ko\'ring.',
        );
        return;
      }
      const isFinal = args.toLowerCase().startsWith('final ');
      const code = isFinal ? args.slice(6).trim() : args;
      try {
        const review = await runStructuredCodeReview({
          code,
          language: 'uz',
          reviewMode: isFinal ? 'final' : 'hint',
        });
        await sendTelegramMessage(
          chatId,
          [
            `Ball: ${review.score}/100 (o'tish: ${MASTERY_THRESHOLD_PERCENT}%) · Natija: ${review.verdict}`,
            `Rejim: ${isFinal ? 'Yakuniy diff' : 'Hint-first (Sokratik)'}`,
            review.sandboxNote,
            review.strengths.length ? `\nKuchli tomonlar:\n- ${review.strengths.join('\n- ')}` : '',
            review.criticalErrors.length ? `\nMuhim xatolar:\n- ${review.criticalErrors.join('\n- ')}` : '',
            review.hints.length ? `\nBosqichli ishoralar:\n- ${review.hints.join('\n- ')}` : '',
            review.laravelComparison ? `\nLaravel -> .NET:\n${review.laravelComparison}` : '',
            isFinal && review.improvedCode ? `\nYaxshilangan kod:\n\`\`\`csharp\n${review.improvedCode}\n\`\`\`` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        );
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Kod tekshiruvida xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      break;
    }

    case '/cards': {
      try {
        const res = await runOrchestratedAgents({
          message:
            args ||
            'C#/.NET poydevori (CLR, Stack vs Heap, StringBuilder, TryParse, OOP yoki Big O) bo\'yicha BITTA ixcham SM-2 faol eslash (active recall) savoli bering. Javobni yozmang, faqat savolni bering va foydalanuvchi ichida eslab ko\'rishini so\'rang.',
          preferredAgent: 'examination_agent',
          channel: 'telegram',
          language: 'uz',
        });
        await sendTelegramMessage(chatId, `SM-2 Takrorlash kartasi:\n\n${res.reply}\n\nJavobingizga o'zingiz baho bering (0–5):`, {
          replyMarkup: {
            inline_keyboard: [
              [
                { text: '0 (Unutdim)', callback_data: 'sm2:0' },
                { text: '2 (Xato)', callback_data: 'sm2:2' },
                { text: '3 (Qiyin)', callback_data: 'sm2:3' },
              ],
              [
                { text: '4 (Yaxshi)', callback_data: 'sm2:4' },
                { text: '5 (Oson)', callback_data: 'sm2:5' },
              ],
            ],
          },
        });
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `SM-2 karta yaratishda xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      break;
    }

    case '/feynman': {
      if (!args) {
        await sendTelegramMessage(
          chatId,
          'Feynman tekshiruvi: tushunchani oddiy tilda tushuntirib yuboring.\nMasalan: `/feynman CLR va JIT: C# kodi avval IL ga kompilyatsiya bo\'ladi...`',
        );
        return;
      }
      const sep = args.indexOf(':');
      const concept = sep > 0 ? args.slice(0, sep).trim() : 'C#/.NET tushunchasi';
      const explanation = sep > 0 ? args.slice(sep + 1).trim() : args;
      try {
        const grade = await runFeynmanEvaluation({
          day: 1,
          concept,
          studentExplanation: explanation,
          language: 'uz',
        });
        await sendTelegramMessage(
          chatId,
          [
            `Feynman bahosi: ${grade.score}/100 (o'tish: ${MASTERY_THRESHOLD_PERCENT}%) · ${grade.passed ? "O'tdi" : 'Qayta aniqlashtiring'}`,
            grade.clarityFeedback,
            grade.missingLinks.length ? `\nYetishmayotgan bo'g'inlar:\n- ${grade.missingLinks.join('\n- ')}` : '',
            grade.jargonWarnings.length ? `\nIzohlanmagan atamalar:\n- ${grade.jargonWarnings.join('\n- ')}` : '',
            `\nKeyingi Sokratik savol:\n${grade.socraticFollowUp}`,
          ]
            .filter(Boolean)
            .join('\n'),
        );
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Feynman tahlilida xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      break;
    }

    case '/interview': {
      try {
        const res = await runOrchestratedAgents({
          message:
            args ||
            'Junior/Middle .NET Backend Engineer intervyusi uchun BITTA amaliy ssenariy savol bering (C#/CLR, ASP.NET Core, EF Core, PostgreSQL yoki SOLID). Javob bermang.',
          preferredAgent: 'career_coach',
          channel: 'telegram',
          language: 'uz',
          strictMode: true,
        });
        await sendTelegramMessage(chatId, `Mock Interview:\n\n${res.reply}`);
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Intervyu savoli olishda xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      break;
    }

    case '/hint': {
      try {
        const res = await runOrchestratedAgents({
          message: args || 'Hozirgi C# topshirig\'im uchun faqat 1-bosqich Sokratik ishora bering (tayyor kod bermang).',
          channel: 'telegram',
          language: 'uz',
          hintLevel: 1,
          strictMode: true,
        });
        await sendTelegramMessage(chatId, `Sokratik ishora (1/3):\n\n${res.reply}`);
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Ishora olishda xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      break;
    }

    case '/github': {
      const username = args || process.env.GITHUB_USERNAME || 'anvarjon022';
      try {
        const summary = await fetchGithubPortfolioSummary(username);
        const topRepos = summary.repos
          .slice(0, 5)
          .map((r) => `- ${r.name} (${r.language || 'n/a'})`)
          .join('\n');
        await sendTelegramMessage(
          chatId,
          [
            `GitHub (read-only): ${summary.profile.login}`,
            `Ommaviy repozitoriylar: ${summary.profile.publicRepos}`,
            `Oxirgi harakatlar: ${summary.events.length} ta`,
            topRepos ? `\nSo'nggi repozitoriylar:\n${topRepos}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        );
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `GitHub ma'lumotlarini olishda xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      break;
    }

    case '/lesson':
    case '/task':
    case '/submit':
    case '/test':
    case '/exam':
    case '/mentor':
    case '/ideas':
    case '/jobs':
    case '/progress':
    case '/focus':
    case '/motivation':
    case '/strict':
    case '/pause':
    case '/resume':
    case '/settings': {
      const promptMap: Record<string, string> = {
        '/lesson': args || 'Bugungi C#/.NET darsini qisqa nazariya, PHP/Laravel solishtirmasi va 1 ta natija taxmini savoli bilan tushuntiring.',
        '/task': args || 'C# boshlang\'ich darajasi uchun 1 ta aniq amaliy topshiriq bering (PHP/Laravel tajribamga moslab).',
        '/submit': args ? `Topshiriq yechimini qabul qilib baholang:\n${args}` : 'Topshiriq yechimini shu xabardan keyin kod yoki .cs fayl ko\'rinishida yuboring.',
        '/test': args || 'C# asoslari bo\'yicha 3 ta qisqa bilim tekshiruv savolini bering (javobini hali aytmang).',
        '/exam': args || '21 kunlik dastur bo\'yicha mini-imtihon boshlang: 3 ta nazariy va 1 ta kod tahlili savoli.',
        '/mentor': args || 'Men bilan C# va .NET backend yo\'nalishida keyingi qadamimni muhokama qilaylik.',
        '/ideas': args || 'Bugungi darajam va networking/Linux tajribamga mos 1 ta kichik amaliy C#/.NET loyiha g\'oyasini bering.',
        '/jobs': args || 'Junior .NET / C# backend lavozimiga tayyorgarlik ko\'rish uchun Toshkent va remote bozorida eng muhim 5 ta texnik talabni sanang.',
        '/progress': 'Veb boshqaruv panelidan real Firestore progress statistikasini ko\'rishingiz mumkin. Hozir menga haftalik o\'sishni o\'lchash uchun 3 ta asosiy mezonni eslating.',
        '/focus': args || '45 daqiqalik chuqur fokus sessiyasi uchun aniq C# amaliy reja tuzib bering.',
        '/motivation': 'Soxta shiorlarsiz, amaliy va haqiqiy progressga tayangan qisqa ruhlantiruvchi xabar bering.',
        '/strict': 'Qat\'iy intizom rejimini yoqish/o\'chirish veb paneldagi Settings bo\'limidan boshqariladi. Kechikkan topshiriqlarni qanday tiklash tartibini eslating.',
        '/pause': 'Bildirishnomalarni to\'xtatish uchun veb paneldagi Settings > Pause bo\'limidan foydalaning. Hozir tanaffus paytida bilimlarni yo\'qotmaslik uchun 1 ta maslahat bering.',
        '/resume': 'O\'qishni qayta boshlash uchun 20 daqiqalik yengil kirish mashqini taklif qiling.',
        '/settings': 'Shaxsiy sozlamalar (vaqt zonasi Asia/Tashkent, tinch soatlar, strict mode, til) veb boshqaruv panelida saqlanadi.',
      };

      try {
        const res = await runOrchestratedAgents({
          message: promptMap[cmd],
          channel: 'telegram',
          language: 'uz',
        });
        await sendTelegramMessage(chatId, res.reply);
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Xatolik: ${redactSecrets(err instanceof Error ? err.message : String(err))}`,
        );
      }
      break;
    }

    default:
      await sendTelegramMessage(
        chatId,
        `Noma'lum buyruq: ${cmd}. Mavjud buyruqlarni ko'rish uchun /help yuboring.`,
      );
  }
}
