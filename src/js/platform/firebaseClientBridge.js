// Runtime Firebase Spark Web Client Bridge (Zero hardcoded credentials, Zero npm bundle bloat)
// Loads official Firebase JS Modular ESM from gstatic ONLY when user supplies their public Spark web config.

const FIREBASE_CDN_VERSION = '10.14.1';
const CURSOR_FIREBASE_CONFIG = 'firebase_public_web_config';

export function validatePublicFirebaseConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return null;
  const projectId = String(cfg.projectId || '').trim();
  const apiKey = String(cfg.apiKey || '').trim();
  const authDomain = String(cfg.authDomain || '').trim();
  const appId = String(cfg.appId || '').trim();
  if (!projectId || !apiKey || !authDomain || !appId) return null;
  if (projectId.includes('YOUR_') || apiKey.includes('YOUR_')) return null;
  // Never accept service-account private keys in frontend config
  if ('private_key' in cfg || 'client_email' in cfg || 'serviceAccount' in cfg) {
    throw new Error('SECURITY_BLOCK: Service account credentials are forbidden in frontend config');
  }
  return { projectId, apiKey, authDomain, appId };
}

export async function loadSavedFirebaseConfig(storage) {
  if (!storage || typeof storage.getSyncCursor !== 'function') return null;
  const raw = await storage.getSyncCursor(CURSOR_FIREBASE_CONFIG);
  if (!raw) return null;
  try {
    return validatePublicFirebaseConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function savePublicFirebaseConfig(storage, cfg) {
  if (!storage || typeof storage.setSyncCursor !== 'function') return null;
  if (!cfg) {
    await storage.setSyncCursor(CURSOR_FIREBASE_CONFIG, '');
    return null;
  }
  const clean = validatePublicFirebaseConfig(cfg);
  if (!clean) {
    throw new Error('VALIDATION: Konfigurasi Firebase Spark (projectId, apiKey, authDomain, appId) tidak lengkap');
  }
  await storage.setSyncCursor(CURSOR_FIREBASE_CONFIG, JSON.stringify(clean));
  return clean;
}

export async function createLiveFirestoreClientAdapter(publicConfig) {
  const clean = validatePublicFirebaseConfig(publicConfig);
  if (!clean) {
    throw new Error('FIREBASE_CONFIG_MISSING: Konfigurasi Firebase Spark publik belum tersedia');
  }
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_CDN_VERSION}`;
  const [appMod, fsMod] = await Promise.all([
    import(/* @vite-ignore */ `${base}/firebase-app.js`),
    import(/* @vite-ignore */ `${base}/firebase-firestore.js`)
  ]);
  const existing = appMod.getApps().find((a) => a.name === 'urp-spark');
  const app = existing || appMod.initializeApp(clean, 'urp-spark');
  const db = fsMod.getFirestore(app);

  return {
    async getDoc(docPath) {
      const snap = await fsMod.getDoc(fsMod.doc(db, docPath));
      return snap.exists() ? snap.data() : null;
    },
    async setDoc(docPath, data, _uid, { merge = false } = {}) {
      await fsMod.setDoc(fsMod.doc(db, docPath), data, { merge });
    },
    async createDocIfAbsent(docPath, data) {
      const ref = fsMod.doc(db, docPath);
      const snap = await fsMod.getDoc(ref);
      if (snap.exists()) return false;
      await fsMod.setDoc(ref, data);
      return true;
    },
    async listCollection(colPath) {
      const snap = await fsMod.getDocs(fsMod.collection(db, colPath));
      return snap.docs.map((d) => d.data());
    },
    subscribeCollection(colPath, _uid, onDoc, onErr) {
      return fsMod.onSnapshot(
        fsMod.collection(db, colPath),
        (snapshot) => {
          for (const change of snapshot.docChanges()) {
            if (change.type === 'added' || change.type === 'modified') {
              onDoc(change.doc.data());
            }
          }
        },
        (err) => {
          if (typeof onErr === 'function') onErr(err);
        }
      );
    }
  };
}
