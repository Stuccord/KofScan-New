import React from 'react';
import { useUser, UserButton, SignInButton, SignUpButton } from '@clerk/clerk-react';

export default function Header({ apiKey, onApiKeyChange }) {
    const { isSignedIn } = useUser();

    return (
        <header className="glass-panel">
            <div className="logo-container">
                <svg width="45" height="45" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                    <ellipse cx="50" cy="50" rx="42" ry="16" fill="none" stroke="#00d4ff" strokeWidth="2.5"
                        transform="rotate(30 50 50)" filter="drop-shadow(0 0 6px #00d4ff)" />
                    <ellipse cx="50" cy="50" rx="42" ry="16" fill="none" stroke="#7c3aed" strokeWidth="2.5"
                        transform="rotate(-30 50 50)" filter="drop-shadow(0 0 6px #7c3aed)" />
                    <circle cx="50" cy="50" r="12" fill="#e8f4fd" filter="drop-shadow(0 0 12px #00d4ff)" />
                </svg>
                <h1 className="logo-title">KofScan Pro</h1>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <input
                        type="password"
                        id="api-key"
                        className="api-input"
                        placeholder="Anthropic API Key"
                        value={apiKey}
                        onChange={(e) => onApiKeyChange(e.target.value)}
                    />
                    
                    {isSignedIn ? (
                        <div id="user-button">
                            <UserButton afterSignOutUrl="/" />
                        </div>
                    ) : (
                        <div style={{ display: 'flex', gap: '12px' }}>
                            <SignInButton mode="modal">
                                <button id="header-login-btn" className="btn-primary" style={{ padding: '10px 20px', whiteSpace: 'nowrap' }}>
                                    Sign In
                                </button>
                            </SignInButton>
                            <SignUpButton mode="modal">
                                <button id="header-signup-btn" className="btn-secondary" style={{ padding: '10px 20px', whiteSpace: 'nowrap' }}>
                                    Sign Up
                                </button>
                            </SignUpButton>
                        </div>
                    )}
                </div>
                
                <div
                    id="auth-hint"
                    style={{
                        fontSize: '0.75rem',
                        color: isSignedIn ? '#10b981' : '#64748b',
                        marginRight: '4px'
                    }}
                >
                    {isSignedIn ? '✅ Signed in — progress auto-saved' : 'Sign in to auto-save and resume progress'}
                </div>
            </div>
        </header>
    );
}
