// Background script to handle downloads with comprehensive format preservation
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'download') {
        handleDownload(request.url, request.filename)
            .then(() => {
                sendResponse({ success: true });
            })
            .catch((error) => {
                console.error('Download error:', error);
                sendResponse({ success: false, error: error.message });
            });
        
        // Return true to indicate we'll respond asynchronously
        return true;
    }
});

async function handleDownload(url, filename) {
    try {
        // Handle data URLs directly (these are already properly encoded)
        if (url.startsWith('data:')) {
            await chrome.downloads.download({ url, filename });
            return;
        }
        
        // Handle blob URLs with format preservation
        if (url.startsWith('blob:')) {
            await handleBlobDownload(url, filename);
            return;
        }
        
        // For regular URLs, try direct download first
        try {
            await chrome.downloads.download({ url, filename });
        } catch (directDownloadError) {
            console.log('Direct download failed, trying fetch method:', directDownloadError);
            await handleUrlDownload(url, filename);
        }
    } catch (error) {
        throw new Error(`Failed to download image: ${error.message}`);
    }
}

async function handleBlobDownload(url, filename) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    
    const contentType = response.headers.get('content-type') || '';
    const format = getFormatFromFilename(filename) || getFormatFromContentType(contentType);
    
    // Handle different formats appropriately
    if (shouldPreserveAsText(format, contentType)) {
        // For text-based formats (SVG), preserve as text
        const text = await response.text();
        const dataUrl = createTextDataUrl(text, format);
        await chrome.downloads.download({ url: dataUrl, filename });
    } else if (shouldPreserveBinary(format, contentType)) {
        // For binary formats that should be preserved, convert to appropriate data URL
        const arrayBuffer = await response.arrayBuffer();
        const dataUrl = await createBinaryDataUrl(arrayBuffer, format, contentType);
        await chrome.downloads.download({ url: dataUrl, filename });
    } else {
        // Fallback to blob conversion for unknown formats
        const blob = await response.blob();
        const dataUrl = await blobToDataUrl(blob);
        await chrome.downloads.download({ url: dataUrl, filename });
    }
}

async function handleUrlDownload(url, filename) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    
    const contentType = response.headers.get('content-type') || '';
    const format = getFormatFromFilename(filename) || getFormatFromContentType(contentType) || getFormatFromUrl(url);
    
    if (shouldPreserveAsText(format, contentType)) {
        const text = await response.text();
        const dataUrl = createTextDataUrl(text, format);
        await chrome.downloads.download({ url: dataUrl, filename });
    } else if (shouldPreserveBinary(format, contentType)) {
        const arrayBuffer = await response.arrayBuffer();
        const dataUrl = await createBinaryDataUrl(arrayBuffer, format, contentType);
        await chrome.downloads.download({ url: dataUrl, filename });
    } else {
        const blob = await response.blob();
        const dataUrl = await blobToDataUrl(blob);
        await chrome.downloads.download({ url: dataUrl, filename });
    }
}

function getFormatFromFilename(filename) {
    if (!filename) return null;
    const extension = filename.toLowerCase().split('.').pop();
    return extension || null;
}

function getFormatFromContentType(contentType) {
    if (!contentType) return null;
    
    if (contentType.includes('svg')) return 'svg';
    if (contentType.includes('webp')) return 'webp';
    if (contentType.includes('avif')) return 'avif';
    if (contentType.includes('png')) return 'png';
    if (contentType.includes('jpeg')) return 'jpg';
    if (contentType.includes('gif')) return 'gif';
    if (contentType.includes('bmp')) return 'bmp';
    if (contentType.includes('tiff')) return 'tiff';
    if (contentType.includes('ico')) return 'ico';
    
    return null;
}

function getFormatFromUrl(url) {
    if (!url) return null;
    const urlLower = url.toLowerCase();
    
    if (urlLower.includes('.svg')) return 'svg';
    if (urlLower.includes('.webp')) return 'webp';
    if (urlLower.includes('.avif')) return 'avif';
    if (urlLower.includes('.png')) return 'png';
    if (urlLower.includes('.jpg') || urlLower.includes('.jpeg')) return 'jpg';
    if (urlLower.includes('.gif')) return 'gif';
    if (urlLower.includes('.bmp')) return 'bmp';
    if (urlLower.includes('.tiff') || urlLower.includes('.tif')) return 'tiff';
    if (urlLower.includes('.ico')) return 'ico';
    if (urlLower.includes('.heic')) return 'heic';
    if (urlLower.includes('.heif')) return 'heif';
    
    return null;
}

function shouldPreserveAsText(format, contentType) {
    // Text-based formats that should be preserved as text
    return format === 'svg' || contentType.includes('svg');
}

function shouldPreserveBinary(format, contentType) {
    // Binary formats that should be preserved in their original form
    const preserveFormats = ['webp', 'avif', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'tif', 'ico', 'heic', 'heif'];
    return preserveFormats.includes(format) || preserveFormats.some(f => contentType.includes(f));
}

function createTextDataUrl(text, format) {
    if (format === 'svg') {
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    }
    return 'data:text/plain;charset=utf-8,' + encodeURIComponent(text);
}

async function createBinaryDataUrl(arrayBuffer, format, contentType) {
    // Convert ArrayBuffer to base64
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);
    
    // Determine MIME type
    let mimeType = contentType;
    if (!mimeType) {
        switch (format) {
            case 'webp': mimeType = 'image/webp'; break;
            case 'avif': mimeType = 'image/avif'; break;
            case 'png': mimeType = 'image/png'; break;
            case 'jpg':
            case 'jpeg': mimeType = 'image/jpeg'; break;
            case 'gif': mimeType = 'image/gif'; break;
            case 'bmp': mimeType = 'image/bmp'; break;
            case 'tiff':
            case 'tif': mimeType = 'image/tiff'; break;
            case 'ico': mimeType = 'image/x-icon'; break;
            case 'heic': mimeType = 'image/heic'; break;
            case 'heif': mimeType = 'image/heif'; break;
            default: mimeType = 'application/octet-stream';
        }
    }
    
    return `data:${mimeType};base64,${base64}`;
}

async function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read blob'));
        reader.readAsDataURL(blob);
    });
}