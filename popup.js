/**
 * Popup script for AliExpress Status Extension
 * Handles Excel export functionality and translation dictionary
 */

document.addEventListener('DOMContentLoaded', async () => {
  console.log('Popup loaded');
  
  const exportBtn = document.getElementById('exportBtn');
  const translationsBtn = document.getElementById('translationsBtn');
  const statusDiv = document.getElementById('status');
  const orderCountSpan = document.getElementById('orderCount');
  const modal = document.getElementById('translationModal');
  const closeModalBtn = document.getElementById('closeModal');
  const saveTranslationsBtn = document.getElementById('saveTranslationsBtn');
  const clearAllBtn = document.getElementById('clearAllBtn');
  const copyAllBtn = document.getElementById('copyAllBtn');
  const translationEditor = document.getElementById('translationEditor');
  const lineCount = document.getElementById('lineCount');

  // Get current tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  // Check if we're on AliExpress
  if (!tab.url.includes('aliexpress.com')) {
    showStatus('Please open an AliExpress orders page', 'error');
    exportBtn.disabled = true;
    return;
  }

  // Get order count
  try {
    const result = await chrome.tabs.sendMessage(tab.id, { action: 'getOrderCount' });
    if (result && result.count !== undefined) {
      orderCountSpan.textContent = result.count;
    }
  } catch (error) {
    console.error('Error getting order count:', error);
    orderCountSpan.textContent = '0';
  }

  // Update line count on input
  translationEditor.addEventListener('input', updateLineCount);

  // Export button click handler
  exportBtn.addEventListener('click', async () => {
    console.log('Export button clicked');
    exportBtn.disabled = true;
    exportBtn.classList.add('loading');
    showStatus('Collecting order data...', 'info');

    try {
      const result = await chrome.tabs.sendMessage(tab.id, { action: 'exportOrders' });

      if (result && result.success) {
        generateExcel(result.data);
        showStatus(`Successfully exported ${result.data.length} orders!`, 'success');
      } else {
        showStatus(result.error || 'Failed to collect order data', 'error');
      }
    } catch (error) {
      console.error('Export error:', error);
      showStatus('Error: ' + error.message, 'error');
    } finally {
      exportBtn.disabled = false;
      exportBtn.classList.remove('loading');
    }
  });

  // Translations button click handler
  translationsBtn.addEventListener('click', async () => {
    console.log('Translation button clicked');
    try {
      await loadTranslationsToEditor();
      modal.classList.add('active');
      console.log('Modal should be visible now');
    } catch (error) {
      console.error('Error opening translations:', error);
      showToast('Error opening editor: ' + error.message, 'warning');
    }
  });

  // Close modal handlers
  closeModalBtn.addEventListener('click', () => {
    console.log('Close button clicked');
    modal.classList.remove('active');
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      console.log('Modal background clicked');
      modal.classList.remove('active');
    }
  });

  // Save translations handler
  saveTranslationsBtn.addEventListener('click', async () => {
    console.log('Save button clicked');
    await saveTranslationsFromEditor();
  });

  // Clear all handler
  clearAllBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all translations? This cannot be undone.')) {
      translationEditor.value = '';
      updateLineCount();
      showToast('Editor cleared', 'info');
    }
  });

  // Copy all handler
  copyAllBtn.addEventListener('click', () => {
    translationEditor.select();
    document.execCommand('copy');
    showToast('All translations copied to clipboard!');
  });

  /**
   * Update line count
   */
  function updateLineCount() {
    const text = translationEditor.value;
    const lines = text.split('\n').filter(line => {
      const trimmed = line.trim();
      return trimmed && trimmed.includes(' - ');
    });
    lineCount.textContent = lines.length;
  }

  /**
   * Load translations into editor
   */
  async function loadTranslationsToEditor() {
    console.log('Loading translations to editor...');
    try {
      const storage = await chrome.storage.local.get(['customTranslations']);
      console.log('Storage result:', storage);
      const translations = storage.customTranslations || {};
      
      // Convert translations object to text format
      const lines = Object.entries(translations).map(([eng, ukr]) => `${eng} - ${ukr}`);
      translationEditor.value = lines.join('\n');
      updateLineCount();
      console.log('Translations loaded:', lines.length, 'lines');
    } catch (error) {
      console.error('Error loading translations:', error);
      throw error;
    }
  }

  /**
   * Save translations from editor
   */
  async function saveTranslationsFromEditor() {
    console.log('Saving translations...');
    const text = translationEditor.value;
    const lines = text.split('\n');
    const translations = {};
    let errorCount = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      // Skip empty lines
      if (!line) continue;
      
      // Check if line contains separator
      if (!line.includes(' - ')) {
        errorCount++;
        continue;
      }
      
      // Split by first occurrence of " - "
      const separatorIndex = line.indexOf(' - ');
      const english = line.substring(0, separatorIndex).trim();
      const ukrainian = line.substring(separatorIndex + 3).trim();
      
      // Validate both parts exist
      if (english && ukrainian) {
        translations[english] = ukrainian;
      } else {
        errorCount++;
      }
    }

    console.log('Translations to save:', translations);

    // Save to storage
    try {
      await chrome.storage.local.set({ customTranslations: translations });
      console.log('Translations saved to storage');
    } catch (error) {
      console.error('Error saving to storage:', error);
      showToast('Error saving translations: ' + error.message, 'warning');
      return;
    }

    // Notify content script
    try {
      await chrome.tabs.sendMessage(tab.id, { 
        action: 'updateTranslations', 
        translations: translations 
      });
      console.log('Content script notified');
    } catch (error) {
      console.log('Content script not ready:', error);
    }

    // Update count
    updateLineCount();

    // Show result
    if (errorCount > 0) {
      showToast(`✓ Saved ${Object.keys(translations).length} translations (${errorCount} lines skipped)`, 'warning');
    } else {
      showToast(`✓ Saved ${Object.keys(translations).length} translations!`);
    }
  }

  /**
   * Show toast notification
   */
  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    
    if (type === 'warning') {
      toast.style.background = '#ffc107';
      toast.style.color = '#000';
    } else if (type === 'info') {
      toast.style.background = '#17a2b8';
    }
    
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'slideIn 0.3s ease reverse';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  /**
   * Show status message
   */
  function showStatus(message, type) {
    statusDiv.textContent = message;
    statusDiv.className = `status-message ${type}`;
    
    if (type === 'success') {
      setTimeout(() => {
        statusDiv.style.display = 'none';
      }, 5000);
    }
  }

  /**
   * Generate Excel file from order data
   */
  function generateExcel(orders) {
    if (!orders || orders.length === 0) {
      showStatus('No orders to export', 'error');
      return;
    }

    let csv = '\uFEFF';
    csv += 'Order ID\tTracking\tStatus\tLast Update\tSub-Status\n';
    
    orders.forEach(order => {
      const orderId = cleanCsvValue(order.orderId || 'N/A');
      const tracking = cleanCsvValue(order.tracking || 'N/A');
      const status = cleanCsvValue(order.status || 'N/A');
      const lastUpdate = cleanCsvValue(order.lastUpdate || 'N/A');
      const subStatus = cleanCsvValue(order.subStatus || 'N/A');
      csv += `${orderId}\t${tracking}\t${status}\t${lastUpdate}\t${subStatus}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aliexpress_orders_${getDateString()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Clean CSV value
   */
  function cleanCsvValue(value) {
    if (!value || value === 'N/A') return 'N/A';
    let str = String(value).trim();
    str = str.replace(/[\"\,\t\n\r]/g, ' ');
    return str;
  }

  /**
   * Get formatted date string for filename
   */
  function getDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${year}${month}${day}_${hours}${minutes}`;
  }
});