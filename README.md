# AliExpress At-a-Glance Status

A minimal Chrome extension that adds visible shipment status labels directly into AliExpress order cards, so you don't need to hover over "Track Order" to see the status.

## Features

- ✅ Shows latest tracking status from tracking page (e.g., "In transit")
- ✅ Displays tracking number 
- ✅ Shows estimated delivery date when available
- ✅ Injects colored status badges into each order card header
- ✅ Handles dynamic page updates (React re-renders, SPA navigation, "Load more" buttons)
- ✅ Zero dependencies - pure vanilla JavaScript

## Status Badge Information

The badge displays:
- **Latest tracking status** (e.g., "In transit", "Delivered") - extracted from the tracking page
- **Tracking number** (e.g., "AB123456789CD") - shown for all orders with tracking
- **Estimated delivery date** (e.g., "Feb 15 - 20") - when available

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
3. **Fetches tracking data** - For each order, loads the tracking page in the background to get the latest status
4. **Extracts information** - Gets latest tracking status, tracking number, and estimated delivery date
5. **Shows loading indicator** - Displays a progress badge while fetching data
6. **Maps to colors** - Matches status text patterns to appropriate badge colors
7. **Injects badges** - Creates and inserts badge elements with status, tracking number, and delivery date
8. **Tracks processed cards** - Uses data attributes to prevent duplicate processing
9. **Handles updates** - Uses `MutationObserver` and periodic checks to detect and process new/updated cards (including "Load more" scenarios)

## Technical Details

- **Manifest Version**: 3
- **No frameworks**: Plain JavaScript only (ES5 compatible)
- **No build step**: Works as-is when loaded unpacked
- **Target page**: `https://www.aliexpress.com/p/order/index.html`
- **Browser support**: Chrome, Edge, and other Chromium-based browsers

## Code Structure

The extension is organized into clear sections:

- **Configuration** - Centralized config object for selectors, timing, and settings
- **Utility Functions** - Helper functions for text normalization, validation, order ID extraction, etc.
- **Status Extraction** - Pattern matching to map status text to CSS classes
- **Tracking Data Extraction** - Functions to extract tracking status, tracking number, and delivery date from tracking pages
- **Badge Creation** - DOM manipulation to create and inject badge elements (including loading indicators)
- **Card Discovery** - Smart filtering to find only top-level order items
- **Initialization** - Setup of observers (MutationObserver, navigation observer) and periodic checks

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
- Tracking page fetching
- Status, tracking number, and delivery date extraction
- Badge injection events
- MutationObserver triggers
- Periodic check results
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
- `content.js` - Main logic for detecting orders, fetching tracking data, and injecting badges
- `styles.css` - Badge styling with color-coded status classes and loading animations
- `README.md` - This documentation file

## Version History

### v1.1.0 (Current)
- ✨ Added latest tracking status extraction from tracking page (replaces order page status)
- ✨ Added tracking number display for all orders
- ✨ Added estimated delivery date display
- ✨ Added loading progress indicator while fetching data
- 🔧 Improved MutationObserver to handle "Load more" scenarios
- 🔧 Added periodic check as fallback mechanism for missed items
- 🔧 Works for all orders regardless of status (removed completion check)
- 🐛 Fixed issue where new items weren't processed when loading more

### v1.0.0
- Initial release
- Basic status badge display from order page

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
- ✅ Only fetches tracking pages from AliExpress (same domain, authenticated requests)
- ✅ Does not send data to third-party servers
- ✅ Does not store any information
- ✅ Works entirely client-side
- ✅ All data is fetched directly from AliExpress (same as when you manually visit the tracking page)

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
- It handles dynamic content updates automatically via MutationObserver and periodic checks
- Badges are positioned in the order card header area
- The extension respects the existing page layout and doesn't break functionality
- Processed cards are marked to avoid duplicate processing
- Tracking data is fetched in the background using iframe approach to handle React-rendered content
- Loading indicators show progress while fetching tracking information
