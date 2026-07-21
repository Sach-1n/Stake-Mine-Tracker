# Privacy Policy for Stake Mines Tracker

**Last updated:** July 21, 2026

This Privacy Policy describes how the **Stake Mines Tracker** Chrome extension (“the Extension”, “we”, “us”) handles information when you install and use it.

Stake Mines Tracker is an unofficial browser extension that helps you record and view statistics for Stake Originals **Mines** games. It is **not** affiliated with, endorsed by, or sponsored by Stake or its operators.

By installing or using the Extension, you agree to this Privacy Policy. If you do not agree, please uninstall the Extension.

---

## 1. Summary

| Topic | What we do |
| --- | --- |
| Account required | **No** |
| Personal identity collected | **No** (we do not ask for name, email, or password) |
| Stats stored | **Locally** in your browser via Chrome storage |
| Data sent to our servers | **None** — we do not operate a backend that receives your game stats |
| Host access | Only Stake-related sites listed in the manifest (to read the Mines board) |
| Optional third-party links | Optional “Support the developer” link may open an external URL when you click it |

---

## 2. Information the Extension Handles

### 2.1 Game and usage data (stored locally on your device)

When you play Mines on a supported Stake site, the Extension may read the page and store:

- Counts of revealed **diamonds (gems)** and **mines** per board position (tiles 1–25)
- Totals such as bets tracked, diamonds revealed, mines revealed
- Per-bet records (for example: result type such as cashout or bust, mines setting, timestamps, and which tiles were revealed)
- Your preferences (for example: **Auto reset on win** on/off)
- UI state (for example: floating panel position and minimized state)

This data is stored using **`chrome.storage.local`** on your computer. It is used only to show your stats panel, popup summary, history, and optional JSON export.

We do **not** receive this data on any server we control.

### 2.2 Information we do **not** collect

The Extension does **not**:

- Create an account for you
- Collect your Stake login credentials
- Collect payment or wallet information
- Track your browsing on unrelated websites for advertising profiles
- Sell your personal information

### 2.3 Technical access on Stake pages

To detect the Mines board and tile outcomes, the Extension requests host permission for Stake domains and mirrors (for example `stake.com`, `stake.ac`, and other domains listed in the extension manifest). On those pages it may:

- Inspect game-related page elements (tile status, action buttons, mines setting)
- Inject a floating stats panel and related UI
- Respond to SPA navigation so the panel appears on the Mines route

It does not place bets or submit forms on your behalf.

---

## 3. Permissions Explained

| Permission | Why it is used |
| --- | --- |
| **storage** | Save stats, history, preferences, and panel UI position on your device |
| **Host permissions** (Stake domains / mirrors) | Run only on Stake sites so the Extension can read the Mines board and show the overlay |
| **Optional host permissions** (`http` / `https`) | May be used only if needed for optional features such as loading a remote support-button config or opening a support URL you choose to click; not used to scrape arbitrary sites for game data |

You can review exact hosts in the published `manifest.json` of the Extension.

---

## 4. How Your Data Is Used

Local data is used to:

- Display positional heatmaps and counters
- Show current-round and recent-bet history
- Support **Auto reset on win** and manual reset
- Allow **Export JSON** of your stats for your own backup or analysis
- Remember panel placement and preferences

---

## 5. Data Sharing and Third Parties

### 5.1 No sale of personal data

We do not sell your personal information.

### 5.2 Support / sponsor links

The Extension may show a voluntary **“Support the developer”** button or banner. If you click it, your browser may open an external URL (for example a support or advertising network link configured by the developer). That third-party site has its **own** privacy policy and may collect information according to their practices (for example standard browser request data such as IP address, user agent, and referrer).

You are not required to click support links to use core tracking features.

### 5.3 Optional remote configuration

If a remote config URL is configured by the developer, the Extension may fetch a small JSON file (for example button label or support link) without sending your game stats. Standard network metadata may be visible to the host of that URL.

### 5.4 Chrome / Google

Installation and updates go through the Chrome Web Store / Google infrastructure, subject to [Google’s privacy policies](https://policies.google.com/privacy).

### 5.5 Stake

Your use of Stake websites is governed by Stake’s own terms and privacy policy. The Extension only reads board UI state for statistics; Stake remains the operator of the games and accounts.

---

## 6. Data Storage, Retention, and Deletion

- **Where:** On your device via Chrome local extension storage.
- **How long:** Until you clear it or remove the Extension.
- **Delete / reset:**
  - Use **Reset stats** in the on-page panel or extension popup; or
  - Uninstall the Extension (Chrome removes its local storage); or
  - Clear extension data via Chrome settings for this Extension.

Exported JSON files you download are under your control on your filesystem.

---

## 7. Children’s Privacy

The Extension is not directed at children under 13 (or the minimum age required by law in your jurisdiction). We do not knowingly collect personal information from children. If you believe a child has provided personal information through the Extension, uninstall it and contact us so we can help as appropriate.

---

## 8. International Users and Legal Age

You are responsible for complying with local laws, including gambling age restrictions and rules that apply to using Stake and browser extensions. The Extension does not provide legal advice.

---

## 9. Security

Stats are stored locally in the browser environment provided by Chrome. No method of electronic storage is 100% secure. Protect your device with standard security practices (OS updates, screen lock, care with shared computers).

---

## 10. Changes to This Policy

We may update this Privacy Policy from time to time. The “Last updated” date at the top will change when we do. Continued use of the Extension after changes means you accept the updated policy. Material changes may also be noted on the Chrome Web Store listing when practical.

---

## 11. Contact

For privacy questions about Stake Mines Tracker, contact the developer through the **support email or support URL** listed on the Chrome Web Store page for this Extension, or open an issue on the project’s public repository if one is provided with the listing.

---

## 12. Unofficial Status Disclaimer

Stake Mines Tracker is an independent tool for personal statistics. It is **not** an official Stake product. “Stake” and related marks belong to their respective owners. The Extension does not guarantee winnings and is not intended to encourage irresponsible gambling.
