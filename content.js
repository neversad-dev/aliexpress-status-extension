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
    // Delivered/Completed
    { patterns: ['delivered', 'completed', 'processed'], class: 'status-delivered' },
    // In Transit
    { patterns: ['in transit', 'shipped', 'shipping', 'on the way'], class: 'status-transit' },
    // Arrived
    { patterns: ['arrived in country', 'arrived', 'arrival'], class: 'status-arrived' },
    // Awaiting
    { patterns: ['awaiting shipment', 'awaiting', 'to ship', 'to pay', 'pending'], class: 'status-awaiting' }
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
   * @returns {{text: string, cssClass: string}|null} Status info or null
   */
  function extractStatusFromCard(card) {
    if (!card) return null;

    try {
      // Primary: Look for status text element
      const statusTextElement = card.querySelector(CONFIG.SELECTORS.statusText);
      if (statusTextElement) {
        const statusText = (statusTextElement.textContent || '').trim();
        if (statusText) {
          const cssClass = mapStatusToClass(statusText) || 'status-awaiting';
          debug('Found status text:', statusText);
          return { text: statusText, cssClass };
        }
      }

      // Fallback: Look in header status area
      const statusHeader = card.querySelector(CONFIG.SELECTORS.statusHeader);
      if (statusHeader) {
        const statusText = (statusHeader.textContent || '').trim();
        if (statusText) {
          const cssClass = mapStatusToClass(statusText) || 'status-awaiting';
          return { text: statusText, cssClass };
        }
      }

      // Last resort: Search entire card text
      const cardText = card.textContent || '';
      for (const { patterns, class: cssClass } of STATUS_PATTERNS) {
        for (const pattern of patterns) {
          if (normalizeText(cardText).includes(pattern)) {
            return { text: pattern, cssClass };
          }
        }
      }
    } catch (error) {
      debug('Error extracting status:', error);
    }

    return null;
  }

  // ============================================================================
  // Badge Creation and Injection
  // ============================================================================

  /**
   * Create a status badge element
   * @param {string} statusText - Status text to display
   * @param {string} cssClass - CSS class for styling
   * @returns {HTMLElement} Badge element
   */
  function createBadge(statusText, cssClass) {
    const badge = document.createElement('div');
    badge.className = `${CONFIG.BADGE_CLASS} ${cssClass}`;
    badge.textContent = statusText;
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
      // Extract status
      const statusInfo = extractStatusFromCard(card);
      if (!statusInfo) {
        // Mark as processed even if no status found to avoid repeated checks
        card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
        return;
      }

      // Create and inject badge
      const badge = createBadge(statusInfo.text, statusInfo.cssClass);
      const insertionPoint = findInsertionPoint(card);

      if (insertionPoint) {
        ensureFlexContainer(insertionPoint);
        insertionPoint.appendChild(badge);
        card.setAttribute(CONFIG.PROCESSED_ATTR, 'true');
        debug('Added badge:', statusInfo.text);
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

    return new MutationObserver((mutations) => {
      let shouldProcess = false;

      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              const className = (node.className || '').toString();
              const tagName = node.tagName || '';
              
              if (className.includes('order') || 
                  className.includes('item') ||
                  tagName === 'DIV') {
                shouldProcess = true;
                break;
              }
            }
          }
          if (shouldProcess) break;
        }
      }

      if (shouldProcess) {
        clearTimeout(processTimeout);
        processTimeout = setTimeout(() => {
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

    // Setup observers
    const mutationObserver = setupMutationObserver();
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true
    });

    const navigationObserver = setupNavigationObserver();
    navigationObserver.observe(document, {
      subtree: true,
      childList: true
    });
  }

  // Start initialization
  init();
})();
