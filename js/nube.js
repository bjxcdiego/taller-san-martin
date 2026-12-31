/**
 * Taller San Martín · Conexión a Firebase (Auth + Cloud Firestore)
 * Usa ES Modules desde el CDN oficial de Firebase (sin Node.js ni compilación).
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  getDocs, getDocsFromServer,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy, startAfter,
  limit,
  onSnapshot,
  runTransaction,
  writeBatch,
  serverTimestamp,
  increment
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// =========================================================================
// PEGA AQUÍ LOS 6 VALORES DE TU firebaseConfig (de tu bloc de notas)
// =========================================================================
const firebaseConfig = {
  apiKey: "AIzaSyC8OLKzYlAhNzwUsLV0FxPfCJ4rV3FFw6M",
  authDomain: "taller-san-martin.firebaseapp.com",
  projectId: "taller-san-martin",
  storageBucket: "taller-san-martin.firebasestorage.app",
  messagingSenderId: "869291152689",
  appId: "1:869291152689:web:1e5b0a39fe440517a94c10"
};
// =========================================================================

export const configIncompleta = Object.values(firebaseConfig).some(
  (v) => !v || String(v).startsWith('PEGA_AQUI_')
);

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Caché local persistente para respuesta instantánea en celular y soporte multi-pestaña
let dbInstance;
try {
  dbInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  });
} catch (err) {
  // Respaldo si el navegador bloquea IndexedDB (ej. modo incógnito estricto)
  dbInstance = getFirestore(app);
}
export const db = dbInstance;

// Sesión persistente en el dispositivo (solo se inicia sesión una vez)
export async function login(email, password) {
  await setPersistence(auth, browserLocalPersistence);
  return signInWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
}

export function logout() {
  return signOut(auth);
}

export function onAuthChange(callback) {
  return onAuthStateChanged(auth, callback);
}

// Re-exportación limpia de utilidades de Firestore para los demás módulos
export {
  doc,
  getDoc,
  getDocs, getDocsFromServer,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy, startAfter,
  limit,
  onSnapshot,
  runTransaction,
  writeBatch,
  serverTimestamp,
  increment
};
