import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
    apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
    authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
    storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.REACT_APP_FIREBASE_APP_ID,
    measurementId: process.env.REACT_APP_MEASUREMENT_ID
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// Suppress known Firestore errors from ad blockers
const originalError = console.error;
console.error = (...args) => {
    const msg = args[0]?.toString() || '';
    if (msg.includes('ERR_BLOCKED_BY_CLIENT') || 
        (msg.includes('Firestore') && msg.includes('Listen'))) {
        // Silently ignore ad blocker errors
        return;
    }
    originalError.apply(console, args);
};

export { auth, db, googleProvider };
