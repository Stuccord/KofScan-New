export function extractNameFromFilename(filename) {
    if (!filename) return { surname: 'Unknown', otherNames: 'Patient' };
    let name = filename.substring(0, filename.lastIndexOf('.')) || filename;
    name = name.replace(/[_\-\+]/g, ' ').trim();
    const noiseWords = [
        'scan', 'patient', 'report', 'lab', 'prescription', 'record', 'medical', 
        'doc', 'document', 'img', 'image', 'photo', 'copy', 'file'
    ];
    name = name.replace(/\b\d{1,4}[/\-.\s]\d{1,2}[/\-.\s]\d{1,4}\b/g, '');
    name = name.replace(/\b\d{5,}\b/g, ''); 
    let words = name.split(/\s+/).filter(w => {
        const lower = w.toLowerCase();
        return lower && !noiseWords.includes(lower) && !/^\d+$/.test(w);
    });
    let surname = 'Unknown';
    let otherNames = 'Patient';
    if (words.length >= 2) {
        if (filename.includes(',')) {
            const parts = filename.split(',');
            surname = parts[0].replace(/[_\-\+]/g, ' ').trim().split(/\s+/).pop() || 'Unknown';
            otherNames = parts[1].replace(/[_\-\+]/g, ' ').trim().split(/\s+/)[0] || 'Patient';
        } else {
            surname = words[0];
            otherNames = words.slice(1).join('_');
        }
    } else if (words.length === 1) {
        surname = words[0];
        otherNames = 'Unknown';
    }
    const capitalize = (str) => str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
    surname = capitalize(surname);
    otherNames = otherNames.split('_').map(capitalize).join('_');
    return { surname, otherNames };
}

export function isNameValid(name, status) {
    if (status !== 'Done') return false;
    if (!name || !name.trim()) return false;
    return true; // allow download for any completed item; users can inline-edit the name first
}

export function sanitizeName(name) {
    if (!name) return 'Unknown_Patient';
    
    let cleaned = name.replace(/[,\-\+]/g, ' ').replace(/\s+/g, ' ').trim();
    let words = cleaned.split(/[\s_]+/).filter(Boolean);
    
    if (words.length === 0) return 'Unknown_Patient';
    
    const capitalize = (str) => str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
    
    let surname = 'Unknown';
    let otherNames = 'Patient';
    
    if (words.length >= 2) {
        surname = words[0];
        otherNames = words.slice(1).join('_');
    } else if (words.length === 1) {
        surname = words[0];
        otherNames = 'Unknown';
    }
    
    surname = capitalize(surname).replace(/[<>:"/\\|?*\x00-\x1F]/g, '');
    otherNames = otherNames.split('_').map(capitalize).join('_').replace(/[<>:"/\\|?*\x00-\x1F]/g, '');
    
    return `${surname}_${otherNames}`;
}

