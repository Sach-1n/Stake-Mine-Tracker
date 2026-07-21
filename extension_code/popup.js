const STORAGE_KEY = "minesTrackerV1";

async function load() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const state = data[STORAGE_KEY];
  const bets = state?.totalBets ?? 0;
  const gems = state?.totalGemsRevealed ?? 0;
  const mines = state?.totalMinesRevealed ?? 0;
  document.getElementById("bets").textContent = String(bets);
  document.getElementById("gems").textContent = String(gems);
  document.getElementById("mines").textContent = String(mines);
  document.getElementById("known").textContent = String(gems + mines);
  const auto = Boolean(state?.autoResetOnWin);
  const autoEl = document.getElementById("auto");
  if (autoEl) {
    autoEl.textContent = auto ? "ON" : "OFF";
    autoEl.className = "value " + (auto ? "gem" : "");
  }
}

document.getElementById("reset").addEventListener("click", async () => {
  if (!confirm("Reset all Mines tracker stats? This cannot be undone.")) return;
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const keptAuto = Boolean(data[STORAGE_KEY]?.autoResetOnWin);
  const positions = {};
  for (let i = 1; i <= 25; i++) positions[String(i)] = { gems: 0, mines: 0 };
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      version: 1,
      totalBets: 0,
      totalGemsRevealed: 0,
      totalMinesRevealed: 0,
      autoResetOnWin: keptAuto,
      positions,
      history: [],
    },
  });
  document.getElementById("msg").textContent = "Stats cleared.";
  load();
});

load();
