import React, { createContext, useContext, useEffect, useState } from 'react';
import {
    onAuthStateChanged,
    signOut,
    setPersistence,
    browserLocalPersistence,
    browserSessionPersistence
} from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { updateUserContext, clearUserContext } from '../utils/apiKeyStore';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [notification, setNotification] = useState(null); // { message, type: 'success' | 'error', isLightOnly: boolean }

    const showNotification = React.useCallback((message, type = 'success', isLightOnly = false) => {
        setNotification({ message, type, isLightOnly });
        setTimeout(() => setNotification(null), 3000);
    }, []);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            if (firebaseUser) {
                if (firebaseUser.email && !firebaseUser.email.endsWith('@somaiya.edu')) {
                    setUser(null);
                    setLoading(false);
                    return;
                }

                // Update API key encryption context for this user
                updateUserContext(firebaseUser.uid);

                // Set basic info immediately so UI updates instantly
                setUser({
                    uid: firebaseUser.uid,
                    email: firebaseUser.email,
                    displayName: firebaseUser.displayName,
                    photoURL: firebaseUser.photoURL,
                });

                // Fetch extra details in background - silently fail if blocked by ad blocker
                try {
                    getDoc(doc(db, 'users', firebaseUser.uid))
                        .then(userDoc => {
                            if (userDoc.exists()) {
                                setUser(prev => ({ ...prev, ...userDoc.data() }));
                            }
                        })
                        .catch(err => {
                            // Silently handle Firestore errors (ad blockers, network issues)
                            if (err.code !== 'unavailable') {
                                console.warn("Firestore fetch skipped:", err.message);
                            }
                        })
                        .finally(() => setLoading(false));
                } catch (err) {
                    console.warn("Firestore not accessible:", err.message);
                    setLoading(false);
                }
            } else {
                setUser(null);
                setLoading(false);
            }
        });

        return unsubscribe;
    }, []);

    const signup = async (email, password, name) => {
        const { createUserWithEmailAndPassword, updateProfile } = await import('firebase/auth');
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // Update profile in Firebase Auth
        await updateProfile(user, { displayName: name });

        // Create user profile in Firestore - fail silently if blocked
        try {
            await setDoc(doc(db, 'users', user.uid), {
                uid: user.uid,
                email,
                name,
                createdAt: new Date().toISOString()
            });
        } catch (err) {
            console.warn('Firestore save skipped:', err.message);
        }

        return user;
    };

    const login = async (email, password, rememberMe) => {
        const { signInWithEmailAndPassword } = await import('firebase/auth');

        // Set persistence based on "Remember me"
        await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);

        // Check if user exists in our Firestore users collection
        return await signInWithEmailAndPassword(auth, email, password);
    };

    const logout = async () => {
        clearUserContext(); // Clear API key encryption context
        await signOut(auth);
        setUser(null); // Clear guest/mock state

        // Reset theme to light mode on logout
        document.documentElement.setAttribute('data-theme', 'light');
        localStorage.setItem('theme', 'light');

        showNotification('Logged Out Successfully', 'success', true);
    };

    const loginWithGoogle = async () => {
        const { signInWithPopup, GoogleAuthProvider: LocalGoogleAuthProvider } = await import('firebase/auth');
        const { googleProvider } = await import('../firebase');

        // This makes sure we are using the provider correctly
        const provider = googleProvider || new LocalGoogleAuthProvider();

        const result = await signInWithPopup(auth, provider);
        const user = result.user;

        // Restriction: @somaiya.edu only
        if (!user.email.endsWith('@somaiya.edu')) {
            await signOut(auth);
            throw new Error('Only @somaiya.edu emails are allowed');
        }

        // Check Firestore for existing user - fail gracefully if unavailable
        try {
            const userDocRef = doc(db, 'users', user.uid);
            const userDoc = await getDoc(userDocRef);

            if (!userDoc.exists()) {
                // Create account automatically for valid domain users
                await setDoc(userDocRef, {
                    uid: user.uid,
                    email: user.email,
                    name: user.displayName,
                    createdAt: new Date().toISOString()
                });

                // Update local state immediately
                setUser(prev => ({
                    ...prev,
                    name: user.displayName
                }));
            }
        } catch (error) {
            // If Firestore is not enabled or blocked, log warning but allow auth to proceed
            console.warn('Google Auth error:', error.message);
        }

        return user;
    };

    const resetPassword = async (email) => {
        const { sendPasswordResetEmail } = await import('firebase/auth');
        return await sendPasswordResetEmail(auth, email);
    };

    const loginAsGuest = async () => {
        // Mock a guest user to bypass Firebase Anonymous Auth if not enabled
        const guestUser = {
            uid: 'guest-' + Math.random().toString(36).substr(2, 9),
            email: null,
            name: 'Guest User',
            displayName: 'Guest User',
            isGuest: true
        };
        
        // Update local state immediately with the guest profile
        setUser(guestUser);

        return guestUser;
    };

    const value = React.useMemo(() => ({
        user,
        signup,
        login,
        logout,
        loginWithGoogle,
        loginAsGuest,
        resetPassword,
        loading,
        notification,
        showNotification
    }), [user, loading, notification, showNotification]);

    return (
        <AuthContext.Provider value={value}>
            {children}
            {notification && (
                <div className={`global-notification ${notification.type} ${notification.isLightOnly ? 'always-light' : ''}`}>
                    {notification.message}
                </div>
            )}
        </AuthContext.Provider>
    );
};

export default AuthProvider;
