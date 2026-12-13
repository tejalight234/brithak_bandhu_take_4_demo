import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import bundledFirebaseConfig from '../../firebase-applet-config.json';
import { resolveClientFirebaseConfig } from './firebaseConfig';

const resolved = resolveClientFirebaseConfig(import.meta.env, bundledFirebaseConfig);

if (resolved.missingVars.length > 0) {
  console.warn(
    `[Bhritak Bandhu] Missing Firebase web configuration variables: ${resolved.missingVars.join(', ')}`,
  );
}

export const activeFirebaseProjectId = resolved.config.projectId;
export const activeFirestoreDatabaseId = resolved.firestoreDatabaseId;
export const firebaseConfigSource = resolved.source;

const app = initializeApp(resolved.config);
export const db =
  resolved.firestoreDatabaseId && resolved.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, resolved.firestoreDatabaseId)
    : getFirestore(app);
export const auth = getAuth(app);

// Explicitly persist Firebase Authentication sessions across page refreshes
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Gracefully fall back to Firebase's default persistence if storage is restricted
});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
