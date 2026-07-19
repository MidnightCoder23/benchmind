// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
    initGoogleAuth,
    signInWithGoogle,
    signOutGoogle,
    getGoogleToken,
    setGoogleToken,
    fetchGoogleUserEmail, // new import
} from '../lib/googleAuth';

const AuthContext = createContext({});

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(true);
    const [googleToken, setGoogleTokenState] = useState(getGoogleToken());
    // New state for Google email
    const [googleEmail, setGoogleEmail] = useState(localStorage.getItem('google_email'));

    useEffect(() => {
        // Check for existing session on mount
        const getInitialSession = async () => {
            const { data: { session: initialSession } } = await supabase.auth.getSession();
            setSession(initialSession);
            setUser(initialSession?.user ?? null);
            setLoading(false);

            // Initialize Google auth after session is loaded
            await initGoogleAuth();
        };

        getInitialSession();

        // Listen for auth state changes
        const { data: authListener } = supabase.auth.onAuthStateChange(
            (_event, newSession) => {
                setSession(newSession);
                setUser(newSession?.user ?? null);
                setLoading(false);
            }
        );

        // Cleanup subscription on unmount
        return () => {
            authListener?.subscription?.unsubscribe();
        };
    }, []);

    const connectGoogle = async () => {
        try {
            const token = await signInWithGoogle();
            if (token) {
                setGoogleToken(token);
                setGoogleTokenState(token);
                // Fetch and store Google email
                try {
                    const email = await fetchGoogleUserEmail(token);
                    if (email) {
                        setGoogleEmail(email);
                        localStorage.setItem('google_email', email);
                    }
                } catch (emailError) {
                    console.error('Error fetching Google email:', emailError);
                }
            }
        } catch (error) {
            console.error('Error connecting Google account:', error);
        }
    };

    const disconnectGoogle = async () => {
        try {
            await signOutGoogle();
            // Clear existing token-storage keys
            localStorage.removeItem('google_access_token');
            setGoogleTokenState(null);
            // Clear Google email
            setGoogleEmail(null);
            localStorage.removeItem('google_email');
        } catch (error) {
            console.error('Error disconnecting Google account:', error);
        }
    };

    // signOut now calls disconnectGoogle before signing out of Supabase
    const signOut = async () => {
        await disconnectGoogle(); // clear Google Drive connection first
        await supabase.auth.signOut();
        setUser(null);
        setSession(null);
    };

    const value = {
        user,
        session,
        loading,
        signOut,
        googleToken,
        connectGoogle,
        disconnectGoogle,
        googleEmail, // new context value
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};