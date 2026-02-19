/**
 * AliExpress At-a-Glance Status Extension
 * 
 * Adds visible shipment status badges to AliExpress order cards
 * without requiring hover over "Track Order" button.
 */

(function() {
  'use strict';

  // ============================================================================
  // Configuration
  // ============================================================================

  const CONFIG = {
    // Enable/disable debug logging
    DEBUG: false,
    
    // Selectors for AliExpress DOM elements
    SELECTORS: {
      orderWrap: '.order-wrap, [class*="order-wrap"], #root',
      orderItem: '.order-item',
      statusText: '.order-item-header-status-text, [class*="status-text"], [class*="StatusText"]',
      statusHeader: '.order-item-header-status, [class*="header-status"]',
      headerRight: '.order-item-header-right, [class*="header-right"]',
      header: '.order-item-header, [class*="header"]',
      orderContent: '.order-content, [class*="order-content"]'
    },
    
    // Timing configuration
    TIMING: {
      initialDelay: 1000,
      retryInterval: 500,
      debounceDelay: 500,
      navigationDelay: 1000
    },
    
    // Data attribute to mark processed cards
    PROCESSED_ATTR: 'data-ae-status-processed',
    
    // Badge CSS class prefix
    BADGE_CLASS: 'ae-status-badge'
  };

  // Status text patterns mapped to CSS classes
  const STATUS_PATTERNS = [
    // Problem/Error (HIGHEST PRIORITY - check first)
    { 
      patterns: [
        'your package delivery was unsuccessful',
        'abnormal status',
        'abnormal delivery',
        'package contains items that may be for commercial use',
        'shipment canceled',
        'shipment cancelled',
        'order has been cancelled',
        'seller canceled the order',
        'declaration data error',
        'delayed in customs due to lack of documentation',
        'import clearance failure',
        'info problem',
        'china return',
        'returned',
        'returned parcel is signed by seller',
        'returned item (returned to sender)',
        'returned item',
        'returned to lodger',
        'returned to sender',
        'unreachable return',
        'undeliverable item, has been returned to shipper',
        'undeliverable item',
        'successful sign from demeticwarehouse',
        'parcel has been destroyed',
        'parcel has been destroyed in return warehouse',
        'parcel will be destroyed due to customs clearance failure',
        'parcel will be destroyed',
        'depart from local delivery office failure',
        'package not accepted by local delivery company',
        'abnormal electronic shipment info received by import customs',
        'contraband goods',
        'restricted goods',
        'awaiting payment',
        'failed to clear at import customs',
        'parcel will be return due to customs clearance failure',
        'delivery attempt',
        'delivery failed'
      ], 
      class: 'status-problem' 
    },
    // Delivered/Completed
    { patterns: ['delivered', 'completed', 'processed'], class: 'status-delivered' },
    // Customs complete - Blue
    { patterns: ['customs complete', 'cleared customs', 'customs cleared'], class: 'status-customs' },
    // To ship - Purple
    { patterns: ['to ship'], class: 'status-toship' },
    // In Transit
    { patterns: ['in transit', 'shipped', 'shipping', 'on the way'], class: 'status-transit' },
    // Arrived
    { patterns: ['arrived in country', 'arrived', 'arrival'], class: 'status-arrived' },
    // Awaiting
    { patterns: ['awaiting shipment', 'awaiting', 'to pay', 'pending'], class: 'status-awaiting' }
  ];

  // ============================================================================
  // Utility Functions
  // ============================================================================

  /**
   * Log a debug message if debugging is enabled
   * @param {...any} args - Arguments to log
   */
  function debug(...args) {
    if (CONFIG.DEBUG) {
      console.log('[AliExpress Status]', ...args);
    }
  }

  /**
   * Normalize text for comparison (lowercase, trimmed)
   * @param {string} text - Text to normalize
   * @returns {string} Normalized text
   */
  function normalizeText(text) {
    return (text || '').toLowerCase().trim();
  }

  /**
   * Check if order status indicates it's completed
   * @param {string} cssClass - Status CSS class
   * @returns {boolean} True if completed
   */
  function isCompletedStatus(cssClass) {
    return cssClass === 'status-delivered';
  }

  /**
   * Get order ID from card
   * @param {Element} card - Order card element
   * @returns {string|null} Order ID or null
   */
  function getOrderId(card) {
    if (!card) return null;

    try {
      // Look for order ID in links
      const orderLink = card.querySelector('a[href*="order"], a[href*="detail"]');
      if (orderLink) {
        const href = orderLink.getAttribute('href');
        if (href) {
          // Extract orderId from URL
          const orderIdMatch = href.match(/[?&](?:orderId|tradeOrderId)=([0-9]+)/i);
          if (orderIdMatch && orderIdMatch[1]) {
            return orderIdMatch[1];
          }
        }
      }

      // Try to extract order ID from text
      const cardText = card.textContent || '';
      const orderIdMatch = cardText.match(/order[_\s#:]*([0-9]{8,})/i);
      if (orderIdMatch && orderIdMatch[1]) {
        return orderIdMatch[1];
      }
    } catch (error) {
      debug('Error getting order ID:', error);
    }

    return null;
  }

  /**
   * Get tracking page URL from order ID
   * @param {string} orderId - Order ID
   * @returns {string|null} Tracking page URL or null
   */
  function getTrackingPageUrl(orderId) {
    if (!orderId) return null;
    return `https://www.aliexpress.com/p/tracking/index.html?tradeOrderId=${orderId}`;
  }

  /**
   * Extract tracking number from tracking page HTML
   * @param {string} html - HTML content of tracking page
   * @returns {string|null} Tracking number or null
   */
  function extractTrackingNumber(html) {
    if (!html) {
      debug('No HTML provided to extractTrackingNumber');
      return null;
    }

    try {
      debug('Extracting tracking number from HTML, length:', html.length);

      // First, try direct HTML string search (most reliable for React-rendered content)
      // Look for the exact class name pattern - try multiple variations
      // Note: React might escape HTML entities, so we need to handle both cases
      const directPatterns = [
        // Exact class name match
        /logistic-info-v2--mailNoValue--X0fPzen[^>]*>([^<]+)</i,
        // Class name with escaped characters
        /logistic-info-v2--mailNoValue[^>]*>([^<]+)</i,
        // More flexible class matching
        /class="[^"]*logistic-info-v2--mailNoValue[^"]*"[^>]*>([^<]+)</i,
        /class="[^"]*mailNoValue[^"]*"[^>]*>([A-Z0-9]{8,20})</i,
        // Span with mailNo in class
        /<span[^>]*mailNoValue[^>]*>([A-Z0-9]{8,20})<\/span>/i,
        // Look for tracking number after "Tracking number:" label
        /Tracking number:?\s*[^<]*<[^>]*>([A-Z0-9]{8,20})</i,
        // Generic pattern: any alphanumeric 8-20 chars after mailNo
        /mailNo[^>]*>([A-Z0-9]{8,20})</i
      ];

      for (const pattern of directPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const text = match[1].trim();
          // Validate it looks like a tracking number (alphanumeric, 8-20 chars)
          if (text && text.match(/^[A-Z0-9]{8,20}$/i)) {
            debug('Found tracking number via direct HTML search with pattern:', pattern.toString(), 'value:', text);
            return text;
          }
        }
      }
      
      // Also try searching in the HTML with HTML entities decoded
      // React might render content that's escaped in the HTML string
      const decodedHtml = html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
      if (decodedHtml !== html) {
        debug('Trying with HTML entities decoded...');
        for (const pattern of directPatterns) {
          const match = decodedHtml.match(pattern);
          if (match && match[1]) {
            const text = match[1].trim();
            if (text && text.match(/^[A-Z0-9]{8,20}$/i)) {
              debug('Found tracking number in decoded HTML:', text);
              return text;
            }
          }
        }
      }

      // Try DOMParser approach
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      debug('Parsed tracking page HTML, looking for tracking number...');

      // Look for tracking number element - try multiple selectors
      const selectors = [
        '.logistic-info-v2--mailNoValue--X0fPzen',
        '[class*="mailNoValue"]',
        '[class*="logistic-info-v2--mailNoValue"]',
        '[class*="tracking-number"]',
        '[class*="trackingNumber"]'
      ];

      let trackingElement = null;
      for (const selector of selectors) {
        trackingElement = doc.querySelector(selector);
        if (trackingElement) {
          debug('Found tracking element with selector:', selector);
          break;
        }
      }

      if (trackingElement) {
        const trackingText = (trackingElement.textContent || '').trim();
        debug('Tracking element text content:', trackingText);
        
        if (trackingText && trackingText.length > 0) {
          // Tracking numbers are typically alphanumeric, 8-20 characters
          if (trackingText.match(/^[A-Z0-9]{8,20}$/i)) {
            debug('Extracted tracking number:', trackingText);
            return trackingText;
          }
        }
      }

      // Fallback: Search for tracking number patterns near "Tracking number:" text
      const trackingLabelPattern = /Tracking number:?\s*[^<]*<[^>]*>([A-Z0-9]{8,20})</i;
      const labelMatch = html.match(trackingLabelPattern);
      if (labelMatch && labelMatch[1]) {
        const text = labelMatch[1].trim();
        if (text.match(/^[A-Z0-9]{8,20}$/i)) {
          debug('Found tracking number near "Tracking number:" label:', text);
          return text;
        }
      }

      // Last resort: Search for any alphanumeric string that looks like a tracking number
      // in the context of tracking-related elements
      const contextPattern = /(?:mailNo|tracking|logistic)[^>]*>([A-Z0-9]{8,20})</i;
      const contextMatch = html.match(contextPattern);
      if (contextMatch && contextMatch[1]) {
        const text = contextMatch[1].trim();
        if (text.match(/^[A-Z0-9]{8,20}$/i)) {
          debug('Found tracking number via context pattern:', text);
          return text;
        }
      }

      // Very aggressive: Search for any pattern that looks like a tracking number
      // Format: 2 letters, 9 digits, 2 letters (e.g., AB123456789CD)
      const aggressivePattern = /([A-Z]{2}\d{9}[A-Z]{2})/;
      const aggressiveMatch = html.match(aggressivePattern);
      if (aggressiveMatch && aggressiveMatch[1]) {
        const text = aggressiveMatch[1].trim();
        debug('Found potential tracking number via aggressive pattern:', text);
        return text;
      }

      // Also try: any alphanumeric 10-15 chars (common tracking number length)
      const genericPattern = />([A-Z0-9]{10,15})</g;
      const genericMatches = [];
      let match;
      while ((match = genericPattern.exec(html)) !== null) {
        const text = match[1].trim();
        // Filter out common false positives (dates, IDs, etc.)
        if (text.match(/^[A-Z]{2,}\d+[A-Z]{2,}$/i) && !text.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i)) {
          genericMatches.push(text);
        }
      }
      if (genericMatches.length > 0) {
        debug('Found potential tracking numbers via generic pattern:', genericMatches);
        // Return the first one that looks most like a tracking number
        return genericMatches[0];
      }

      // Debug: search for any occurrence of tracking-related terms
      const mailNoIndex = html.indexOf('mailNo');
      const trackingIndex = html.indexOf('Tracking number');
      
      debug('Search results - mailNo index:', mailNoIndex, 'tracking index:', trackingIndex);
      
      if (mailNoIndex >= 0) {
        debug('Sample HTML around "mailNo":', 
          html.substring(Math.max(0, mailNoIndex - 200), 
                        Math.min(html.length, mailNoIndex + 500)));
      } else if (trackingIndex >= 0) {
        debug('Sample HTML around "Tracking number":', 
          html.substring(Math.max(0, trackingIndex - 200), 
                        Math.min(html.length, trackingIndex + 500)));
      } else {
        debug('Searching for any alphanumeric pattern that might be tracking number...');
        // Try to find any pattern that looks like a tracking number (e.g., AB123456789CD)
        const anyTrackingPattern = /([A-Z]{2}\d{9}[A-Z]{2})/;
        const anyMatch = html.match(anyTrackingPattern);
        if (anyMatch) {
          debug('Found potential tracking number pattern:', anyMatch[1]);
        }
      }
    } catch (error) {
      debug('Error parsing tracking page:', error);
    }

    return null;
  }

  /**
   * Extract latest tracking status from tracking page HTML
   * @param {string} html - HTML content of tracking page
   * @returns {string|null} Latest tracking status or null
   */
  function extractTrackingStatus(html) {
    if (!html) {
      debug('No HTML provided to extractTrackingStatus');
      return null;
    }

    try {
      debug('Extracting latest tracking status from tracking page HTML...');

      // Look for the first/latest tracking node title
      const patterns = [
        /logistic-info-v2--nodeTitle[^>]*>([^<]+)</i,
        /class="[^"]*logistic-info-v2--nodeTitle[^"]*"[^>]*>([^<]+)</i,
        /logistic-info-v2--node--[^>]*>[\s\S]*?logistic-info-v2--nodeTitle[^>]*>([^<]+)</i
      ];

      for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const text = match[1].trim();
          if (text && text.length > 0) {
            debug('Found tracking status via pattern:', text);
            return text;
          }
        }
      }

      // Try DOMParser approach
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      // Find the first tracking node (latest status)
      const nodeTitleElement = doc.querySelector('.logistic-info-v2--nodeTitle--2rejjVx') ||
                              doc.querySelector('[class*="logistic-info-v2--nodeTitle"]');
      
      if (nodeTitleElement) {
        const text = (nodeTitleElement.textContent || '').trim();
        if (text && text.length > 0) {
          debug('Found tracking status in nodeTitle element:', text);
          return text;
        }
      }
    } catch (error) {
      debug('Error extracting tracking status:', error);
    }

    return null;
  }

  /**
   * Extract estimated delivery date from tracking page HTML
   * @param {string} html - HTML content of tracking page
   * @returns {string|null} Estimated delivery date or null
   */
  function extractDeliveryDate(html) {
    if (!html) {
      debug('No HTML provided to extractDeliveryDate');
      return null;
    }

    try {
      debug('Extracting delivery date from tracking page HTML...');

      // First, try to find the arrival-time-v2--title element (most reliable)
      const arrivalTitlePatterns = [
        /arrival-time-v2--title[^>]*>[\s\S]*?<strong[^>]*>Delivery:\s*([^<]+)<\/strong>/i,
        /arrival-time-v2--title[^>]*>[\s\S]*?Delivery:\s*([A-Z][a-z]{2,3}\s+\d{1,2}\s*-\s*\d{1,2})/i,
        /class="[^"]*arrival-time-v2--title[^"]*"[^>]*>[\s\S]*?Delivery:\s*([A-Z][a-z]{2,3}\s+\d{1,2}\s*-\s*\d{1,2})/i
      ];

      for (const pattern of arrivalTitlePatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const text = match[1].trim();
          if (text && text.length > 0) {
            debug('Found delivery date via arrival-time-v2--title pattern:', text);
            return text;
          }
        }
      }

      // Look for the delivery date in <strong> tag with "Delivery:" text
      const patterns = [
        /<strong[^>]*>Delivery:\s*([^<]+)<\/strong>/i,
        /Delivery:\s*([A-Z][a-z]{2,3}\s+\d{1,2}\s*-\s*\d{1,2})/i,
        /<strong[^>]*data-spm-anchor-id[^>]*>Delivery:\s*([^<]+)<\/strong>/i
      ];

      for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const text = match[1].trim();
          if (text && text.length > 0) {
            debug('Found delivery date via pattern:', text);
            return text;
          }
        }
      }

      // Try DOMParser approach
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      // First try to find by class name
      const arrivalTitleElement = doc.querySelector('.arrival-time-v2--title--e0sXWcA') ||
                                 doc.querySelector('[class*="arrival-time-v2--title"]');
      
      if (arrivalTitleElement) {
        const text = (arrivalTitleElement.textContent || '').trim();
        if (text.includes('Delivery:')) {
          const dateMatch = text.match(/Delivery:\s*(.+)/i);
          if (dateMatch && dateMatch[1]) {
            const date = dateMatch[1].trim();
            debug('Found delivery date in arrival-time-v2--title element:', date);
            return date;
          }
        }
      }

      // Fallback: Look for strong element containing "Delivery:"
      const strongElements = doc.querySelectorAll('strong');
      for (const strong of strongElements) {
        const text = (strong.textContent || '').trim();
        if (text.includes('Delivery:')) {
          const dateMatch = text.match(/Delivery:\s*(.+)/i);
          if (dateMatch && dateMatch[1]) {
            const date = dateMatch[1].trim();
            debug('Found delivery date in strong element:', date);
            return date;
          }
        }
      }
    } catch (error) {
      debug('Error extracting delivery date:', error);
    }

    return null;
  }

  /**
   * Fetch tracking page and extract tracking number and delivery date
   * Uses iframe approach to wait for React to render
   * @param {string} trackingUrl - URL to tracking page
   * @param {Function} callback - Callback with {trackingNumber, deliveryDate} or null
   */
  function fetchTrackingPage(trackingUrl, callback) {
    if (!trackingUrl || !callback) {
      callback(null);
      return;
    }

    debug('Fetching tracking page:', trackingUrl);

    // Try iframe approach first (wait for React to render)
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.src = trackingUrl;
    
    document.body.appendChild(iframe);

    let attempts = 0;
    const maxAttempts = 20; // 4 seconds total
    const checkInterval = 200;

    const checkForContent = setInterval(() => {
      attempts++;

      try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!iframeDoc) {
          if (attempts >= maxAttempts) {
            clearInterval(checkForContent);
            if (iframe.parentNode) {
              document.body.removeChild(iframe);
            }
            debug('Iframe not accessible, trying direct fetch...');
            // Fallback to direct fetch
            fetchTrackingPageDirectly(trackingUrl, callback);
            return;
          }
          return;
        }

        // Look for the tracking number element in the iframe
        const trackingElement = iframeDoc.querySelector('.logistic-info-v2--mailNoValue--X0fPzen') ||
                               iframeDoc.querySelector('[class*="mailNoValue"]');
        
        // Look for latest tracking status (first node title)
        const statusElement = iframeDoc.querySelector('.logistic-info-v2--nodeTitle--2rejjVx') ||
                             iframeDoc.querySelector('[class*="logistic-info-v2--nodeTitle"]');
        
        // Look for delivery date element - try arrival-time-v2--title first
        const arrivalTitleElement = iframeDoc.querySelector('.arrival-time-v2--title--e0sXWcA') ||
                                    iframeDoc.querySelector('[class*="arrival-time-v2--title"]');
        
        const deliveryElement = arrivalTitleElement ?
          (arrivalTitleElement.querySelector('strong') || arrivalTitleElement) :
          (iframeDoc.querySelector('strong[data-spm-anchor-id*="tracking"]') ||
           Array.from(iframeDoc.querySelectorAll('strong')).find(el => 
             el.textContent && el.textContent.includes('Delivery:')
           ));
        
        const iframeHtml = iframeDoc.documentElement.outerHTML;
        const trackingNumber = trackingElement ? 
          (trackingElement.textContent || '').trim() : 
          extractTrackingNumber(iframeHtml);
        
        const trackingStatus = statusElement ?
          (statusElement.textContent || '').trim() :
          extractTrackingStatus(iframeHtml);
        
        const deliveryDate = deliveryElement ?
          (() => {
            const text = (deliveryElement.textContent || '').trim();
            const match = text.match(/Delivery:\s*(.+)/i);
            return match && match[1] ? match[1].trim() : null;
          })() :
          extractDeliveryDate(iframeHtml);
        
        if (trackingNumber && trackingNumber.match(/^[A-Z0-9]{8,20}$/i)) {
          clearInterval(checkForContent);
          if (iframe.parentNode) {
            document.body.removeChild(iframe);
          }
          debug('Found tracking data in iframe - tracking:', trackingNumber, 'status:', trackingStatus, 'delivery:', deliveryDate);
          callback({ trackingNumber, trackingStatus, deliveryDate });
          return;
        }

        // Also check iframe HTML directly if element not found
        if (!trackingNumber) {
          const extractedTracking = extractTrackingNumber(iframeHtml);
          const extractedStatus = extractTrackingStatus(iframeHtml);
          const extractedDelivery = extractDeliveryDate(iframeHtml);
          if (extractedTracking && extractedTracking.match(/^[A-Z0-9]{8,20}$/i)) {
            clearInterval(checkForContent);
            if (iframe.parentNode) {
              document.body.removeChild(iframe);
            }
            debug('Found tracking data in iframe HTML - tracking:', extractedTracking, 'status:', extractedStatus, 'delivery:', extractedDelivery);
            callback({ trackingNumber: extractedTracking, trackingStatus: extractedStatus, deliveryDate: extractedDelivery });
            return;
          }
        }

        if (attempts >= maxAttempts) {
          clearInterval(checkForContent);
          if (iframe.parentNode) {
            document.body.removeChild(iframe);
          }
          debug('Max attempts reached, trying direct fetch fallback...');
          fetchTrackingPageDirectly(trackingUrl, callback);
        }
      } catch (error) {
        // Cross-origin or other error
        if (attempts >= maxAttempts) {
          clearInterval(checkForContent);
          if (iframe.parentNode) {
            document.body.removeChild(iframe);
          }
          debug('Iframe access error, trying direct fetch:', error);
          fetchTrackingPageDirectly(trackingUrl, callback);
        }
      }
    }, checkInterval);
  }

  /**
   * Direct fetch fallback for tracking page
   */
  function fetchTrackingPageDirectly(trackingUrl, callback) {
    fetch(trackingUrl, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    })
    .then(response => {
      if (!response.ok) {
        debug('Failed to fetch tracking page:', response.status);
        callback(null);
        return;
      }
      return response.text();
    })
    .then(html => {
      if (!html) {
        callback(null);
        return;
      }

      debug('Tracking page HTML fetched directly, length:', html.length);

      // Extract tracking number, status, and delivery date
      const trackingNumber = extractTrackingNumber(html);
      const trackingStatus = extractTrackingStatus(html);
      const deliveryDate = extractDeliveryDate(html);
      callback({ trackingNumber, trackingStatus, deliveryDate });
    })
    .catch(error => {
      debug('Error fetching tracking page:', error);
      callback(null);
    });
  }

  /**
   * Check if an element is a top-level order item (not nested)
   * @param {Element} element - Element to check
   * @returns {boolean} True if top-level order item
   */
  function isTopLevelOrderItem(element) {
    if (!element || !element.classList || !element.classList.contains('order-item')) {
      return false;
    }
    
    // Check if nested inside another order-item
    let parent = element.parentElement;
    while (parent && parent !== document.body) {
      if (parent.classList && parent.classList.contains('order-item')) {
        return false;
      }
      if (parent.classList && parent.classList.contains('order-wrap')) {
        break;
      }
      if (parent.id === 'root') {
        break;
      }
      parent = parent.parentElement;
    }
    
    return true;
  }

  // ============================================================================
  // Status Extraction
  // ============================================================================

  /**
   * Map status text to CSS class using pattern matching
   * @param {string} statusText - Raw status text
   * @returns {string|null} CSS class name or null if no match
   */
  function mapStatusToClass(statusText) {
    const normalized = normalizeText(statusText);
    
    for (const { patterns, class: cssClass } of STATUS_PATTERNS) {
      for (const pattern of patterns) {
        if (normalized.includes(pattern)) {
          return cssClass;
        }
      }
    }
    
    return null;
  }



  /**
   * Extract status information from an order card
   * @param {Element} card - Order card element
   * @returns {{text: string, cssClass: string, trackingNumber?: string}|null} Status info or null
   */
  function extractStatusFromCard(card) {
    if (!card) return null;

    try {
      let statusText = null;
      let cssClass = null;

      // Primary: Look for status text element
      const statusTextElement = card.querySelector(CONFIG.SELECTORS.statusText);
      if (statusTextElement) {
        statusText = (statusTextElement.textContent || '').trim();
        if (statusText) {
          cssClass = mapStatusToClass(statusText) || 'status-awaiting';
          debug('Found status text:', statusText);
        }
      }

      // Fallback: Look in header status area
      if (!statusText) {
        const statusHeader = card.querySelector(CONFIG.SELECTORS.statusHeader);
        if (statusHeader) {
          statusText = (statusHeader.textContent || '').trim();
          if (statusText) {
            cssClass = mapStatusToClass(statusText) || 'status-awaiting';
          }
        }
      }

      // Last resort: Search entire card text
      if (!statusText) {
        const cardText = card.textContent || '';
        for (const { patterns, class: statusClass } of STATUS_PATTERNS) {
          for (const pattern of patterns) {
            if (normalizeText(cardText).includes(pattern)) {
              statusText = pattern;
              cssClass = statusClass;
              break;
            }
          }
          if (statusText) break;
        }
      }

      if (!statusText || !cssClass) {
        return null;
      }

      const result = { text: statusText, cssClass };
      return result;
    } catch (error) {
      debug('Error extracting status:', error);
    }

    return null;
  }

  // ============================================================================
  // Badge Creation and Injection
  // ============================================================================

  /**
   * Create a loading badge element
   * @returns {HTMLElement} Loading badge element
   */
  function createLoadingBadge() {
    const badge = document.createElement('div');
    badge.className = `${CONFIG.BADGE_CLASS} ${CONFIG.BADGE_CLASS}-loading`;
    badge.style.opacity = '0.7';
    badge.style.display = 'inline-flex';
    badge.style.alignItems = 'center';
    badge.style.gap = '4px';
    
    const spinner = document.createElement('span');
    spinner.className = `${CONFIG.BADGE_CLASS}-spinner`;
    spinner.textContent = '⏳';
    spinner.style.animation = 'spin 1s linear infinite';
    
    const text = document.createElement('span');
    text.textContent = 'Loading...';
    text.style.fontSize = '11px';
    
    badge.appendChild(spinner);
    badge.appendChild(text);

    return badge;
  }

  /**
   * Create a status badge element
   * @param {string} statusText - Status text to display
   * @param {string} cssClass - CSS class for styling
   * @returns {HTMLElement} Badge element
   */
  function createBadge(statusText, cssClass) {
    const badge = document.createElement('div');
    badge.className = CONFIG.BADGE_CLASS;
    
    // Create status text span with color
    const statusSpan = document.createElement('span');
    statusSpan.className = `${CONFIG.BADGE_CLASS}-status ${cssClass}`;
    statusSpan.textContent = statusText;
    badge.appendChild(statusSpan);
    
    return badge;
  }

  /**
   * Find the best insertion point for the badge in an order card
   * @param {Element} card - Order card element
   * @returns {Element|null} Insertion point element or null
   */
  function findInsertionPoint(card) {
    if (!card) return null;

    try {
      // Try header-right area first (best position)
      const headerRight = card.querySelector(CONFIG.SELECTORS.headerRight);
      if (headerRight) return headerRight;
      
      // Try header status area
      const headerStatus = card.querySelector(CONFIG.SELECTORS.statusHeader);
      if (headerStatus) return headerStatus;
      
      // Try header itself
      const header = card.querySelector(CONFIG.SELECTORS.header);
      if (header) return header;
    } catch (error) {
      debug('Error finding insertion point:', error);
    }

    // Fallback: use card itself
    return card;
  }

  /**
   * Ensure element is a flex container for proper badge alignment
   * @param {Element} element - Element to configure
   */
  function ensureFlexContainer(element) {
    if (!element) return;
    
    try {
      const style = window.getComputedStyle(element);
      if (style.display !== 'flex' && style.display !== 'inline-flex') {
        element.style.display = 'flex';
        element.style.alignItems = 'center';
        element.style.justifyContent = 'space-between';
      }
    } catch (error) {
      debug('Error configuring flex container:', error);
    }
  }

  /**
   * Process a single order card and inject badge if needed
   * @param {Element} card - Order card element
   */
  function processOrderCard(card) {
    if (!card) return;

    // Skip if already processed
    if (card.hasAttribute(CONFIG.PROCESSED_ATTR)) {
      return;
    }

    // Skip if badge already exists
    if (card.querySelector(`.${CONFIG.BADGE_CLASS}`)) {
      card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
      return;
    }

    try {
      // Extract status (and tracking number if not completed)
      const statusInfo = extractStatusFromCard(card);
      if (!statusInfo) {
        // Mark as processed even if no status found to avoid repeated checks
        card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
        return;
      }

      // Fetch tracking data for all orders to get the latest status
      const orderId = getOrderId(card);
      if (orderId) {
        // Fetch tracking data from tracking page first
        const trackingUrl = getTrackingPageUrl(orderId);
        if (trackingUrl) {
          debug('Fetching tracking page for order:', orderId);
          
          // Show loading indicator
          const insertionPoint = findInsertionPoint(card);
          let loadingBadge = null;
          if (insertionPoint) {
            ensureFlexContainer(insertionPoint);
            loadingBadge = createLoadingBadge();
            insertionPoint.appendChild(loadingBadge);
          }
          
          fetchTrackingPage(trackingUrl, (data) => {
            // Remove loading indicator
            if (loadingBadge && loadingBadge.parentNode) {
              loadingBadge.parentNode.removeChild(loadingBadge);
            }
            // Use tracking status if available, otherwise fall back to order page status
            const displayStatus = (data && data.trackingStatus) ? data.trackingStatus : statusInfo.text;
            const displayCssClass = (data && data.trackingStatus) ? 
              (mapStatusToClass(data.trackingStatus) || statusInfo.cssClass) : 
              statusInfo.cssClass;

            // Create main badge container (column layout)
            const badge = document.createElement('div');
            badge.className = CONFIG.BADGE_CLASS;
            
            // Create first row: delivery date + status badge
            const firstRow = document.createElement('div');
            firstRow.className = `${CONFIG.BADGE_CLASS}-row`;
            
            // Add delivery date to first row first (if available)
            if (data && data.deliveryDate) {
              const dateWrapper = document.createElement('div');
              dateWrapper.className = `${CONFIG.BADGE_CLASS}-delivery-date-wrapper`;
              
              const dateLabel = document.createElement('span');
              dateLabel.className = `${CONFIG.BADGE_CLASS}-label`;
              dateLabel.textContent = 'Est. delivery: ';
              
              const dateValue = document.createElement('span');
              dateValue.className = `${CONFIG.BADGE_CLASS}-value`;
              dateValue.textContent = data.deliveryDate;
              
              dateWrapper.appendChild(dateLabel);
              dateWrapper.appendChild(dateValue);
              firstRow.appendChild(dateWrapper);
              debug('Added delivery date to badge:', data.deliveryDate);
            }
            
            // Create status badge and add it to the right of delivery date
            const statusBadge = createBadge(displayStatus, displayCssClass);
            
            // Make status badge clickable - redirect to tracking page
            const statusSpan = statusBadge.querySelector(`.${CONFIG.BADGE_CLASS}-status`);
            if (statusSpan && trackingUrl) {
              statusSpan.style.cursor = 'pointer';
              statusSpan.title = `Click to view tracking details`;
              statusSpan.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                window.open(trackingUrl, '_blank');
                debug('Opening tracking page:', trackingUrl);
              });
            }
            
            firstRow.appendChild(statusBadge);
            
            badge.appendChild(firstRow);
            
            // Create second row: tracking number (if available)
            if (data && data.trackingNumber) {
              const secondRow = document.createElement('div');
              secondRow.className = `${CONFIG.BADGE_CLASS}-row`;
              
              const trackingWrapper = document.createElement('div');
              trackingWrapper.className = `${CONFIG.BADGE_CLASS}-tracking-wrapper`;
              
                  const trackingLabel = document.createElement('span');
                  trackingLabel.className = `${CONFIG.BADGE_CLASS}-label`;
                  trackingLabel.textContent = 'T/N: ';
              
              const trackingValue = document.createElement('span');
              trackingValue.className = `${CONFIG.BADGE_CLASS}-value`;
              trackingValue.textContent = data.trackingNumber;
              
              // Add copy button
              const copyButton = document.createElement('button');
              copyButton.className = `${CONFIG.BADGE_CLASS}-copy-btn`;
              copyButton.innerHTML = '📋';
              copyButton.title = 'Copy tracking number';
              copyButton.setAttribute('aria-label', 'Copy tracking number');
              copyButton.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                navigator.clipboard.writeText(data.trackingNumber).then(() => {
                  copyButton.innerHTML = '✓';
                  copyButton.title = 'Copied!';
                  setTimeout(() => {
                    copyButton.innerHTML = '📋';
                    copyButton.title = 'Copy tracking number';
                  }, 2000);
                  debug('Copied tracking number to clipboard:', data.trackingNumber);
                }).catch((err) => {
                  debug('Failed to copy tracking number:', err);
                  // Fallback for older browsers
                  const textArea = document.createElement('textarea');
                  textArea.value = data.trackingNumber;
                  textArea.style.position = 'fixed';
                  textArea.style.opacity = '0';
                  document.body.appendChild(textArea);
                  textArea.select();
                  try {
                    document.execCommand('copy');
                    copyButton.innerHTML = '✓';
                    copyButton.title = 'Copied!';
                    setTimeout(() => {
                      copyButton.innerHTML = '📋';
                      copyButton.title = 'Copy tracking number';
                    }, 2000);
                    debug('Copied tracking number using fallback method');
                  } catch (fallbackErr) {
                    debug('Fallback copy also failed:', fallbackErr);
                  }
                  document.body.removeChild(textArea);
                });
              });
              
              trackingWrapper.appendChild(trackingLabel);
              trackingWrapper.appendChild(trackingValue);
              trackingWrapper.appendChild(copyButton);
              secondRow.appendChild(trackingWrapper);
              badge.appendChild(secondRow);
              debug('Added tracking number to badge:', data.trackingNumber);
            }
            
            const insertionPointForBadge = findInsertionPoint(card);

            if (insertionPointForBadge) {
              ensureFlexContainer(insertionPointForBadge);
              insertionPointForBadge.appendChild(badge);
              card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
              debug('Added badge with status:', displayStatus);
            } else {
              debug('Could not find insertion point for card');
            }
          });
          return; // Don't create badge yet, wait for tracking data
        } else {
          debug('Could not construct tracking page URL');
        }
      }

      // Fallback: if tracking fetch fails or no order ID, use order page status
      const badge = createBadge(statusInfo.text, statusInfo.cssClass);
      
      // Make status badge clickable if we have a tracking URL
      const fallbackTrackingUrl = orderId ? getTrackingPageUrl(orderId) : null;
      if (fallbackTrackingUrl) {
        const statusSpan = badge.querySelector(`.${CONFIG.BADGE_CLASS}-status`);
        if (statusSpan) {
          statusSpan.style.cursor = 'pointer';
          statusSpan.title = `Click to view tracking details`;
          statusSpan.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            window.open(fallbackTrackingUrl, '_blank');
            debug('Opening tracking page:', fallbackTrackingUrl);
          });
        }
      }
      
      const insertionPoint = findInsertionPoint(card);

    if (insertionPoint) {
      ensureFlexContainer(insertionPoint);
      insertionPoint.appendChild(badge);
      card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
      debug('Added badge with fallback status:', statusInfo.text);
    } else {
      debug('Could not find insertion point for card');
    }
    } catch (error) {
      debug('Error processing order card:', error);
      // Mark as processed to avoid infinite retries
      card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
    }
  }

  // ============================================================================
  // Card Discovery
  // ============================================================================

  /**
   * Find and process all order cards on the page
   */
  function processAllOrderCards() {
    try {
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (!orderWrap) {
        debug('Order container not found');
        return;
      }

      // Find all order items and filter to top-level ones
      const allOrderItems = orderWrap.querySelectorAll(CONFIG.SELECTORS.orderItem);
      const topLevelItems = Array.from(allOrderItems).filter(isTopLevelOrderItem);
      
      debug(`Found ${topLevelItems.length} top-level order items`);

      if (topLevelItems.length > 0) {
        topLevelItems.forEach(processOrderCard);
        return;
      }

      // Fallback: look for order items by structure
      const orderContent = orderWrap.querySelector(CONFIG.SELECTORS.orderContent);
      if (orderContent) {
        const items = orderContent.querySelectorAll('> .order-item, > div.order-item');
        debug(`Found ${items.length} items via structure fallback`);
        items.forEach(processOrderCard);
      }
    } catch (error) {
      debug('Error processing order cards:', error);
    }
  }

  // ============================================================================
  // Initialization
  // ============================================================================

  /**
   * Wait for order container to appear and process cards
   */
  function waitForOrderContainer() {
    const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
    if (orderWrap) {
      debug('Order container detected');
      processAllOrderCards();
      // Start observing the orderWrap for changes
      setupMutationObserver().observe(orderWrap, {
        childList: true,
        subtree: true,
        attributes: false,
        characterData: false
      });
    } else {
      debug('Waiting for order container...');
      setTimeout(waitForOrderContainer, CONFIG.TIMING.retryInterval);
    }
  }

  /**
   * Setup MutationObserver for dynamic content
   * @returns {MutationObserver} Configured observer
   */
  function setupMutationObserver() {
    let processTimeout = null;
    let lastProcessTime = 0;
    const minProcessInterval = 1000; // Don't process more than once every 1 second

    return new MutationObserver((mutations) => {
      let shouldProcess = false;
      let hasUnprocessedItems = false;

      // First, check if there are any unprocessed items
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (orderWrap) {
        const allOrderItems = orderWrap.querySelectorAll(CONFIG.SELECTORS.orderItem);
        const unprocessedItems = Array.from(allOrderItems).filter(item => 
          !item.hasAttribute(CONFIG.PROCESSED_ATTR) && 
          !item.querySelector(`.${CONFIG.BADGE_CLASS}`) &&
          isTopLevelOrderItem(item)
        );
        if (unprocessedItems.length > 0) {
          hasUnprocessedItems = true;
          debug(`Found ${unprocessedItems.length} unprocessed items`);
        }
      }

      for (const mutation of mutations) {
        // Only check added nodes, ignore attribute changes and text changes
        if (mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              const className = (node.className || '').toString();
              
              // Ignore popover/popup/tooltip elements (they appear on hover)
              if (className.includes('popover') || 
                  className.includes('popup') ||
                  className.includes('tooltip') ||
                  className.includes('comet-popover') ||
                  className.includes('order-track')) {
                continue;
              }
              
              // Check if it's an order-item
              if (className.includes('order-item') && 
                  !className.includes('order-item-header') &&
                  !className.includes('order-item-content') &&
                  !className.includes('order-item-btns')) {
                // Check if it's not already processed
                if (!node.hasAttribute(CONFIG.PROCESSED_ATTR) && 
                    !node.querySelector(`.${CONFIG.BADGE_CLASS}`)) {
                  shouldProcess = true;
                  debug('Found new unprocessed order-item node');
                  break;
                }
              }
              
              // Also check if the node contains order-items (for when new items are added to a container)
              if (node.querySelector) {
                const orderItems = node.querySelectorAll(CONFIG.SELECTORS.orderItem);
                for (const item of orderItems) {
                  if (!item.hasAttribute(CONFIG.PROCESSED_ATTR) && 
                      !item.querySelector(`.${CONFIG.BADGE_CLASS}`) &&
                      isTopLevelOrderItem(item)) {
                    shouldProcess = true;
                    debug('Found new unprocessed order-item in container');
                    break;
                  }
                }
                if (shouldProcess) break;
              }
            }
          }
          if (shouldProcess) break;
        }
      }

      if (shouldProcess || hasUnprocessedItems) {
        const now = Date.now();
        if (now - lastProcessTime < minProcessInterval) {
          // Too soon, but schedule it anyway for unprocessed items
          if (hasUnprocessedItems) {
            clearTimeout(processTimeout);
            processTimeout = setTimeout(() => {
              lastProcessTime = Date.now();
              debug('MutationObserver triggered (unprocessed items), reprocessing...');
              processAllOrderCards();
            }, CONFIG.TIMING.debounceDelay);
          }
          return;
        }

        clearTimeout(processTimeout);
        processTimeout = setTimeout(() => {
          lastProcessTime = Date.now();
          debug('MutationObserver triggered, reprocessing...');
          processAllOrderCards();
        }, CONFIG.TIMING.debounceDelay);
      }
    });
  }

  /**
   * Setup navigation observer for SPA behavior
   */
  function setupNavigationObserver() {
    let lastUrl = location.href;
    
    return new MutationObserver(() => {
      const currentUrl = location.href;
      if (currentUrl !== lastUrl) {
        lastUrl = currentUrl;
        debug('Navigation detected, clearing processed markers');
        
        // Clear processed markers on navigation
        document.querySelectorAll(`[${CONFIG.PROCESSED_ATTR}]`).forEach(el => {
          el.removeAttribute(CONFIG.PROCESSED_ATTR);
        });
        
        setTimeout(processAllOrderCards, CONFIG.TIMING.navigationDelay);
      }
    });
  }

  /**
   * Periodic check for unprocessed items (fallback mechanism)
   */
  function setupPeriodicCheck() {
    setInterval(() => {
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (orderWrap) {
        const allOrderItems = orderWrap.querySelectorAll(CONFIG.SELECTORS.orderItem);
        const unprocessedItems = Array.from(allOrderItems).filter(item => 
          !item.hasAttribute(CONFIG.PROCESSED_ATTR) && 
          !item.querySelector(`.${CONFIG.BADGE_CLASS}`) &&
          isTopLevelOrderItem(item)
        );
        if (unprocessedItems.length > 0) {
          debug(`Periodic check found ${unprocessedItems.length} unprocessed items, processing...`);
          unprocessedItems.forEach(processOrderCard);
        }
      }
    }, 3000); // Check every 3 seconds
  }

  // ============================================================================
  // Message Listener for Popup Communication
  // ============================================================================

  /**
   * Listen for messages from popup
   */
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getOrderCount') {
      // Count order items on page
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (orderWrap) {
        const allOrderItems = orderWrap.querySelectorAll(CONFIG.SELECTORS.orderItem);
        const topLevelItems = Array.from(allOrderItems).filter(isTopLevelOrderItem);
        sendResponse({ count: topLevelItems.length });
      } else {
        sendResponse({ count: 0 });
      }
      return true;
    }

    if (request.action === 'exportOrders') {
      // Collect order data from all cards
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (!orderWrap) {
        sendResponse({ success: false, error: 'Order container not found' });
        return true;
      }

      const allOrderItems = orderWrap.querySelectorAll(CONFIG.SELECTORS.orderItem);
      const topLevelItems = Array.from(allOrderItems).filter(isTopLevelOrderItem);
      
      const ordersData = [];

      topLevelItems.forEach(card => {
        // Get order ID
        const orderId = getOrderId(card);
        
        // Get tracking number from badge - find the tracking wrapper specifically
        const trackingWrapper = card.querySelector(`.${CONFIG.BADGE_CLASS}-tracking-wrapper`);
        let tracking = 'N/A';
        if (trackingWrapper) {
          // Get the value span inside tracking wrapper
          const trackingValueSpan = trackingWrapper.querySelector(`.${CONFIG.BADGE_CLASS}-value`);
          if (trackingValueSpan) {
            tracking = trackingValueSpan.textContent.trim();
          }
        }
        
        // Get status from badge - look for status span
        const statusSpan = card.querySelector(`.${CONFIG.BADGE_CLASS}-status`);
        let status = 'N/A';
        if (statusSpan) {
          status = statusSpan.textContent.trim();
        }

        ordersData.push({
          orderId: orderId || 'N/A',
          tracking: tracking,
          status: status
        });
      });

      if (ordersData.length > 0) {
        sendResponse({ success: true, data: ordersData });
      } else {
        sendResponse({ success: false, error: 'No orders found' });
      }
      
      return true;
    }
  });

  /**
   * Initialize the extension
   */
  function init() {
    // Check if we're on AliExpress
    if (!window.location.href.includes('aliexpress.com')) {
      return;
    }

    debug('Extension initialized');

    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(waitForOrderContainer, CONFIG.TIMING.initialDelay);
      });
    } else {
      setTimeout(waitForOrderContainer, CONFIG.TIMING.initialDelay);
    }

    // Setup observers - only observe order container, not entire body
    const mutationObserver = setupMutationObserver();
    
    // Wait for order container, then observe only that
    function setupObserverOnContainer() {
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (orderWrap) {
        mutationObserver.observe(orderWrap, {
          childList: true,
          subtree: true,  // Watch subtree but filter in the observer
          attributes: false,  // Don't watch attribute changes
          characterData: false  // Don't watch text changes
        });
        debug('MutationObserver attached to order container');
        // Start periodic check as fallback
        setupPeriodicCheck();
      } else {
        setTimeout(setupObserverOnContainer, 500);
      }
    }
    setupObserverOnContainer();

    const navigationObserver = setupNavigationObserver();
    navigationObserver.observe(document, {
      subtree: true,
      childList: true
    });
  }

  // Start initialization
  init();
})();