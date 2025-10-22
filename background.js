// Background script to handle downloads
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
        // Handle data URLs directly
        if (url.startsWith('data:')) {
            await chrome.downloads.download({ url, filename });
            return;
        }
        // Handle blob URLs by fetching and converting to data URL
        if (url.startsWith('blob:')) {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const blob = await response.blob();
            const reader = new FileReader();
            return new Promise((resolve, reject) => {
                reader.onload = async function() {
                    try {
                        await chrome.downloads.download({ url: reader.result, filename });
                        resolve();
                    } catch (error) {
                        reject(error);
                    }
                };
                reader.onerror = function() { reject(new Error('Failed to read blob')); };
                reader.readAsDataURL(blob);
            });
        }
        // For regular URLs, try to download directly first
        try {
            await chrome.downloads.download({ url, filename });
        } catch (directDownloadError) {
            console.log('Direct download failed, trying fetch method:', directDownloadError);
            // If direct download fails, try fetching and converting to data URL
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const blob = await response.blob();
            const reader = new FileReader();
            return new Promise((resolve, reject) => {
                reader.onload = async function() {
                    try {
                        await chrome.downloads.download({ url: reader.result, filename });
                        resolve();
                    } catch (error) {
                        reject(error);
                    }
                };
                reader.onerror = function() { reject(new Error('Failed to read blob')); };
                reader.readAsDataURL(blob);
            });
        }
    } catch (error) {
        throw new Error(`Failed to download image: ${error.message}`);
    }
}