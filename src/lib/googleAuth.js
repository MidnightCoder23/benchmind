// src/lib/googleAuth.js

/**
 * Google OAuth utility module using Google Identity Services (GIS)
 * Assumes GIS library is loaded via script tag (gsi/client)
 */

// Internal variables
let tokenClient = null;          // Holds the Google TokenClient instance
let clientId = null;             // Store the client ID from environment
let isInitialized = false;       // Flag to ensure init is called before sign in

/**
 * Initializes the Google OAuth client.
 * Must be called before signInWithGoogle.
 * Configures the TokenClient with the required scopes.
 */
export function initGoogleAuth() {
    // Check if GIS script is loaded
    if (typeof google === 'undefined' || typeof google.accounts === 'undefined' || typeof google.accounts.oauth2 === 'undefined') {
        console.error('Google Identity Services library not loaded. Make sure to add the script tag.');
        return false;
    }

    clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
        console.error('VITE_GOOGLE_CLIENT_ID is not defined in environment variables.');
        return false;
    }

    const scopes = [
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/documents',
        'https://www.googleapis.com/auth/userinfo.email'   // Added 'email' scope
    ].join(' ');

    try {
        tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: scopes,
            callback: (tokenResponse) => {
                // The callback is called when the token request completes.
                // For signInWithGoogle we handle it via a promise, so we don't need logic here.
                // However the library requires a callback. We'll store the token only when triggered by signIn.
                // In signInWithGoogle we overwrite the callback to resolve a promise.
                // So we keep a placeholder or allow dynamic assignment.
            },
            error_callback: (error) => {
                console.error('Google TokenClient error:', error);
            }
        });
        isInitialized = true;
        return true;
    } catch (error) {
        console.error('Failed to initialize TokenClient:', error);
        return false;
    }
}

/**
 * Triggers the OAuth popup and returns an access token.
 * @returns {Promise<string>} - Resolves with the access token or rejects with error.
 */
export function signInWithGoogle() {
    if (!isInitialized || !tokenClient) {
        return Promise.reject(new Error('Google Auth not initialized. Call initGoogleAuth() first.'));
    }

    return new Promise((resolve, reject) => {
        // Override the callback for this specific request
        // We temporarily replace the tokenClient's callback to capture the token
        const originalCallback = tokenClient.callback;
        tokenClient.callback = (tokenResponse) => {
            // Restore original callback
            tokenClient.callback = originalCallback;

            if (tokenResponse.error) {
                reject(new Error(tokenResponse.error));
                return;
            }

            const accessToken = tokenResponse.access_token;
            if (accessToken) {
                setGoogleToken(accessToken);
                resolve(accessToken);
            } else {
                reject(new Error('No access token received'));
            }
        };

        // Re-set error callback if needed
        const originalErrorCallback = tokenClient.error_callback;
        tokenClient.error_callback = (error) => {
            tokenClient.error_callback = originalErrorCallback;
            reject(new Error(error.type || error.message));
        };

        // Request the access token (opens popup)
        tokenClient.requestAccessToken();
    });
}

/**
 * Revokes the current access token and clears local storage.
 * @returns {Promise<void>} - Resolves when revoke is complete (or fails silently).
 */
export function signOutGoogle() {
    const token = getGoogleToken();
    if (!token) {
        return Promise.resolve();
    }

    // Revoke token using Google's revocation endpoint
    return fetch(`https://oauth2.googleapis.com/revoke?token=${token}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        }
    })
        .then(() => {
            // Clear from local storage regardless of revoke success
            localStorage.removeItem('google_access_token');
        })
        .catch((error) => {
            console.error('Error revoking token:', error);
            // Still clear local token
            localStorage.removeItem('google_access_token');
        });
}

/**
 * Returns the current stored access token from localStorage.
 * @returns {string|null}
 */
export function getGoogleToken() {
    return localStorage.getItem('google_access_token');
}

/**
 * Saves the access token to localStorage.
 * @param {string} token
 */
export function setGoogleToken(token) {
    if (token && typeof token === 'string') {
        localStorage.setItem('google_access_token', token);
    } else {
        console.warn('Invalid token provided to setGoogleToken');
    }
}

/**
 * Fetches the user's email address using the provided access token.
 * @param {string} accessToken - The OAuth2 access token.
 * @returns {Promise<string|null>} - Resolves with the email string, or null on failure.
 */
export async function fetchGoogleUserEmail(accessToken) {
    try {
        const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });

        if (!response.ok) {
            return null;
        }

        const data = await response.json();
        return data.email || null;
    } catch {
        return null;
    }
}