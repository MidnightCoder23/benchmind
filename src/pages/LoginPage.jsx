import { useState } from 'react'
import { supabase } from '../lib/supabase'
import brainLogo from '../assets/brain-logo.png'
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

        .bm-root {
          position: fixed;
          inset: 0;
          overflow: hidden;
        }

        .bm-bg {
          position: absolute;
          inset: -2%;
          width: 104%;
          height: 104%;
          background-size: cover;
          background-position: center;
          transform: translateZ(0) scale(1.0);
          will-change: transform;
          image-rendering: -webkit-optimize-contrast;
          filter: none;
        }

        .bm-overlay {
          position: absolute;
          inset: 0;
          background: rgba(220, 215, 255, 0.08);
        }

        .bm-card {
          background: rgba(255, 255, 255, 0.28);
          backdrop-filter: blur(32px) saturate(200%) brightness(1.05);
          -webkit-backdrop-filter: blur(32px) saturate(200%) brightness(1.05);
          border: 1px solid rgba(255, 255, 255, 0.6);
          border-radius: 26px;
          box-shadow:
            0 8px 48px rgba(100, 80, 200, 0.16),
            0 2px 8px rgba(100, 80, 200, 0.08),
            inset 0 1px 0 rgba(255,255,255,0.7);
          position: relative;
          width: 360px;
          padding: 36px 36px 28px;
        }

        .bm-card::after {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: 26px;
          padding: 1px;
          background: linear-gradient(135deg,
            rgba(255,255,255,0.95) 0%,
            rgba(180,160,255,0.5) 45%,
            rgba(100,200,230,0.4) 100%
          );
          mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
          mask-composite: exclude;
          -webkit-mask-composite: destination-out;
          pointer-events: none;
        }

        .bm-inp {
          width: 100%;
          background: rgba(255, 255, 255, 0.6);
          border: 1px solid rgba(160, 140, 220, 0.3);
          border-radius: 10px;
          padding: 10px 14px;
          font-size: 13px;
          font-family: 'Hanken Grotesk', sans-serif;
          color: #1e1b4b;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;
          box-sizing: border-box;
        }
        .bm-inp:focus {
          border-color: rgba(124, 58, 237, 0.5);
          box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.1);
        }
        .bm-inp::placeholder { color: rgba(100, 80, 160, 0.4); }

        .bm-btn {
          width: 100%;
          padding: 11px;
          background: linear-gradient(135deg, #7c3aed, #5b8af0);
          border: none;
          border-radius: 11px;
          color: white;
          font-family: 'Libre Caslon Text', serif;
          font-size: 14px;
          cursor: pointer;
          box-shadow: 0 4px 24px rgba(124, 58, 237, 0.38);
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
          background: rgba(200, 190, 255, 0.2);
          border: 1px solid rgba(200, 185, 255, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 16px;
          box-shadow: 0 0 28px rgba(160, 140, 255, 0.2);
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

                {/* Background image — Vite-bundled, no expiry, blur fix applied */}
                <div
                    className="bm-bg"
                    style={{ backgroundImage: `url(${labBg})` }}
                />
                <div className="bm-overlay" />

                {/* Atmospheric text */}
                <div className="atm" style={{ top: 18, left: 20, color: 'rgba(80,60,120,0.5)' }}>
                    REF_NUM: 088-241-BM<br />
                    STATUS: ACTIVE_SYNC_v4.0<br />
                    MOLECULAR_SYNC: ONLINE
                </div>
                <div className="atm" style={{ top: 18, left: '50%', transform: 'translateX(-50%)', color: 'rgba(100,80,200,0.65)', textAlign: 'center' }}>
                    AUTH_PORTAL_INIT
                </div>
                <div className="atm" style={{ bottom: 18, right: 20, color: 'rgba(80,60,120,0.4)', textAlign: 'right' }}>
                    NEURAL_GRID_v2.4<br />
                    PRECISION RESEARCH OS
                </div>

                {/* Centered card */}
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}>
                    <div className="bm-card">

                        {/* Logo */}
                        <div style={{ textAlign: 'center', marginBottom: 22 }}>
                            <div className="bm-logo-ring">
                                <img src={brainLogo} alt="BenchMind" style={{ width: 56, height: 56, objectFit: 'contain' }} />
                            </div>
                            <div style={{ fontFamily: "'Libre Caslon Text', serif", fontSize: 26, color: '#1e1b4b', letterSpacing: '0.02em', marginBottom: 4 }}>
                                BenchMind
                            </div>
                            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, letterSpacing: '0.22em', color: 'rgba(100,80,160,0.6)' }}>
                                LAB OS
                            </div>
                        </div>

                        {/* Tabs */}
                        <div style={{
                            display: 'flex',
                            background: 'rgba(140,110,255,0.1)',
                            borderRadius: 10,
                            padding: 3,
                            marginBottom: 18,
                            border: '1px solid rgba(180,160,255,0.2)'
                        }}>
                            {['signin', 'signup'].map(t => (
                                <button key={t} onClick={() => setTab(t)} style={{
                                    flex: 1, padding: '7px 0', borderRadius: 8,
                                    border: 'none', cursor: 'pointer',
                                    fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 13,
                                    background: tab === t ? '#7c3aed' : 'transparent',
                                    color: tab === t ? 'white' : 'rgba(100,80,160,0.7)',
                                    transition: 'all 0.2s'
                                }}>
                                    {t === 'signin' ? 'Sign in' : 'Sign up'}
                                </button>
                            ))}
                        </div>

                        {/* Fields */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                            <div>
                                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, letterSpacing: '0.15em', color: 'rgba(100,80,160,0.6)', marginBottom: 5 }}>EMAIL</div>
                                <input
                                    className="bm-inp"
                                    type="email"
                                    placeholder="your@email.com"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                                />
                            </div>
                            <div>
                                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, letterSpacing: '0.15em', color: 'rgba(100,80,160,0.6)', marginBottom: 5 }}>PASSWORD</div>
                                <input
                                    className="bm-inp"
                                    type="password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                                />
                            </div>
                        </div>

                        {/* Remember / Reset */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, fontFamily: "'JetBrains Mono', monospace", fontSize: 10 }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'rgba(80,60,120,0.6)', cursor: 'pointer' }}>
                                <input type="checkbox" style={{ accentColor: '#7c3aed' }} /> Remember me
                            </label>
                            <span style={{ color: '#7c3aed', cursor: 'pointer' }}>Reset?</span>
                        </div>

                        {/* Error / success */}
                        {error && (
                            <div style={{ background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, padding: '8px 12px', color: '#dc2626', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 12 }}>
                                {error}
                            </div>
                        )}
                        {success && (
                            <div style={{ background: 'rgba(13,148,136,0.08)', border: '1px solid rgba(13,148,136,0.2)', borderRadius: 8, padding: '8px 12px', color: '#0d9488', fontSize: 12, fontFamily: "'Hanken Grotesk', sans-serif", marginBottom: 12 }}>
                                {success}
                            </div>
                        )}

                        {/* Submit */}
                        <button className="bm-btn" onClick={handleSubmit} disabled={loading}>
                            {loading ? 'Authenticating...' : tab === 'signin' ? 'Sign in →' : 'Create account →'}
                        </button>

                        {/* Footer badge */}
                        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(160,140,220,0.2)', textAlign: 'center', fontFamily: "'JetBrains Mono', monospace", fontSize: 9, color: 'rgba(100,80,160,0.4)', letterSpacing: '0.1em' }}>
                            🔒 ENCRYPTED_NODE_CONNECTION_ESTABLISHED
                        </div>

                    </div>
                </div>

            </div>
        </>
    )
}