document.addEventListener('DOMContentLoaded', function() {
    const toggleBtn = document.getElementById('toggleBtn');
    const status = document.getElementById('status');
    
    // Get current tab and check if selection mode is active
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'getStatus' }, function(response) {
            if (response && response.active) {
                toggleBtn.textContent = 'Exit Selection Mode';
                toggleBtn.classList.add('active');
                status.textContent = 'Selection mode active';
            }
        });
    });
    
    toggleBtn.addEventListener('click', function() {
        chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
            chrome.tabs.sendMessage(tabs[0].id, { action: 'toggle' }, function(response) {
                if (response) {
                    if (response.active) {
                        toggleBtn.textContent = 'Exit Selection Mode';
                        toggleBtn.classList.add('active');
                        status.textContent = 'Selection mode active';
                    } else {
                        toggleBtn.textContent = 'Start Selection Mode';
                        toggleBtn.classList.remove('active');
                        status.textContent = 'Selection mode inactive';
                    }
                }
            });
        });
    });
});