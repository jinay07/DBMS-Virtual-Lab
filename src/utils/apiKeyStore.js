import CryptoJS from 'crypto-js';

const STORAGE_KEY = "gemini_api_key";
const USER_KEY_STORAGE = "gemini_user_context";

// Get or create a deterministic encryption key derived from user context
// This persists across browser sessions for the same user
const getEncryptionKey = () => {
  // Try to get cached user context first
  let userContext = localStorage.getItem(USER_KEY_STORAGE);

  if (!userContext) {
    // Generate a persistent device-specific key
    // This is derived from stable browser characteristics
    const deviceSeed = [
      window.location.origin,
      navigator.userAgent.slice(0, 50),
      window.screen.width,
      window.screen.height,
      new Date().getTimezoneOffset()
    ].join('|');

    // Create a deterministic key from the seed
    userContext = CryptoJS.SHA256(deviceSeed).toString().substring(0, 32);
    localStorage.setItem(USER_KEY_STORAGE, userContext);
  }

  return userContext;
};

// Update encryption key when user logs in (for user-specific encryption)
export function updateUserContext(userId) {
  if (userId) {
    // Derive key from user ID for user-specific encryption
    const userKey = CryptoJS.SHA256(`dbms-lab-${userId}-key`).toString().substring(0, 32);

    // If there's an existing API key, re-encrypt with new user key
    const currentKey = getApiKey();
    localStorage.setItem(USER_KEY_STORAGE, userKey);

    // Re-encrypt with new key if we had an existing key
    if (currentKey) {
      setApiKey(currentKey);
    }
  }
}

// Clear user context on logout
export function clearUserContext() {
  localStorage.removeItem(USER_KEY_STORAGE);
}

export function getApiKey() {
  try {
    const encrypted = localStorage.getItem(STORAGE_KEY);
    if (!encrypted) return null;
    const decrypted = CryptoJS.AES.decrypt(encrypted, getEncryptionKey());
    const result = decrypted.toString(CryptoJS.enc.Utf8);
    // Return null if decryption produced empty string (wrong key)
    return result || null;
  } catch (e) {
    // If decryption fails, clear the corrupted data
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function setApiKey(key) {
  const encrypted = CryptoJS.AES.encrypt(key, getEncryptionKey()).toString();
  localStorage.setItem(STORAGE_KEY, encrypted);
}

export function clearApiKey() {
  localStorage.removeItem(STORAGE_KEY);
}

export function hasApiKey() {
  return !!getApiKey();
}