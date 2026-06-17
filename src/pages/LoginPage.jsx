import { useState } from 'react'
import { supabase } from '../lib/supabase'
import faviconLogo from '../public/favicon.svg'   // changed import
import labBg from '../assets/login-lab-bg.jpg'

export default function LoginPage() {
    const [tab, setTab] = useState('signin')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const handleSubmit = async () => {
        setError(''); setSuccess(''); setLoading(true)
        if (tab === 'signin') {
            const { error } = await supabase.auth.signInWithPassword({ email, password })
            if (error) setError(error.message)
        } else {
            const { error } = await supabase.auth.signUp({ email, password })
            if (error) setError(error.message)
            else setSuccess('Account created! You can now sign in.')
        }
        setLoading(false)
    }

    return (
        <>
            <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Hanken+Grotesk:wght@300;400;500&family=JetBrains+Mono:wght@300;400&display=swap');

        @keyframes brainPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(124,58,237,0.25); }
          50% { box-shadow: 0 0 0 12px rgba(124,58,237,0); }
        }

        * { box-sizing: border-box; margin: 0; padding: 0; }

        .bm-root {
          position: fixed;
          inset: 0;
          overflow: hidden;
          display: flex;
        }

        /* Full bleed background image behind everything */
        .bm-bg {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          background-size: cover;
          background-position: center;
          transform: translateZ(0);
          will-change: transform;
        }

        /* Left panel — liquid glass */
        .bm-panel {
          position: relative;
          z-index: 10;
          width: 22%;
          min-width: 340px;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 48px 36px;
          /* original styles will be overridden by inline style */
        }

        .bm-panel::before {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(
            160deg,
            rgba(255,255,255,0.18) 0%,
            rgba(200,185,255,0.06) 40%,
            rgba(150,210,255,0.04) 70%,
            rgba(255,255,255,0.1) 100%
          );
          pointer-events: none;
        }

        .bm-panel::after {
          content: '';
          position: absolute;
          top: 0; right: 0;
          width: 1px;
          height: 100%;
          background: linear-gradient(
            180deg,
            rgba(255,255,255,0.0) 0%,
            rgba(220,200,255,0.6) 30%,
            rgba(180,230,255,0.5) 55%,
            rgba(220,200,255,0.6) 75%,
            rgba(255,255,255,0.0) 100%
          );
        }

        .field-label {
          font-family: 'JetBrains Mono', monospace;
          font-size: 0.8rem;
          font-weight: 700;
          letter-spacing: 0.15em;
          /* color will be overridden by inline style */
          margin-bottom: 5px;
        }

        .bm-inp {
          width: 100%;
          background: rgba(255, 255, 255, 0.75) !important;
          border: 1px solid rgba(255, 255, 255, 0.45);
          border-radius: 999px;
          padding: 13px 20px;
          font-size: 1rem;
          font-family: 'Hanken Grotesk', sans-serif;
          color: #0f0020 !important;
          font-weight: 600 !important;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          -webkit-text-fill-color: #0f0020 !important;
        }
        .bm-inp:focus {
          border-color: rgba(124, 58, 237, 0.5);
          box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.08);
          background: rgba(255, 255, 255, 0.35) !important;
        }
        .bm-inp::placeholder {
          color: #3b0764 !important;
          -webkit-text-fill-color: #3b0764 !important;
        }

        .bm-btn {
          width: 100%;
          padding: 14px;
          background: rgba(124, 58, 237, 0.8);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(200, 175, 255, 0.4);
          border-radius: 999px;
          color: white;
          font-family: 'Libre Caslon Text', serif;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 4px 20px rgba(124, 58, 237, 0.25), inset 0 1px 0 rgba(255,255,255,0.2);
          transition: opacity 0.2s, transform 0.1s;
        }
        .bm-btn:hover { opacity: 0.91; transform: translateY(-1px); }
        .bm-btn:active { transform: translateY(0); }
        .bm-btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

        .bm-logo-ring {
          animation: brainPulse 8s ease-in-out infinite;
          width: 88px;
          height: 88px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 18px;
          box-shadow: 0 0 32px rgba(160, 140, 255, 0.25);
          /* background, border, backdrop-filter will be overridden by inline style */
        }

        .atm {
          position: absolute;
          font-family: 'JetBrains Mono', monospace;
          font-size: 9px;
          letter-spacing: 0.1em;
          line-height: 1.9;
          pointer-events: none;
          z-index: 5;
        }
      `}</style>

            <div className="bm-root">

                {/* Full bleed background — added filter */}
                <div
                    className="bm-bg"
                    style={{
                        backgroundImage: `url(${labBg})`,
                        filter: 'brightness(0.95) saturate(1.3)'
                    }}
                />

                {/* Atmospheric text — right side only so it doesn't clash with panel */}
                <div className="atm" style={{ top: 18, right: 20, color: 'rgba(80,60,120,0.5)', textAlign: 'right' }}>
                    REF_NUM: 088-241-BM<br />
                    STATUS: ACTIVE_SYNC_v4.0<br />
                    MOLECULAR_SYNC: ONLINE
                </div>
                <div className="atm" style={{ bottom: 18, right: 20, color: 'rgba(80,60,120,0.4)', textAlign: 'right' }}>
                    NEURAL_GRID_v2.4<br />
                    PRECISION RESEARCH OS
                </div>
                <div className="atm" style={{ bottom: 18, left: '42%', color: 'rgba(100,80,200,0.5)', letterSpacing: '0.18em' }}>
                    AUTH_PORTAL_INIT
                </div>

                {/* Left frosted panel — updated inline styles */}
                <div
                    className="bm-panel"
                    style={{
                        background: 'rgba(20, 10, 40, 0.45)',
                        backdropFilter: 'blur(18px)',
                        WebkitBackdropFilter: 'blur(18px)',
                        borderRight: '1px solid rgba(180, 140, 255, 0.25)'
                    }}
                >

                    {/* Logo + title — modified layout: flex column for logo + title, subtitle centered below */}
                    <div style={{ marginBottom: 28, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        {/* This is the flex wrapper around the logo and "BENCHMIND" — now column */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px', justifyContent: 'center' }}>
                            {/* Brain logo circle – changed width/height to 48px */}
                            <div
                                className="bm-logo-ring"
                                style={{
                                    width: '48px',
                                    height: '48px',
                                    background: 'rgba(20, 10, 40, 0.5)',
                                    border: '1px solid rgba(180, 140, 255, 0.3)',
                                    backdropFilter: 'blur(8px)',
                                    WebkitBackdropFilter: 'blur(8px)'
                                }}
                            >
                                <img
                                    src={faviconLogo}
                                    alt="BenchMind"
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'cover',
                                        borderRadius: '50%',
                                        padding: 0
                                    }}
                                />
                            </div>
                            {/* BenchMind title – changed text to BENCHMIND */}
                            <div style={{
                                fontFamily: "'Libre Caslon Text', serif",
                                fontSize: '3rem',
                                fontWeight: 700,
                                color: '#f0eaff',
                                WebkitTextFillColor: '#f0eaff',
                                letterSpacing: '-0.01em',
                                textShadow: '0 2px 12px rgba(255,255,255,0.4)'
                            }}>
                                BENCHMIND
                            </div>
                        </div>
                        {/* LAB OS subtitle – remains centered below the group */}
                        <div style={{
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: 11,
                            fontWeight: '500',
                            letterSpacing: '0.35em',
                            color: '#f0eaff',
                            WebkitTextFillColor: '#f0eaff'
                        }}>
                            LAB OS
                        </div>
                    </div>

                    {/* Tabs – inactive text now white */}
                    <div style={{
                        display: 'flex',
                        background: 'rgba(255,255,255,0.1)',
                        borderRadius: 999,
                        padding: 4,
                        marginBottom: 20,
                        border: '1px solid rgba(255,255,255,0.25)',
                        width: '100%'
                    }}>
                        {['signin', 'signup'].map(t => {
                            const isActive = tab === t;
                            return (
                                <button
                                    key={t}
                                    onClick={() => setTab(t)}
                                    style={{
                                        flex: 1,
                                        padding: '10px 0',
                                        borderRadius: 999,
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontFamily: "'Hanken Grotesk', sans-serif",
                                        fontSize: '1rem',
                                        fontWeight: 700,
                                        background: isActive ? '#7c3aed' : 'transparent',
                                        color: 'white',                // always white
                                        WebkitTextFillColor: 'white', // always white
                                        transition: 'all 0.2s',
                                    }}
                                >
                                    {t === 'signin' ? 'Sign in' : 'Sign up'}
                                </button>
                            );
                        })}
                    </div>

                    {/* Fields – inputs get inline styles to fix autofill blackout */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16, width: '100%' }}>
                        <div>
                            <div className="field-label" style={{ color: '#f0eaff', WebkitTextFillColor: '#f0eaff' }}>EMAIL</div>
                            <input
                                className="bm-inp"
                                style={{
                                    color: '#0f0020',
                                    fontWeight: 600,
                                    WebkitBoxShadow: '0 0 0 1000px rgba(255,255,255,0.75) inset',
                                    WebkitTextFillColor: '#0f0020',
                                    caretColor: '#0f0020'
                                }}
                                type="email"
                                placeholder="your@email.com"
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                            />
                        </div>
                        <div>
                            <div className="field-label" style={{ color: '#f0eaff', WebkitTextFillColor: '#f0eaff' }}>PASSWORD</div>
                            <input
                                className="bm-inp"
                                style={{
                                    color: '#0f0020',
                                    fontWeight: 600,
                                    WebkitBoxShadow: '0 0 0 1000px rgba(255,255,255,0.75) inset',
                                    WebkitTextFillColor: '#0f0020',
                                    caretColor: '#0f0020'
                                }}
                                type="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                            />
                        </div>
                    </div>

                    {/* Remember / Reset – Reset? link now white */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, width: '100%', fontFamily: "'JetBrains Mono', monospace", fontSize: 13 }}>
                        <label style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            color: '#f0eaff',
                            WebkitTextFillColor: '#f0eaff',
                            fontSize: 13,
                            cursor: 'pointer'
                        }}>
                            <input type="checkbox" style={{ accentColor: '#7c3aed' }} /> Remember me
                        </label>
                        <span style={{
                            color: 'white',
                            WebkitTextFillColor: 'white',
                            fontSize: 13,
                            cursor: 'pointer'
                        }}>Reset?</span>
                    </div>

                    {/* Error / success */}
                    {error && (
                        <div style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, padding: '8px 12px', color: '#dc2626', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 12, width: '100%' }}>
                            {error}
                        </div>
                    )}
                    {success && (
                        <div style={{ background: 'rgba(13,148,136,0.08)', border: '1px solid rgba(13,148,136,0.2)', borderRadius: 8, padding: '8px 12px', color: '#0d9488', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 12, width: '100%' }}>
                            {success}
                        </div>
                    )}

                    {/* Submit */}
                    <button className="bm-btn" onClick={handleSubmit} disabled={loading}>
                        {loading ? 'Authenticating...' : tab === 'signin' ? 'Sign in →' : 'Create account →'}
                    </button>

                </div>
                {/* Right side — pure art, nothing rendered here */}
            </div>
        </>
    )
}