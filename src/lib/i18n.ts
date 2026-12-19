export type UILanguage = 'en' | 'uz';

export type PageId =
  | 'overview'
  | 'today'
  | 'roadmap'
  | 'lessons'
  | 'assignments'
  | 'code-review'
  | 'examinations'
  | 'flashcards'
  | 'mock-interview'
  | 'analytics'
  | 'github'
  | 'agents'
  | 'memory'
  | 'focus'
  | 'calendar'
  | 'career'
  | 'ideas'
  | 'notifications'
  | 'integrations'
  | 'usage'
  | 'health'
  | 'audit'
  | 'settings';

export const NAV_GROUPS: Array<{
  labelEn: string;
  labelUz: string;
  items: Array<{ id: PageId; labelEn: string; labelUz: string }>;
}> = [
  {
    labelEn: 'Learning',
    labelUz: 'Ta\'lim',
    items: [
      { id: 'overview', labelEn: 'Overview', labelUz: 'Umumiy ko\'rinish' },
      { id: 'today', labelEn: 'Today\'s Plan', labelUz: 'Bugungi reja' },
      { id: 'roadmap', labelEn: 'Learning Roadmap', labelUz: 'O\'quv yo\'l xaritasi' },
      { id: 'lessons', labelEn: 'Lessons', labelUz: 'Darslar' },
      { id: 'assignments', labelEn: 'Assignments', labelUz: 'Topshiriqlar' },
      { id: 'code-review', labelEn: 'Code Review', labelUz: 'Kod tekshiruvi' },
      { id: 'examinations', labelEn: 'Examinations', labelUz: 'Imtihonlar' },
      { id: 'flashcards', labelEn: 'Flashcards (SM-2)', labelUz: 'Flesh-kartalar (SM-2)' },
      { id: 'mock-interview', labelEn: 'Mock Interview', labelUz: 'Mock Intervyu' },
      { id: 'analytics', labelEn: 'Skill Analytics', labelUz: 'Ko\'nikma tahlili' },
    ],
  },
  {
    labelEn: 'Engineering & Growth',
    labelUz: 'Muhandislik va rivojlanish',
    items: [
      { id: 'github', labelEn: 'GitHub Portfolio', labelUz: 'GitHub portfoliysi' },
      { id: 'agents', labelEn: 'AI Agents', labelUz: 'AI agentlar' },
      { id: 'memory', labelEn: 'AI Memory', labelUz: 'AI xotira' },
      { id: 'focus', labelEn: 'Focus Sessions', labelUz: 'Fokus sessiyalari' },
      { id: 'calendar', labelEn: 'Calendar', labelUz: 'Taqvim' },
      { id: 'career', labelEn: 'Career Center', labelUz: 'Karyera markazi' },
      { id: 'ideas', labelEn: 'Project Ideas', labelUz: 'Loyiha g\'oyalari' },
    ],
  },
  {
    labelEn: 'System',
    labelUz: 'Tizim',
    items: [
      { id: 'notifications', labelEn: 'Notifications', labelUz: 'Bildirishnomalar' },
      { id: 'integrations', labelEn: 'API Integrations', labelUz: 'API integratsiyalar' },
      { id: 'usage', labelEn: 'API Usage', labelUz: 'API sarfi' },
      { id: 'health', labelEn: 'System Health', labelUz: 'Tizim holati' },
      { id: 'audit', labelEn: 'Audit Logs', labelUz: 'Audit jurnali' },
      { id: 'settings', labelEn: 'Settings', labelUz: 'Sozlamalar' },
    ],
  },
];

export const COPY = {
  en: {
    signInTitle: 'AXON Mentor AI',
    signInSubtitle: 'Personal C# and .NET engineering mentorship platform for Anvarjon Olimjonov. Sign in with your owner Google account to access your private workspace.',
    signInButton: 'Sign in with Google',
    signOut: 'Sign out',
    initializeTitle: 'Initialize your workspace',
    initializeDesc: 'Seed the real 21-day intensive C#/.NET curriculum, long-term roadmap, 5 portfolio project plans, 12 AI agent specs, and default Asia/Tashkent daily schedule into Cloud Firestore.',
    initializeButton: 'Initialize Workspace',
    initializing: 'Initializing...',
    dark: 'Dark',
    light: 'Light',
    save: 'Save',
    cancel: 'Cancel',
    refresh: 'Refresh',
    testConnection: 'Test Connection',
    runReview: 'Run Code Review',
    send: 'Send',
    delete: 'Delete',
    add: 'Add',
    noData: 'No recorded data yet.',
    staticAnalysisBanner: 'Static AI Analysis — code is not executed on the main server unless an isolated sandbox runner URL is configured.',
    readOnlyGithub: 'Read-only mode · explicit owner approval required before any write action',
    ownerOnlyNotice: 'Owner-only workspace · Asia/Tashkent timezone',
  },
  uz: {
    signInTitle: 'AXON Mentor AI',
    signInSubtitle: 'Anvarjon Olimjonov uchun shaxsiy C# va .NET muhandislik mentorlik platformasi. Shaxsiy ish maydoniga kirish uchun Google akkauntingiz bilan kiring.',
    signInButton: 'Google orqali kirish',
    signOut: 'Chiqish',
    initializeTitle: 'Ish maydonini boshlash',
    initializeDesc: '21 kunlik intensiv C#/.NET dasturi, uzoq muddatli yo\'l xaritasi, 5 ta portfolio loyiha rejasi, 12 ta AI agent va Asia/Tashkent jadvalini Cloud Firestore bazasiga yuklang.',
    initializeButton: 'Bazani boshlash',
    initializing: 'Yuklanmoqda...',
    dark: 'Tungi',
    light: 'Kunduzgi',
    save: 'Saqlash',
    cancel: 'Bekor qilish',
    refresh: 'Yangilash',
    testConnection: 'Ulanishni tekshirish',
    runReview: 'Kodni tekshirish',
    send: 'Yuborish',
    delete: 'O\'chirish',
    add: 'Qo\'shish',
    noData: 'Hozircha ma\'lumot yozilmagan.',
    staticAnalysisBanner: 'Statik AI tahlili — izolyatsiyalangan sandbox ulanmaganligi sababli kod asosiy serverda bajarilmaydi.',
    readOnlyGithub: 'Faqat o\'qish rejimi · har qanday o\'zgartirishdan oldin egasi tasdig\'i talab qilinadi',
    ownerOnlyNotice: 'Faqat egasi uchun ish maydoni · Asia/Tashkent vaqt zonasi',
  },
};

export function getPageLabel(id: PageId, lang: UILanguage): string {
  for (const g of NAV_GROUPS) {
    const found = g.items.find((i) => i.id === id);
    if (found) return lang === 'uz' ? found.labelUz : found.labelEn;
  }
  return id;
}
