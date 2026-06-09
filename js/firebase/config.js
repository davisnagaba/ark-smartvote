import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { getDatabase } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-database.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyA8ZSVZEIA5GVKIvxC5z_PJo1lHqlDd_34',
  authDomain: 'ark-smartvote.firebaseapp.com',
  databaseURL: 'https://ark-smartvote-default-rtdb.firebaseio.com',
  projectId: 'ark-smartvote',
  storageBucket: 'ark-smartvote.firebasestorage.app',
  messagingSenderId: '705490562742',
  appId: '1:705490562742:web:b69f98b5dccd2947678017',
  measurementId: 'G-VT2QVGNE3P'
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL);
}
