import type { History } from "../../ipc-types";
import { escape, icon, subjectColor, subjectLabel } from "../markup";

const HISTORY_THRESHOLD_SECONDS = 300;

const historyDateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const duration = (n: number) =>
  n < 60
    ? `${n}s`
    : n < 3600
      ? `${Math.floor(n / 60)}m ${String(n % 60).padStart(2, "0")}s`
      : `${Math.floor(n / 3600)}h ${Math.floor(n / 60) % 60}m`;

function recentDuration(seconds: number) {
  const exact = seconds < 3600
    ? duration(seconds)
    : `${duration(seconds)} ${String(seconds % 60).padStart(2, "0")}s`;
  const minutes = Math.round(seconds / 60);
  const rounded = seconds < 60 ? exact
    : minutes < 60 ? `${minutes}m`
    : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return rounded === exact
    ? `<strong class="history-duration">${rounded}</strong>`
    : `<strong class="history-duration" tabindex="0" aria-label="${exact}" data-exact-duration="${exact}">${rounded}</strong>`;
}

export function createHistoryView(
  workspace: HTMLElement,
  loadHistory: () => Promise<void>,
) {
  let historyTab = "recent";
  let panelRendered: Element | null = null;
  let renderedHistory: History | null | undefined;
  let renderedHistoryTab = "";
  let renderedHistoryConnected: boolean | undefined;
  let renderedBalance: number | undefined;
  let renderedPending: Record<string, number> | undefined;
  let renderedPendingKey = "";

  function renderHistory(
    history: History | null,
    connected: boolean,
    balanceSeconds = 0,
    pendingFocus?: Record<string, number>,
  ) {
    const panel = workspace.querySelector("#history-panel");
    if (!panel) return;
    if (!panel.querySelector("#history-list")) {
      panel.innerHTML = `
        <div class="history-top">
          <div class="history-heading">
            <div class="history-title">
              ${icon("history")}
              <h2>History</h2>
              <span class="history-time-zone">WIB</span>
            </div>
            <div class="history-controls">
              <div class="history-tabs">
                <button data-tab="recent">Recent</button>
                <button data-tab="summary">Subjects</button>
              </div>
              <button id="refresh-history" class="icon-button small" aria-label="Refresh history" title="Refresh history">${icon("reset")}</button>
            </div>
          </div>
          <div id="history-list"></div>
        </div>
        <div id="history-summary-bar" class="history-summary-bar" hidden></div>
      `;
      panel
        .querySelectorAll<HTMLButtonElement>("[data-tab]")
        .forEach((button) => {
          button.addEventListener("click", () => {
            historyTab = button.dataset.tab!;
            renderHistory(
              renderedHistory ?? null,
              renderedHistoryConnected ?? false,
              renderedBalance ?? 0,
              renderedPending,
            );
          });
        });
      panel
        .querySelector("#refresh-history")!
        .addEventListener("click", loadHistory);
    }
    const pendingKey = JSON.stringify(pendingFocus ?? {});
    if (
      panelRendered === panel &&
      renderedHistory === history &&
      renderedHistoryTab === historyTab &&
      renderedHistoryConnected === connected &&
      renderedBalance === balanceSeconds &&
      renderedPendingKey === pendingKey
    )
      return;
    panelRendered = panel;
    renderedHistory = history;
    renderedHistoryTab = historyTab;
    renderedHistoryConnected = connected;
    renderedBalance = balanceSeconds;
    renderedPending = pendingFocus;
    renderedPendingKey = pendingKey;
    panel.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((button) => {
      const active = button.dataset.tab === historyTab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const summaryBar = panel.querySelector<HTMLElement>("#history-summary-bar")!;
    if (connected && history) {
      const totalSeconds = history.summary.reduce((acc, item) => acc + item.duration_seconds, 0);
      const totalCount = history.summary.reduce((acc, item) => acc + item.count, 0);
      const sessionWord = totalCount === 1 ? "session" : "sessions";
      summaryBar.hidden = false;
      summaryBar.innerHTML = `
        <div>
          <span class="eyebrow">TOTAL FOCUS</span>
          <strong>${duration(totalSeconds)} · ${totalCount} ${sessionWord}</strong>
        </div>
        <div>
          <span class="eyebrow">BANKED</span>
          <strong class="summary-banked">${duration(balanceSeconds)}</strong>
        </div>
      `;
    } else {
      summaryBar.hidden = true;
      summaryBar.innerHTML = "";
    }

    const list = panel.querySelector("#history-list")!;
    if (!connected)
      list.innerHTML =
        '<p class="empty-state">Reconnect to load your history.</p>';
    else if (!history)
      list.innerHTML = '<p class="empty-state">Loading your sessions…</p>';
    else if (historyTab === "recent") {
      const pending = Object.entries(pendingFocus ?? {});
      const pendingMarkup = pending.length
        ? `<section class="history-pending" aria-label="Pending focus">
            <div class="history-pending-heading">
              <strong>Pending focus</strong>
              <details>
                <summary aria-label="Recording rules" title="Recording rules">i</summary>
                <p>Focus of at least 15 seconds is saved per subject. When it reaches 5 minutes,
                  History records the total with the last session’s mode.</p>
              </details>
            </div>
            ${pending.map(([subject, seconds]) => {
              const name = escape(subjectLabel(subject));
              return `<div class="history-pending-row">
                <div><span>${name}</span><strong>${duration(seconds)} / 5m</strong></div>
                <progress aria-label="${name} pending focus" value="${seconds}" max="${HISTORY_THRESHOLD_SECONDS}"></progress>
                <small>${duration(HISTORY_THRESHOLD_SECONDS - seconds)} more to record a session</small>
              </div>`;
            }).join("")}
          </section>`
        : "";
      const sessions = history.sessions.length
        ? history.sessions
            .map((session) => {
              const date = historyDateFormat.format(new Date(session.recorded_at));
              const mode = session.mode === "manual" ? "Manual" : "Pomodoro";
              const dot = subjectColor(session.subject);
              return `<div class="history-row">
                <i class="session-dot" style="background:${dot}" aria-hidden="true"></i>
                <div>
                  <strong>${escape(subjectLabel(session.subject))}</strong>
                  <div class="history-session-meta">
                    <time datetime="${escape(session.recorded_at)}">${escape(date)}</time>
                    <span class="history-mode-badge">${mode}</span>
                  </div>
                </div>
                ${recentDuration(session.duration_seconds)}
              </div>`;
            })
            .join("")
        : '<p class="empty-state">No recorded sessions yet.</p>';
      list.innerHTML = pendingMarkup + sessions;
    } else
      list.innerHTML = history.summary.length
        ? history.summary
            .map((s) => {
              const dot = subjectColor(s.subject);
              return `<div class="history-row">
                <i class="session-dot" style="background:${dot}" aria-hidden="true"></i>
                <div><strong>${escape(subjectLabel(s.subject))}</strong><span>${s.count} ${s.count === 1 ? "session" : "sessions"}</span></div>
                <strong class="history-duration">${duration(s.duration_seconds)}</strong>
              </div>`;
            })
            .join("")
        : '<p class="empty-state">No sessions yet.</p>';
  }

  let compactHistoryMarkup = "";
  function renderCompactHistory(history: History | null, connected: boolean) {
    const list = workspace.querySelector<HTMLElement>("#compact-history-list")!;
    const markup = !connected
      ? '<p class="empty-state">Reconnect to load your history.</p>'
      : !history
        ? '<p class="empty-state">Loading your sessions\u2026</p>'
        : history.sessions.length
          ? history.sessions.slice(0, 3).map((session) => {
              const subject = escape(subjectLabel(session.subject));
              const date = historyDateFormat.format(new Date(session.recorded_at));
              const dot = subjectColor(session.subject);
              return `<div class="history-row">
                <i class="session-dot" style="background:${dot}" aria-hidden="true"></i>
                <div><strong title="${subject}">${subject}</strong><span>${escape(date)}</span></div>
                <strong>${duration(session.duration_seconds)}</strong>
              </div>`;
            }).join("")
          : '<p class="empty-state">No sessions yet.</p>';
    if (markup !== compactHistoryMarkup || list.innerHTML === "") {
      list.innerHTML = markup;
      compactHistoryMarkup = markup;
    }
  }

  return {
    renderHistory,
    renderCompactHistory,
    selectRecent() {
      historyTab = "recent";
    },
  };
}
