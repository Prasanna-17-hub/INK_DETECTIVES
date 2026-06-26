document.addEventListener('DOMContentLoaded', () => {
    // --- 1. DOM Elements ---
    // Tab Selectors
    const tabWorkspaceBtn = document.getElementById('tab-workspace-btn');
    const tabHistoryBtn = document.getElementById('tab-history-btn');
    const workspaceView = document.getElementById('workspace-view');
    const historyView = document.getElementById('history-view');

    // Workspace Components
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('file-input');
    const uploadSection = document.getElementById('upload-section');
    const resultSection = document.getElementById('result-section');
    const imagePreview = document.getElementById('image-preview');
    const processBtn = document.getElementById('process-btn');
    const clearBtn = document.getElementById('clear-btn');
    const outputBox = document.getElementById('output-box');
    const btnText = document.querySelector('#process-btn .btn-text');
    const spinner = document.querySelector('#process-btn .spinner');
    const errorMessage = document.getElementById('error-message');
    const copyBtn = document.getElementById('copy-btn');

    // Confidence Components
    const confidenceContainer = document.getElementById('confidence-container');
    const confidenceText = document.getElementById('confidence-text');
    const confidenceBadge = document.getElementById('confidence-badge');
    const confidenceFill = document.getElementById('confidence-fill');
    const detailedBreakdown = document.getElementById('detailed-breakdown');
    const tokenGrid = document.getElementById('token-grid');

    // History Components
    const historyList = document.getElementById('history-list');
    const historyEmpty = document.getElementById('history-empty');
    const clearHistoryBtn = document.getElementById('clear-history-btn');

    let currentFile = null;
    let history = JSON.parse(localStorage.getItem('ink_ocr_history')) || [];

    // --- 2. Tab Navigation ---
    tabWorkspaceBtn.addEventListener('click', () => {
        tabWorkspaceBtn.classList.add('active');
        tabHistoryBtn.classList.remove('active');
        workspaceView.classList.remove('hidden');
        historyView.classList.add('hidden');
    });

    tabHistoryBtn.addEventListener('click', () => {
        tabHistoryBtn.classList.add('active');
        tabWorkspaceBtn.classList.remove('active');
        historyView.classList.remove('hidden');
        workspaceView.classList.add('hidden');
        renderHistory();
    });

    // --- 3. Upload Event Listeners ---
    uploadArea.addEventListener('click', () => fileInput.click());

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        uploadArea.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        uploadArea.addEventListener(eventName, () => uploadArea.classList.add('drag-over'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        uploadArea.addEventListener(eventName, () => uploadArea.classList.remove('drag-over'), false);
    });

    uploadArea.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        handleFiles(dt.files);
    });

    fileInput.addEventListener('change', function () {
        handleFiles(this.files);
    });

    function handleFiles(files) {
        if (files.length === 0) return;
        const file = files[0];

        if (!file.type.match('image/jpeg') && !file.type.match('image/png')) {
            showError("Please upload a valid JPG or PNG image.");
            return;
        }

        currentFile = file;
        hideError();

        const reader = new FileReader();
        reader.onload = (e) => {
            imagePreview.src = e.target.result;
            uploadSection.classList.add('hidden');
            resultSection.classList.remove('hidden');
            resetOutput();
        };
        reader.readAsDataURL(file);
    }

    // --- 4. API Request Trigger ---
    processBtn.addEventListener('click', async () => {
        if (!currentFile) return;

        setLoading(true);
        hideError();
        resetOutput();

        const formData = new FormData();
        formData.append('file', currentFile);

        try {
            const response = await fetch('http://localhost:8000/predict', {
                method: 'POST',
                body: formData,
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Server error occurred");
            }

            displayResult(data);

            // Compress to thumbnail and save to history
            createThumbnail(currentFile, (thumbUrl) => {
                const historyEntry = {
                    id: Date.now(),
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date().toLocaleDateString(),
                    text: data.corrected_text || data.extracted_text,
                    confidence: data.confidence,
                    confidence_level: data.confidence_level || 'Medium',
                    thumbnail: thumbUrl,
                    token_details: data.token_details || []
                };

                history.unshift(historyEntry);
                if (history.length > 50) history.pop();
                localStorage.setItem('ink_ocr_history', JSON.stringify(history));
            });

        } catch (error) {
            console.error("Error processing image:", error);
            showError(error.message || "Failed to connect to the backend server. Is it running?");
        } finally {
            setLoading(false);
        }
    });

    // --- 5. Thumbnail Image Compressor ---
    function createThumbnail(file, callback) {
        const reader = new FileReader();
        reader.onload = function (event) {
            const img = new Image();
            img.onload = function () {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 80;
                const MAX_HEIGHT = 80;
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > MAX_WIDTH) {
                        height *= MAX_WIDTH / width;
                        width = MAX_WIDTH;
                    }
                } else {
                    if (height > MAX_HEIGHT) {
                        width *= MAX_HEIGHT / height;
                        height = MAX_HEIGHT;
                    }
                }
                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // Convert to low-quality JPEG DataURL
                const dataUrl = canvas.toDataURL('image/jpeg', 0.5);
                callback(dataUrl);
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    }

    // --- 6. Helper Render Handlers ---
    function setLoading(isLoading) {
        if (isLoading) {
            processBtn.disabled = true;
            btnText.textContent = "Processing...";
            spinner.classList.remove('hidden');
        } else {
            processBtn.disabled = false;
            btnText.textContent = "Extract Text";
            spinner.classList.add('hidden');
        }
    }

    function displayResult(data) {
        const text = data.corrected_text || data.extracted_text || "";
        outputBox.innerHTML = `<span class="valid-text">${escapeHTML(text)}</span>`;

        if (data.confidence !== undefined) {
            const confidencePct = Math.round(data.confidence * 100);
            const level = (data.confidence_level || 'Medium').toLowerCase();

            confidenceText.textContent = `Confidence: ${confidencePct}%`;
            confidenceBadge.textContent = data.confidence_level || 'Medium';

            confidenceBadge.className = 'badge ' + level;
            confidenceFill.className = 'progress-bar-fill ' + level;

            confidenceContainer.classList.remove('hidden');
            setTimeout(() => {
                confidenceFill.style.width = `${confidencePct}%`;
            }, 50);

            // Detailed tokens breakdown
            if (data.token_details && data.token_details.length > 0) {
                tokenGrid.innerHTML = '';
                data.token_details.forEach(item => {
                    let levelClass = 'high';
                    if (item.score < 60) levelClass = 'low';
                    else if (item.score < 85) levelClass = 'medium';

                    const badge = document.createElement('div');
                    badge.className = `token-badge ${levelClass}`;

                    let displayText = item.text.replace('Ġ', '').trim() || '_';

                    badge.innerHTML = `
                        <span class="token-text">${escapeHTML(displayText)}</span>
                        <span class="token-score">${item.score}%</span>
                    `;
                    tokenGrid.appendChild(badge);
                });
                detailedBreakdown.classList.remove('hidden');
            } else {
                detailedBreakdown.classList.add('hidden');
            }
        } else {
            confidenceContainer.classList.add('hidden');
            detailedBreakdown.classList.add('hidden');
        }
    }

    function resetOutput() {
        outputBox.innerHTML = `<p class="placeholder-text">The extracted text will appear here...</p>`;
        confidenceContainer.classList.add('hidden');
        confidenceFill.style.width = '0%';
        detailedBreakdown.classList.add('hidden');
    }

    function showError(msg) {
        errorMessage.textContent = msg;
        errorMessage.classList.remove('hidden');
    }

    function hideError() {
        errorMessage.classList.add('hidden');
    }

    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g,
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag] || tag)
        );
    }

    // --- 7. Reset & Clear ---
    clearBtn.addEventListener('click', () => {
        currentFile = null;
        fileInput.value = "";
        uploadSection.classList.remove('hidden');
        resultSection.classList.add('hidden');
        hideError();
        resetOutput();
    });

    // --- 8. Copy to Clipboard ---
    copyBtn.addEventListener('click', () => {
        const textToCopy = outputBox.innerText;
        if (textToCopy && !outputBox.querySelector('.placeholder-text')) {
            navigator.clipboard.writeText(textToCopy).then(() => {
                const originalSvg = copyBtn.innerHTML;
                copyBtn.innerHTML = `
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                    </svg>
                `;
                setTimeout(() => {
                    copyBtn.innerHTML = originalSvg;
                }, 2000);
            }).catch(err => {
                console.error("Could not copy text:", err);
            });
        }
    });

    // --- 9. History Manager Rendering ---
    function renderHistory() {
        if (history.length === 0) {
            historyEmpty.classList.remove('hidden');
            historyList.classList.add('hidden');
            return;
        }

        historyEmpty.classList.add('hidden');
        historyList.classList.remove('hidden');
        historyList.innerHTML = '';

        history.forEach(item => {
            const confidencePct = Math.round(item.confidence * 100);
            const level = item.confidence_level.toLowerCase();

            const card = document.createElement('div');
            card.className = 'history-item';
            card.innerHTML = `
                <div class="history-thumb">
                    <img src="${item.thumbnail}" alt="Thumb">
                </div>
                <div class="history-info">
                    <div class="history-text">${escapeHTML(item.text)}</div>
                    <div class="history-meta">Processed: ${item.timestamp}</div>
                </div>
                <span class="history-badge badge ${level}">${confidencePct}%</span>
                <div class="history-item-actions">
                    <button class="btn-restore" title="Restore this result to Workspace">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="15 3 21 3 21 9" />
                            <polyline points="9 21 3 21 3 15" />
                            <line x1="21" y1="3" x2="14" y2="10" />
                            <line x1="3" y1="21" x2="10" y2="14" />
                        </svg>
                    </button>
                    <button class="btn-del" title="Delete record">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                    </button>
                </div>
            `;

            // Bind restore handler
            card.querySelector('.btn-restore').addEventListener('click', () => {
                restoreHistoryItem(item);
            });

            // Bind delete handler
            card.querySelector('.btn-del').addEventListener('click', () => {
                deleteHistoryItem(item.id);
            });

            historyList.appendChild(card);
        });
    }

    function restoreHistoryItem(item) {
        // Load item data into Workspace View
        uploadSection.classList.add('hidden');
        resultSection.classList.remove('hidden');
        imagePreview.src = item.thumbnail; // Shows the compressed thumbnail as preview fallback

        const mockData = {
            extracted_text: item.text,
            corrected_text: item.text,
            confidence: item.confidence,
            confidence_level: item.confidence_level,
            token_details: item.token_details || []
        };
        displayResult(mockData);

        // Switch to Workspace tab
        tabWorkspaceBtn.click();
    }

    function deleteHistoryItem(id) {
        history = history.filter(x => x.id !== id);
        localStorage.setItem('ink_ocr_history', JSON.stringify(history));
        renderHistory();
    }

    clearHistoryBtn.addEventListener('click', () => {
        if (confirm("Are you sure you want to clear all history logs?")) {
            history = [];
            localStorage.removeItem('ink_ocr_history');
            renderHistory();
        }
    });
});
