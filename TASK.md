You are building a minimal Chrome Manifest V3 browser extension.

Goal:
Add visible shipment status labels directly into the AliExpress Orders page
so the user doesn't need to hover “Track Order”.

This is an MVP. No frameworks. Use plain JavaScript only.

Target page:
https://www.aliexpress.com/p/order/index.html

High-Level Behavior:
When the orders page loads, the extension scans all order cards,
extracts the visible shipping status text,
and injects a colored badge directly into the order tile UI.

We are NOT calling any external APIs.
We only surface information already present in the DOM.

========================
Project Structure Needed
========================

manifest.json
content.js
styles.css
README.md

No popup, no background worker.

========================
manifest.json Requirements
========================

- Manifest V3
- Name: "AliExpress At-a-Glance Status"
- Permissions: "activeTab", "scripting"
- Host permission:
  https://www.aliexpress.com/*
- Load content.js + styles.css on AliExpress pages only.

========================
Content Script Behavior
========================

When page loads:

1. Wait until the orders list is rendered (AliExpress is React-based).
   Use MutationObserver instead of setTimeout.

2. Detect order cards.
   These are identifiable by repeated structure —
   find elements containing shipment status text like:
   - "Awaiting delivery"
   - "In transit"
   - "Delivered"
   - "To ship"

3. For each order card:
   - Extract the status text.
   - Create a badge element:
        <div class="ae-status-badge">In Transit</div>

4. Inject badge into the order header area
   without breaking layout.

5. Avoid duplicates if observer fires multiple times.

========================
Badge Color Rules
========================

Awaiting shipment → gray
In transit → blue
Arrived in country → orange
Delivered → green
Unknown → neutral

Use CSS classes, not inline styles.

========================
styles.css Requirements
========================

Badge must:
- Be small and clean
- Look native to AliExpress
- Have rounded corners
- Font-size ~12px
- Padding 4px 8px
- Margin-left auto (align right)

Do NOT modify existing site styles globally.
All rules must be prefixed with:

.ae-status-badge

========================
Robustness Requirements
========================

AliExpress re-renders DOM often.
Your script must:

- Handle dynamic reloads
- Not crash if layout slightly changes
- Skip cards already processed
  (mark them with data attribute)

========================
README.md Must Explain
========================

How to load extension locally:

1. Open chrome://extensions
2. Enable Developer Mode
3. Click "Load unpacked"
4. Select this folder

And how to reload when editing.

========================
Coding Constraints
========================

- No libraries
- No build step
- No TypeScript
- Must run as-is when loaded unpacked

========================
Nice-to-Have (if easy)
========================

Log extracted statuses to console for debugging.

========================

Deliver production-quality clean code,
but keep it simple.

