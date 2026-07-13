import React from 'react';

export default function ResumeBanner({ pendingCount, doneCount, total, savedAt, onResume, onDismiss }) {
    const formatTimeAgo = (ts) => {
        if (!ts) return 'previously';
        const d = Date.now() - ts;
        if (d < 60000)        return 'just now';
        if (d < 3600000)      return `${Math.floor(d/60000)}m ago`;
        if (d < 86400000)     return `${Math.floor(d/3600000)}h ago`;
        return `${Math.floor(d/86400000)}d ago`;
    };

    const timeAgo = formatTimeAgo(savedAt);

    return (
        <div
            id="resume-banner"
            style={{
                position: 'fixed',
                bottom: '24px',
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'rgba(10,22,40,0.97)',
                border: '1px solid rgba(0,212,255,0.3)',
                backdropFilter: 'blur(16px)',
                borderRadius: '16px',
                padding: '18px 24px',
                zIndex: 9000,
                display: 'flex',
                alignItems: 'center',
                gap: '18px',
                boxShadow: '0 0 40px rgba(0,212,255,0.15)',
                maxWidth: '90vw',
                fontFamily: '"IBM Plex Mono",monospace'
            }}
        >
            <div style={{ fontSize: '1.8rem' }}>📋</div>
            <div>
                <div style={{ color: '#e8f4fd', fontFamily: "'Exo 2',sans-serif", fontWeight: 600, fontSize: '1rem', marginBottom: '4px' }}>
                    Session Restored &middot; {timeAgo}
                </div>
                <div style={{ color: '#94a3b8', fontSize: '0.82rem' }}>
                    {total} file{total !== 1 ? 's' : ''} &nbsp;·&nbsp;
                    <span style={{ color: '#00d4ff' }}>{doneCount} done</span> &nbsp;·&nbsp;
                    <span style={{ color: '#f59e0b' }}>{pendingCount} pending</span>
                </div>
            </div>
            {pendingCount > 0 && (
                <button
                    onClick={onResume}
                    className="btn-primary"
                    style={{ whiteSpace: 'nowrap', padding: '10px 18px', fontSize: '0.88rem' }}
                >
                    ▶ Resume
                </button>
            )}
            <button
                onClick={onDismiss}
                style={{ background: 'transparent', border: 'none', color: '#64748b', fontSize: '1.2rem', cursor: 'pointer', padding: '4px 6px' }}
            >
                ✕
            </button>
        </div>
    );
}
