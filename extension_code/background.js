/**
 * Opens support / Smartlink URLs from content-script clicks.
 * chrome.tabs.create bypasses page popup blockers and SPA link interception
 * (e.g. Stake client-side routing) that can swallow target=_blank anchors.
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "minesTrackerOpenUrl") {
    return false;
  }

  const url = String(message.url || "").trim();
  if (!url || !/^https?:\/\//i.test(url)) {
    sendResponse({ ok: false, error: "invalid_url" });
    return false;
  }

  chrome.tabs
    .create({ url, active: true })
    .then((tab) => sendResponse({ ok: true, tabId: tab?.id }))
    .catch((err) => {
      console.warn("[MinesTracker] tabs.create failed", err);
      sendResponse({ ok: false, error: String(err?.message || err) });
    });

  // Keep the message channel open for the async response.
  return true;
});
