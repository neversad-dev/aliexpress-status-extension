# AliExpress At-a-Glance Status

A minimal Chrome extension that adds visible shipment status labels directly into AliExpress order cards, so you don't need to hover over "Track Order" to see the status.

## Features

- ✅ Automatically detects order cards on the AliExpress orders page
- ✅ Extracts shipping status from existing DOM content (no API calls)
- ✅ Injects colored status badges into each order card header
- ✅ Handles dynamic page updates (React re-renders, SPA navigation)
- ✅ Prevents duplicate badges with smart processing markers
- ✅ Zero dependencies - pure vanilla JavaScript

## Status Badge Colors

The extension automatically maps status text to colored badges:

- **Awaiting shipment / To pay / Pending** → Gray (`status-awaiting`)
- **In transit / Shipped / Shipping** → Blue (`status-transit`)
- **Arrived in country / Arrived** → Orange (`status-arrived`)
- **Delivered / Completed / Processed** → Green (`status-delivered`)
- **Unknown status** → Neutral gray (default)

## Installation

### Load Extension Locally

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer Mode** (toggle in the top-right corner)
3. Click **"Load unpacked"**
4. Select this folder (`aliexpress-status-extension`)
5. The extension is now active!

### Reloading After Edits

When you make changes to the extension files:

1. Go to `chrome://extensions`
2. Find "AliExpress At-a-Glance Status" in the list
3. Click the **refresh/reload icon** (circular arrow) on the extension card
4. Refresh the AliExpress orders page to see your changes

## How It Works

The extension uses a content script that:

1. **Waits for page load** - Detects when the order container appears (handles React's async rendering)
2. **Finds order cards** - Identifies top-level `.order-item` elements (filters out nested children)
3. **Extracts status** - Reads status text from `.order-item-header-status-text` element
4. **Maps to colors** - Matches status text patterns to appropriate badge colors
5. **Injects badges** - Creates and inserts badge elements into the order card header
6. **Tracks processed cards** - Uses data attributes to prevent duplicate processing
7. **Handles updates** - Uses `MutationObserver` to detect and process new/updated cards

## Technical Details

- **Manifest Version**: 3
- **No frameworks**: Plain JavaScript only (ES5 compatible)
- **No build step**: Works as-is when loaded unpacked
- **Target page**: `https://www.aliexpress.com/p/order/index.html`
- **Browser support**: Chrome, Edge, and other Chromium-based browsers

## Code Structure

The extension is organized into clear sections:

- **Configuration** - Centralized config object for selectors, timing, and settings
- **Utility Functions** - Helper functions for text normalization, validation, etc.
- **Status Extraction** - Pattern matching to map status text to CSS classes
- **Badge Creation** - DOM manipulation to create and inject badge elements
- **Card Discovery** - Smart filtering to find only top-level order items
- **Initialization** - Setup of observers and event handlers

## Debugging

By default, the extension runs silently. To enable debug logging:

1. Open `content.js`
2. Find the `CONFIG` object at the top
3. Change `DEBUG: false` to `DEBUG: true`
4. Reload the extension
5. Open DevTools (F12) and check the Console tab

Debug logs will show:
- When the extension initializes
- Order container detection
- Number of cards found and processed
- Status text extraction
- Badge injection events
- Any errors encountered

## Customization

### Adding New Status Patterns

To add support for new status text patterns, edit the `STATUS_PATTERNS` array in `content.js`:

```javascript
const STATUS_PATTERNS = [
  { patterns: ['your new status'], class: 'status-awaiting' },
  // ... existing patterns
];
```

### Changing Badge Colors

Edit `styles.css` to modify badge appearance:

```css
.ae-status-badge.status-awaiting {
  background-color: #your-color;
  color: #your-text-color;
}
```

### Adjusting Timing

Modify the `CONFIG.TIMING` object in `content.js`:

```javascript
TIMING: {
  initialDelay: 1000,      // Initial wait time (ms)
  retryInterval: 500,      // Retry interval (ms)
  debounceDelay: 500,      // MutationObserver debounce (ms)
  navigationDelay: 1000     // Navigation delay (ms)
}
```

## Files

- `manifest.json` - Extension configuration (Manifest V3)
- `content.js` - Main logic for detecting and injecting badges
- `styles.css` - Badge styling with color-coded status classes
- `README.md` - This documentation file

## Troubleshooting

### Badges not appearing

1. Check that you're on the AliExpress orders page (`/p/order/index.html`)
2. Verify the extension is loaded and enabled in `chrome://extensions`
3. Enable debug mode and check console for errors
4. Try refreshing the page
5. Check if order cards are visible on the page

### Badges appearing multiple times

- The extension uses data attributes to prevent duplicates
- If this happens, clear the page cache and reload
- Check console for processing errors

### Wrong status colors

- Verify the status text matches the patterns in `STATUS_PATTERNS`
- Check that CSS classes are correctly applied
- Enable debug mode to see extracted status text

## Browser Compatibility

- ✅ Chrome 88+ (Manifest V3 support)
- ✅ Edge 88+ (Chromium-based)
- ✅ Other Chromium-based browsers with Manifest V3 support

## Privacy

This extension:
- ✅ Does not collect any data
- ✅ Does not make network requests
- ✅ Only reads information already visible on the page
- ✅ Does not store any information
- ✅ Works entirely client-side

## License

This project is provided as-is for personal use.

## Contributing

To contribute improvements:

1. Test your changes thoroughly
2. Ensure code follows the existing structure
3. Update documentation if needed
4. Test with different order statuses

## Notes

- The extension only activates on AliExpress pages
- It handles dynamic content updates automatically via MutationObserver
- Badges are positioned in the order card header area
- The extension respects the existing page layout and doesn't break functionality
- Processed cards are marked to avoid duplicate processing
