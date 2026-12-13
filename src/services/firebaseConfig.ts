export interface ClientFirebaseEnvInput {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
}

export interface BundledClientFirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  firestoreDatabaseId?: string;
}

export interface ResolvedClientFirebaseConfig {
  source: 'env' | 'firebase-applet-config.json' | 'missing';
  config: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId: string;
    storageBucket: string;
    messagingSenderId: string;
  };
  firestoreDatabaseId: string;
  missingVars: string[];
}

export function cleanClientFirebaseEnv(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (!trimmed || /^(MY_|YOUR_|REPLACE_|<.+>|remixed-project-id)/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

/**
 * Resolves the active browser Firebase configuration.
 *
 * Explicit VITE_FIREBASE_* environment variables (Google AI Studio Secrets, Vercel, or .env)
 * ALWAYS take precedence over the bundled firebase-applet-config.json fallback so user-configured
 * Firebase projects (e.g. `brithakbandhu` using the `(default)` Firestore database) are never
 * silently overridden or mixed with another project's credentials/database ID.
 */
export function resolveClientFirebaseConfig(
  env: ClientFirebaseEnvInput,
  bundled: BundledClientFirebaseConfig = {},
): ResolvedClientFirebaseConfig {
  const envApiKey = cleanClientFirebaseEnv(env.VITE_FIREBASE_API_KEY);
  const envAuthDomain = cleanClientFirebaseEnv(env.VITE_FIREBASE_AUTH_DOMAIN);
  const envProjectId = cleanClientFirebaseEnv(env.VITE_FIREBASE_PROJECT_ID);
  const envStorageBucket = cleanClientFirebaseEnv(env.VITE_FIREBASE_STORAGE_BUCKET);
  const envAppId = cleanClientFirebaseEnv(env.VITE_FIREBASE_APP_ID);
  const envMessagingSenderId = cleanClientFirebaseEnv(env.VITE_FIREBASE_MESSAGING_SENDER_ID);
  const envDatabaseId = cleanClientFirebaseEnv(env.VITE_FIREBASE_DATABASE_ID);

  const hasExplicitEnvConfig = Boolean(envProjectId && envApiKey && envAppId);

  const bundledProjectId = cleanClientFirebaseEnv(bundled.projectId);
  const bundledApiKey = cleanClientFirebaseEnv(bundled.apiKey);
  const bundledAppId = cleanClientFirebaseEnv(bundled.appId);
  const hasProvisionedBundledConfig = Boolean(bundledProjectId && bundledApiKey && bundledAppId);

  let source: ResolvedClientFirebaseConfig['source'];
  let config: ResolvedClientFirebaseConfig['config'];
  let firestoreDatabaseId: string;

  if (hasExplicitEnvConfig) {
    source = 'env';
    config = {
      apiKey: envApiKey,
      authDomain: envAuthDomain || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId,
      appId: envAppId,
      storageBucket: envStorageBucket || `${envProjectId}.firebasestorage.app`,
      messagingSenderId: envMessagingSenderId,
    };
    firestoreDatabaseId = envDatabaseId || '(default)';
  } else if (hasProvisionedBundledConfig) {
    source = 'firebase-applet-config.json';
    config = {
      apiKey: bundledApiKey,
      authDomain: cleanClientFirebaseEnv(bundled.authDomain) || `${bundledProjectId}.firebaseapp.com`,
      projectId: bundledProjectId,
      appId: bundledAppId,
      storageBucket:
        cleanClientFirebaseEnv(bundled.storageBucket) || `${bundledProjectId}.firebasestorage.app`,
      messagingSenderId: cleanClientFirebaseEnv(bundled.messagingSenderId),
    };
    firestoreDatabaseId = cleanClientFirebaseEnv(bundled.firestoreDatabaseId) || '(default)';
  } else {
    source = 'missing';
    config = {
      apiKey: envApiKey,
      authDomain: envAuthDomain || (envProjectId ? `${envProjectId}.firebaseapp.com` : ''),
      projectId: envProjectId,
      appId: envAppId,
      storageBucket:
        envStorageBucket || (envProjectId ? `${envProjectId}.firebasestorage.app` : ''),
      messagingSenderId: envMessagingSenderId,
    };
    firestoreDatabaseId = envDatabaseId || '(default)';
  }

  const missingVars: string[] = [];
  if (!config.apiKey) missingVars.push('VITE_FIREBASE_API_KEY');
  if (!config.authDomain) missingVars.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!config.projectId) missingVars.push('VITE_FIREBASE_PROJECT_ID');
  if (!config.appId) missingVars.push('VITE_FIREBASE_APP_ID');
  if (!config.messagingSenderId) missingVars.push('VITE_FIREBASE_MESSAGING_SENDER_ID');

  return {
    source,
    config,
    firestoreDatabaseId,
    missingVars,
  };
}
