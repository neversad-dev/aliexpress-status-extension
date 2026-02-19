# AliExpress At-a-Glance Status

[![Version](https://img.shields.io/badge/version-1.5.0-blue.svg)](https://github.com/yourusername/aliexpress-status-extension)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Chrome Web Store](https://img.shields.io/badge/Chrome-Extension-yellow.svg)](https://chrome.google.com/webstore)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-orange.svg)](https://developer.chrome.com/docs/extensions/mv3/)

A Chrome extension that adds visible shipment status labels directly into AliExpress order cards and provides Excel export functionality with Ukrainian translation support.

## ✨ Features

- 🚀 **Latest tracking status** - Shows the most recent status from the tracking page (e.g., "In transit")
- 📦 **Tracking number** - Displays tracking number with one-click copy button
- 📅 **Estimated delivery date** - Shows delivery date when available
- 🎨 **Colored status badges** - Visual status indicators with color coding
- ⚡ **Dynamic updates** - Handles React re-renders, SPA navigation, and "Load more" buttons
- 📊 **Excel export** - Export all order data to Excel/CSV with one click
- 🌐 **Ukrainian translations** - Automatic translation of status text to Ukrainian
- ✏️ **Translation editor** - Customize translations via popup interface
- 🪶 **Zero dependencies** - Pure vanilla JavaScript, no build step required

## 📸 Screenshot

![Extension in action](screenshots/screenshot-main.png)

The extension adds a compact status badge to each order card showing:
- **Status badge** (colored, clickable) - e.g., "In Transit"
- **Estimated delivery** - e.g., "Est. delivery: Feb 15 - 20"
- **Tracking number** - e.g., "T/N: AB123456789CD 📋" (with copy button)

## 🎨 Status Badge Colors

- **Awaiting shipment / To pay / Pending** → Gray
- **In transit / Shipped / Shipping** → Blue
- **Arrived in country / Arrived** → Orange
- **Delivered / Completed / Processed** → Green
- **Awaiting pickup** → Yellow
- **Problem / Abnormal status** → Red (with pulse animation)
- **Unknown status** → Neutral gray

## 🚀 Installation

### Load Extension Locally

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer Mode** (toggle in the top-right corner)
3. Click **"Load unpacked"**
4. Select this folder (`aliexpress-status-extension`)
5. The extension is now active!

### Reloading After Edits

1. Go to `chrome://extensions`
2. Find "AliExpress At-a-Glance Status" in the list
3. Click the **refresh/reload icon** (circular arrow) on the extension card
4. Refresh the AliExpress orders page to see your changes

## 🔧 How It Works

1. **Waits for page load** - Detects when the order container appears (handles React's async rendering)
2. **Finds order cards** - Identifies top-level `.order-item` elements
3. **Fetches tracking data** - Loads the tracking page in the background to get the latest status
4. **Extracts information** - Gets latest tracking status, tracking number, and estimated delivery date
5. **Shows loading indicator** - Displays a progress badge while fetching data
6. **Injects badges** - Creates and inserts badge elements with status, tracking number, and delivery date
7. **Handles updates** - Uses `MutationObserver` and periodic checks to detect and process new/updated cards

## 📊 Excel Export

Click the extension icon to open the popup and export all order data:

- **Order ID** - Unique order identifier
- **Tracking number** - Package tracking code
- **Status** - Current order status
- **Last update** - Most recent tracking update date
- **Sub-status** - Detailed status (translated to Ukrainian)

The export includes all visible orders on the current page and saves as a CSV file (compatible with Excel).

## 🌐 Translation System

The extension automatically translates English tracking status text to Ukrainian:

### Built-in Translations
Includes common phrases like:
- "In transit" → "В дорозі"
- "Delivered" → "Доставлено"
- "Package arrived at the origin airport" → "Посилка прибула до аеропорту відправлення"

### Custom Translations
You can add/edit translations via the popup:

1. Click the extension icon
2. Click **"Translation Dictionary"** button
3. Edit translations in the textarea (format: `English - Ukrainian`, one per line)
4. Click **"Save All Translations"**

**Translation Features:**
- Custom translations override built-in ones
- Exact matching (case-insensitive)
- Partial matching (replaces phrases within longer text)
- Persists across browser sessions
- Real-time updates

## 🛠️ Technical Details

- **Manifest Version**: 3
- **No frameworks**: Plain JavaScript only (ES5 compatible)
- **No build step**: Works as-is when loaded unpacked
- **Target page**: `https://www.aliexpress.com/p/order/index.html`
- **Browser support**: Chrome 88+, Edge 88+, and other Chromium-based browsers
- **Storage**: Uses Chrome storage API for translation persistence

## 🐛 Debugging

To enable debug logging:

1. Open `content.js`
2. Find the `CONFIG` object at the top
3. Change `DEBUG: false` to `DEBUG: true`
4. Reload the extension
5. Open DevTools (F12) and check the Console tab

## 🔒 Privacy

This extension:
- ✅ Does not collect any data
- ✅ Only fetches tracking pages from AliExpress (same domain, authenticated requests)
- ✅ Does not send data to third-party servers
- ✅ Does not store any information (except translation preferences locally)
- ✅ Works entirely client-side

All data is fetched directly from AliExpress (same as when you manually visit the tracking page).

## 📝 Version History

### v1.5.0 (Current)
- ✨ Added Excel export functionality
- ✨ Added Ukrainian translation system
- ✨ Added translation dictionary editor in popup
- ✨ Added popup interface for export and translation management
- 🎨 Added new status colors (pickup, problem/abnormal)
- 🔧 Improved status detection with priority-based keyword matching
- 🔧 Added sub-status extraction and translation

### v1.2.0
- 🎨 Reorganized layout: status and delivery date in one row, tracking number below
- 🎨 Status badge positioned to the right of delivery date for better space usage
- 🎨 Changed "Tracking:" label to "T/N:" for compactness
- 🎨 Updated fonts to match AliExpress order date/ID styling (13px, system fonts)
- 🎨 Made all text black (#222) and selectable to match page style
- 🎨 Improved visual consistency with native AliExpress elements

### v1.1.0
- ✨ Added latest tracking status extraction from tracking page
- ✨ Added tracking number display for all orders
- ✨ Added estimated delivery date display
- ✨ Added loading progress indicator while fetching data
- ✨ Status badge is now clickable (opens tracking page)
- ✨ Added copy button for tracking number
- 🔧 Improved MutationObserver to handle "Load more" scenarios
- 🔧 Added periodic check as fallback mechanism for missed items
- 🔧 Works for all orders regardless of status

### v1.0.0
- Initial release
- Basic status badge display from order page

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 💫 About

This project is completely **vibecoded** - built with good vibes, intuition, and a focus on making things work rather than following strict patterns. Sometimes the best code comes from just feeling it out! 🎨✨

## 🤝 Contributing

Contributions are welcome! Please:
1. Test your changes thoroughly
2. Ensure code follows the existing structure
3. Update documentation if needed
4. Test with different order statuses

---

**Note**: The extension only activates on AliExpress pages and handles dynamic content updates automatically via MutationObserver and periodic checks.
