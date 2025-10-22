class ImageDownloader {
    constructor() {
        this.isActive = false;
        this.currentHighlight = null;
        this.overlay = null;
        this.elementInfo = null;
        
        // Bind event handlers
        this.handleMouseOver = this.handleMouseOver.bind(this);
        this.handleMouseOut = this.handleMouseOut.bind(this);
        this.handleClick = this.handleClick.bind(this);
        this.handleKeyPress = this.handleKeyPress.bind(this);
        this.handleMouseMove = this.handleMouseMove.bind(this);
        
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
        this.createElementInfo();
        document.addEventListener('mouseover', this.handleMouseOver);
        document.addEventListener('mouseout', this.handleMouseOut);
        document.addEventListener('mousemove', this.handleMouseMove);
        document.addEventListener('click', this.handleClick, true); // Use capture phase
        document.addEventListener('keydown', this.handleKeyPress);
        document.body.style.cursor = 'crosshair';
    }
    
    deactivate() {
        this.isActive = false;
        this.removeOverlay();
        this.removeElementInfo();
        this.removeHighlight();
        document.removeEventListener('mouseover', this.handleMouseOver);
        document.removeEventListener('mouseout', this.handleMouseOut);
        document.removeEventListener('mousemove', this.handleMouseMove);
        document.removeEventListener('click', this.handleClick, true);
        document.removeEventListener('keydown', this.handleKeyPress);
        document.body.style.cursor = '';
    }
    
    createOverlay() {
        this.overlay = document.createElement('div');
        this.overlay.className = 'image-downloader-overlay';
        this.overlay.style.pointerEvents = 'none';
        document.body.appendChild(this.overlay);
    }
    
    removeOverlay() {
        if (this.overlay) {
            this.overlay.remove();
            this.overlay = null;
        }
    }
    
    createElementInfo() {
        this.elementInfo = document.createElement('div');
        this.elementInfo.className = 'image-downloader-element-info';
        this.elementInfo.style.cssText = `
            position: fixed !important;
            bottom: 20px !important;
            right: 20px !important;
            background: rgba(0, 0, 0, 0.9) !important;
            color: white !important;
            padding: 10px !important;
            border-radius: 6px !important;
            font-family: Monaco, 'Courier New', monospace !important;
            font-size: 11px !important;
            line-height: 1.4 !important;
            z-index: 10002 !important;
            pointer-events: none !important;
            max-width: 300px !important;
            word-break: break-all !important;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3) !important;
            border: 1px solid rgba(255,255,255,0.2) !important;
            display: none !important;
        `;
        document.body.appendChild(this.elementInfo);
    }
    
    removeElementInfo() {
        if (this.elementInfo) {
            this.elementInfo.remove();
            this.elementInfo = null;
        }
    }
    
    updateElementInfo(element) {
        if (!this.elementInfo || !element) return;
        
        const tagName = element.tagName.toLowerCase();
        const id = element.id ? `#${element.id}` : '';
        const classes = element.className ? `.${element.className.toString().trim().split(/\s+/).join('.')}` : '';
        
        // Find all images related to this element
        const foundImages = this.findAllImages(element);
        const hasImage = foundImages.length > 0;
        const imageIcon = hasImage ? '🖼️ ' : '';
        
        // Get element path for better identification
        const path = this.getElementPath(element);
        
        let info = `${imageIcon}<strong>${tagName}${id}${classes}</strong>`;
        if (path.length > 0) {
            info += `<br><span style="opacity: 0.7;">${path}</span>`;
        }
        
        // Show found images info
        if (hasImage) {
            info += `<br><span style="color: #4caf50;">Found ${foundImages.length} image(s):</span>`;
            foundImages.slice(0, 3).forEach((img, index) => { // Limit to first 3 to avoid clutter
                const typeLabel = img.type.toUpperCase();
                const filename = img.filename || 'unknown';
                info += `<br><span style="color: #81c784; font-size: 10px;">  ${index + 1}. ${typeLabel}: ${filename}</span>`;
            });
            if (foundImages.length > 3) {
                info += `<br><span style="color: #81c784; font-size: 10px;">  ... and ${foundImages.length - 3} more</span>`;
            }
        }
        
        this.elementInfo.innerHTML = info;
        this.elementInfo.style.display = 'block';
    }
    
    getElementPath(element) {
        const path = [];
        let current = element.parentElement;
        let depth = 0;
        
        while (current && depth < 3) { // Limit depth to avoid too long paths
            const tagName = current.tagName.toLowerCase();
            const id = current.id ? `#${current.id}` : '';
            const className = current.className ? `.${current.className.toString().trim().split(/\s+/)[0]}` : '';
            path.unshift(`${tagName}${id}${className}`);
            current = current.parentElement;
            depth++;
        }
        
        return path.length > 0 ? path.join(' > ') : '';
    }
    
    handleMouseMove(event) {
        if (!this.isActive) return;
        
        // Get element at exact mouse position
        const elementAtPoint = document.elementFromPoint(event.clientX, event.clientY);
        if (elementAtPoint && elementAtPoint !== this.overlay) {
            this.updateElementInfo(elementAtPoint);
        }
    }
    
    handleMouseOver(event) {
        if (!this.isActive) return;
        
        // Stop event propagation to prevent parent elements from being selected
        event.stopPropagation();
        
        const element = event.target;
        
        // Skip our own overlay and info elements
        if (element === this.overlay || element === this.elementInfo) return;
        
        // Only highlight if not already highlighted
        if (this.currentHighlight !== element) {
            this.highlightElement(element);
            this.updateElementInfo(element);
        }
    }
    
    handleMouseOut(event) {
        if (!this.isActive) return;
        
        // Don't remove highlight when moving to child elements
        if (event.relatedTarget && this.currentHighlight && 
            this.currentHighlight.contains(event.relatedTarget)) {
            return;
        }
        
        // Only remove highlight if leaving the highlighted element
        if (event.target === this.currentHighlight) {
            this.removeHighlight();
            if (this.elementInfo) {
                this.elementInfo.style.display = 'none';
            }
        }
    }
    
    handleClick(event) {
        if (!this.isActive) return;
        
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        
        // Get the exact element at click position
        const element = document.elementFromPoint(event.clientX, event.clientY);
        
        if (element && element !== this.overlay && element !== this.elementInfo) {
            if (this.hasImage(element)) {
                this.downloadImage(element);
            } else {
                this.showDownloadError('No downloadable image found in this element');
            }
        }
        
        return false;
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
        
        // Skip highlighting our own elements
        if (element === this.overlay || element === this.elementInfo) return;
        
        this.currentHighlight = element;
        element.classList.add('image-downloader-highlight');
        
        // Ensure the element is visible and on top
        const originalPosition = element.style.position;
        const originalZIndex = element.style.zIndex;
        
        // Store original styles to restore later
        element.dataset.originalPosition = originalPosition;
        element.dataset.originalZIndex = originalZIndex;
    }
    
    removeHighlight() {
        if (this.currentHighlight) {
            this.currentHighlight.classList.remove('image-downloader-highlight');
            
            // Restore original styles
            if (this.currentHighlight.dataset.originalPosition !== undefined) {
                this.currentHighlight.style.position = this.currentHighlight.dataset.originalPosition;
                delete this.currentHighlight.dataset.originalPosition;
            }
            if (this.currentHighlight.dataset.originalZIndex !== undefined) {
                this.currentHighlight.style.zIndex = this.currentHighlight.dataset.originalZIndex;
                delete this.currentHighlight.dataset.originalZIndex;
            }
            
            this.currentHighlight = null;
        }
    }
    
    hasImage(element) {
        const images = this.findAllImages(element);
        return images.length > 0;
    }
    
    findAllImages(element) {
        const images = [];
        
        // Strategy 1: Check the element itself
        const selfImages = this.getImagesFromElement(element);
        images.push(...selfImages);
        
        // Strategy 2: Check all descendants (children, grandchildren, etc.)
        const descendants = element.querySelectorAll('img, svg, video, canvas, [style*="background-image"]');
        descendants.forEach(desc => {
            const descImages = this.getImagesFromElement(desc);
            images.push(...descImages);
        });
        
        // Strategy 3: Check siblings (same level elements)
        if (element.parentElement) {
            const siblings = element.parentElement.children;
            Array.from(siblings).forEach(sibling => {
                if (sibling !== element) {
                    const siblingImages = this.getImagesFromElement(sibling);
                    images.push(...siblingImages);
                    
                    // Also check sibling's immediate children
                    const siblingDescendants = sibling.querySelectorAll('img, svg, video, canvas, [style*="background-image"]');
                    siblingDescendants.forEach(desc => {
                        const descImages = this.getImagesFromElement(desc);
                        images.push(...descImages);
                    });
                }
            });
        }
        
        // Strategy 4: Check parent and parent's siblings (go up one level)
        if (element.parentElement && element.parentElement.parentElement) {
            const parentSiblings = element.parentElement.parentElement.children;
            Array.from(parentSiblings).forEach(parentSibling => {
                if (parentSibling !== element.parentElement) {
                    const parentSiblingImages = this.getImagesFromElement(parentSibling);
                    images.push(...parentSiblingImages);
                    
                    const parentSiblingDescendants = parentSibling.querySelectorAll('img, svg, video, canvas, [style*="background-image"]');
                    parentSiblingDescendants.forEach(desc => {
                        const descImages = this.getImagesFromElement(desc);
                        images.push(...descImages);
                    });
                }
            });
        }
        
        // Remove duplicates based on URL
        const uniqueImages = [];
        const seenUrls = new Set();
        
        images.forEach(img => {
            const url = img.url || img.src;
            if (url && !seenUrls.has(url)) {
                seenUrls.add(url);
                uniqueImages.push(img);
            }
        });
        
        return uniqueImages;
    }
    
    getImagesFromElement(element) {
        const images = [];
        
        // Check if element is an image
        if (element.tagName === 'IMG') {
            const src = element.src || element.currentSrc;
            if (src) {
                images.push({
                    type: 'img',
                    element: element,
                    url: src,
                    filename: this.getFilenameFromUrl(src) || 'image.jpg'
                });
            }
        }
        
        // Check if element has background image
        const style = window.getComputedStyle(element);
        const backgroundImage = style.backgroundImage;
        if (backgroundImage && backgroundImage !== 'none' && backgroundImage.includes('url')) {
            const urlMatch = backgroundImage.match(/url\(["']?([^"')]+)["']?\)/);
            if (urlMatch) {
                images.push({
                    type: 'background',
                    element: element,
                    url: urlMatch[1],
                    filename: this.getFilenameFromUrl(urlMatch[1]) || 'background_image.jpg'
                });
            }
        }
        
        // Check for SVG elements - FIXED: Create proper SVG blob instead of data URL
        if (element.tagName === 'SVG') {
            const svgBlobUrl = this.svgToBlobUrl(element);
            images.push({
                type: 'svg',
                element: element,
                url: svgBlobUrl,
                filename: this.generateFilename(element, 'svg') || 'svg_image.svg'
            });
        }
        
        // Check for video elements (poster or video itself)
        if (element.tagName === 'VIDEO' && element.poster) {
            images.push({
                type: 'video',
                element: element,
                url: element.poster,
                filename: this.getFilenameFromUrl(element.poster) || 'video_poster.jpg'
            });
        }
        
        // Check for canvas elements - Keep as data URL since canvas needs to be converted
        if (element.tagName === 'CANVAS') {
            images.push({
                type: 'canvas',
                element: element,
                url: element.toDataURL(),
                filename: 'canvas_image.png'
            });
        }
        
        return images;
    }
    
    async downloadImage(element) {
        try {
            // Find all images related to this element
            const foundImages = this.findAllImages(element);
            
            if (foundImages.length === 0) {
                this.showDownloadError('No images found in or around this element');
                return;
            }
            
            // If multiple images found, download the first one (or we could show a selection UI)
            const imageToDownload = foundImages[0];
            
            if (imageToDownload.url) {
                try {
                    await this.triggerDownload(imageToDownload.url, imageToDownload.filename);
                    this.showDownloadSuccess(element, foundImages.length);
                } catch (error) {
                    // If error is invalid filename, retry with generic name
                    if (error.message && error.message.toLowerCase().includes('invalid filename')) {
                        try {
                            const genericFilename = `download_${Date.now()}.${imageToDownload.filename.split('.').pop() || 'jpg'}`;
                            await this.triggerDownload(imageToDownload.url, genericFilename);
                            this.showDownloadSuccess(element, foundImages.length);
                        } catch (err2) {
                            this.showDownloadError('Download failed: ' + err2.message);
                        }
                    } else {
                        this.showDownloadError('Download failed: ' + error.message);
                    }
                }
            } else {
                this.showDownloadError('No valid image URL found');
            }
        } catch (error) {
            console.error('Download failed:', error);
            this.showDownloadError('Download failed: ' + error.message);
        }
    }
    
    // NEW METHOD: Create SVG blob URL instead of data URL to preserve vector format
    svgToBlobUrl(svgElement) {
        const serializer = new XMLSerializer();
        let svgString = serializer.serializeToString(svgElement);
        
        // Ensure SVG has proper XML declaration and namespace
        if (!svgString.includes('xmlns')) {
            svgString = svgString.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
        }
        
        // Create blob with proper SVG MIME type
        const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        return URL.createObjectURL(blob);
    }
    
    // NEW METHOD: Generate appropriate filename based on element and desired format
    generateFilename(element, defaultFormat) {
        let filename = '';
        
        // Try to get filename from element attributes
        if (element.getAttribute && element.getAttribute('data-filename')) {
            filename = element.getAttribute('data-filename');
        } else if (element.getAttribute && element.getAttribute('alt')) {
            filename = this.sanitizeFilename(element.getAttribute('alt'));
        } else if (element.getAttribute && element.getAttribute('title')) {
            filename = this.sanitizeFilename(element.getAttribute('title'));
        } else if (element.id) {
            filename = this.sanitizeFilename(element.id);
        }
        
        // If no good name found, generate timestamp-based name
        if (!filename) {
            filename = `image_${Date.now()}`;
        }
        
        // Ensure proper extension
        if (!filename.includes('.')) {
            filename += `.${defaultFormat}`;
        }
        
        return filename;
    }
    
    // NEW METHOD: Sanitize filename to remove invalid characters
    sanitizeFilename(name) {
        return name.replace(/[<>:"/\\|?*]/g, '_').trim();
    }
    
    // NEW METHOD: Determine file format from URL or content type
    getFileFormat(url, contentType = '') {
        if (!url) return null;
        
        // Check content type first
        if (contentType) {
            if (contentType.includes('svg')) return 'svg';
            if (contentType.includes('webp')) return 'webp';
            if (contentType.includes('avif')) return 'avif';
            if (contentType.includes('png')) return 'png';
            if (contentType.includes('jpeg') || contentType.includes('jpg')) return 'jpg';
            if (contentType.includes('gif')) return 'gif';
            if (contentType.includes('bmp')) return 'bmp';
            if (contentType.includes('tiff')) return 'tiff';
            if (contentType.includes('ico')) return 'ico';
        }
        
        // Fallback to URL extension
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
    
    // DEPRECATED: Keep for reference but no longer used for SVGs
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
    
    showDownloadSuccess(element, imageCount = 1) {
        const message = imageCount > 1 
            ? `✅ Image downloaded! (${imageCount} images found)` 
            : '✅ Image downloaded successfully!';
        this.showNotification(message, 'success');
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
            z-index: 10003 !important;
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