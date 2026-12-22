import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  applyActionCode,
  browserLocalPersistence,
  browserSessionPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { getSpendySessionToken, type SpendyAuthUser } from './session';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

export function toSpendyAuthUser(fbUser: User): SpendyAuthUser {
  const providerId = fbUser.providerData?.[0]?.providerId;
  return {
    uid: fbUser.uid,
    email: fbUser.email,
    displayName: fbUser.displayName,
    emailVerified: fbUser.emailVerified,
    provider: providerId === 'google.com' ? 'google' : 'password',
  };
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function mapFirebaseAuthError(error: unknown): {
  message: string;
  isProviderDisabled?: boolean;
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return { message: 'Enter a valid email address.' };
    case 'auth/user-disabled':
      return { message: 'This account has been disabled. Contact support for assistance.' };
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return { message: 'Incorrect email or password. Double-check your details and try again.' };
    case 'auth/email-already-in-use':
      return { message: 'An account with this email already exists. Try signing in instead.' };
    case 'auth/weak-password':
      return { message: 'Choose a stronger password (at least 6 characters).' };
    case 'auth/too-many-requests':
      return { message: 'Too many attempts. Wait a moment before trying again.' };
    case 'auth/expired-action-code':
      return { message: 'This verification or reset link has expired. Request a new link.' };
    case 'auth/invalid-action-code':
      return { message: 'This verification or reset link is invalid or was already used.' };
    case 'auth/popup-closed-by-user':
      return { message: 'Google sign-in popup was closed before completing.' };
    case 'auth/popup-blocked':
      return { message: 'Browser blocked the sign-in popup. Allow popups or sign in with email.' };
    case 'auth/network-request-failed':
      return { message: 'Network connection error. Check your internet connection and retry.' };
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return {
        message:
          'Email & password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Enable Email/Password there or sign in with Google.',
        isProviderDisabled: true,
      };
    default:
      return {
        message:
          error instanceof Error && error.message
            ? error.message
            : 'Authentication could not be completed. Please try again.',
      };
  }
}

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function configureSessionPersistence(rememberMe: boolean): Promise<void> {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmail(
  email: string,
  password: string,
  rememberMe = true
): Promise<User> {
  await configureSessionPersistence(rememberMe);
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  await configureSessionPersistence(true);
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = fullName.trim().slice(0, 80);
  if (cleanName) {
    await updateProfile(result.user, { displayName: cleanName }).catch(() => {});
  }
  await sendEmailVerification(result.user).catch(() => {});
  return result.user;
}

export async function sendVerificationEmailToUser(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function refreshSignedInUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  return auth.currentUser;
}

export async function sendSpendyPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function confirmResetCodeAndPassword(
  oobCode: string,
  newPassword: string
): Promise<void> {
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function applyEmailActionCode(oobCode: string): Promise<void> {
  await applyActionCode(auth, oobCode);
}

export async function signOutSpendy(): Promise<void> {
  await signOut(auth);
}

export async function deleteCurrentFirebaseUser(): Promise<void> {
  await auth.authStateReady();
  const current = auth.currentUser;
  if (!current) return;
  await deleteUser(current);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const spendyToken = getSpendySessionToken();
  let token = spendyToken;

  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User must be signed in.');
    }
    token = await user.getIdToken();
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
