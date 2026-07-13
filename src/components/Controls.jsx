import React from 'react';

export default function Controls({
    model,
    onModelChange,
    concurrency,
    onConcurrencyChange,
    onProcessAll,
    onRetryErrors,
    onDownloadAll,
    onClearAll,
    onAutoRotateAll,
    isProcessing,
    isAutoRotating,
    autoRotateProgress,
    hasFiles,
    hasErrors,
    hasDoneFiles
}) {
    return (
        <div className="controls glass-panel">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <label style={{ color: '#94a3b8', fontWeight: 500 }}>Model:</label>
                <select id="model-select" className="select-input" value={model} onChange={(e) => onModelChange(e.target.value)}>
                    <option value="claude-3-haiku-20240307">Haiku 3 (Fastest)</option>
                    <option value="claude-3-5-haiku-20241022">Haiku 3.5</option>
                    <option value="claude-3-5-sonnet-20241022">Sonnet 3.5</option>
                    <option value="claude-3-7-sonnet-20250219">Sonnet 3.7</option>
                    <option value="claude-opus-4-5">Opus 4.5</option>
                    <option value="claude-sonnet-4-5">Sonnet 4.5</option>
                    <option value="claude-haiku-4-5">Haiku 4.5</option>
                </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <label style={{ color: '#94a3b8', fontWeight: 500 }}>Concurrency:</label>
                <select id="concurrency" className="select-input" value={concurrency} onChange={(e) => onConcurrencyChange(parseInt(e.target.value))}>
                    <option value="2">2 at a time</option>
                    <option value="4">4 at a time</option>
                    <option value="8">8 at a time</option>
                    <option value="100">100 at a time</option>
                    <option value="1000">Max Parallel (Fastest)</option>
                </select>
            </div>

            <button
                className={`btn-primary ${isProcessing ? 'btn-danger' : ''}`}
                id="process-btn"
                onClick={onProcessAll}
                disabled={isAutoRotating}
            >
                {isProcessing ? '⏹ Stop Processing' : 'Process All Images'}
            </button>

            {/* Auto-Rotate All button */}
            {hasFiles && !isProcessing && (
                <button
                    id="auto-rotate-btn"
                    className="btn-secondary"
                    style={{
                        borderColor: isAutoRotating
                            ? 'rgba(124,58,237,0.6)'
                            : 'rgba(124,58,237,0.4)',
                        color: '#a78bfa',
                        position: 'relative',
                        overflow: 'hidden',
                        minWidth: isAutoRotating ? '190px' : 'auto',
                        transition: 'min-width 0.3s ease'
                    }}
                    onClick={onAutoRotateAll}
                    disabled={isAutoRotating}
                >
                    {isAutoRotating ? (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span
                                style={{
                                    display: 'inline-block',
                                    animation: 'spin 1s linear infinite',
                                    fontSize: '1rem'
                                }}
                            >🔄</span>
                            {autoRotateProgress}
                        </span>
                    ) : (
                        '🔄 Auto-Rotate All'
                    )}
                    {/* Animated progress shimmer bar */}
                    {isAutoRotating && (
                        <div
                            style={{
                                position: 'absolute',
                                bottom: 0,
                                left: 0,
                                height: '3px',
                                background: 'linear-gradient(90deg, #7c3aed, #a78bfa)',
                                animation: 'shimmerBar 1.8s ease-in-out infinite',
                                width: '100%',
                                borderRadius: '0 0 999px 999px'
                            }}
                        />
                    )}
                </button>
            )}

            {hasErrors && !isProcessing && !isAutoRotating && (
                <button
                    className="btn-secondary"
                    id="retry-btn"
                    style={{ borderColor: 'rgba(245, 158, 11, 0.4)', color: '#f59e0b' }}
                    onClick={onRetryErrors}
                >
                    Retry Errors
                </button>
            )}

            <button
                className="btn-secondary"
                id="download-all-btn"
                onClick={onDownloadAll}
                disabled={!hasDoneFiles || isAutoRotating}
            >
                Download All PDFs
            </button>

            <div style={{ flexGrow: 1 }}></div>

            <button
                className="btn-secondary"
                id="clear-btn"
                style={{ borderColor: 'rgba(239, 68, 68, 0.3)', color: '#ef4444' }}
                onClick={onClearAll}
                disabled={isAutoRotating}
            >
                Clear All
            </button>
        </div>
    );
}
