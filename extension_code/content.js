(() => {
  "use strict";

  const STORAGE_KEY = "minesTrackerV1";
  const GRID_SIZE = 25;
  const MAX_HISTORY = 100;
  const SCAN_MS = 250;
  const UI_ID = "mines-tracker-root";
  const PAGE_AD_ID = "mines-tracker-page-ad";

  /** @type {TrackerState} */
  let state = defaultState();
  /** @type {CurrentRound} */
  let currentRound = emptyRound();
  /** After a bet is saved, ignore the board until it returns to all-idle. */
  let awaitingBoardReset = false;
  let panelEl = null;
  let minimized = false;
  let lastBoardSignature = "";
  let pendingFinalizeTimer = null;
  let observer = null;
  let scanTimer = null;
  let drag = null;

  /**
   * @typedef {{ gems: number, mines: number }} PositionStats
   * @typedef {{
   *   version: number,
   *   totalBets: number,
   *   totalGemsRevealed: number,
   *   totalMinesRevealed: number,
   *   autoResetOnWin: boolean,
   *   positions: Record<string, PositionStats>,
   *   history: BetRecord[]
   * }} TrackerState
   * @typedef {{
   *   id: string,
   *   startedAt: number,
   *   endedAt: number,
   *   minesSetting: number|null,
   *   tiles: Record<string, 'gem'|'mine'>,
   *   gems: number,
   *   mines: number,
   *   result: 'bust'|'cashout'|'partial'|'unknown'
   * }} BetRecord
   * @typedef {{
   *   active: boolean,
   *   startedAt: number|null,
   *   minesSetting: number|null,
   *   tiles: Record<string, 'gem'|'mine'>,
   *   playerHitMine: boolean,
   *   sawCashoutButton: boolean,
   *   gemsClicked: number,
   *   finalized: boolean
   * }} CurrentRound
   */

  function defaultState() {
    /** @type {Record<string, PositionStats>} */
    const positions = {};
    for (let i = 1; i <= GRID_SIZE; i++) {
      positions[String(i)] = { gems: 0, mines: 0 };
    }
    return {
      version: 1,
      totalBets: 0,
      totalGemsRevealed: 0,
      totalMinesRevealed: 0,
      autoResetOnWin: false,
      positions,
      history: [],
    };
  }

  function emptyRound() {
    return {
      active: false,
      startedAt: null,
      minesSetting: null,
      tiles: {},
      playerHitMine: false,
      sawCashoutButton: false,
      gemsClicked: 0,
      finalized: false,
    };
  }

  async function loadState() {
    try {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      if (data[STORAGE_KEY] && data[STORAGE_KEY].version === 1) {
        state = migrateState(data[STORAGE_KEY]);
      } else {
        state = defaultState();
      }
    } catch {
      state = defaultState();
    }
  }

  function migrateState(raw) {
    const base = defaultState();
    base.totalBets = Number(raw.totalBets) || 0;
    base.totalGemsRevealed = Number(raw.totalGemsRevealed) || 0;
    base.totalMinesRevealed = Number(raw.totalMinesRevealed) || 0;
    base.autoResetOnWin = Boolean(raw.autoResetOnWin);
    base.history = Array.isArray(raw.history) ? raw.history.slice(0, MAX_HISTORY) : [];
    for (let i = 1; i <= GRID_SIZE; i++) {
      const key = String(i);
      const p = raw.positions && raw.positions[key];
      base.positions[key] = {
        gems: Number(p?.gems) || 0,
        mines: Number(p?.mines) || 0,
      };
    }
    return base;
  }

  async function saveState() {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: state });
    } catch (err) {
      console.warn("[MinesTracker] save failed", err);
    }
  }

  function isMinesPath() {
    return /\/casino\/games\/mines/i.test(location.pathname);
  }

  function getTileElements() {
    const tiles = [];
    for (let i = 1; i <= GRID_SIZE; i++) {
      const el =
        document.querySelector(`[data-testid="game-tile-${i}"]`) ||
        document.querySelector(`button[data-testid="game-tile-${i}"]`);
      tiles.push(el);
    }
    return tiles;
  }

  function readMinesSetting() {
    const select =
      document.querySelector('[data-testid="mines-count"]') ||
      document.querySelector('select[name="mines-count"]');
    if (!select) return null;
    const n = parseInt(/** @type {HTMLSelectElement} */ (select).value, 10);
    return Number.isFinite(n) ? n : null;
  }

  /**
   * Main action button label (Bet / Cashout / …).
   * @returns {string}
   */
  function readMainActionLabel() {
    const btn =
      document.querySelector('[data-testid="bet-button"]') ||
      document.querySelector('[data-analytics="bet-button"]');
    if (!btn) return "";
    return (btn.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  /**
   * Classify a single tile element.
   * @param {Element|null} el
   * @returns {'idle'|'gem'|'mine'|'unknown'|null}
   */
  function classifyTile(el) {
    if (!el) return null;

    const status = (el.getAttribute("data-game-tile-status") || "").toLowerCase();
    const revealed = (el.getAttribute("data-revealed") || "").toLowerCase();
    const className = (el.className || "").toString().toLowerCase();

    // Explicit status attribute (preferred)
    if (status === "gem" || status === "diamond" || status === "win") return "gem";
    if (status === "mine" || status === "bomb" || status === "loss") return "mine";

    // Class on the button itself
    if (/\bmine\b/.test(className) && !/\bidle\b/.test(className)) return "mine";
    if (/\bgem\b/.test(className) || /\bdiamond\b/.test(className)) return "gem";

    // Child cover / content markers used by Stake
    const cover = el.querySelector(".cover, [class*='cover']");
    const coverClass = (cover?.className || "").toString().toLowerCase();
    if (/\bmine\b/.test(coverClass)) return "mine";
    if (/\bgem\b/.test(coverClass) || /\bdiamond\b/.test(coverClass)) return "gem";

    const content = el.querySelector(".content, .gem, .mine, [class*='gem'], [class*='mine']");
    if (content) {
      const c = (content.className || "").toString().toLowerCase();
      if (/\bmine\b/.test(c)) return "mine";
      if (/\bgem\b/.test(c) || /\bdiamond\b/.test(c)) return "gem";
      if (content.classList?.contains("mine")) return "mine";
      if (content.classList?.contains("gem")) return "gem";
    }

    // Any descendant with pure gem/mine class
    if (el.querySelector(".mine, [class~='mine']")) return "mine";
    if (el.querySelector(".gem, [class~='gem'], .diamond")) return "gem";

    if (status === "idle" || revealed === "false") return "idle";
    if (/\bidle\b/.test(className) && revealed !== "true") return "idle";

    return "unknown";
  }

  /**
   * Pull latest gem/mine map from the DOM into currentRound.tiles.
   * Detects player-hit mine vs end-of-round bulk mine reveal (cashout).
   * @returns {{ newGems: number, newMines: number, idleCount: number, gemCount: number, mineCount: number }}
   */
  function ingestBoardIntoRound() {
    const tiles = getTileElements();
    /** @type {string[]} */
    const newlyGem = [];
    /** @type {string[]} */
    const newlyMine = [];
    let idleCount = 0;
    let gemCount = 0;
    let mineCount = 0;

    for (let i = 1; i <= GRID_SIZE; i++) {
      const key = String(i);
      const kind = classifyTile(tiles[i - 1]);
      if (kind === "idle") idleCount++;
      if (kind === "gem") gemCount++;
      if (kind === "mine") mineCount++;

      if ((kind === "gem" || kind === "mine") && !currentRound.tiles[key]) {
        currentRound.tiles[key] = kind;
        if (kind === "gem") newlyGem.push(key);
        else newlyMine.push(key);
      }
    }

    // Bust vs cashout:
    // - Player mine click → usually 1 mine appears alone (other tiles still idle, or last tile).
    // - Cashout → remaining tiles (often many mines) paint at once after Cashout was available.
    // Never treat bulk end-of-round mines as a player hit (that was the auto-reset bug).
    if (newlyMine.length > 0 && !currentRound.playerHitMine) {
      const onlyOneMineAlone = newlyMine.length === 1 && newlyGem.length === 0;

      if (onlyOneMineAlone && idleCount > 0) {
        // Mine revealed while some tiles still covered → player clicked a mine
        currentRound.playerHitMine = true;
      } else if (onlyOneMineAlone && idleCount === 0 && !currentRound.sawCashoutButton) {
        // Final tile was a mine and we never entered Cashout state → bust on last tile
        currentRound.playerHitMine = true;
      }
      // else: bulk reveal (cashout/bust aftermath) — leave playerHitMine unchanged
    }

    if (newlyGem.length) {
      currentRound.gemsClicked += newlyGem.length;
    }

    return {
      newGems: newlyGem.length,
      newMines: newlyMine.length,
      idleCount,
      gemCount,
      mineCount,
    };
  }

  /**
   * Decide bust vs cashout using player-hit detection (not merely "mines visible").
   * @param {'bust'|'cashout'|'partial'|'unknown'} hint
   */
  function resolveRoundResult(hint) {
    if (currentRound.playerHitMine) return "bust";

    let gems = 0;
    let mines = 0;
    for (const kind of Object.values(currentRound.tiles)) {
      if (kind === "gem") gems++;
      else if (kind === "mine") mines++;
    }

    if (gems === 0 && mines === 0) return "unknown";
    if (gems === 0 && mines > 0) return "bust"; // only mines known without gems → treat as loss

    // Player collected gems and never clicked a mine → win (cashout), even if
    // the full board later shows mines (Stake always reveals remaining mines).
    if (hint === "bust" && !currentRound.playerHitMine && gems > 0) {
      return Object.keys(currentRound.tiles).length < GRID_SIZE ? "partial" : "cashout";
    }

    if (hint === "cashout" || hint === "partial") {
      return Object.keys(currentRound.tiles).length < GRID_SIZE && mines === 0
        ? "partial"
        : "cashout";
    }

    if (gems > 0 && !currentRound.playerHitMine) {
      return mines > 0 || Object.keys(currentRound.tiles).length === GRID_SIZE
        ? "cashout"
        : "partial";
    }

    return hint || "unknown";
  }

  function scanBoard() {
    if (!isMinesPath()) {
      hidePanel();
      return;
    }

    ensurePanel();
    ensurePageAdBanner();

    const tiles = getTileElements();
    const present = tiles.filter(Boolean).length;
    if (present < GRID_SIZE) {
      updatePanelStatus("Waiting for Mines board…");
      return;
    }

    /** @type {Record<string, 'gem'|'mine'|'idle'|'unknown'>} */
    const snapshot = {};
    let idleCount = 0;
    let gemCount = 0;
    let mineCount = 0;
    let knownCount = 0;

    for (let i = 1; i <= GRID_SIZE; i++) {
      const kind = classifyTile(tiles[i - 1]);
      snapshot[String(i)] = kind || "unknown";
      if (kind === "idle") idleCount++;
      if (kind === "gem") {
        gemCount++;
        knownCount++;
      }
      if (kind === "mine") {
        mineCount++;
        knownCount++;
      }
    }

    const actionLabel = readMainActionLabel();
    const signature = Object.values(snapshot).join(",") + "|" + actionLabel;
    if (signature === lastBoardSignature) {
      renderPanel();
      return;
    }
    lastBoardSignature = signature;

    // --- Round lifecycle ---
    const allIdle = idleCount === GRID_SIZE;
    const hasKnown = knownCount > 0;

    if (allIdle) {
      if (currentRound.active && Object.keys(currentRound.tiles).length > 0 && !currentRound.finalized) {
        finalizeRound(currentRound.playerHitMine ? "bust" : "cashout");
      }
      awaitingBoardReset = false;
      currentRound = emptyRound();
      updatePanelStatus("Board idle — place a bet");
      renderPanel();
      return;
    }

    if (awaitingBoardReset) {
      // Board still shows a previous reveal — do not start a new bet until all-idle
      updatePanelStatus("Ignoring current board — place a new bet when tiles reset");
      renderPanel();
      return;
    }

    if (!currentRound.active && hasKnown) {
      currentRound = emptyRound();
      currentRound.active = true;
      currentRound.startedAt = Date.now();
      currentRound.minesSetting = readMinesSetting();
    }

    if (currentRound.active && !currentRound.finalized) {
      if (currentRound.minesSetting == null) {
        currentRound.minesSetting = readMinesSetting();
      }

      // Track Cashout UI first so end-of-round mine paints are not treated as hits
      if (/cash\s*out|cashout/.test(actionLabel)) {
        currentRound.sawCashoutButton = true;
      }

      ingestBoardIntoRound();

      const knownTiles = Object.keys(currentRound.tiles).length;

      if (currentRound.playerHitMine) {
        // Wait briefly so remaining tiles can paint, then finalize as bust
        scheduleFinalize("bust", 900);
      } else if (knownTiles === GRID_SIZE && currentRound.gemsClicked > 0) {
        // Full board after collecting gems and never clicking a mine → cashout
        scheduleFinalize("cashout", 350);
      } else if (
        currentRound.sawCashoutButton &&
        /^(bet)\b/.test(actionLabel) &&
        currentRound.gemsClicked > 0 &&
        !currentRound.playerHitMine
      ) {
        // Cashout completed: button flipped back to Bet
        scheduleFinalize("cashout", 350);
      } else if (
        currentRound.gemsClicked > 0 &&
        mineCount > 0 &&
        idleCount === 0 &&
        !currentRound.playerHitMine
      ) {
        // Board fully shown with mines visible but player never hit one → cashout reveal
        scheduleFinalize("cashout", 350);
      }
    }

    const liveGems = Object.values(currentRound.tiles).filter((t) => t === "gem").length;
    const liveMines = Object.values(currentRound.tiles).filter((t) => t === "mine").length;
    updatePanelStatus(
      currentRound.active
        ? `Round live · ${Object.keys(currentRound.tiles).length}/25 · 💎 ${liveGems}  💣 ${liveMines}${
            currentRound.playerHitMine ? " · hit mine" : ""
          }${state.autoResetOnWin ? " · auto-reset ON" : ""}`
        : "Watching board…"
    );
    renderPanel();
  }

  function scheduleFinalize(result, delay = 400) {
    if (currentRound.finalized) return;
    if (pendingFinalizeTimer) clearTimeout(pendingFinalizeTimer);
    pendingFinalizeTimer = setTimeout(() => {
      pendingFinalizeTimer = null;
      if (!currentRound.active || currentRound.finalized) return;
      // Catch any late-painted tiles; do NOT treat bulk mines as player hits
      ingestBoardIntoRound();
      finalizeRound(currentRound.playerHitMine ? "bust" : result);
    }, delay);
  }

  /**
   * @param {'bust'|'cashout'|'partial'|'unknown'} result
   */
  function finalizeRound(result) {
    if (currentRound.finalized) return;
    const keys = Object.keys(currentRound.tiles);
    if (keys.length === 0) {
      currentRound = emptyRound();
      return;
    }

    currentRound.finalized = true;

    let gems = 0;
    let mines = 0;
    for (const key of keys) {
      const kind = currentRound.tiles[key];
      if (kind === "gem") {
        gems++;
        state.positions[key].gems += 1;
        state.totalGemsRevealed += 1;
      } else if (kind === "mine") {
        mines++;
        state.positions[key].mines += 1;
        state.totalMinesRevealed += 1;
      }
    }

    const finalResult = resolveRoundResult(result);

    /** @type {BetRecord} */
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      startedAt: currentRound.startedAt || Date.now(),
      endedAt: Date.now(),
      minesSetting: currentRound.minesSetting,
      tiles: { ...currentRound.tiles },
      gems,
      mines,
      result: finalResult,
    };

    state.totalBets += 1;
    state.history.unshift(record);
    if (state.history.length > MAX_HISTORY) {
      state.history = state.history.slice(0, MAX_HISTORY);
    }

    currentRound.active = false;
    awaitingBoardReset = true;

    // Win = player cashed out (collected gems, never clicked a mine).
    // IMPORTANT: mines shown after cashout must NOT block this.
    const wonRound = finalResult === "cashout" || finalResult === "partial";

    if (state.autoResetOnWin && wonRound) {
      // Reuse the same ignore-until-idle path so the end-of-round grid is not re-counted
      clearTrackingAfterReset(true);
      saveState();
      updatePanelStatus(
        `Win (${finalResult}) · auto-reset cleared stats · last: 💎 ${gems}  💣 ${mines}`
      );
      renderPanel();
      return;
    }

    saveState();
    updatePanelStatus(
      `Saved bet #${state.totalBets} · 💎 ${gems}  💣 ${mines} · ${finalResult}`
    );
    renderPanel();
  }

  /**
   * Clear counters and ignore the current board until it returns to all-idle.
   * Prevents a still-revealed end-of-round grid from being counted as a new bet.
   */
  function clearTrackingAfterReset(keepAutoReset) {
    if (pendingFinalizeTimer) {
      clearTimeout(pendingFinalizeTimer);
      pendingFinalizeTimer = null;
    }
    const autoOn = keepAutoReset != null ? keepAutoReset : state.autoResetOnWin;
    state = defaultState();
    state.autoResetOnWin = autoOn;
    currentRound = emptyRound();
    // Stay blind to the current revealed grid until Stake resets tiles to idle
    awaitingBoardReset = true;
    lastBoardSignature = "";
  }

  async function resetStats({ confirm: shouldConfirm = true } = {}) {
    if (shouldConfirm) {
      const ok = window.confirm(
        "Reset all Mines tracker stats?\n\nThis clears positional counts and bet history. Cannot be undone."
      );
      if (!ok) return;
    }
    clearTrackingAfterReset(state.autoResetOnWin);
    await saveState();
    updatePanelStatus(
      shouldConfirm
        ? "Stats reset — waiting for next fresh board (current reveal ignored)"
        : "Stats auto-reset on win"
    );
    renderPanel();
  }

  async function toggleAutoResetOnWin() {
    state.autoResetOnWin = !state.autoResetOnWin;
    await saveState();
    updatePanelStatus(
      state.autoResetOnWin
        ? "Auto reset on win: ON — stats clear after cashout"
        : "Auto reset on win: OFF — stats keep accumulating"
    );
    renderPanel();
  }

  function pct(gems, mines) {
    const t = gems + mines;
    if (!t) return null;
    return Math.round((gems / t) * 100);
  }

  function heatColor(gems, mines) {
    const t = gems + mines;
    if (!t) return "rgba(148, 163, 184, 0.12)";
    const gRatio = gems / t;
    // green-ish for high gem rate, red-ish for high mine rate
    const r = Math.round(248 * (1 - gRatio) + 34 * gRatio);
    const g = Math.round(113 * (1 - gRatio) + 197 * gRatio);
    const b = Math.round(113 * (1 - gRatio) + 94 * gRatio);
    const a = 0.18 + Math.min(t / 20, 1) * 0.35;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function ensurePanel() {
    if (document.getElementById(UI_ID)) {
      panelEl = document.getElementById(UI_ID);
      return;
    }

    panelEl = document.createElement("div");
    panelEl.id = UI_ID;

    const adCfg =
      (typeof MINES_TRACKER_AD_CONFIG !== "undefined" && MINES_TRACKER_AD_CONFIG) || {};
    const adAtTop = adCfg.panelPosition === "top";
    const adSlotHtml = `
        <div class="mt-ad-slot mt-support-slot" data-mt-ad-slot data-mt-ad-surface="panel">
          <div class="mt-ad-label" data-mt-ad-label style="display:none"></div>
          <div class="mt-ad-mount" data-mt-ad-mount></div>
        </div>`;

    panelEl.innerHTML = `
      <div class="mt-header" data-mt-drag>
        <div class="mt-title">
          <img class="mt-logo" src="${chrome.runtime.getURL("icons/icon.svg")}" width="32" height="32" alt="" />
          <div>
            <div class="mt-name">Stake Mines Tracker</div>
            <div class="mt-status" data-mt-status>Starting…</div>
          </div>
        </div>
        <div class="mt-actions">
          <button type="button" class="mt-btn mt-icon" data-mt-min title="Minimize">─</button>
          <button type="button" class="mt-btn mt-icon" data-mt-close title="Hide panel">✕</button>
        </div>
      </div>
      <div class="mt-body" data-mt-body>
        ${adAtTop ? adSlotHtml : ""}
        <div class="mt-summary" data-mt-summary></div>
        <div class="mt-grid-wrap">
          <div class="mt-grid-label">Positional stats (💎 gems · 💣 mines · gem%)</div>
          <div class="mt-grid" data-mt-grid></div>
        </div>
        <div class="mt-current" data-mt-current></div>
        <div class="mt-history-wrap">
          <div class="mt-grid-label">Recent bets</div>
          <div class="mt-history" data-mt-history></div>
        </div>
        <div class="mt-options">
          <button type="button" class="mt-btn mt-toggle" data-mt-auto-reset title="When ON, positional stats and history clear automatically after a cashout. Busts keep accumulating.">
            <span class="mt-toggle-dot"></span>
            <span data-mt-auto-reset-label>Auto reset on win: OFF</span>
          </button>
        </div>
        <div class="mt-footer">
          <button type="button" class="mt-btn mt-danger" data-mt-reset>Reset stats</button>
          <button type="button" class="mt-btn mt-secondary" data-mt-export>Export JSON</button>
        </div>
        ${adAtTop ? "" : adSlotHtml}
      </div>
    `;
    document.documentElement.appendChild(panelEl);
    mountBannerAd(panelEl);

    panelEl.querySelector("[data-mt-min]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      minimized = !minimized;
      panelEl.classList.toggle("mt-minimized", minimized);
      const btn = panelEl.querySelector("[data-mt-min]");
      if (btn) btn.textContent = minimized ? "□" : "─";
    });

    panelEl.querySelector("[data-mt-close]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      panelEl.classList.add("mt-hidden");
    });

    panelEl.querySelector("[data-mt-reset]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      resetStats();
    });

    panelEl.querySelector("[data-mt-export]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      exportJson();
    });

    panelEl.querySelector("[data-mt-auto-reset]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleAutoResetOnWin();
    });

    setupDrag(panelEl.querySelector("[data-mt-drag]"), panelEl);

    // Restore position
    chrome.storage.local.get("minesTrackerUi").then((data) => {
      const ui = data.minesTrackerUi;
      if (ui?.left != null && ui?.top != null) {
        panelEl.style.left = `${ui.left}px`;
        panelEl.style.top = `${ui.top}px`;
        panelEl.style.right = "auto";
      }
      if (ui?.minimized) {
        minimized = true;
        panelEl.classList.add("mt-minimized");
      }
    });
  }

  function hidePanel() {
    const el = document.getElementById(UI_ID);
    if (el) el.classList.add("mt-hidden");
    hidePageAdBanner();
  }

  /**
   * Fill a support-button slot from ads-config.js (Smartlink-ready).
   * @param {HTMLElement|null} root
   * @param {"panel"|"page"|"popup"} surface
   */
  function mountBannerAd(root, surface = "panel") {
    const mount = root?.querySelector("[data-mt-ad-mount]");
    if (!mount) return;
    const api = globalThis.MinesTrackerAds;
    if (!api || typeof api.renderAdSlot !== "function") {
      const slot = root.querySelector("[data-mt-ad-slot]");
      if (slot) slot.style.display = "none";
      return;
    }
    api.renderAdSlot(mount, { surface }).catch((err) => {
      console.warn("[MinesTracker] support button render failed", err);
    });
  }

  /**
   * Fixed page "Support the developer" bar (same Smartlink as the panel button).
   */
  function ensurePageAdBanner() {
    if (!isMinesPath()) {
      hidePageAdBanner();
      return;
    }

    const adCfg =
      (typeof MINES_TRACKER_AD_CONFIG !== "undefined" && MINES_TRACKER_AD_CONFIG) || {};
    if (adCfg.enabled === false || adCfg.showPageBanner === false) {
      hidePageAdBanner();
      return;
    }

    let bar = document.getElementById(PAGE_AD_ID);
    if (!bar) {
      bar = document.createElement("div");
      bar.id = PAGE_AD_ID;
      bar.innerHTML = `
        <div class="mt-page-ad-inner">
          <div class="mt-ad-slot mt-support-slot" data-mt-ad-slot data-mt-ad-surface="page">
            <div class="mt-ad-label" data-mt-ad-label style="display:none"></div>
            <div class="mt-ad-mount" data-mt-ad-mount></div>
          </div>
          <button type="button" class="mt-page-ad-close" data-mt-page-ad-close title="Hide">✕</button>
        </div>
      `;
      document.documentElement.appendChild(bar);

      bar.querySelector("[data-mt-page-ad-close]")?.addEventListener("click", (e) => {
        e.stopPropagation();
        bar.classList.add("mt-hidden");
        try {
          sessionStorage.setItem("minesTrackerPageAdHidden", "1");
        } catch {
          /* ignore */
        }
      });
    }

    const pos = adCfg.pageBannerPosition === "top" ? "top" : "bottom";
    bar.setAttribute("data-position", pos);
    bar.classList.remove("mt-hidden");

    try {
      if (sessionStorage.getItem("minesTrackerPageAdHidden") === "1") {
        bar.classList.add("mt-hidden");
        return;
      }
    } catch {
      /* ignore */
    }

    mountBannerAd(bar, "page");
  }

  function hidePageAdBanner() {
    const bar = document.getElementById(PAGE_AD_ID);
    if (bar) bar.classList.add("mt-hidden");
  }

  function updatePanelStatus(text) {
    ensurePanel();
    const el = panelEl?.querySelector("[data-mt-status]");
    if (el) el.textContent = text;
  }

  function setupDrag(handle, panel) {
    if (!handle || !panel) return;

    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      if (e.target.closest("button")) return;
      const rect = panel.getBoundingClientRect();
      drag = {
        ox: e.clientX - rect.left,
        oy: e.clientY - rect.top,
      };
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    handle.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const x = Math.max(0, Math.min(window.innerWidth - 80, e.clientX - drag.ox));
      const y = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - drag.oy));
      panel.style.left = `${x}px`;
      panel.style.top = `${y}px`;
      panel.style.right = "auto";
    });

    handle.addEventListener("pointerup", () => {
      if (!drag) return;
      drag = null;
      const rect = panel.getBoundingClientRect();
      chrome.storage.local.set({
        minesTrackerUi: {
          left: rect.left,
          top: rect.top,
          minimized,
        },
      });
    });
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mines-tracker-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderPanel() {
    if (!panelEl) return;
    panelEl.classList.remove("mt-hidden");

    const autoBtn = panelEl.querySelector("[data-mt-auto-reset]");
    const autoLabel = panelEl.querySelector("[data-mt-auto-reset-label]");
    if (autoBtn) {
      autoBtn.classList.toggle("mt-toggle-on", state.autoResetOnWin);
      autoBtn.setAttribute("aria-pressed", state.autoResetOnWin ? "true" : "false");
    }
    if (autoLabel) {
      autoLabel.textContent = state.autoResetOnWin
        ? "Auto reset on win: ON"
        : "Auto reset on win: OFF";
    }

    const summary = panelEl.querySelector("[data-mt-summary]");
    if (summary) {
      summary.innerHTML = `
        <div class="mt-stat"><span class="mt-stat-label">Bets tracked</span><span class="mt-stat-value">${state.totalBets}</span></div>
        <div class="mt-stat mt-gem"><span class="mt-stat-label">Diamonds</span><span class="mt-stat-value">💎 ${state.totalGemsRevealed}</span></div>
        <div class="mt-stat mt-mine"><span class="mt-stat-label">Mines</span><span class="mt-stat-value">💣 ${state.totalMinesRevealed}</span></div>
        <div class="mt-stat"><span class="mt-stat-label">Known tiles</span><span class="mt-stat-value">${state.totalGemsRevealed + state.totalMinesRevealed}</span></div>
      `;
    }

    const grid = panelEl.querySelector("[data-mt-grid]");
    if (grid) {
      const cells = [];
      for (let i = 1; i <= GRID_SIZE; i++) {
        const key = String(i);
        const p = state.positions[key];
        const gems = p.gems;
        const mines = p.mines;
        const total = gems + mines;
        const gemPct = pct(gems, mines);
        const current = currentRound.tiles[key];
        const liveClass =
          current === "gem" ? "mt-live-gem" : current === "mine" ? "mt-live-mine" : "";

        cells.push(`
          <div class="mt-cell ${liveClass}" style="background:${heatColor(gems, mines)}" title="Tile ${i}: ${gems} diamonds, ${mines} mines">
            <div class="mt-cell-pos">${i}</div>
            <div class="mt-cell-counts">
              <span class="mt-c-gem">${gems}</span>
              <span class="mt-sep">/</span>
              <span class="mt-c-mine">${mines}</span>
            </div>
            <div class="mt-cell-pct">${total ? gemPct + "%" : "—"}</div>
          </div>
        `);
      }
      grid.innerHTML = cells.join("");
    }

    const current = panelEl.querySelector("[data-mt-current]");
    if (current) {
      if (currentRound.active && Object.keys(currentRound.tiles).length) {
        const entries = Object.entries(currentRound.tiles)
          .sort((a, b) => Number(a[0]) - Number(b[0]))
          .map(
            ([pos, kind]) =>
              `<span class="mt-chip mt-chip-${kind}">#${pos} ${kind === "gem" ? "💎" : "💣"}</span>`
          )
          .join("");
        current.innerHTML = `
          <div class="mt-grid-label">This round ${currentRound.minesSetting != null ? `· mines setting: ${currentRound.minesSetting}` : ""}</div>
          <div class="mt-chips">${entries}</div>
        `;
      } else {
        current.innerHTML = `
          <div class="mt-grid-label">This round</div>
          <div class="mt-muted">No tiles revealed yet in the current bet.</div>
        `;
      }
    }

    const history = panelEl.querySelector("[data-mt-history]");
    if (history) {
      if (!state.history.length) {
        history.innerHTML = `<div class="mt-muted">No completed bets yet. Play a round — revealed tiles are recorded automatically.</div>`;
      } else {
        history.innerHTML = state.history
          .slice(0, 12)
          .map((h, idx) => {
            const time = new Date(h.endedAt).toLocaleString();
            const resultClass =
              h.result === "bust" ? "mt-res-bust" : h.result === "cashout" ? "mt-res-cash" : "mt-res-other";
            return `
              <div class="mt-hist-row">
                <div class="mt-hist-top">
                  <span class="mt-hist-idx">#${state.totalBets - idx}</span>
                  <span class="mt-hist-result ${resultClass}">${h.result}</span>
                  <span class="mt-hist-counts">💎 ${h.gems} · 💣 ${h.mines}</span>
                </div>
                <div class="mt-hist-meta">${time}${h.minesSetting != null ? ` · mines: ${h.minesSetting}` : ""} · ${Object.keys(h.tiles).length} tiles</div>
              </div>
            `;
          })
          .join("");
      }
    }
  }

  function startObservers() {
    if (observer) observer.disconnect();
    observer = new MutationObserver(() => {
      // debounce via interval scan; mark signature dirty by clearing it lightly
      // full scan is cheap enough every SCAN_MS
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "data-game-tile-status", "data-revealed", "data-testid"],
    });

    if (scanTimer) clearInterval(scanTimer);
    scanTimer = setInterval(scanBoard, SCAN_MS);
    scanBoard();
  }

  // Re-show panel if user navigates SPA-style to mines
  let lastPath = location.pathname;
  setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      lastBoardSignature = "";
      if (isMinesPath()) {
        ensurePanel();
        scanBoard();
      } else {
        hidePanel();
      }
    }
  }, 800);

  // Keyboard: Alt+Shift+M toggles panel
  window.addEventListener("keydown", (e) => {
    if (e.altKey && e.shiftKey && e.key.toLowerCase() === "m") {
      ensurePanel();
      panelEl?.classList.toggle("mt-hidden");
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[STORAGE_KEY]) return;
    const next = changes[STORAGE_KEY].newValue;
    const prev = changes[STORAGE_KEY].oldValue;
    if (!next) return;

    // Popup (or another tab) wiped stats → ignore current revealed board too
    const wiped =
      prev &&
      (Number(prev.totalBets) > 0 ||
        Number(prev.totalGemsRevealed) > 0 ||
        Number(prev.totalMinesRevealed) > 0) &&
      Number(next.totalBets) === 0 &&
      Number(next.totalGemsRevealed) === 0 &&
      Number(next.totalMinesRevealed) === 0 &&
      (!next.history || next.history.length === 0);

    state = migrateState(next);
    if (wiped) {
      if (pendingFinalizeTimer) {
        clearTimeout(pendingFinalizeTimer);
        pendingFinalizeTimer = null;
      }
      currentRound = emptyRound();
      awaitingBoardReset = true;
      lastBoardSignature = "";
      updatePanelStatus("Stats reset — waiting for next fresh board (current reveal ignored)");
    }
    renderPanel();
  });

  // Boot
  loadState().then(() => {
    startObservers();
    console.info("[MinesTracker] active — Alt+Shift+M toggles panel");
  });
})();
