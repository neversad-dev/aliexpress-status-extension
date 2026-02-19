/**
 * Popup script for AliExpress Status Extension
 * Handles Excel export functionality
 */

document.addEventListener('DOMContentLoaded', async () => {
  const exportBtn = document.getElementById('exportBtn');
  const statusDiv = document.getElementById('status');
  const orderCountSpan = document.getElementById('orderCount');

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

  // Export button click handler
  exportBtn.addEventListener('click', async () => {
    exportBtn.disabled = true;
    exportBtn.classList.add('loading');
    showStatus('Collecting order data...', 'info');

    try {
      // Request order data from content script
      const result = await chrome.tabs.sendMessage(tab.id, { action: 'exportOrders' });

      if (result && result.success) {
        // Generate Excel file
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

    // Create CSV content (Excel can open CSV files)
    let csv = '\uFEFF'; // UTF-8 BOM for proper Excel encoding
    
    // Header row
    csv += '"Order ID","Tracking","Status"\r\n';
    
    // Data rows
    orders.forEach(order => {
      const orderId = escapeCsv(order.orderId || 'N/A');
      const tracking = escapeCsv(order.tracking || 'N/A');
      const status = escapeCsv(order.status || 'N/A');
      csv += `"${orderId}","${tracking}","${status}"\r\n`;
    });

    // Create blob and download
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aliexpress_orders_${getDateString()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Escape CSV special characters
   */
  function escapeCsv(value) {
    if (!value) return 'N/A';
    // Convert to string and remove any quotes, commas, newlines
    let str = String(value).trim();
    // Remove quotes and escape if needed
    str = str.replace(/"/g, '""');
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