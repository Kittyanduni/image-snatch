class ImageDownloader {
    constructor() {
        this.isActive = false;
        this.currentHighlight = null;
        this.overlay = null;
        
        // Bind event handlers
        this.handleMouseOver = this.handleMouseOver.bind(this);
        this.handleMouseOut = this.handleMouseOut.bind(this);
        this.handleClick = this.handleClick.bind(this);
        this.handleKeyPress = this.handleKeyPress.bind(this);
        
        // Listen for messages from popup
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            if (request.action === 'toggle') {
                this.toggle();
                sendResponse({ active: this.isActive });
            } else if (request.action === 'getStatus') {
                sendResponse({ active: this.isActive });
            }
        });
    }
    
    toggle() {
        if (this.isActive) {
            this.deactivate();
        } else {
            this.activate();
        }
    }
    
    activate() {
        this.isActive = true;
        this.createOverlay();
        document.addEventListener('mouseover', this.handleMouseOver);
        document.addEventListener('mouseout', this.handleMouseOut);
        document.addEventListener('click', this.handleClick);
        document.addEventListener('keydown', this.handleKeyPress);
        document.body.style.cursor = 'crosshair';
    }
    
    deactivate() {
        this.isActive = false;
        this.removeOverlay();
        this.removeHighlight();
        document.removeEventListener('mouseover', this.handleMouseOver);
        document.removeEventListener('mouseout', this.handleMouseOut);
        document.removeEventListener('click', this.handleClick);
        document.removeEventListener('keydown', this.handleKeyPress);
        document.body.style.cursor = '';
    }
    
    createOverlay() {
        this.overlay = document.createElement('div');
        this.overlay.className = 'image-downloader-overlay';
        this.overlay.style.pointerEvents = 'none'; // Allow mouse events to pass through
        document.body.appendChild(this.overlay);
    }
    
    removeOverlay() {
        if (this.overlay) {
            this.overlay.remove();
            this.overlay = null;
        }
    }
    
    handleMouseOver(event) {
        if (!this.isActive) return;
        const element = event.target;
        // Only highlight if not already highlighted
        if (this.currentHighlight !== element && this.hasImage(element)) {
            this.highlightElement(element);
        }
    }
    
    handleMouseOut(event) {
        if (!this.isActive) return;
        // Only remove highlight if leaving the highlighted element
        if (event.target === this.currentHighlight) {
            this.removeHighlight();
        }
    }
    
    handleClick(event) {
        if (!this.isActive) return;
        
        event.preventDefault();
        event.stopPropagation();
        
        const element = event.target;
        if (this.hasImage(element)) {
            this.downloadImage(element);
        }
    }
    
    handleKeyPress(event) {
        if (!this.isActive) return;
        
        // Exit on Escape key
        if (event.key === 'Escape') {
            this.deactivate();
        }
    }
    
    highlightElement(element) {
        this.removeHighlight();
        this.currentHighlight = element;
        element.classList.add('image-downloader-highlight');
    }
    
    removeHighlight() {
        if (this.currentHighlight) {
            this.currentHighlight.classList.remove('image-downloader-highlight');
            this.currentHighlight = null;
        }
    }
    
    hasImage(element) {
        // Check if element is an image
        if (element.tagName === 'IMG') return true;
        
        // Check if element has background image
        const style = window.getComputedStyle(element);
        const backgroundImage = style.backgroundImage;
        if (backgroundImage && backgroundImage !== 'none' && backgroundImage.includes('url')) return true;
        
        // Check if element contains an image as direct child
        const img = element.querySelector('img');
        if (img) return true;
        
        // Check for SVG elements
        if (element.tagName === 'SVG' || element.closest('svg')) return true;
        
        // Check for video elements (poster or video itself)
        if (element.tagName === 'VIDEO') return true;
        
        // Check for canvas elements
        if (element.tagName === 'CANVAS') return true;
        
        return false;
    }
    
    async downloadImage(element) {
        try {
            let imageUrl = null;
            let filename = 'downloaded_image';
            
            // Handle IMG elements
            if (element.tagName === 'IMG') {
                imageUrl = element.src || element.currentSrc;
                filename = this.getFilenameFromUrl(imageUrl) || 'image.jpg';
            }
            // Handle background images
            else {
                const style = window.getComputedStyle(element);
                const backgroundImage = style.backgroundImage;
                if (backgroundImage && backgroundImage !== 'none') {
                    const urlMatch = backgroundImage.match(/url\(["']?([^"')]+)["']?\)/);
                    if (urlMatch) {
                        imageUrl = urlMatch[1];
                        filename = this.getFilenameFromUrl(imageUrl) || 'background_image.jpg';
                    }
                }
            }
            
            // Handle nested IMG elements
            if (!imageUrl) {
                const img = element.querySelector('img');
                if (img) {
                    imageUrl = img.src || img.currentSrc;
                    filename = this.getFilenameFromUrl(imageUrl) || 'nested_image.jpg';
                }
            }
            
            // Handle SVG elements
            if (!imageUrl && (element.tagName === 'SVG' || element.closest('svg'))) {
                const svg = element.tagName === 'SVG' ? element : element.closest('svg');
                imageUrl = this.svgToDataUrl(svg);
                filename = 'svg_image.svg';
            }
            
            // Handle VIDEO elements
            if (!imageUrl && element.tagName === 'VIDEO') {
                if (element.poster) {
                    imageUrl = element.poster;
                    filename = this.getFilenameFromUrl(imageUrl) || 'video_poster.jpg';
                }
            }
            
            // Handle CANVAS elements
            if (!imageUrl && element.tagName === 'CANVAS') {
                imageUrl = element.toDataURL();
                filename = 'canvas_image.png';
            }
            
            if (imageUrl) {
                try {
                    await this.triggerDownload(imageUrl, filename);
                    this.showDownloadSuccess(element);
                } catch (error) {
                    // If error is invalid filename, retry with generic name
                    if (error.message && error.message.toLowerCase().includes('invalid filename')) {
                        try {
                            await this.triggerDownload(imageUrl, 'download_filename');
                            this.showDownloadSuccess(element);
                        } catch (err2) {
                            this.showDownloadError('Download failed: ' + err2.message);
                        }
                    } else {
                        this.showDownloadError('Download failed: ' + error.message);
                    }
                }
            } else {
                this.showDownloadError('No image found in this element');
            }
        } catch (error) {
            console.error('Download failed:', error);
            this.showDownloadError('Download failed: ' + error.message);
        }
    }
    
    svgToDataUrl(svgElement) {
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgElement);
        return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgString)));
    }
    
    getFilenameFromUrl(url) {
        if (!url) return null;
        try {
            const urlObj = new URL(url, window.location.href);
            const pathname = urlObj.pathname;
            const filename = pathname.substring(pathname.lastIndexOf('/') + 1);
            return filename || null;
        } catch (e) {
            return null;
        }
    }
    
    async triggerDownload(url, filename) {
        // Send message to background script to handle download
        return new Promise((resolve, reject) => {
            chrome.runtime.sendMessage({
                action: 'download',
                url: url,
                filename: filename
            }, (response) => {
                if (response && response.success) {
                    resolve();
                } else {
                    reject(new Error(response ? response.error : 'Download failed'));
                }
            });
        });
    }
    
    showDownloadSuccess(element) {
        this.showNotification('✅ Image downloaded successfully!', 'success');
    }
    
    showDownloadError(message) {
        this.showNotification('❌ ' + message, 'error');
    }
    
    showNotification(message, type) {
        const notification = document.createElement('div');
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed !important;
            top: 20px !important;
            right: 20px !important;
            background: ${type === 'success' ? '#4caf50' : '#f44336'} !important;
            color: white !important;
            padding: 12px 20px !important;
            border-radius: 6px !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            font-size: 14px !important;
            font-weight: 500 !important;
            z-index: 10001 !important;
            box-shadow: 0 4px 12px rgba(0,0,0,0.2) !important;
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.remove();
        }, 3000);
    }
}

// Initialize the image downloader
const imageDownloader = new ImageDownloader();