import CryptoJS from 'crypto-js';

const STORAGE_KEY = "gemini_api_key";
// Use a per-session encryption key stored in sessionStorage
const getEncryptionKey = () => {
  let key = sessionStorage.getItem('_ek');
  if (!key) {
    key = CryptoJS.lib.WordArray.random(256/8).toString();
    sessionStorage.setItem('_ek', key);
  }
  return key;
};

export function getApiKey() {
  try {
    const encrypted = localStorage.getItem(STORAGE_KEY);
    if (!encrypted) return null;
    const decrypted = CryptoJS.AES.decrypt(encrypted, getEncryptionKey());
    return decrypted.toString(CryptoJS.enc.Utf8);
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