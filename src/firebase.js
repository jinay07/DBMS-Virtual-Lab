import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";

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

// Initialize Firebase App Check for CSRF protection
// Note: You need to register your site with reCAPTCHA v3 and add the site key to .env
if (process.env.REACT_APP_RECAPTCHA_SITE_KEY && typeof window !== 'undefined') {
    try {
        initializeAppCheck(app, {
            provider: new ReCaptchaV3Provider(process.env.REACT_APP_RECAPTCHA_SITE_KEY),
            isTokenAutoRefreshEnabled: true
        });
    } catch (error) {
        // Silently handle App Check initialization errors (e.g., in development)
        if (process.env.NODE_ENV === 'development') {
            console.warn('Firebase App Check not initialized:', error.message);
        }
    }
}

// Only suppress specific errors in production
if (process.env.NODE_ENV === 'production') {
    const originalError = console.error;
    console.error = (...args) => {
        const msg = args[0]?.toString() || '';
        // Only suppress known non-critical errors
        if (msg.includes('ERR_BLOCKED_BY_CLIENT') || 
            (msg.includes('Firestore') && msg.includes('Listen'))) {
            return; // Silently ignore ad blocker errors in production
        }
        originalError.apply(console, args);
    };
}

export { auth, db, googleProvider };
