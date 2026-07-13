import React, { useState, useEffect, useRef } from 'react';
import { useUser, useAuth } from '@clerk/clerk-react';
import localforage from 'localforage';
import heic2any from 'heic2any';

// Utilities
import { normalizeOrientation, rotateByDegrees, getImageBase64ForOrientation } from './utils/orientation';
import { getAPIBase64, createScannedPDF } from './utils/pdf';
import { extractNameFromFilename, isNameValid, sanitizeName } from './utils/nameParser';


// Components
import Header from './components/Header';
import Controls from './components/Controls';
import StatsBar from './components/StatsBar';
import DropZone from './components/DropZone';
import CardGrid from './components/CardGrid';
import ResumeBanner from './components/ResumeBanner';

export default function App() {
    const { user, isLoaded } = useUser();
    const { isSignedIn } = useAuth();

    // App State
    const [filesData, setFilesData] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [stopProcessing, setStopProcessing] = useState(false);
    const [processBtnDisabled, setProcessBtnDisabled] = useState(false);
    const [apiKey, setApiKey] = useState('');
    const [model, setModel] = useState('claude-3-haiku-20240307');
    const [concurrency, setConcurrency] = useState(4);
    
    // UI overlays state
    const [toast, setToast] = useState(null);
    const [banner, setBanner] = useState(null);
    const [stars, setStars] = useState([]);
    const [isAutoRotating, setIsAutoRotating] = useState(false);
    const [autoRotateProgress, setAutoRotateProgress] = useState('');

    // Refs
    const saveTimeoutRef = useRef(null);
    const toastTimeoutRef = useRef(null);
    const prevUserIdRef = useRef(null);
    const filesDataRef = useRef([]); // always-current mirror of filesData for the async worker pool
    filesDataRef.current = filesData; // update synchronously on every render

    // Initial Starfield render
    useEffect(() => {
        const generatedStars = Array.from({ length: 200 }).map((_, idx) => ({
            id: idx,
            left: `${Math.random() * 100}vw`,
            top: `${Math.random() * 100}vh`,
            size: `${Math.random() * 2.5 + 0.5}px`,
            duration: `${Math.random() * 4 + 2}s`,
            delay: `${Math.random() * -4}s`
        }));
        setStars(generatedStars);
    }, []);

    // Session Key calculation helper
    const getSessionKey = (uid) => {
        if (uid) {
            return `kofscan_session_${uid}`;
        }
        const originHash = btoa(window.location.origin || 'default').slice(0, 8);
        return `kofscan_session_guest_${originHash}`;
    };

    // Show toast message utility
    const showToast = (message, color) => {
        clearTimeout(toastTimeoutRef.current);
        setToast({ message, color });
        toastTimeoutRef.current = setTimeout(() => setToast(null), 4500);
    };

    // Save state Immediately
    const saveStateNow = async () => {
        if (!isLoaded) return;
        const key = getSessionKey(user ? user.id : null);
        try {
            const serialized = filesData.map(item => ({
                id: item.id,
                file: item.file,
                status: item.status === 'Processing' ? 'Pending' : item.status,
                extractedName: item.status === 'Processing' ? '' : item.extractedName,
                isHeic: item.isHeic || false,
                heicPending: false,
                wasAutoRotated: item.wasAutoRotated || false
            }));
            await localforage.setItem(key, {
                items: serialized,
                savedAt: Date.now()
            });
        } catch (e) {
            console.error('Failed to save state immediately', e);
        }
    };

    // Save state Debounced
    const triggerSaveState = () => {
        if (!isLoaded) return;
        const key = getSessionKey(user ? user.id : null);
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = setTimeout(async () => {
            try {
                const serialized = filesData.map(item => ({
                    id: item.id,
                    file: item.file,
                    status: item.status === 'Processing' ? 'Pending' : item.status,
                    extractedName: item.status === 'Processing' ? '' : item.extractedName,
                    isHeic: item.isHeic || false,
                    heicPending: false,
                    wasAutoRotated: item.wasAutoRotated || false
                }));
                await localforage.setItem(key, {
                    items: serialized,
                    savedAt: Date.now()
                });
            } catch (e) {
                console.error('Failed to save state', e);
            }
        }, 500);
    };

    // Load state
    const loadState = async (uid) => {
        const key = getSessionKey(uid);
        try {
            const saved = await localforage.getItem(key);
            if (!saved || !Array.isArray(saved.items) || saved.items.length === 0) {
                // No saved state. Save current files (e.g. guest batch) to logged-in user key
                if (filesData.length > 0) {
                    await localforage.setItem(key, {
                        items: filesData.map(item => ({
                            id: item.id,
                            file: item.file,
                            status: item.status === 'Processing' ? 'Pending' : item.status,
                            extractedName: item.status === 'Processing' ? '' : item.extractedName,
                            isHeic: item.isHeic || false,
                            heicPending: false,
                            wasAutoRotated: item.wasAutoRotated || false
                        })),
                        savedAt: Date.now()
                    });
                }
                return;
            }

            // Merge guest uploads with the user's saved session
            const existingIds = new Set(filesData.map(f => f.id));
            const loadedItems = saved.items.map(item => ({
                id: item.id,
                file: item.file,
                url: item.file ? URL.createObjectURL(item.file) : '',
                status: item.status,
                extractedName: item.extractedName,
                isHeic: item.isHeic || false,
                heicPending: false,
                wasAutoRotated: item.wasAutoRotated || false
            }));

            setFilesData(prev => {
                const merged = [...prev];
                loadedItems.forEach(item => {
                    if (!existingIds.has(item.id)) {
                        merged.push(item);
                    }
                });
                return merged;
            });

            const pending = loadedItems.filter(f => f.status === 'Pending').length;
            const done = loadedItems.filter(f => f.status === 'Done').length;
            if (loadedItems.length > 0) {
                setBanner({
                    pendingCount: pending,
                    doneCount: done,
                    total: loadedItems.length,
                    savedAt: saved.savedAt
                });
            }
        } catch (e) {
            console.error('Failed to load state', e);
        }
    };

    // Save session automatically on filesData change
    useEffect(() => {
        triggerSaveState();
    }, [filesData]);

    // Handle Clerk Login Transitions
    useEffect(() => {
        if (!isLoaded) return;
        const currentUserId = user ? user.id : null;

        if (currentUserId !== prevUserIdRef.current) {
            if (currentUserId) {
                // User signed in
                loadState(currentUserId);
            } else if (prevUserIdRef.current !== null) {
                // User explicitly signed out, clean up
                filesData.forEach(item => {
                    if (item.url && !item.url.startsWith('data:')) {
                        URL.revokeObjectURL(item.url);
                    }
                });
                setFilesData([]);
                setSearchQuery('');
            }
            prevUserIdRef.current = currentUserId;
        }
    }, [user, isLoaded]);

    // Offline / Online listeners & Visibility handler
    useEffect(() => {
        const handleOffline = () => {
            showToast("🔴 You're offline — progress saved", "#ef4444");
            saveStateNow();
        };
        const handleOnline = () => {
            showToast("🟢 Back online — ready to continue", "#00d4ff");
            const pending = filesData.filter(f => f.status === 'Pending' && !f.heicPending).length;
            if (pending > 0 && !isProcessing) {
                setBanner({
                    pendingCount: pending,
                    doneCount: filesData.filter(f => f.status === 'Done').length,
                    total: filesData.length,
                    savedAt: Date.now()
                });
            }
        };
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                saveStateNow();
            }
        };

        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [filesData, isProcessing]);

    // ─── Drop files upload handler ────────────────────────────
    const handleAddFiles = (files) => {
        let addedCount = 0;
        let skippedCount = 0;
        const newItems = [];

        files.forEach(file => {
            const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(file.name);
            if (isImage) {
                const isHeic = /\.(heic|heif)$/i.test(file.name) || file.type === 'image/heic';
                const placeholder = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='140'><rect width='200' height='140' fill='%230a1628'/><text x='100' y='70' font-family='sans-serif' font-size='16' fill='%2300d4ff' text-anchor='middle' dominant-baseline='middle'>Converting HEIC...</text></svg>";

                const item = {
                    id: 'id_' + Math.random().toString(36).substr(2, 9),
                    file: file,
                    url: isHeic ? placeholder : URL.createObjectURL(file),
                    status: 'Pending',
                    extractedName: '',
                    isHeic: isHeic,
                    heicPending: false,
                    wasAutoRotated: false
                };
                newItems.push(item);
                addedCount++;
            } else {
                skippedCount++;
            }
        });

        if (skippedCount > 0) {
            showToast(`⚠ ${skippedCount} file(s) skipped — only JPG, PNG, WEBP, HEIC allowed`, '#f59e0b');
        }

        if (addedCount > 0) {
            setFilesData(prev => [...prev, ...newItems]);
            newItems.forEach(item => {
                if (item.isHeic) {
                    processHEIC(item);
                } else {
                    processOrientation(item);
                }
            });
        }
    };

    // HEIC conversion
    const processHEIC = async (item) => {
        setFilesData(prev => prev.map(f => f.id === item.id ? { ...f, heicPending: true, extractedName: 'Converting HEIC…' } : f));
        try {
            const convertedBlob = await heic2any({
                blob: item.file,
                toType: 'image/jpeg',
                quality: 0.6
            });
            const newFile = new File(
                [convertedBlob],
                item.file.name.replace(/\.(heic|heif)$/i, '.jpg'),
                { type: 'image/jpeg' }
            );
            const objectUrl = URL.createObjectURL(newFile);
            
            const updatedItem = {
                ...item,
                file: newFile,
                url: objectUrl,
                isHeic: false,
                heicPending: false,
                extractedName: '',
                status: 'Pending'
            };

            // Call orientation correction after converting HEIC
            await processOrientation(updatedItem);
        } catch (e) {
            console.error('HEIC conversion error', e);
            setFilesData(prev => prev.map(f => f.id === item.id ? {
                ...f,
                heicPending: false,
                status: 'Error',
                extractedName: 'HEIC Conversion Failed'
            } : f));
        }
    };

    // EXIF orientation normalization
    const processOrientation = async (item) => {
        const { file, url, wasAutoRotated } = await normalizeOrientation(item.file, item.url);
        setFilesData(prev => prev.map(f => f.id === item.id ? {
            ...f,
            file,
            url,
            wasAutoRotated,
            status: 'Pending'
        } : f));
    };

    // Process worker pool manager
    useEffect(() => {
        if (!isProcessing) return;

        let isWorkerCancelled = false;
        // Local Set tracks IDs claimed by a worker this run — avoids direct state mutation
        // and works correctly with React 18 concurrent rendering & Strict Mode double-invoke.
        const claimedIds = new Set();

        const runWorkers = async () => {
            const workers = Array.from({ length: concurrency }).map(async () => {
                while (!isWorkerCancelled && !stopProcessing) {
                    // Read the latest filesData synchronously from the ref (not via setState callback)
                    const nextItem = filesDataRef.current.find(f =>
                        f.status === 'Pending' &&
                        !f.heicPending &&
                        !claimedIds.has(f.id)
                    );

                    if (nextItem) {
                        claimedIds.add(nextItem.id);
                        await processItem(nextItem);
                        claimedIds.delete(nextItem.id);
                    } else {
                        // No pending item — wait if HEIC conversions are still running
                        const hasMoreHeic = filesDataRef.current.some(f => f.heicPending);
                        if (!hasMoreHeic) break;
                        await new Promise(r => setTimeout(r, 150));
                    }
                }
            });

            await Promise.all(workers);

            if (!isWorkerCancelled) {
                // Reset any items that got stuck in Processing (e.g. stopped mid-flight)
                setFilesData(prev => prev.map(f =>
                    f.status === 'Processing'
                        ? { ...f, status: 'Pending', extractedName: '' }
                        : f
                ));

                setIsProcessing(false);
                setStopProcessing(false);
                setProcessBtnDisabled(false);
                if (stopProcessing) {
                    showToast('⏹ Processing stopped — remaining items can be resumed', '#f59e0b');
                }
            }
        };

        runWorkers();

        return () => {
            isWorkerCancelled = true;
        };
    }, [isProcessing, stopProcessing, concurrency]);

    // Worker pool processor for single item
    const processItem = async (item, retryCount = 0) => {
        setFilesData(prev => prev.map(f => f.id === item.id ? { ...f, status: 'Processing' } : f));

        let surname = "Unknown";
        let otherNames = "Patient";

        try {
            if (apiKey) {
                const imgInfo = await getAPIBase64(item, true);
                const mediaType = item.file.type || 'image/jpeg';
                const response = await fetch('https://api.anthropic.com/v1/messages', {
                    method: 'POST',
                    headers: {
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01',
                        'content-type': 'application/json',
                        'anthropic-dangerous-direct-browser-access': 'true'
                    },
                    body: JSON.stringify({
                        model: model,
                        max_tokens: 200,
                        messages: [
                            {
                                role: 'user',
                                content: [
                                    {
                                        type: 'image',
                                        source: {
                                            type: 'base64',
                                            media_type: mediaType,
                                            data: imgInfo.apiBase64
                                        }
                                    },
                                    {
                                        type: 'text',
                                        text: "You are a document scanning assistant. Look at this document image carefully. Extract the patient's/person's name. Look for labels like Surname, Family Name, Last Name, Other Names, First Name, Given Names, Full Name, Name. Respond ONLY with a JSON object: {\"surname\": \"SURNAME_HERE\", \"otherNames\": \"OTHER_NAMES_HERE\"}. Be very accurate. If only one name found, put it in surname and use Unknown for otherNames. If no name found, use {\"surname\": \"Unknown\", \"otherNames\": \"Patient\"}."
                                    }
                                ]
                            }
                        ]
                    })
                });

                if (!response.ok) {
                    const errData = await response.json().catch(() => ({}));
                    let errMsg = errData.error?.message || response.statusText || 'API Error';

                    if (response.status === 404 || errMsg.startsWith('model:')) {
                        errMsg = `Model "${model}" not found. Please select a different model from the dropdown.`;
                    }
                    if (response.status === 401) {
                        errMsg = 'Invalid API Key. Check the key in the header.';
                    }
                    if (response.status === 403) {
                        errMsg = 'API Key does not have access to this model.';
                    }
                    
                    if ((response.status === 429 || response.status >= 500) && retryCount < 3) {
                        const delay = Math.pow(2, retryCount) * 1000 + Math.random() * 1000;
                        setFilesData(prev => prev.map(f => f.id === item.id ? { ...f, extractedName: `Retrying in ${Math.round(delay/1000)}s...` } : f));
                        await new Promise(r => setTimeout(r, delay));
                        return processItem(item, retryCount + 1);
                    }
                    throw new Error(errMsg);
                }

                const data = await response.json();
                const textContent = data.content?.[0]?.text || "";
                const match = textContent.match(/\{[\s\S]*\}/);
                if (match) {
                    try {
                        const parsed = JSON.parse(match[0]);
                        const keys = Object.keys(parsed);
                        const sKey = keys.find(k => k.toLowerCase() === 'surname');
                        const oKey = keys.find(k => k.toLowerCase() === 'othernames' || k.toLowerCase() === 'other_names');
                        if (sKey && parsed[sKey]) surname = String(parsed[sKey]);
                        if (oKey && parsed[oKey]) otherNames = String(parsed[oKey]);
                    } catch (e) {
                        console.warn("JSON Parse failed for extracted text", textContent);
                    }
                }
            } else {
                const parsed = extractNameFromFilename(item.file?.name || '');
                surname = parsed.surname;
                otherNames = parsed.otherNames;
            }

            surname = surname.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '').replace(/\s+/g, '_');
            otherNames = otherNames.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '').replace(/\s+/g, '_');

            setFilesData(prev => prev.map(f => f.id === item.id ? {
                ...f,
                status: 'Done',
                extractedName: `${surname}_${otherNames}`
            } : f));
        } catch (err) {
            console.error('Error processing item', item.id, err);
            setFilesData(prev => prev.map(f => f.id === item.id ? {
                ...f,
                status: 'Error',
                extractedName: err.message || 'Processing failed'
            } : f));
        }
    };

    // Controls handlers
    const handleProcessAll = () => {
        if (isProcessing) {
            setStopProcessing(true);
            setProcessBtnDisabled(true);
        } else {
            const hasPending = filesData.some(f => f.status === 'Pending');
            if (!hasPending) {
                showToast('⚠ No pending images to process. Upload files first!', '#f59e0b');
                return;
            }
            if (!apiKey) {
                showToast('⚡ No API Key entered. Running in Ultra-Fast Local Parser Mode (0ms delay)!', '#00d4ff');
            }
            setIsProcessing(true);
            setStopProcessing(false);
        }
    };

    const handleRetryErrors = () => {
        setFilesData(prev => prev.map(f => f.status === 'Error' ? { ...f, status: 'Pending', extractedName: '' } : f));
        setIsProcessing(true);
        setStopProcessing(false);
    };

    const handleClearAll = () => {
        if (isProcessing) {
            setStopProcessing(true);
        }
        filesData.forEach(item => {
            if (item.url && !item.url.startsWith('data:')) {
                URL.revokeObjectURL(item.url);
            }
        });
        setFilesData([]);
        setSearchQuery('');
        setBanner(null);
    };

    // ─── AI-Assisted Auto-Rotate All ──────────────────────────────────────────
    const handleAutoRotateAll = async () => {
        const eligible = filesData.filter(
            f => !f.heicPending && f.status !== 'Processing' && f.url && !f.url.startsWith('data:')
        );
        if (eligible.length === 0) {
            showToast('⚠ No images available to rotate. Upload files first.', '#f59e0b');
            return;
        }

        setIsAutoRotating(true);
        let rotatedCount = 0;

        for (let i = 0; i < eligible.length; i++) {
            const item = eligible[i];
            setAutoRotateProgress(`Checking ${i + 1} / ${eligible.length}…`);

            try {
                let degreesCW = 0; // default: no rotation

                if (apiKey) {
                    // ── AI visual check ──────────────────────────────────────
                    // We always first correct any EXIF metadata, THEN ask the AI
                    // whether the pixel content itself reads correctly.
                    const base64 = await getImageBase64ForOrientation(item.url);
                    const response = await fetch('https://api.anthropic.com/v1/messages', {
                        method: 'POST',
                        headers: {
                            'x-api-key': apiKey,
                            'anthropic-version': '2023-06-01',
                            'content-type': 'application/json',
                            'anthropic-dangerous-direct-browser-access': 'true'
                        },
                        body: JSON.stringify({
                            model: 'claude-3-haiku-20240307', // always use fastest model for orientation
                            max_tokens: 60,
                            messages: [{
                                role: 'user',
                                content: [
                                    {
                                        type: 'image',
                                        source: { type: 'base64', media_type: 'image/jpeg', data: base64 }
                                    },
                                    {
                                        type: 'text',
                                        text: 'Look at this document image. Is the text/content reading correctly upright (top to bottom, left to right)? If it is already correctly oriented, respond with: {"rotation":0}. If it needs to rotate clockwise to become upright, respond with one of: {"rotation":90}, {"rotation":180}, or {"rotation":270}. ONLY respond with the JSON object, nothing else.'
                                    }
                                ]
                            }]
                        })
                    });

                    if (response.ok) {
                        const data = await response.json();
                        const text = data.content?.[0]?.text || '';
                        const match = text.match(/\{[\s\S]*?\}/);
                        if (match) {
                            try {
                                const parsed = JSON.parse(match[0]);
                                const r = parseInt(parsed.rotation, 10);
                                if ([0, 90, 180, 270].includes(r)) degreesCW = r;
                            } catch (_) { /* use 0 */ }
                        }
                    } else if (response.status === 429 || response.status >= 500) {
                        // Rate-limited: fall back to EXIF-only for this image
                        const result = await normalizeOrientation(item.file, item.url);
                        if (result.wasAutoRotated) {
                            setFilesData(prev => prev.map(f => f.id === item.id
                                ? { ...f, file: result.file, url: result.url, wasAutoRotated: true }
                                : f
                            ));
                            rotatedCount++;
                        }
                        continue;
                    }
                } else {
                    // ── No API key: EXIF + landscape correction only ─────────
                    const result = await normalizeOrientation(item.file, item.url);
                    if (result.wasAutoRotated) {
                        setFilesData(prev => prev.map(f => f.id === item.id
                            ? { ...f, file: result.file, url: result.url, wasAutoRotated: true }
                            : f
                        ));
                        rotatedCount++;
                    }
                    continue;
                }

                // Apply the AI-determined rotation
                if (degreesCW !== 0) {
                    const { file: newFile, url: newUrl } = await rotateByDegrees(item.file, item.url, degreesCW);
                    setFilesData(prev => prev.map(f => f.id === item.id
                        ? { ...f, file: newFile, url: newUrl, wasAutoRotated: true }
                        : f
                    ));
                    rotatedCount++;
                }
            } catch (err) {
                console.error('Auto-rotate failed for item', item.id, err);
                // Non-fatal: continue with remaining images
            }
        }

        setIsAutoRotating(false);
        setAutoRotateProgress('');

        if (rotatedCount > 0) {
            showToast(`✅ Auto-rotated ${rotatedCount} image${rotatedCount !== 1 ? 's' : ''}`, '#7c3aed');
        } else {
            showToast('✓ All images are already correctly oriented', '#00d4ff');
        }
    };

    // Actions on Single Cards
    const handleDownloadSingle = async (id) => {
        const item = filesData.find(f => f.id === id);
        if (item && isNameValid(item.extractedName, item.status)) {
            try {
                showToast('⏳ Generating PDF...', '#00d4ff');
                const imgInfo = await getAPIBase64(item, false);
                const pdfBlob = await createScannedPDF(imgInfo);
                const url = URL.createObjectURL(pdfBlob);
                
                const a = document.createElement('a');
                a.href = url;
                a.download = `${item.extractedName || item.file?.name || 'document'}.pdf`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                
                // Remove card on success download
                setFilesData(prev => {
                    const filtered = prev.filter(f => f.id !== id);
                    if (item.url && !item.url.startsWith('data:')) {
                        URL.revokeObjectURL(item.url);
                    }
                    return filtered;
                });
                showToast('✅ PDF downloaded successfully', '#00d4ff');
            } catch (err) {
                console.error('PDF creation failed', err);
                showToast('⚠ PDF generation failed', '#ef4444');
            }
        }
    };

    const handleProcessSingle = async (id) => {
        const item = filesData.find(f => f.id === id);
        // Do NOT set isProcessing globally — that would fire the entire worker pool.
        // processItem sets the card status to 'Processing' which hides the button itself.
        if (!item || item.status === 'Processing' || item.heicPending) return;
        await processItem(item);
    };

    const handleRotateSingle = async (id) => {
        const item = filesData.find(f => f.id === id);
        if (!item || item.status === 'Processing' || item.heicPending) return;

        try {
            const img = new Image();
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = () => reject(new Error('Failed to load image for rotation'));
                img.src = item.url;
            });

            const canvas = document.createElement('canvas');
            canvas.width = img.height;
            canvas.height = img.width;

            const ctx = canvas.getContext('2d');
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate(90 * Math.PI / 180);
            ctx.drawImage(img, -img.width / 2, -img.height / 2);

            const rotatedBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
            const rotatedFile = new File([rotatedBlob], item.file.name, { type: 'image/jpeg' });

            if (item.url && !item.url.startsWith('data:')) {
                URL.revokeObjectURL(item.url);
            }

            const objectUrl = URL.createObjectURL(rotatedFile);
            setFilesData(prev => prev.map(f => {
                if (f.id === id) {
                    return {
                        ...f,
                        file: rotatedFile,
                        url: objectUrl,
                        status: (f.status === 'Done' || f.status === 'Error') ? 'Error' : 'Pending',
                        extractedName: (f.status === 'Done' || f.status === 'Error') ? 'Ready to retry' : ''
                    };
                }
                return f;
            }));
            showToast('🔄 Image rotated 90° clockwise', '#00d4ff');
        } catch (err) {
            console.error('Rotation failed', err);
            showToast('⚠ Rotation failed', '#ef4444');
        }
    };

    const handleRemoveSingle = (id) => {
        setFilesData(prev => {
            const item = prev.find(f => f.id === id);
            if (item && item.url && !item.url.startsWith('data:')) {
                URL.revokeObjectURL(item.url);
            }
            return prev.filter(f => f.id !== id);
        });
    };

    const handleUpdateNameSingle = (id, newName) => {
        const sanitized = sanitizeName(newName);
        setFilesData(prev => prev.map(f => {
            if (f.id === id) {
                return {
                    ...f,
                    extractedName: sanitized,
                    status: 'Done'
                };
            }
            return f;
        }));
    };


    // Download All PDF items
    const handleDownloadAll = async () => {
        const doneItems = filesData.filter(f => isNameValid(f.extractedName, f.status));
        if (doneItems.length === 0) {
            showToast('⚠ No completed items with valid patient names to download yet', '#f59e0b');
            return;
        }

        showToast(`⏳ Generating PDFs (0 / ${doneItems.length})...`, '#00d4ff');

        let successCount = 0;
        for (let i = 0; i < doneItems.length; i++) {
            const item = doneItems[i];
            try {
                const imgInfo = await getAPIBase64(item, false);
                const pdfBlob = await createScannedPDF(imgInfo);
                const url = URL.createObjectURL(pdfBlob);
                
                const a = document.createElement('a');
                a.href = url;
                a.download = `${item.extractedName || item.file?.name || 'document'}.pdf`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                
                setTimeout(() => URL.revokeObjectURL(url), 2000);
                successCount++;
            } catch (err) {
                console.error('Failed to generate PDF for', item.file?.name, err);
            }
            await new Promise(r => setTimeout(r, 200));
        }

        // Clean up downloads
        setFilesData(prev => {
            doneItems.forEach(item => {
                if (item.url && !item.url.startsWith('data:')) {
                    URL.revokeObjectURL(item.url);
                }
            });
            return prev.filter(item => !doneItems.includes(item));
        });

        showToast(`✅ Downloaded ${successCount} PDF(s)`, '#00d4ff');
    };

    // Derived states
    const totalCount = filesData.length;
    const pendingCount = filesData.filter(f => f.status === 'Pending').length;
    const processingCount = filesData.filter(f => f.status === 'Processing').length;
    const doneCount = filesData.filter(f => f.status === 'Done').length;
    const errorCount = filesData.filter(f => f.status === 'Error').length;

    const hasErrors = errorCount > 0;
    const hasDoneFiles = filesData.some(f => isNameValid(f.extractedName, f.status));

    return (
        <>
            <div id="noise-overlay"></div>
            <div id="stars-container">
                {stars.map(star => (
                    <div
                        key={star.id}
                        className="star"
                        style={{
                            left: star.left,
                            top: star.top,
                            width: star.size,
                            height: star.size,
                            animationDuration: star.duration,
                            animationDelay: star.delay
                        }}
                    ></div>
                ))}
            </div>

            <div className="container">
                <Header apiKey={apiKey} onApiKeyChange={setApiKey} />

                <main>
                    <Controls
                        model={model}
                        onModelChange={setModel}
                        concurrency={concurrency}
                        onConcurrencyChange={setConcurrency}
                        onProcessAll={handleProcessAll}
                        onRetryErrors={handleRetryErrors}
                        onDownloadAll={handleDownloadAll}
                        onClearAll={handleClearAll}
                        onAutoRotateAll={handleAutoRotateAll}
                        isProcessing={isProcessing}
                        isAutoRotating={isAutoRotating}
                        autoRotateProgress={autoRotateProgress}
                        hasFiles={filesData.length > 0}
                        hasErrors={hasErrors}
                        hasDoneFiles={hasDoneFiles}
                    />

                    <StatsBar
                        total={totalCount}
                        pending={pendingCount}
                        processing={processingCount}
                        done={doneCount}
                        errors={errorCount}
                    />

                    <DropZone onAddFiles={handleAddFiles} />

                    {totalCount > 0 && (
                        <div className="search-container visible" id="search-container">
                            <span className="search-icon">🔍</span>
                            <input
                                type="text"
                                className="search-input"
                                id="search-input"
                                placeholder="Search patient names…"
                                autoComplete="off"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            {searchQuery.length > 0 && (
                                <button className="search-clear" id="search-clear" onClick={() => setSearchQuery('')} style={{ display: 'block' }}>
                                    ✕
                                </button>
                            )}
                        </div>
                    )}

                    <CardGrid
                        filesData={filesData}
                        searchQuery={searchQuery}
                        onDownload={handleDownloadSingle}
                        onProcess={handleProcessSingle}
                        onRotate={handleRotateSingle}
                        onRemove={handleRemoveSingle}
                        onUpdateName={handleUpdateNameSingle}
                        isProcessingGlobal={isProcessing || processBtnDisabled}
                    />
                </main>
            </div>

            {toast && (
                <div
                    id="network-toast"
                    style={{
                        position: 'fixed',
                        top: '20px',
                        right: '20px',
                        zIndex: 99999,
                        background: 'rgba(10,22,40,0.97)',
                        border: `1px solid ${toast.color}50`,
                        backdropFilter: 'blur(12px)',
                        borderRadius: '12px',
                        padding: '13px 20px',
                        color: toast.color,
                        fontFamily: '"IBM Plex Mono",monospace',
                        fontSize: '0.88rem',
                        boxShadow: `0 0 20px ${toast.color}30`,
                        animation: 'slideDown 0.3s ease'
                    }}
                >
                    {toast.message}
                </div>
            )}

            {banner && (
                <ResumeBanner
                    pendingCount={banner.pendingCount}
                    doneCount={banner.doneCount}
                    total={banner.total}
                    savedAt={banner.savedAt}
                    onResume={() => {
                        setBanner(null);
                        handleProcessAll();
                    }}
                    onDismiss={() => setBanner(null)}
                />
            )}
        </>
    );
}
