import { deleteApp, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_CONFIG_META = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  authConsoleUrl: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`,
} as const;

/**
 * Provisions a real Firebase Auth email/password account using an isolated
 * ephemeral secondary Firebase App with in-memory persistence so the currently
 * signed-in administrator session is never interrupted or replaced.
 */
export async function createMemberAuthAccount(params: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ uid: string; email: string; displayName: string }> {
  const cleanName = params.fullName.trim().slice(0, 120);
  const cleanEmail = params.email.trim().toLowerCase();
  const ephemeralName = `eagle-member-provision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const secondaryApp = initializeApp(firebaseConfig, ephemeralName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    await setPersistence(secondaryAuth, inMemoryPersistence);
    const credential = await createUserWithEmailAndPassword(
      secondaryAuth,
      cleanEmail,
      params.password,
    );
    if (cleanName) {
      await updateProfile(credential.user, { displayName: cleanName });
    }
    const uid = credential.user.uid;
    await signOut(secondaryAuth);
    return {
      uid,
      email: credential.user.email ?? cleanEmail,
      displayName: cleanName,
    };
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testFirestoreConnection();
