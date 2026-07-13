import React from 'react';
import Card from './Card';

export default function CardGrid({ filesData, searchQuery, onDownload, onProcess, onRotate, onRemove, onUpdateName, isProcessingGlobal }) {
    const query = searchQuery.trim().toLowerCase();

    // Filter items
    const filteredFiles = filesData.filter(item => {
        if (!query) return true;
        const nameMatch = (item.extractedName || '').toLowerCase().includes(query);
        const fileMatch = (item.file?.name || '').toLowerCase().includes(query);
        return nameMatch || fileMatch;
    });

    return (
        <div id="card-grid">
            {filteredFiles.map(item => (
                <Card
                    key={item.id}
                    item={item}
                    onDownload={onDownload}
                    onProcess={onProcess}
                    onRotate={onRotate}
                    onRemove={onRemove}
                    onUpdateName={onUpdateName}
                    isProcessingGlobal={isProcessingGlobal}
                />
            ))}
        </div>
    );
}
