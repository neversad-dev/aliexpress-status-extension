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

  // Status keywords mapped to CSS classes (ORDER MATTERS - checked from top to bottom!)
  const STATUS_KEYWORDS = [
    // ABNORMAL STATUS - Red (HIGHEST PRIORITY - check first!)
    { 
      keywords: [
        'unsuccessful', 'failed', 'unable', 'incorrect', 'problem', 'exception',
        'abnormal', 'canceled', 'cancelled', 'closed', 'returning', 'returned',
        'restricted', 'security', 'confiscated', 'destroyed', 'missing information',
        'awaiting payment', 'customs duties', 'taxation', 'clearance failure',
        'clearance failed', 'clearance exception', 'timeout', 'overdue',
        'refused', 'maximum pickup', 'shipment destroyed', 'china return',
        'unreachable', 'undeliverable', 'contraband', 'depart from local delivery office failure',
        'not accepted by local delivery company', 'unsuccessful delivery',
        'delivery update'
      ],
      class: 'status-problem'
    },
    
    // AWAITING PICKUP - Yellow (check BEFORE in transit!)
    {
      keywords: [
        'pickup point', 'pick-up point', 'pickup', 'collection point',
        'locker', 'can pick up', 'waiting for customer', 'post office',
        'parcel available', 'ready for pickup', 'available for pickup',
        'awaiting pickup', 'awaiting collection'
      ],
      class: 'status-pickup'
    },
    
    // DELIVERED - Green
    { 
      keywords: ['delivered', 'completed', 'processed'],
      class: 'status-delivered'
    },
    
    // TO SHIP - Purple
    { 
      keywords: [
        'to ship', 'awaiting shipment', 'awaiting seller', 'seller is processing',
        'seller is preparing', 'being prepared', 'order placed', 'order created',
        'order information received', 'shipment information received',
        'logistics order created', 'label created', 'electronic information submitted',
        'ready for dispatch', 'awaiting delivery from sender', 'awaiting to be added',
        'cargo manifest', 'data without shipment', 'consignment note created'
      ],
      class: 'status-toship'
    },
    
    // IN TRANSIT - Blue
    { 
      keywords: [
        'in transit', 'shipped', 'shipping', 'collected', 'accepted by carrier',
        'shipment picked up', 'sorting center', 'facility', 'airport',
        'left the origin', 'handed over to airline', 'flight', 'customs clearance',
        'customs inspection', 'released from customs', 'transit country',
        'received by local delivery', 'delivery center', 'out for delivery',
        'delivery in progress', 'allocated to delivery', 'on the way',
        'delivery rescheduled', 'waiting for flight', 'awaiting transit',
        'processing at delivery', 'arrived in country', 'arrived', 'arrival',
        'customs complete', 'leaving customs, awaiting transfer', 'leaving customs', 'order shipped'
      ],
      class: 'status-transit'
    }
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

      const directPatterns = [
        /logistic-info-v2--mailNoValue--X0fPzen[^>]*>([^<]+)</i,
        /logistic-info-v2--mailNoValue[^>]*>([^<]+)</i,
        /class="[^"]*logistic-info-v2--mailNoValue[^"]*"[^>]*>([^<]+)</i,
        /class="[^"]*mailNoValue[^"]*"[^>]*>([A-Z0-9]{8,20})</i,
        /<span[^>]*mailNoValue[^>]*>([A-Z0-9]{8,20})<\/span>/i,
        /Tracking number:?\s*[^<]*<[^>]*>([A-Z0-9]{8,20})</i,
        /mailNo[^>]*>([A-Z0-9]{8,20})</i
      ];

      for (const pattern of directPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const text = match[1].trim();
          if (text && text.match(/^[A-Z0-9]{8,20}$/i)) {
            debug('Found tracking number via direct HTML search:', text);
            return text;
          }
        }
      }
      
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

      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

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
        if (trackingText && trackingText.match(/^[A-Z0-9]{8,20}$/i)) {
          debug('Extracted tracking number:', trackingText);
          return trackingText;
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

      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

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
   * Extract sub-status (description) from tracking page HTML
   * @param {string} html - HTML content of tracking page
   * @returns {string|null} Sub-status description or null
   */
  function extractSubStatus(html) {
    if (!html) {
      debug('No HTML provided to extractSubStatus');
      return null;
    }

    try {
      debug('Extracting sub-status from tracking page HTML...');

      // Try to find nodeDesc element (sub-status description)
      const patterns = [
        /logistic-info-v2--nodeDesc[^>]*>([^<]+)</i,
        /class="[^"]*logistic-info-v2--nodeDesc[^"]*"[^>]*>([^<]+)</i
      ];

      for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const text = match[1].trim();
          if (text && text.length > 0) {
            debug('Found sub-status via pattern:', text);
            return text;
          }
        }
      }

      // Try DOMParser approach
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      const nodeDescElement = doc.querySelector('.logistic-info-v2--nodeDesc--2U3A3Yt') ||
                             doc.querySelector('[class*="logistic-info-v2--nodeDesc"]');
      
      if (nodeDescElement) {
        const text = (nodeDescElement.textContent || '').trim();
        if (text && text.length > 0) {
          debug('Found sub-status in nodeDesc element:', text);
          return text;
        }
      }
    } catch (error) {
      debug('Error extracting sub-status:', error);
    }

    return null;
  }

  /**
   * Translate text to Ukrainian using translation map + custom translations
   * @param {string} text - Text to translate
   * @returns {Promise<string>} Translated text
   */
  async function translateToUkrainian(text) {
    if (!text) return text;

    // Load custom translations from storage
    let customTranslations = {};
    try {
      const storage = await chrome.storage.local.get(['customTranslations']);
      customTranslations = storage.customTranslations || {};
      debug('Loaded custom translations:', Object.keys(customTranslations).length);
    } catch (error) {
      debug('Could not load custom translations:', error);
    }

    // Built-in translation dictionary (English -> Ukrainian)
    const builtInTranslations = {
      // Common phrases
      'Your package arrived at the origin airport. Awaiting transit.': 'Ваша посилка прибула до аеропорту відправлення. Очікує транзиту.',
      'Awaiting transit': 'Очікує транзиту',
      'Package arrived at the origin airport': 'Посилка прибула до аеропорту відправлення',
      'Your package arrived at the origin airport': 'Ваша посилка прибула до аеропорту відправлення',
      
      // Delivery issues
      'Due to a peak in customer packages, your order may take longer than usual. We\'re working proactively to speed up the delivery. Thanks for your understanding.': 'Через пікове навантаження посилок ваше замовлення може затриматися. Ми працюємо над прискоренням доставки. Дякуємо за розуміння.',
      'Due to a peak in customer packages': 'Через пікове навантаження посилок',
      'your order may take longer than usual': 'ваше замовлення може затриматися',
      'We\'re working proactively to speed up the delivery': 'Ми працюємо над прискоренням доставки',
      'Thanks for your understanding': 'Дякуємо за розуміння',
      
      // Transit statuses
      'In transit': 'В дорозі',
      'Package left sorting center of origin': 'Посилка покинула сортувальний центр відправлення',
      'Package received by sorting center of origin': 'Посилка отримана сортувальним центром відправлення',
      'Collected by carrier': 'Зібрано перевізником',
      'Package collected by carrier': 'Посилка зібрана перевізником',
      'Your package is currently being prepared': 'Ваша посилка готується до відправки',
      'Your order has been successfully created': 'Ваше замовлення успішно створено',
      
      // Customs
      'Customs complete': 'Митне оформлення завершено',
      'Import customs clearance completed': 'Митне оформлення імпорту завершено',
      'Import customs clearance started': 'Розпочато митне оформлення імпорту',
      'Leaving customs, awaiting transfer': 'Виходить з митниці, очікує передачі',
      'Your package will soon be handed over to the domestic courier company': 'Ваша посилка незабаром буде передана місцевій кур\'єрській компанії',
      
      // Delivery
      'Delivered': 'Доставлено',
      'Package delivered': 'Посилку доставлено',
      'Out for delivery': 'Відправлено на доставку',
      
      // Common words
      'Package': 'Посилка',
      'Your package': 'Ваша посилка',
      'arrived': 'прибула',
      'at': 'до',
      'the': '',
      'origin': 'відправлення',
      'airport': 'аеропорту',
      'awaiting': 'очікує',
      'transit': 'транзиту',
      'sorting center': 'сортувальний центр',
      'carrier': 'перевізник',
      'customs': 'митниця',
      'delivery': 'доставка',
      'may take longer than usual': 'може затриматися',
      'working proactively': 'працюємо активно',
      'speed up': 'прискорити',
      'understanding': 'розуміння'
    };

    // Merge custom translations with built-in (custom takes priority)
    const translations = { ...builtInTranslations, ...customTranslations };

    let translated = text;

    // Try to find exact match first (case-insensitive)
    const exactMatch = Object.keys(translations).find(key => 
      key.toLowerCase() === text.toLowerCase()
    );
    if (exactMatch) {
      debug('Exact translation match found:', exactMatch);
      return translations[exactMatch];
    }

    // Try partial matches (replace known phrases)
    for (const [eng, ukr] of Object.entries(translations)) {
      if (translated.toLowerCase().includes(eng.toLowerCase())) {
        const regex = new RegExp(eng.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        translated = translated.replace(regex, ukr);
        debug('Partial translation applied:', eng, '->', ukr);
      }
    }

    return translated;
  }

  /**
   * Extract last update date/time from tracking page HTML
   * @param {string} html - HTML content of tracking page
   * @returns {string|null} Last update date or null
   */
  function extractLastUpdateDate(html) {
    if (!html) {
      debug('No HTML provided to extractLastUpdateDate');
      return null;
    }

    try {
      debug('Extracting last update date from tracking page HTML...');

      // Try to find nodeTime element (first one = latest update)
      const patterns = [
        /logistic-info-v2--nodeTime[^>]*>([^<]+)</i,
        /class="[^"]*logistic-info-v2--nodeTime[^"]*"[^>]*>([^<]+)</i
      ];

      for (const pattern of patterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          const text = match[1].trim();
          if (text && text.length > 0) {
            debug('Found last update date via pattern:', text);
            return text;
          }
        }
      }

      // Try DOMParser approach
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      const nodeTimeElement = doc.querySelector('.logistic-info-v2--nodeTime--k6Zf8kI') ||
                             doc.querySelector('[class*="logistic-info-v2--nodeTime"]');
      
      if (nodeTimeElement) {
        const text = (nodeTimeElement.textContent || '').trim();
        if (text && text.length > 0) {
          debug('Found last update date in nodeTime element:', text);
          return text;
        }
      }
    } catch (error) {
      debug('Error extracting last update date:', error);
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

      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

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
   * Fetch tracking page and extract tracking data
   * Uses iframe approach to wait for React to render
   * @param {string} trackingUrl - URL to tracking page
   * @param {Function} callback - Callback with tracking data or null
   */
  function fetchTrackingPage(trackingUrl, callback) {
    if (!trackingUrl || !callback) {
      callback(null);
      return;
    }

    debug('Fetching tracking page:', trackingUrl);

    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.src = trackingUrl;
    
    document.body.appendChild(iframe);

    let attempts = 0;
    const maxAttempts = 20;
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
            fetchTrackingPageDirectly(trackingUrl, callback);
            return;
          }
          return;
        }

        const trackingElement = iframeDoc.querySelector('.logistic-info-v2--mailNoValue--X0fPzen') ||
                               iframeDoc.querySelector('[class*="mailNoValue"]');
        
        const statusElement = iframeDoc.querySelector('.logistic-info-v2--nodeTitle--2rejjVx') ||
                             iframeDoc.querySelector('[class*="logistic-info-v2--nodeTitle"]');
        
        const subStatusElement = iframeDoc.querySelector('.logistic-info-v2--nodeDesc--2U3A3Yt') ||
                                iframeDoc.querySelector('[class*="logistic-info-v2--nodeDesc"]');
        
        const lastUpdateElement = iframeDoc.querySelector('.logistic-info-v2--nodeTime--k6Zf8kI') ||
                                 iframeDoc.querySelector('[class*="logistic-info-v2--nodeTime"]');
        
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
        
        const subStatusRaw = subStatusElement ?
          (subStatusElement.textContent || '').trim() :
          extractSubStatus(iframeHtml);
        
        const lastUpdate = lastUpdateElement ?
          (lastUpdateElement.textContent || '').trim() :
          extractLastUpdateDate(iframeHtml);
        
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
          debug('Found tracking data in iframe');
          
          // Translate sub-status to Ukrainian (async)
          translateToUkrainian(subStatusRaw || '').then(subStatus => {
            callback({ trackingNumber, trackingStatus, subStatus, lastUpdate, deliveryDate });
          }).catch(err => {
            debug('Translation error:', err);
            callback({ trackingNumber, trackingStatus, subStatus: subStatusRaw, lastUpdate, deliveryDate });
          });
          return;
        }

        if (!trackingNumber) {
          const extractedTracking = extractTrackingNumber(iframeHtml);
          const extractedStatus = extractTrackingStatus(iframeHtml);
          const extractedSubStatusRaw = extractSubStatus(iframeHtml);
          const extractedLastUpdate = extractLastUpdateDate(iframeHtml);
          const extractedDelivery = extractDeliveryDate(iframeHtml);
          
          if (extractedTracking && extractedTracking.match(/^[A-Z0-9]{8,20}$/i)) {
            clearInterval(checkForContent);
            if (iframe.parentNode) {
              document.body.removeChild(iframe);
            }
            debug('Found tracking data in iframe HTML');
            
            // Translate sub-status to Ukrainian (async)
            translateToUkrainian(extractedSubStatusRaw || '').then(extractedSubStatus => {
              callback({ 
                trackingNumber: extractedTracking, 
                trackingStatus: extractedStatus, 
                subStatus: extractedSubStatus,
                lastUpdate: extractedLastUpdate,
                deliveryDate: extractedDelivery 
              });
            }).catch(err => {
              debug('Translation error:', err);
              callback({ 
                trackingNumber: extractedTracking, 
                trackingStatus: extractedStatus, 
                subStatus: extractedSubStatusRaw,
                lastUpdate: extractedLastUpdate,
                deliveryDate: extractedDelivery 
              });
            });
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

      const trackingNumber = extractTrackingNumber(html);
      const trackingStatus = extractTrackingStatus(html);
      const subStatusRaw = extractSubStatus(html);
      const lastUpdate = extractLastUpdateDate(html);
      const deliveryDate = extractDeliveryDate(html);
      
      // Translate sub-status to Ukrainian (async)
      translateToUkrainian(subStatusRaw || '').then(subStatus => {
        callback({ trackingNumber, trackingStatus, subStatus, lastUpdate, deliveryDate });
      }).catch(err => {
        debug('Translation error:', err);
        callback({ trackingNumber, trackingStatus, subStatus: subStatusRaw, lastUpdate, deliveryDate });
      });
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
   * Map status text to CSS class using keyword matching
   * @param {string} statusText - Raw status text
   * @returns {string|null} CSS class name or null if no match
   */
  function mapStatusToClass(statusText) {
    const normalized = normalizeText(statusText);
    
    for (const { keywords, class: cssClass } of STATUS_KEYWORDS) {
      for (const keyword of keywords) {
        if (normalized.includes(keyword.toLowerCase())) {
          debug(`Matched keyword "${keyword}" -> ${cssClass}`);
          return cssClass;
        }
      }
    }
    
    debug('No keyword match found for:', statusText);
    return null;
  }

  /**
   * Extract status information from an order card
   * @param {Element} card - Order card element
   * @returns {{text: string, cssClass: string}|null} Status info or null
   */
  function extractStatusFromCard(card) {
    if (!card) return null;

    try {
      let statusText = null;
      let cssClass = null;

      const statusTextElement = card.querySelector(CONFIG.SELECTORS.statusText);
      if (statusTextElement) {
        statusText = (statusTextElement.textContent || '').trim();
        if (statusText) {
          cssClass = mapStatusToClass(statusText);
          if (!cssClass) {
            cssClass = 'status-default';
          }
          debug('Found status text:', statusText, '-> class:', cssClass);
        }
      }

      if (!statusText) {
        const statusHeader = card.querySelector(CONFIG.SELECTORS.statusHeader);
        if (statusHeader) {
          statusText = (statusHeader.textContent || '').trim();
          if (statusText) {
            cssClass = mapStatusToClass(statusText);
            if (!cssClass) {
              cssClass = 'status-default';
            }
          }
        }
      }

      if (!statusText) {
        const cardText = card.textContent || '';
        for (const { keywords, class: statusClass } of STATUS_KEYWORDS) {
          for (const keyword of keywords) {
            if (normalizeText(cardText).includes(keyword.toLowerCase())) {
              statusText = keyword;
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
    
    const statusSpan = document.createElement('span');
    statusSpan.className = `${CONFIG.BADGE_CLASS}-status ${cssClass}`;
    
    const normalized = normalizeText(statusText);
    if (normalized.includes('customs complete') || 
        normalized.includes('leaving customs') || 
        normalized.includes('order shipped')) {
      statusSpan.textContent = 'In transit';
    } else {
      statusSpan.textContent = statusText;
    }
    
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
      const headerRight = card.querySelector(CONFIG.SELECTORS.headerRight);
      if (headerRight) return headerRight;
      
      const headerStatus = card.querySelector(CONFIG.SELECTORS.statusHeader);
      if (headerStatus) return headerStatus;
      
      const header = card.querySelector(CONFIG.SELECTORS.header);
      if (header) return header;
    } catch (error) {
      debug('Error finding insertion point:', error);
    }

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

    if (card.hasAttribute(CONFIG.PROCESSED_ATTR)) {
      return;
    }

    if (card.querySelector(`.${CONFIG.BADGE_CLASS}`)) {
      card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
      return;
    }

    try {
      const statusInfo = extractStatusFromCard(card);
      if (!statusInfo) {
        card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
        return;
      }

      const orderId = getOrderId(card);
      if (orderId) {
        const trackingUrl = getTrackingPageUrl(orderId);
        if (trackingUrl) {
          debug('Fetching tracking page for order:', orderId);
          
          const insertionPoint = findInsertionPoint(card);
          let loadingBadge = null;
          if (insertionPoint) {
            ensureFlexContainer(insertionPoint);
            loadingBadge = createLoadingBadge();
            insertionPoint.appendChild(loadingBadge);
          }
          
          fetchTrackingPage(trackingUrl, (data) => {
            if (loadingBadge && loadingBadge.parentNode) {
              loadingBadge.parentNode.removeChild(loadingBadge);
            }
            
            const displayStatus = (data && data.trackingStatus) ? data.trackingStatus : statusInfo.text;
            const displayCssClass = (data && data.trackingStatus) ? 
              (mapStatusToClass(data.trackingStatus) || statusInfo.cssClass) : 
              statusInfo.cssClass;

            const badge = document.createElement('div');
            badge.className = CONFIG.BADGE_CLASS;
            
            // Store lastUpdate and subStatus in data attributes for export
            if (data && data.lastUpdate) {
              badge.setAttribute('data-last-update', data.lastUpdate);
            }
            if (data && data.subStatus) {
              badge.setAttribute('data-sub-status', data.subStatus);
            }
            
            const firstRow = document.createElement('div');
            firstRow.className = `${CONFIG.BADGE_CLASS}-row`;
            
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
            
            const statusBadge = createBadge(displayStatus, displayCssClass);
            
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
          return;
        } else {
          debug('Could not construct tracking page URL');
        }
      }

      const badge = createBadge(statusInfo.text, statusInfo.cssClass);
      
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

      const allOrderItems = orderWrap.querySelectorAll(CONFIG.SELECTORS.orderItem);
      const topLevelItems = Array.from(allOrderItems).filter(isTopLevelOrderItem);
      
      debug(`Found ${topLevelItems.length} top-level order items`);

      if (topLevelItems.length > 0) {
        topLevelItems.forEach(processOrderCard);
        return;
      }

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
    const minProcessInterval = 1000;

    return new MutationObserver((mutations) => {
      let shouldProcess = false;
      let hasUnprocessedItems = false;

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
        if (mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              const className = (node.className || '').toString();
              
              if (className.includes('popover') || 
                  className.includes('popup') ||
                  className.includes('tooltip') ||
                  className.includes('comet-popover') ||
                  className.includes('order-track')) {
                continue;
              }
              
              if (className.includes('order-item') && 
                  !className.includes('order-item-header') &&
                  !className.includes('order-item-content') &&
                  !className.includes('order-item-btns')) {
                if (!node.hasAttribute(CONFIG.PROCESSED_ATTR) && 
                    !node.querySelector(`.${CONFIG.BADGE_CLASS}`)) {
                  shouldProcess = true;
                  debug('Found new unprocessed order-item node');
                  break;
                }
              }
              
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
    }, 3000);
  }

  // ============================================================================
  // Message Listener for Popup Communication
  // ============================================================================

  /**
   * Listen for messages from popup
   */
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getOrderCount') {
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
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (!orderWrap) {
        sendResponse({ success: false, error: 'Order container not found' });
        return true;
      }

      const allOrderItems = orderWrap.querySelectorAll(CONFIG.SELECTORS.orderItem);
      const topLevelItems = Array.from(allOrderItems).filter(isTopLevelOrderItem);
      
      const ordersData = [];

      topLevelItems.forEach(card => {
        const orderId = getOrderId(card);
        
        const trackingWrapper = card.querySelector(`.${CONFIG.BADGE_CLASS}-tracking-wrapper`);
        let tracking = 'N/A';
        if (trackingWrapper) {
          const trackingValueSpan = trackingWrapper.querySelector(`.${CONFIG.BADGE_CLASS}-value`);
          if (trackingValueSpan) {
            tracking = trackingValueSpan.textContent.trim();
          }
        }
        
        const statusSpan = card.querySelector(`.${CONFIG.BADGE_CLASS}-status`);
        let status = 'N/A';
        if (statusSpan) {
          status = statusSpan.textContent.trim();
        }
        
        // Get last update and sub-status from badge data attributes
        const badgeElement = card.querySelector(`.${CONFIG.BADGE_CLASS}`);
        let lastUpdate = 'N/A';
        let subStatus = 'N/A';
        if (badgeElement) {
          if (badgeElement.hasAttribute('data-last-update')) {
            lastUpdate = badgeElement.getAttribute('data-last-update');
          }
          if (badgeElement.hasAttribute('data-sub-status')) {
            subStatus = badgeElement.getAttribute('data-sub-status');
          }
        }

        ordersData.push({
          orderId: orderId || 'N/A',
          tracking: tracking,
          status: status,
          lastUpdate: lastUpdate,
          subStatus: subStatus
        });
      });

      if (ordersData.length > 0) {
        sendResponse({ success: true, data: ordersData });
      } else {
        sendResponse({ success: false, error: 'No orders found' });
      }
      
      return true;
    }

    if (request.action === 'updateTranslations') {
      // Translations updated from popup
      debug('Custom translations updated, count:', Object.keys(request.translations || {}).length);
      sendResponse({ success: true });
      return true;
    }
  });

  /**
   * Initialize the extension
   */
  function init() {
    if (!window.location.href.includes('aliexpress.com')) {
      return;
    }

    debug('Extension initialized');

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(waitForOrderContainer, CONFIG.TIMING.initialDelay);
      });
    } else {
      setTimeout(waitForOrderContainer, CONFIG.TIMING.initialDelay);
    }

    const mutationObserver = setupMutationObserver();
    
    function setupObserverOnContainer() {
      const orderWrap = document.querySelector(CONFIG.SELECTORS.orderWrap);
      if (orderWrap) {
        mutationObserver.observe(orderWrap, {
          childList: true,
          subtree: true,
          attributes: false,
          characterData: false
        });
        debug('MutationObserver attached to order container');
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

  init();
})();