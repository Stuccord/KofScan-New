/**
 * Load an <img> from a URL and return it when fully loaded.
 */
export function loadImage(url) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
        img.src = url;
    });
}

/**
 * Rotate a file+url by an exact clockwise degree amount (0|90|180|270).
 * Quality is preserved at 0.95 JPEG. Returns { file, url, wasAutoRotated }.
 */
export async function rotateByDegrees(file, url, degrees) {
    degrees = ((degrees % 360) + 360) % 360; // normalise to 0-359
    if (degrees === 0) {
        return { file, url, wasAutoRotated: false };
    }

    const img = await loadImage(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;

    const swapped = degrees === 90 || degrees === 270;
    const canvas = document.createElement('canvas');
    canvas.width  = swapped ? h : w;
    canvas.height = swapped ? w : h;

    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(degrees * Math.PI / 180);
    ctx.drawImage(img, -w / 2, -h / 2);

    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.95));
    const newFile = new File([blob], file.name, { type: 'image/jpeg' });
    const newUrl  = URL.createObjectURL(newFile);

    if (url && !url.startsWith('data:')) URL.revokeObjectURL(url);

    return { file: newFile, url: newUrl, wasAutoRotated: true };
}

/**
 * Produce a small (≤800px) JPEG base64 string from an object URL.
 * Used for the AI orientation-check call to keep tokens low.
 */
export async function getImageBase64ForOrientation(url) {
    const img = await loadImage(url);
    const MAX = 800;
    let w = img.naturalWidth, h = img.naturalHeight;
    if (w > MAX || h > MAX) {
        if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
        else       { w = Math.round(w * MAX / h); h = MAX; }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.75).split(',')[1];
}

export function readExifOrientation(file) {
    return new Promise((resolve) => {
        if (!file.type.startsWith('image/jpeg') && !file.type.startsWith('image/jpg')) {
            resolve(0);
            return;
        }
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const view = new DataView(e.target.result);
                if (view.getUint16(0, false) !== 0xFFD8) {
                    resolve(0);
                    return;
                }
                const length = view.byteLength;
                let offset = 2;
                while (offset < length) {
                    if (view.getUint16(offset, false) === 0xFFE1) {
                        if (view.getUint32(offset + 4, false) === 0x45786966) {
                            const tiffOffset = offset + 10;
                            if (view.getUint16(tiffOffset, false) === 0x4949) {
                                resolve(parseTiff(view, tiffOffset, true));
                                return;
                            } else if (view.getUint16(tiffOffset, false) === 0x4D4D) {
                                resolve(parseTiff(view, tiffOffset, false));
                                return;
                            }
                        }
                        offset += 2 + view.getUint16(offset + 2, false);
                    } else if ((view.getUint16(offset, false) & 0xFF00) === 0xFF00) {
                        offset += 2 + view.getUint16(offset + 2, false);
                    } else {
                        break;
                    }
                }
            } catch (err) {
                console.error('EXIF parse error', err);
            }
            resolve(0);
        };
        reader.onerror = () => resolve(0);
        reader.readAsArrayBuffer(file.slice(0, 131072));
    });
}

function parseTiff(view, tiffOffset, isLittleEndian) {
    try {
        const ifdOffset = view.getUint32(tiffOffset + 4, isLittleEndian);
        const entries = view.getUint16(tiffOffset + ifdOffset, isLittleEndian);
        for (let i = 0; i < entries; i++) {
            const entryOffset = tiffOffset + ifdOffset + 2 + i * 12;
            if (view.getUint16(entryOffset, isLittleEndian) === 0x0112) {
                return view.getUint16(entryOffset + 8, isLittleEndian);
            }
        }
    } catch (e) {
        console.error('TIFF parse error', e);
    }
    return 0;
}

export function correctExif(img, orientation) {
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    
    let isSwapped = (orientation >= 5 && orientation <= 8);
    const canvas = document.createElement('canvas');
    canvas.width = isSwapped ? height : width;
    canvas.height = isSwapped ? width : height;
    
    const ctx = canvas.getContext('2d');
    
    switch (orientation) {
        case 2:
            ctx.transform(-1, 0, 0, 1, width, 0);
            break;
        case 3:
            ctx.transform(-1, 0, 0, -1, width, height);
            break;
        case 4:
            ctx.transform(1, 0, 0, -1, 0, height);
            break;
        case 5:
            ctx.transform(0, 1, 1, 0, 0, 0);
            break;
        case 6:
            ctx.transform(0, 1, -1, 0, height, 0);
            break;
        case 7:
            ctx.transform(0, -1, -1, 0, height, width);
            break;
        case 8:
            ctx.transform(0, -1, 1, 0, 0, width);
            break;
        default:
            break;
    }
    
    ctx.drawImage(img, 0, 0);
    return canvas;
}

export async function normalizeOrientation(file, currentUrl) {
    try {
        const orientation = await readExifOrientation(file);

        // Only correct genuine EXIF metadata inconsistencies (values 2–8).
        // Never force a rotation based on aspect ratio — documents can legitimately
        // be landscape. Use the AI "Auto-Rotate All" for content-aware rotation.
        if (orientation <= 1) {
            return { file, url: currentUrl, wasAutoRotated: false };
        }

        const img = new Image();
        await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error('Failed to load image for orientation check'));
            img.src = currentUrl;
        });

        const correctedCanvas = correctExif(img, orientation);
        const blob = await new Promise(resolve => correctedCanvas.toBlob(resolve, 'image/jpeg', 0.9));
        const newFile = new File([blob], file.name, { type: 'image/jpeg' });
        return {
            file: newFile,
            url: URL.createObjectURL(newFile),
            wasAutoRotated: true
        };
    } catch (err) {
        console.error('Failed to normalize orientation:', err);
    }
    return { file, url: currentUrl, wasAutoRotated: false };
}

