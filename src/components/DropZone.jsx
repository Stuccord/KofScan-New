import React, { useRef, useState } from 'react';

export default function DropZone({ onAddFiles }) {
    const fileInputRef = useRef(null);
    const [dragOver, setDragOver] = useState(false);

    const handleDragOver = (e) => {
        e.preventDefault();
        setDragOver(true);
    };

    const handleDragLeave = () => {
        setDragOver(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files.length > 0) {
            onAddFiles(Array.from(e.dataTransfer.files));
        }
    };

    const handleClick = () => {
        fileInputRef.current.click();
    };

    const handleChange = (e) => {
        if (e.target.files.length > 0) {
            onAddFiles(Array.from(e.target.files));
        }
        e.target.value = ''; // reset
    };

    return (
        <>
            <div
                id="drop-zone"
                className={`glass-panel ${dragOver ? 'drag-over' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={handleClick}
            >
                <div className="drop-icon">📄</div>
                <div className="drop-title">Drag & Drop Patient Records</div>
                <div style={{ fontSize: '1rem', color: '#64748b' }}>
                    Supports 1000+ images (JPG, PNG, WEBP, HEIC)
                </div>
                <div style={{ marginTop: '25px' }}>
                    <button className="btn-secondary" style={{ pointerEvents: 'none' }}>
                        Browse Files
                    </button>
                </div>
            </div>
            <input
                type="file"
                id="file-input"
                multiple
                accept="image/*,.heic,.heif"
                style={{ display: 'none' }}
                ref={fileInputRef}
                onChange={handleChange}
            />
        </>
    );
}
