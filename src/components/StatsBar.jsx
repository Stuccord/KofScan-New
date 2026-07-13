import React from 'react';

export default function StatsBar({ total, pending, processing, done, errors }) {
    const totalProcessed = done + errors;
    const progressPercent = total === 0 ? 0 : (totalProcessed / total) * 100;

    return (
        <>
            <div className="stats-bar glass-panel">
                <span>Total:<strong id="stat-total" style={{ color: 'var(--star-white)' }}>{total}</strong></span>
                <span>Pending:<strong id="stat-pending" style={{ color: '#94a3b8' }}>{pending}</strong></span>
                <span>Processing:<strong id="stat-processing" style={{ color: '#f59e0b' }}>{processing}</strong></span>
                <span>Done:<strong id="stat-done" style={{ color: 'var(--electric-cyan)' }}>{done}</strong></span>
                <span>Errors:<strong id="stat-error" style={{ color: '#ef4444' }}>{errors}</strong></span>
            </div>

            <div className="progress-container">
                <div className="progress-bar" id="progress-bar" style={{ width: `${progressPercent}%` }}></div>
            </div>
            <div className="progress-text" id="progress-text">{totalProcessed} / {total} Processed</div>
        </>
    );
}
