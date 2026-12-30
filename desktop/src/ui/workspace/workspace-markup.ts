import { icon } from "../markup";

export function workspaceMarkup(
  manual: readonly number[],
  pendingFeedback: string,
) {
  const durationFields = ["Hours", "Minutes"]
    .map((name, i) => {
      const value = String(manual[i]).padStart(2, "0");
      return `<label class="duration-tile">
        <input id="duration-${i}" aria-label="${name}" inputmode="numeric"
               maxlength="2" value="${value}">
        <span class="drag-label" data-index="${i}">${name}</span>
      </label>`;
    })
    .join('<span class="colon">:</span>');

  return `
  <section class="timer-panel panel">
    <div id="save-toast" class="save-toast" role="status" aria-live="polite" hidden></div>
    <div class="timer-toolbar-slot"></div>
    <div class="section-top">
      <span class="compact-phase compact-only"></span>
      <div class="panel-heading">
        <span class="eyebrow"></span>
        ${pendingFeedback}
      </div>
    </div>
    <div class="compact-subject compact-only"><strong></strong><span></span></div>
    <div class="card-toolbar">
      <div class="mode-tabs" role="group" aria-label="Timer mode">
        <button data-mode="pomodoro">Pomodoro</button>
        <button data-mode="manual">Manual</button>
      </div>
      <div class="subject-controls">
        <button id="subject" class="subject-picker" aria-haspopup="listbox" aria-expanded="false">
          <i class="subject-dot" aria-hidden="true"></i>
          <span class="subject-name"></span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>
        </button>
        <div id="subject-popup" class="subject-popup" popover="auto"
             role="listbox" aria-label="Study subjects">
          <div id="subject-menu" class="subject-context" role="menu" hidden>
            <button role="menuitem" id="context-rename">Rename subject</button>
            <button role="menuitem" id="context-delete">Remove subject</button>
          </div>
        </div>
        <button id="add-subject" class="icon-button small" aria-label="Add subject" title="Add subject">
          ${icon("plus")}
        </button>
        <button id="delete-subject" class="icon-button small" aria-label="Delete selected subject" title="Delete selected subject">
          ${icon("trash")}
        </button>
      </div>
    </div>
    <div class="timer-stage">
    <div class="timer-mode-content">
    <div class="timer-face">
      <svg class="progress-ring" viewBox="0 0 300 300" aria-hidden="true">
        <circle class="ring-track" cx="150" cy="150" r="137"/>
        <circle class="ring-fill" cx="150" cy="150" r="137" style="stroke-dasharray:860.8"/>
      </svg>
      <div class="timer-content">
        <span class="phase-icon"></span>
        <span id="phase-pill" class="phase-pill" aria-hidden="true"><i></i><span></span></span>
        <div id="countdown" class="countdown" aria-label="Time remaining"></div>
        <span class="timer-caption"></span>
        <span id="estimate" class="estimate"></span>
      </div>
    </div>
    <div id="cycle-strip" class="cycle-strip" aria-hidden="true">
      <span class="cycle-label"></span>
      <div class="cycle-segments">
        <i></i><i></i><i></i><i></i>
      </div>
      <span class="cycle-bonus"></span>
    </div>
    </div>
    <div class="timer-mode-content">
    <div id="manual-console" class="manual-console" hidden>
      <div class="manual-console-top">
        <span class="manual-pill"><i></i>MANUAL · READY</span>
        <span id="manual-estimate" class="manual-estimate"></span>
      </div>
      <div class="duration-fields" aria-label="Manual duration">${durationFields}</div>
      <div class="manual-presets" role="group" aria-label="Quick duration presets">
        <button type="button" class="preset-chip" data-preset="900">15m</button>
        <button type="button" class="preset-chip" data-preset="1800">30m</button>
        <button type="button" class="preset-chip" data-preset="2700">45m</button>
        <button type="button" class="preset-chip" data-preset="3600">1h</button>
        <button type="button" class="preset-chip" data-add="300">+5m</button>
      </div>
      <p class="manual-hint">Type, scroll, or drag labels to adjust duration</p>
    </div>
    <div id="manual-contribution">
      <label class="check-row">
        <div class="contribution-copy">
          <span class="contribution-title">Count toward Pomodoro</span>
          <p id="manual-contribution-hint" class="hint">Completed or stopped time counts toward your focus target.</p>
        </div>
        <input id="manual-counts" type="checkbox" role="switch" aria-describedby="manual-contribution-hint">
      </label>
    </div>
    </div>
    </div>
    <div class="timer-actions">
      <button id="primary" class="primary"></button>
      <button id="reset" class="secondary">${icon("stop")}Stop</button>
    </div>
    <button id="skip" class="text-button compact-only">Skip break</button>
    <div class="bank-bar">
      <div class="bank-info">
        <span class="bank-icon" aria-hidden="true">${icon("cup")}</span>
        <div class="bank-text">
          <div class="bank-label-row"><span class="bank-label">Break bank</span>
            ${import.meta.env.DEV ? '<button id="dev-tools-trigger" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="dev-tools-popup">DEV tools</button>' : ''}
          </div>
          <strong id="balance-value"></strong>
        </div>
      </div>
      <div id="bank-actions-slot">
        <div class="break-actions">
          <button id="break-all" class="bank-pill bank-pill-primary">Use all</button>
          <button id="break-choose" class="bank-pill" aria-haspopup="dialog" aria-expanded="false" aria-controls="break-custom-popup">Custom</button>
        </div>
      </div>
      <button id="skip-bank" class="bank-pill bank-pill-primary" hidden>Skip &amp; bank rest</button>
      <span id="bank-manual-note" class="bank-manual-note" hidden>Available in Pomodoro mode</span>
    </div>
    <div id="break-custom-popup" class="break-custom-popup" popover="auto" role="dialog" aria-labelledby="break-custom-heading">
      <div class="break-custom-head">
        <span id="break-custom-heading">Custom break</span>
        <span id="break-custom-max" class="break-custom-max"></span>
      </div>
      <form id="break-form" class="break-form">
        <div class="break-stepper">
          <button type="button" id="break-step-down" class="break-step-btn" aria-label="Decrease break by 1 minute">−</button>
          <button type="button" id="break-duration-display" class="break-duration-display"
                  title="Click to type minutes (15) or hours (1h 5m)" aria-label="Edit break duration">5 min</button>
          <div id="break-edit-wrap" class="break-edit-wrap" hidden>
            <input id="break-minutes" class="break-duration-input" inputmode="text" type="text"
                   value="5" title="Type minutes (15) or hours (1h 5m)"
                   aria-label="Break duration in minutes" aria-describedby="break-duration-error">
            <span class="break-edit-unit" aria-hidden="true">min</span>
          </div>
          <button type="button" id="break-step-up" class="break-step-btn" aria-label="Increase break by 1 minute">+</button>
        </div>
        <div id="break-preset-chips" class="break-preset-chips" role="group" aria-label="Quick break presets"></div>
        <p id="break-duration-error" class="error-text break-custom-error" aria-live="polite"></p>
        <button class="break-custom-submit" type="submit">Start break</button>
      </form>
    </div>
    ${import.meta.env.DEV ? `
    <div id="dev-tools-popup" class="developer-tools" popover="auto" role="dialog" aria-labelledby="developer-tools-heading">
      <div class="developer-tools-heading">
        <h3 id="developer-tools-heading">Developer tools</h3>
        <span class="developer-tools-badge">DEV only</span>
      </div>
      <div class="developer-balance-row">
        <span class="muted">Break balance</span>
        <strong id="dev-balance-value" aria-live="polite"></strong>
      </div>
      <div class="developer-balance-actions">
          <button id="dev-add-five-minutes" type="button" class="secondary"
            aria-label="Add 5 minutes of test balance (DEV)">+5m</button>
          <button id="dev-add-balance" type="button" class="secondary"
            aria-label="Add 60 minutes of test balance (DEV)">+60m</button>
          <button id="dev-reset-balance" type="button" class="secondary"
            aria-label="Reset test balance (DEV)">Reset</button>
      </div>
      <div class="developer-tools-notes">
        <p>Available while the timer is stopped.</p>
        <p>Saved in local DEV data.</p>
      </div>
    </div>` : ""}
    <div class="compact-footer compact-only">
      <span>Break balance <strong id="compact-balance"></strong></span>
      <button id="compact-detail-toggle" class="text-button"
              aria-expanded="false" aria-controls="compact-details">Details ${icon("chevron")}</button>
    </div>
    <div id="compact-details" class="compact-only" role="region" aria-label="Timer details">
      <p id="manual-contribution-status" class="hint"></p>
    </div>
    <div class="panel-bottom compact-only">
      <section id="compact-history-preview" class="compact-only" aria-label="Recent history">
        <div class="compact-history-heading">
          <span>${icon("history")}History</span>
          <button id="compact-history" class="text-button">View all</button>
        </div>
        <div id="compact-history-list" aria-live="polite"></div>
      </section>
    </div>
  </section>
  <section id="history-panel" class="panel history-panel" hidden></section>
  `;
}
