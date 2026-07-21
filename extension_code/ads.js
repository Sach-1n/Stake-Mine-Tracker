/**
 * Renders the "Support the developer" CTA (Smartlink-ready).
 * Keeps the MinesTrackerAds API so content.js can call renderAdSlot().
 */
(function (global) {
  "use strict";

  const DEFAULTS = {
    enabled: true,
    label: "Support the developer",
    subtitle: "Thanks for keeping this free",
    clickUrl: "",
    target: "_blank",
    panelPosition: "bottom",
    showPageBanner: true,
    pageBannerPosition: "bottom",
    showInPopup: false,
    remoteConfigUrl: "",
  };

  function baseConfig() {
    const raw =
      (typeof MINES_TRACKER_AD_CONFIG !== "undefined" && MINES_TRACKER_AD_CONFIG) ||
      global.MINES_TRACKER_AD_CONFIG ||
      {};
    return { ...DEFAULTS, ...raw };
  }

  async function resolveConfig(cfg) {
    const url = cfg.remoteConfigUrl && String(cfg.remoteConfigUrl).trim();
    if (!url) return cfg;
    try {
      const res = await fetch(url, { cache: "no-cache", credentials: "omit" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const remote = await res.json();
      if (remote && typeof remote === "object") return { ...cfg, ...remote };
    } catch (err) {
      console.warn("[MinesTrackerSupport] remote config failed", err);
    }
    return cfg;
  }

  /**
   * Open the Smartlink in a real browser tab via the extension background.
   * Falls back to window.open / default <a> navigation if messaging fails.
   */
  function openSupportUrl(url, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
    }

    const href = String(url || "").trim();
    if (!href || href === "#") return;

    // Prefer extension API — immune to host-page SPA interceptors & popup rules.
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          { type: "minesTrackerOpenUrl", url: href },
          (response) => {
            const runtimeErr = chrome.runtime.lastError;
            if (runtimeErr || !response?.ok) {
              console.warn(
                "[MinesTrackerSupport] background open failed, using window.open",
                runtimeErr?.message || response?.error
              );
              window.open(href, "_blank", "noopener,noreferrer");
            }
          }
        );
        return;
      }
    } catch (err) {
      console.warn("[MinesTrackerSupport] sendMessage threw", err);
    }

    window.open(href, "_blank", "noopener,noreferrer");
  }

  function buildSupportButton(cfg) {
    const wrap = document.createElement("div");
    wrap.className = "mt-support-wrap";

    const btn = document.createElement("a");
    btn.className = "mt-support-btn";
    btn.textContent = String(cfg.label || "Support the developer");
    btn.rel = "noopener noreferrer sponsored";

    const href = String(cfg.clickUrl || "").trim();
    if (href) {
      btn.href = href;
      btn.target = String(cfg.target || "_blank");
      // Capture phase + extension tabs.create so Stake/ad pages cannot swallow the click.
      btn.addEventListener(
        "click",
        (e) => {
          openSupportUrl(href, e);
        },
        true
      );
    } else {
      btn.href = "#";
      btn.classList.add("mt-support-btn-unconfigured");
      btn.title = "Set clickUrl in ads-config.js to your Adsterra Smartlink";
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    }

    wrap.appendChild(btn);

    if (cfg.subtitle) {
      const sub = document.createElement("div");
      sub.className = "mt-support-sub";
      sub.textContent = String(cfg.subtitle);
      wrap.appendChild(sub);
    }

    return wrap;
  }

  /**
   * @param {HTMLElement|null} mountEl
   * @param {object} [options]
   * @param {"panel"|"page"|"popup"} [options.surface]
   */
  async function renderAdSlot(mountEl, options = {}) {
    if (!mountEl) return false;

    const slot = mountEl.closest("[data-mt-ad-slot]") || mountEl;
    let cfg = baseConfig();
    cfg = await resolveConfig(cfg);

    if (!cfg.enabled) {
      slot.style.display = "none";
      slot.setAttribute("data-mt-ad-active", "false");
      return false;
    }

    if (options.surface === "popup" && cfg.showInPopup === false) {
      slot.style.display = "none";
      slot.setAttribute("data-mt-ad-active", "false");
      return false;
    }

    if (options.surface === "page" && cfg.showPageBanner === false) {
      slot.style.display = "none";
      slot.setAttribute("data-mt-ad-active", "false");
      return false;
    }

    slot.style.display = "";
    slot.setAttribute("data-mt-ad-active", "true");
    slot.setAttribute("data-mt-ad-mode", "support");

    const labelEl = slot.querySelector("[data-mt-ad-label]");
    if (labelEl) {
      // Hide old "Sponsored" label — button carries its own text
      labelEl.style.display = "none";
    }

    const mount = slot.querySelector("[data-mt-ad-mount]") || mountEl;
    mount.innerHTML = "";
    mount.appendChild(buildSupportButton(cfg));

    return true;
  }

  function createSlotElement(extraClass = "") {
    const slot = document.createElement("div");
    slot.className = `mt-ad-slot mt-support-slot ${extraClass}`.trim();
    slot.setAttribute("data-mt-ad-slot", "true");
    slot.innerHTML = `
      <div class="mt-ad-label" data-mt-ad-label style="display:none"></div>
      <div class="mt-ad-mount" data-mt-ad-mount></div>
    `;
    return slot;
  }

  global.MinesTrackerAds = {
    baseConfig,
    resolveConfig,
    renderAdSlot,
    createSlotElement,
    hasCreative: (cfg) => Boolean(cfg && String(cfg.clickUrl || "").trim()),
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
