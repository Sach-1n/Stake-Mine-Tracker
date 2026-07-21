/**
 * "Support the developer" button config.
 *
 * Paste your Adsterra Smartlink (or any URL) into clickUrl.
 * Both the stats-panel button and the fixed page button use this.
 */
// eslint-disable-next-line no-unused-vars
const MINES_TRACKER_AD_CONFIG = {
  /** Master switch */
  enabled: true,

  /** Button label */
  label: "Support the developer",

  /** Optional short line under the button */
  subtitle: "Thanks for keeping this free",

  /**
   * Your Adsterra Smartlink / Direct Link (or any support URL).
   * Example: "https://www.effectivegatecpm.com/xxxx/yyyy"
   *
   * Tips if the page never loads after click:
   * - Prefer Adsterra "Direct Link" (not popunder-only) creatives.
   * - Ad blockers (uBlock, Brave Shields, etc.) block *cpm* / Adsterra
   *   domains. Use an Anti-AdBlock / custom-domain Smartlink from Adsterra,
   *   or a short redirect you control (e.g. your own domain → Smartlink).
   * - After changing this URL, reload the extension on chrome://extensions.
   */
  clickUrl:
    "https://www.effectivecpmnetwork.com/mw0mfqdtde?key=fc7128bc59ec4697f4ad68f6a049b838",

  /** Preferred target when falling back to a plain <a> (extension opens via tabs API) */
  target: "_blank",

  /** Where the button sits inside the stats panel: "top" | "bottom" */
  panelPosition: "bottom",

  /** Show the fixed page support bar on Mines */
  showPageBanner: true,

  /** Page bar dock: "bottom" | "top" */
  pageBannerPosition: "bottom",

  /** Not used (popup has no support button) */
  showInPopup: false,

  /**
   * Optional remote JSON override, e.g.:
   * { "clickUrl": "https://...", "label": "Support the developer" }
   */
  remoteConfigUrl: "",
};
