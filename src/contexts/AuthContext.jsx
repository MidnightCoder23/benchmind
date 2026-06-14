// src/contexts/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
    initGoogleAuth,
    signInWithGoogle,
    signOutGoogle,
    getGoogleToken,
    setGoogleToken,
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

    const signOut = async () => {
        await supabase.auth.signOut();
        setUser(null);
        setSession(null);
    };

    const connectGoogle = async () => {
        try {
            const token = await signInWithGoogle();
            if (token) {
                setGoogleToken(token);
                setGoogleTokenState(token);
            }
        } catch (error) {
            console.error('Error connecting Google account:', error);
        }
    };

    const disconnectGoogle = async () => {
        try {
            await signOutGoogle();
            // Clear localStorage key as specified
            localStorage.removeItem('google_access_token');
            setGoogleTokenState(null);
        } catch (error) {
            console.error('Error disconnecting Google account:', error);
        }
    };

    const value = {
        user,
        session,
        loading,
        signOut,
        googleToken,
        connectGoogle,
        disconnectGoogle,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};