import React, { useState, useEffect } from 'react';
import { isNameValid } from '../utils/nameParser';

export default function Card({ item, onDownload, onProcess, onRotate, onRemove, onUpdateName, isProcessingGlobal }) {
    const [isEditing, setIsEditing] = useState(false);
    const [tempName, setTempName] = useState(item.extractedName || '');

    useEffect(() => {
        setTempName(item.extractedName || '');
    }, [item.extractedName]);

    const isDoneAndValid = isNameValid(item.extractedName, item.status);
    const showProcessBtn = item.status === 'Error' || item.status === 'Pending';
    const isProcessBtnDisabled = isProcessingGlobal || item.heicPending;
    const isRotateBtnDisabled = item.status === 'Processing' || item.heicPending;

    const nameColor = item.status === 'Error' ? '#ef4444' : 'var(--star-white)';
    const nameSize = item.status === 'Error' ? '0.85rem' : '1.05rem';

    const handleStartEdit = () => {
        if (item.status === 'Processing' || item.heicPending) return;
        setIsEditing(true);
    };

    const handleSave = () => {
        setIsEditing(false);
        const trimmed = tempName.trim();
        if (trimmed && trimmed !== item.extractedName) {
            onUpdateName(item.id, trimmed);
        } else {
            setTempName(item.extractedName || '');
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            handleSave();
        } else if (e.key === 'Escape') {
            setIsEditing(false);
            setTempName(item.extractedName || '');
        }
    };

    return (
        <div className="card glass-panel" id={`card-${item.id}`}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className={`status-dot status-${item.status.toLowerCase()}`}></span>
                    <span className="status-text" style={{ fontSize: '0.8rem', color: '#94a3b8' }}>{item.status}</span>
                </div>
                <button className="remove-btn" onClick={() => onRemove(item.id)} disabled={item.status === 'Processing'}>✕</button>
            </div>
            
            <div style={{ position: 'relative', width: '100%', height: '140px' }}>
                <img src={item.url} className="card-img" alt={item.file?.name} loading="lazy" style={{ marginBottom: 0 }} />
                {item.wasAutoRotated && (
                    <div className="auto-rotated-badge" style={{ display: 'flex' }}>
                        <span>🔄 Auto-rotated</span>
                    </div>
                )}
            </div>

            <div className="card-filename" title={item.file?.name}>{item.file?.name}</div>
            
            <div className="card-extracted-name-container" style={{ minHeight: '1.8rem', display: 'flex', alignItems: 'center' }}>
                {isEditing ? (
                    <input
                        type="text"
                        className="card-name-input"
                        value={tempName}
                        onChange={(e) => setTempName(e.target.value)}
                        onBlur={handleSave}
                        onKeyDown={handleKeyDown}
                        autoFocus
                        style={{
                            width: '100%',
                            background: 'rgba(0,0,0,0.6)',
                            border: '1px solid var(--electric-cyan)',
                            borderRadius: '6px',
                            color: 'var(--star-white)',
                            padding: '4px 8px',
                            fontFamily: '"IBM Plex Mono", monospace',
                            fontSize: '0.95rem',
                            outline: 'none',
                        }}
                    />
                ) : (
                    <div 
                        className="card-extracted-name-wrapper"
                        onClick={handleStartEdit}
                        style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'space-between', 
                            width: '100%',
                            cursor: (item.status === 'Processing' || item.heicPending) ? 'default' : 'pointer',
                        }}
                        title="Click to edit name"
                    >
                        <span 
                            className="card-extracted-name" 
                            style={{ 
                                color: nameColor, 
                                fontSize: nameSize, 
                                overflow: 'hidden', 
                                textOverflow: 'ellipsis', 
                                whiteSpace: 'nowrap',
                                flexGrow: 1
                            }}
                        >
                            {item.extractedName || '---'}
                        </span>
                        {!(item.status === 'Processing' || item.heicPending) && (
                            <span 
                                className="card-edit-icon" 
                                style={{ 
                                    opacity: 0.4, 
                                    fontSize: '0.85rem', 
                                    transition: 'opacity 0.2s ease',
                                    marginLeft: '6px'
                                }}
                            >
                                ✏️
                            </span>
                        )}
                    </div>
                )}
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: 'auto' }}>
                {isDoneAndValid && (
                    <button className="card-action-btn dl-btn" onClick={() => onDownload(item.id)}>Download PDF</button>
                )}
                {showProcessBtn && (
                    <button className="card-action-btn retry-card-btn" onClick={() => onProcess(item.id)} disabled={isProcessBtnDisabled}>
                        {item.status === 'Error' ? 'Retry' : 'Process'}
                    </button>
                )}
                <button className="card-action-btn rotate-btn" onClick={() => onRotate(item.id)} disabled={isRotateBtnDisabled}>
                    🔄 Rotate 90°
                </button>
            </div>
        </div>
    );
}

