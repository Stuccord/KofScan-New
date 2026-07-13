import { jsPDF } from 'jspdf';

let cachedNoisePattern = null;

export async function getAPIBase64(item, needBase64 = true) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const timeout = setTimeout(() => reject(new Error('Image load timeout')), 10000);
        img.onload = () => {
            clearTimeout(timeout);
            let width = img.width;
            let height = img.height;
            const MAX_DIM = 1200; 
            if (width > MAX_DIM || height > MAX_DIM) {
                if (width > height) {
                    height = Math.round((height * MAX_DIM) / width);
                    width = MAX_DIM;
                } else {
                    width = Math.round((width * MAX_DIM) / height);
                    height = MAX_DIM;
                }
            }

            let apiBase64 = '';
            if (needBase64) {
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d', { alpha: false });
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                apiBase64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
            }
            
            resolve({
                apiBase64: apiBase64,
                img: img,
                width,
                height
            });
        };
        img.onerror = () => {
            clearTimeout(timeout);
            reject(new Error('Failed to load image'));
        };
        img.src = item.url;
    });
}

export async function createScannedPDF(imgInfo) {
    const { img, width, height } = imgInfo;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });

    // Fast paper background
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(0, 0, width, height);

    // Fast filter
    ctx.filter = 'contrast(1.1) brightness(1.05)';
    ctx.drawImage(img, 0, 0, width, height);
    ctx.filter = 'none';

    // Noise pattern
    if (!cachedNoisePattern) {
        const noiseCanvas = document.createElement('canvas');
        noiseCanvas.width = 128;
        noiseCanvas.height = 128;
        const nCtx = noiseCanvas.getContext('2d');
        const nData = nCtx.createImageData(128, 128);
        for (let i = 0; i < nData.data.length; i += 4) {
            nData.data[i] = nData.data[i+1] = nData.data[i+2] = Math.random() * 255;
            nData.data[i + 3] = 8;
        }
        nCtx.putImageData(nData, 0, 0);
        cachedNoisePattern = noiseCanvas;
    }
    ctx.fillStyle = ctx.createPattern(cachedNoisePattern, 'repeat');
    ctx.fillRect(0, 0, width, height);

    const pdf = new jsPDF({
        orientation: width > height ? 'l' : 'p',
        unit: 'px',
        format: [width, height],
        compress: false
    });
    pdf.addImage(canvas, 'JPEG', 0, 0, width, height, undefined, 'FAST');
    return pdf.output('blob');
}
