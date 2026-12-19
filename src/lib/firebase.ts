import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const firebaseProjectId = firebaseConfig.projectId;
export const firestoreDatabaseId = firebaseConfig.firestoreDatabaseId;

export interface FormattedAuthError {
  code: string;
  message: string;
  hint: string;
  showHostname?: boolean;
  suggestNewTab?: boolean;
}

export function formatAuthError(error: unknown, lang: 'en' | 'uz'): FormattedAuthError {
  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const code = rawCode || 'auth/unknown';
  const rawMessage = error instanceof Error ? error.message : String(error);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Brauzer Google kirish oynasini (popup) blokladi.'
            : 'The browser blocked the Google sign-in popup.',
        hint:
          lang === 'uz'
            ? 'Brauzer sozlamalarida popup oynalarga ruxsat bering yoki ilovani yangi tabda ochib qayta urinib ko\'ring.'
            : 'Allow popups in your browser settings or open the app in a new tab and try again.',
        suggestNewTab: true,
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Google kirish oynasi tugallanmasdan yopildi.'
            : 'The Google sign-in popup was closed before completing.',
        hint:
          lang === 'uz'
            ? 'Qayta urinib ko\'ring. Agar oyna o\'z-o\'zidan yopilayotgan bo\'lsa, ilovani yangi tabda oching.'
            : 'Please try again. If the popup closes automatically inside the preview, open the app in a new tab.',
        suggestNewTab: true,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Bir nechta kirish oynasi ochilgani sababli avvalgisi bekor qilindi.'
            : 'A previous sign-in popup was cancelled because another request started.',
        hint:
          lang === 'uz'
            ? 'Tugmani faqat bir marta bosing va ochilgan Google oynasini kuting.'
            : 'Click the sign-in button once and wait for the Google window to finish loading.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Bu domen Firebase Auth ruxsat etilgan domenlar ro\'yxatida yo\'q.'
            : 'This domain is not listed in Firebase Auth Authorized Domains.',
        hint:
          lang === 'uz'
            ? `Firebase Console → Authentication → Settings → Authorized domains bo'limiga "${host}" domenini qo'shing.`
            : `Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`,
        showHostname: true,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Firebase loyihada Google orqali kirish (Sign-in provider) yoqilmagan.'
            : 'Google Sign-In is not enabled in this Firebase project.',
        hint:
          lang === 'uz'
            ? 'Firebase Console → Authentication → Sign-in method bo\'limida Google providerni yoqing.'
            : 'Enable the Google provider in Firebase Console → Authentication → Sign-in method.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Tarmoq ulanishida xatolik yuz berdi.'
            : 'A network error occurred while contacting Google Sign-In.',
        hint:
          lang === 'uz'
            ? 'Internet aloqasini, VPN/reklama bloklovchini tekshiring yoki ilovani yangi tabda oching.'
            : 'Check your connection, disable aggressive blockers/VPN temporarily, or try in a new tab.',
        suggestNewTab: true,
      };
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Joriy brauzer muhiti (yoki iframe) Google kirishni qo\'llab-quvvatlamaydi.'
            : 'This browser or embedded iframe environment restricts Google Sign-In storage.',
        hint:
          lang === 'uz'
            ? 'Ilovani yangi brauzer tabida oching va cookie/localStorage ruxsat etilganiga ishonch hosil qiling.'
            : 'Open the app in a standalone browser tab with cookies and storage enabled.',
        suggestNewTab: true,
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          lang === 'uz'
            ? 'Google kirishda ichki xatolik yuz berdi.'
            : 'Firebase returned an internal error during Google Sign-In.',
        hint:
          lang === 'uz'
            ? 'Ilovani yangi tabda ochib qayta urinib ko\'ring yoki sahifani yangilang.'
            : 'Try opening the app in a new tab or refreshing the page, then sign in again.',
        suggestNewTab: true,
      };
    default:
      return {
        code,
        message:
          lang === 'uz'
            ? `Google orqali kirib bo'lmadi: ${rawMessage}`
            : `Google Sign-In failed: ${rawMessage}`,
        hint:
          lang === 'uz'
            ? 'Ilovani yangi tabda ochib qayta urinib ko\'ring. Muammo davom etsa, quyidagi xato kodini yuboring.'
            : 'Try opening the app in a new tab. If the issue persists, share the error code below.',
        suggestNewTab: true,
      };
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      return { ok: false, error: 'Firestore client is offline. Check Firebase configuration.' };
    }
    // A permission-denied on the probe doc still confirms live network connectivity to Firestore
    if (message.toLowerCase().includes('permission') || message.toLowerCase().includes('insufficient')) {
      return { ok: true };
    }
    return { ok: false, error: message };
  }
}
