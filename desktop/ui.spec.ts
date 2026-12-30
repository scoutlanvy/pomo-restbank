import { test, expect, type Page } from "@playwright/test";
import { tmpdir } from "node:os";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
async function mock(page: Page, overrides: Record<string, unknown> = {}) {
  await page.route("**/src/main.ts*", async (route) => {
    const response = await route.fetch();
    const original = await response.text();
    const bootstrap = `
import { mockIPC as _mockIPC, mockWindows as _mockWindows } from '/node_modules/@tauri-apps/api/mocks.js';
_mockWindows('main');
window._monitor={name:'Test',scaleFactor:1,position:{x:0,y:0},size:{width:1920,height:1080},workArea:{position:{x:0,y:0},size:{width:1920,height:1040}}};
window._native={resizable:true,maximizable:true,maximized:false,position:{x:200,y:100},size:{width:680,height:850},minimum:{width:390,height:560},calls:[],fail:null};
function nativeIPC(cmd,args){
 const n=window._native;const key=cmd.split('|')[1];n.calls.push(key);
 if(n.fail===key){n.fail=null;throw new Error('Simulated window failure');}
 const val=args?.value?.toJSON?.();const v=val?.Physical??val?.Logical;
 switch(key){
 case 'set_theme':n.theme=args.value;return;
 case 'set_background_color':n.background=args.value;return;
 case 'is_resizable':return n.resizable;
 case 'is_maximizable':return n.maximizable;
 case 'set_resizable':n.resizable=args.value;return;
 case 'set_maximizable':n.maximizable=args.value;return;
 case 'is_maximized':return n.maximized;
 case 'inner_size':return {...n.size};
 case 'outer_size':return {width:n.size.width+16,height:n.size.height+39};
 case 'outer_position':return {...n.position};
 case 'scale_factor':return window._monitor.scaleFactor;
 case 'available_monitors':return [window._monitor];
 case 'current_monitor':return window._monitor;
 case 'set_size':n.resizeLayouts=(n.resizeLayouts??[]);n.resizeLayouts.push({detailsHidden:document.querySelector('#compact-details')?.hidden,overflow:document.documentElement.style.overflowY});n.size={...v};return;
 case 'set_min_size':n.minimum={...v};return;
 case 'set_position':n.position={...v};return;
 case 'maximize':n.restore={size:{...n.size},position:{...n.position}};n.maximized=true;n.position={x:0,y:0};n.size={width:1904,height:1001};return;
 case 'unmaximize':n.maximized=false;if(n.restore){n.size={...n.restore.size};n.position={...n.restore.position};}return;
 default:throw new Error('Unhandled window mock '+cmd);
 }
}
window._commands=[];window._historyRequests=0;window._retryRequests=0;window._holdCommand=false;
window._view={snapshot:{state:{revision:1,tick_sequence:0,mode:'pomodoro',subject:'Umum',status:'idle',timer:null,balance_seconds:300,cycle_position:0,shared_progress:0,per_subject_progress:{},settings:{focus_scope:'shared',tick_sound:false,tick_volume:100},subjects:['Umum','English','Programming'],focus_seconds:1500,short_break:300,long_break:900,alarm_id:null},server_time_ms:Date.now(),storage_error:null,preview:false},connection:'connected',endpoint:'ws://127.0.0.1:4317/v1/ws',has_token:true,pending:null,error:null,profile:'test',preview:false,};window._defaultSnapshot=window._view.snapshot;Object.assign(window._view,${JSON.stringify(overrides)});
_mockIPC((cmd,args)=>{if(cmd==='plugin:app|version')return '0.3.0';if(cmd==='plugin:webview|set_webview_background_color'){window._native.webviewBackground=args.value;return;}if(cmd.startsWith('plugin:window|'))return nativeIPC(cmd,args);if(cmd==='get_view')return window._view;if(cmd==='save_application_preferences'){window._application=args;return null;}if(cmd==='quit_application'){window._quitRequests=(window._quitRequests??0)+1;return null;}if(cmd==='initialize_local'){window._imports=(window._imports??[]);window._imports.push(args);if(window._importError)throw new Error(window._importError);return window._update({initializing:false,import_available:false,snapshot:window._defaultSnapshot,connection:'connected'});}if(cmd==='send_command'){window._commands.push(args.command);if(window._holdCommand)return new Promise((resolve,reject)=>{window._finishCommand=(error)=>error?reject(error):resolve(null);});return null;}if(cmd==='connect_server'){window._connection=args;return null;}if(cmd==='retry_pending'){window._retryRequests++;return null;}if(cmd==='request_history'){window._historyRequests++;return null;}},{shouldMockEvents:true});
window._update=async (partial)=>{window._view={...window._view,...partial};await window.__TAURI_INTERNALS__.invoke('plugin:event|emit',{event:'restbank:view',payload:window._view});};
`;
    await route.fulfill({ response, body: bootstrap + original });
  });
  await page.goto("/");
  await expect(page.locator("#settings")).toBeVisible();
}

async function setColorTheme(page: Page, theme: "light" | "dark") {
  await page.getByRole("button", { name: "Open settings" }).click();
  await page.getByRole("tab", { name: "Application" }).click();
  await page.getByLabel("Color theme").selectOption(theme);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.keyboard.press("Escape");
}
test("minimal timer stays usable in both themes and narrow window", async ({
  page,
}) => {
  await mock(page);
  await expect.poll(() => page.evaluate(() => (window as any)._native?.theme)).toBe("light");
  await expect(page.locator("#countdown")).toHaveText("25:00");
  await page.screenshot({
    path: join(tmpdir(), "pomo-restbank-ui-light.png"),
    fullPage: true,
  });
  await setColorTheme(page, "dark");
  await expect.poll(() => page.evaluate(() => (window as any)._native.theme)).toBe("dark");
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any)._native?.theme)).toBe("dark");
  await page.screenshot({
    path: join(tmpdir(), "pomo-restbank-ui-dark.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 700 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await expect(page.getByRole("button", { name: "Start focus" })).toBeEnabled();
});

test("Color theme uses the shared dropdown styles and supports keyboard selection", async ({ page }) => {
  await mock(page);
  await page.getByRole("button", { name: "Open settings" }).click();
  await page.getByRole("tab", { name: "Application" }).click();
  const theme = page.getByLabel("Color theme");
  const closeBehavior = page.locator("#close-behavior");
  const expectSelectedStyle = async () => {
    const selectedBackground = await closeBehavior.locator("option:checked").evaluate(
      (option) => getComputedStyle(option).backgroundColor,
    );
    await expect(theme.locator("option:checked")).toHaveCSS("background-color", selectedBackground);
  };

  await expect(theme).toHaveCSS("appearance", "base-select");
  await expectSelectedStyle();
  await theme.press("Space");
  await expect(page.locator("#theme:open")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(theme).toHaveValue("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await expectSelectedStyle();
  await theme.press("Space");
  await expect(page.locator("#theme:open")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("#theme:open")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("Full toolbar stays inside the card and reuses its controls in Compact", async ({ page }) => {
  await mock(page);
  const toolbar = page.locator(".timer-toolbar-slot .workspace-controls");
  const compactToggle = page.locator("#compact-toggle");
  await page.setViewportSize({ width: 390, height: 700 });
  await expect(toolbar).toBeVisible();
  await expect(toolbar).toHaveText(/History\s+Compact\s+Settings/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const original = await compactToggle.elementHandle();
  await page.keyboard.press("Tab");
  await expect(page.locator("#history-toggle")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#history-panel")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("#history-panel")).toBeHidden();
  await page.keyboard.press("Tab");
  await expect(compactToggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".section-top .workspace-controls")).toBeVisible();
  await expect(compactToggle).toBeFocused();
  await expect(page.locator("#history-toggle")).toBeHidden();
  await expect(page.locator("#settings")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(toolbar).toBeVisible();
  await expect(compactToggle).toBeFocused();
  expect(await compactToggle.evaluate((node, before) => node === before, original)).toBe(true);
});

test("Settings exposes shortcuts in a keyboard-accessible tab", async ({ page }) => {
  await mock(page);
  await expect(page.locator("footer")).toHaveCount(0);
  await page.getByRole("button", { name: "Open settings" }).click();
  const timerTab = page.getByRole("tab", { name: "Timer" });
  const shortcutsTab = page.getByRole("tab", { name: "Shortcuts" });
  const panel = page.getByRole("tabpanel", { name: "Shortcuts" });
  await expect(timerTab).toHaveAttribute("aria-selected", "true");
  await expect(panel).toBeHidden();
  await timerTab.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Application" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(shortcutsTab).toBeFocused();
  await expect(shortcutsTab).toHaveAttribute("aria-selected", "true");
  await expect(panel.locator("dt")).toHaveText(["Pause / Resume", "Stop", "History"]);
  await expect(panel.locator("kbd")).toHaveText(["Space", "S", "H"]);

  const settingsTitle = page.getByRole("heading", { name: "Settings", exact: true });
  await settingsTitle.dblclick();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await panel.getByText("Pause / Resume", { exact: true }).dblclick();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");

  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
    await page.setViewportSize({ width: 390, height: 560 });
    await expect(panel.getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible();
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.keyboard.press("h");
  await expect(page.locator("#history-panel")).toBeVisible();
  await page.keyboard.press("h");
  await expect(page.locator("#history-panel")).toBeHidden();
  await updateState(page, { status: "paused" });
  await page.keyboard.press("s");
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "reset",
  });
});
test("History explains recording rules without listing pending focus", async ({ page }) => {
  await mock(page);
  await updateState(page, { subject: "English", pending_focus: { English: 22 } });
  await page.locator("#history-toggle").click();
  await page.evaluate(async () => {
    await (window as any).__TAURI_INTERNALS__.invoke("plugin:event|emit", {
      event: "restbank:history",
      payload: { type: "history", sessions: [], summary: [] },
    });
  });
  const history = page.locator("#history-panel");
  const rules = history.getByText("When focus appears in History");
  const rulesToggle = history.getByLabel("Recording rules");
  const recent = history.getByRole("button", { name: "Recent", exact: true });
  const subjects = history.getByRole("button", { name: "Subjects", exact: true });
  const recentBounds = (await recent.boundingBox())!;
  const subjectsBounds = (await subjects.boundingBox())!;
  const tabY = recentBounds.y + recentBounds.height / 2;
  await page.mouse.move(recentBounds.x + 2, tabY);
  await page.mouse.down();
  await page.mouse.move(subjectsBounds.x + subjectsBounds.width - 2, tabY, { steps: 8 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await subjects.click();
  await expect(subjects).toHaveAttribute("aria-pressed", "true");
  await recent.click();
  await expect(recent).toHaveAttribute("aria-pressed", "true");

  await expect(history.getByText("WIB", { exact: true })).toHaveCount(0);
  await expect(history.getByRole("progressbar")).toHaveCount(0);
  await expect(rules).toBeHidden();
  await expect(rulesToggle.locator("svg circle")).toHaveCount(1);
  await rulesToggle.click();
  await expect(rules).toBeVisible();
  await expect(history.getByText("Focus of 15s or more is saved.")).toBeVisible();
  await expect(history.getByText("History records each subject at 5m.")).toBeVisible();
  await expect(history.getByText("History records each subject at 5m.")).toHaveCSS("user-select", "none");
  const headingBounds = (await history.locator(".history-heading").boundingBox())!;
  const popoverBounds = (await history.locator(".history-recording-rules-content").boundingBox())!;
  expect(popoverBounds.x).toBeGreaterThanOrEqual(headingBounds.x);
  expect(popoverBounds.x + popoverBounds.width).toBeLessThanOrEqual(headingBounds.x + headingBounds.width);
  await rulesToggle.press("Enter");
  await expect(rules).toBeHidden();
  await expect(page.locator("#history-list .history-row")).toHaveCount(0);
  await page.locator("#delete-subject").click();
  await expect(page.getByRole("dialog")).toContainText("22 seconds of pending focus will be lost.");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await updateState(page, { pending_focus: {} });
  await page.evaluate(async () => {
    await (window as any).__TAURI_INTERNALS__.invoke("plugin:event|emit", {
      event: "restbank:history",
      payload: {
        type: "history",
        sessions: [{
          subject: "English",
          duration_seconds: 300,
          mode: "manual",
          recorded_at: "2026-12-18T00:00:00Z",
        }],
        summary: [{ subject: "English", duration_seconds: 300, count: 1 }],
      },
    });
  });
  await expect(history.locator(".history-row")).toHaveCount(1);
  await expect(history.locator(".history-duration")).toHaveText("5m");
  await expect(page.locator(".history-mode-badge")).toHaveText("Manual");
  await page.locator("#delete-subject").click();
  await expect(page.getByRole("dialog")).not.toContainText("pending focus");
});

test("Recent rounds minutes and reveals exact durations with keyboard focus", async ({ page }) => {
  await mock(page);
  await page.locator("#history-toggle").click();
  await page.evaluate(async () => {
    await (window as any).__TAURI_INTERNALS__.invoke("plugin:event|emit", {
      event: "restbank:history",
      payload: {
        type: "history",
        sessions: [329, 330, 30, 1].map((duration_seconds) => ({
          subject: "Umum",
          duration_seconds,
          mode: "manual",
          recorded_at: "2026-12-18T00:00:00Z",
        })),
        summary: [],
      },
    });
  });
  const durations = page.locator("#history-list .history-duration");
  await expect(durations).toHaveText(["5m", "6m", "30s", "1s"]);
  const subject = page.locator("#history-list").getByText("General", { exact: true }).first();
  const bounds = (await subject.boundingBox())!;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(bounds.x + 1, y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width - 1, y, { steps: 6 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");

  await page.locator('[data-tab="summary"]').focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(durations.first()).toBeFocused();
  await expect(durations.first()).toHaveAttribute("aria-label", "5m 29s");
  expect(await durations.first().evaluate(
    (element) => getComputedStyle(element, "::after").content,
  )).toBe('"5m 29s"');
});

test("timer text stays unselected after dragging or selecting all", async ({ page }) => {
  await mock(page);
  const countdown = page.locator("#countdown");
  const selectedText = () => page.evaluate(() => window.getSelection()?.toString() ?? "");

  for (const compact of [false, true]) {
    if (compact) await enterCompact(page);
    await expect(countdown).toHaveText("25:00");
    await countdown.scrollIntoViewIfNeeded();
    const bounds = (await countdown.boundingBox())!;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(bounds.x + bounds.width * 0.2, y);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.8, y, { steps: 8 });
    await page.mouse.up();
    expect(await selectedText()).toBe("");

    await page.keyboard.press("Control+a");
    expect(await selectedText()).not.toContain("25:00");
    expect(await selectedText()).not.toContain("Start focus");
    await page.evaluate(() => window.getSelection()?.removeAllRanges());
  }
});

test("manual input commits valid values, restores invalid values and sends total seconds", async ({
  page,
}) => {
  await mock(page);
  await page.evaluate(() => {
    const w = window as any;
    w._view.snapshot.state.mode = "manual";
    return w._update({});
  });
  const hours = page.getByRole("textbox", { name: "Hours", exact: true });
  const minutes = page.getByRole("textbox", { name: "Minutes", exact: true });
  await expect(page.getByRole("textbox", { name: "Seconds", exact: true })).toHaveCount(0);
  await hours.fill("01");
  await minutes.click();
  await minutes.press("Control+a");
  await minutes.pressSequentially("12");
  await expect(minutes).toHaveValue("12");
  await minutes.press("Enter");
  await minutes.fill("99");
  await minutes.press("Enter");
  await expect(minutes).toHaveValue("12");
  await page.getByRole("button", { name: "Start timer" }).click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "start",
    seconds: 4320,
  });
});
test("disconnected client disables commands while keeping connection settings available", async ({
  page,
}) => {
  await mock(page, { connection: "disconnected" });
  await expect(page.locator("#primary")).toBeDisabled();
  await expect(page.locator("#reset")).toBeDisabled();
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Server address" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Save preferences" }),
  ).toBeDisabled();
});
test("space pauses a running timer once but never starts an idle Manual timer", async ({
  page,
}) => {
  await mock(page);
  await updateState(page, { mode: "manual" });
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => (window as any)._commands.length)).toBe(0);
  await page.evaluate(() => {
    const w = window as any;
    w._view.snapshot.state.mode = "pomodoro";
    w._view.snapshot.state.status = "running";
    w._view.snapshot.state.timer = {
      phase: "focus",
      remaining_seconds: 1472,
      total_seconds: 1500,
      subject: "Umum",
      suspended_focus: null,
    };
    return w._update({});
  });
  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([
    { type: "pause" },
  ]);
});
for (const compact of [false, true]) {
  test(`space starts Focus once in ${compact ? "compact" : "full"} view`, async ({ page }) => {
    await mock(page);
    if (compact) await page.locator("#compact-toggle").click();
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => (window as any)._commands)).toHaveLength(0);
    await page.keyboard.down("Space");
    await page.keyboard.down("Space");
    await expect
      .poll(() => page.evaluate(() => (window as any)._commands))
      .toEqual([{ type: "start", seconds: 0 }]);
    await updateState(page, { status: "running", timer: focusTimer() });
    await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    expect(await page.evaluate(() => (window as any)._commands)).toHaveLength(1);
  });

  test(`space stops an alarm once in ${compact ? "compact" : "full"} view`, async ({ page }) => {
    await mock(page);
    if (compact) await page.locator("#compact-toggle").click();
    await updateState(page, {
      status: "alarm",
      timer: focusTimer(),
      alarm_id: "test-alarm",
    });
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.down("Space");
    await page.keyboard.down("Space");
    await expect
      .poll(() => page.evaluate(() => (window as any)._commands))
      .toEqual([{ type: "stop_alarm" }]);
    await updateState(page, { status: "choice", timer: null, alarm_id: null });
    await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => (window as any)._commands)).toEqual([
      { type: "stop_alarm" },
    ]);
  });
}

test("settings save sends shared preferences and does not save Cancel changes", async ({
  page,
}) => {
  await mock(page);
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await page.getByLabel("Focus progress").selectOption("per_subject");
  await page.getByLabel("Tick every second").check();
  await page.locator("#tick-volume").fill("250");
  await page.getByRole("button", { name: "Save preferences" }).click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "save_settings",
    alarm_sound_seconds: 30,
    focus_scope: "per_subject",
    tick_sound: true,
    tick_volume: 250,
  });
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => (window as any)._commands.length)).toBe(1);
});
test("subject text is escaped and removal requires confirmation", async ({
  page,
}) => {
  await mock(page);
  await page.evaluate(() => {
    const w = window as any;
    w._view.snapshot.state.subject = "<img src=x onerror=alert(1)>";
    w._view.snapshot.state.subjects.push(w._view.snapshot.state.subject);
    return w._update({});
  });
  expect(await page.locator("img").count()).toBe(0);
  await page.getByRole("button", { name: "Delete selected subject" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Its history and saved progress will be kept",
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(await page.evaluate(() => (window as any)._commands.length)).toBe(0);
});
test("right-click subject removal keeps current selection and Escape returns to the list", async ({
  page,
}) => {
  await mock(page);
  await page.locator("#subject").click();
  await page
    .getByRole("option", { name: "English", exact: true })
    .click({ button: "right" });
  await expect(page.locator("#subject")).toHaveText(/Umum/);
  await expect(
    page.getByRole("menuitem", { name: "Remove subject" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("option", { name: "English", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("option", { name: "English", exact: true })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove subject" }).click();
  await expect(page.getByRole("dialog")).toContainText("English");
  expect(await page.evaluate(() => (window as any)._commands.length)).toBe(0);
});

async function updateState(page: Page, patch: Record<string, unknown>) {
  await page.evaluate(async (patch) => {
    const w = window as any;
    w._view = {
      ...w._view,
      snapshot: {
        ...w._view.snapshot,
        state: {
          ...w._view.snapshot.state,
          ...patch,
          revision: w._view.snapshot.state.revision + 1,
        },
      },
    };
    await w._update({});
  }, patch);
}
const focusTimer = (remaining = 100) => ({
  phase: "focus",
  remaining_seconds: remaining,
  total_seconds: 1500,
  subject: "Umum",
  suspended_focus: null,
  return_to_choice: false,
});

test("Pomodoro captions use the configured focus and break durations", async ({ page }) => {
  await mock(page);
  const caption = page.locator(".timer-caption");
  const cycleReward = page.locator(".cycle-bonus");
  await expect(caption).toHaveText("25:00 target · +5m reward");

  await updateState(page, { focus_seconds: 10, short_break: 5, long_break: 15 });
  await expect(caption).toHaveText("00:10 target · +5s reward");
  await expect(cycleReward).toHaveText("+15s break at 4");

  await updateState(page, { cycle_position: 3 });
  await expect(caption).toHaveText("00:10 target · +15s reward");
  await expect(cycleReward).toHaveText("+15s long break");
});

test("countdown displays hours only when needed in full and compact views", async ({ page }) => {
  await mock(page);
  const countdown = page.locator("#countdown");
  await expect(countdown).toHaveText("25:00");

  const timer = {
    ...focusTimer(3600),
    phase: "manual",
    total_seconds: 3600,
    counts_toward_pomodoro: false,
  };
  await updateState(page, { mode: "manual", status: "paused", timer });
  await expect(countdown).toHaveText("1:00:00");
  await updateState(page, { timer: { ...timer, remaining_seconds: 3599 } });
  await expect(countdown).toHaveText("59:59");

  await enterCompact(page);
  await expect(countdown).toHaveText("59:59");
  await updateState(page, { timer });
  await expect(countdown).toHaveText("1:00:00");
});

test("tick preserves keyboard focus and animates the existing ring", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mock(page);
  await updateState(page, { status: "running", timer: focusTimer() });
  await page.locator("#primary").focus();
  await page.evaluate(async () => {
    const w = window as any;
    w._ring = document.querySelector(".ring-fill");
    w._primary = document.querySelector("#primary");
    // Commit the old style before delivering the next tick.
    getComputedStyle(w._ring).strokeDashoffset;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    w._view.snapshot = {
      ...w._view.snapshot,
      state: {
        ...w._view.snapshot.state,
        tick_sequence: 1,
        timer: {
          ...w._view.snapshot.state.timer,
          remaining_seconds: 99,
        },
      },
    };
    await w._update({});
  });
  await expect(page.locator("#primary")).toBeFocused();
  expect(
    await page.evaluate(() => {
      const w = window as any;
      return (
        w._ring === document.querySelector(".ring-fill") &&
        w._primary === document.querySelector("#primary")
      );
    }),
  ).toBe(true);
  expect(
    await page
      .locator(".ring-fill")
      .evaluate((ring) => getComputedStyle(ring).transitionDuration),
  ).toBe("0.45s");
  await expect(page.locator("#countdown")).toHaveText("01:39");
  // Hold the authoritative remainder while the CSS transition settles.
  await updateState(page, { status: "paused" });
  await expect
    .poll(() =>
      page
        .locator(".ring-fill")
        .evaluate((ring) =>
          Number.parseFloat(getComputedStyle(ring).strokeDashoffset),
        ),
    )
    .toBeCloseTo((860.8 * 99) / 1500, 1);
});

test("heartbeat preserves uncommitted duration, dropdown and dialog return focus", async ({
  page,
}) => {
  await mock(page);
  await updateState(page, { mode: "manual" });
  await page.locator("#duration-1").fill("12");
  await page.evaluate(() => (window as any)._update({}));
  await expect(page.locator("#duration-1")).toBeFocused();
  await expect(page.locator("#duration-1")).toHaveValue("12");
  await page.locator("#primary").click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "start",
    seconds: 720,
  });
  await page.locator("#subject").click();
  await page.evaluate(() => (window as any)._update({}));
  await expect(
    page.getByRole("option", { name: "English", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("#settings").click();
  await page.evaluate(() => (window as any)._update({}));
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings")).toBeFocused();
});

test("dialog padding preserves drafts while backdrop and Escape dismiss", async ({
  page,
}) => {
  await mock(page);
  await page.locator("#add-subject").click();
  const subject = page.locator("#new-subject");
  await subject.fill("Draft subject");
  await subject.press("Control+a");
  expect(await subject.evaluate((field: HTMLInputElement) =>
    field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0),
  )).toBe("Draft subject");
  const box = (await page.locator("#modal").boundingBox())!;
  await page.mouse.click(box.x + 6, box.y + 6);
  await expect(page.locator("#modal")).toBeVisible();
  await expect(page.locator("#new-subject")).toHaveValue("Draft subject");
  await page.mouse.click(1, 1);
  await expect(page.locator("#modal")).not.toBeVisible();
  await page.locator("#add-subject").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#modal")).not.toBeVisible();
});

test("settings controls follow latest state without losing draft preferences", async ({
  page,
}) => {
  await mock(page);
  await page.locator("#settings").click();
  await page.locator("#tick-volume").fill("250");
  await updateState(page, { status: "running", timer: focusTimer() });
  await expect(
    page.getByRole("button", { name: "Save preferences" }),
  ).toBeDisabled();
  await expect(page.locator("#tick-volume")).toBeDisabled();
  await updateState(page, { status: "idle", timer: null });
  await expect(page.locator("#tick-volume")).toBeEnabled();
  await expect(page.locator("#tick-volume")).toHaveValue("250");
  await page.evaluate(() =>
    (window as any)._update({ connection: "disconnected" }),
  );
  await expect(
    page.getByRole("button", { name: "Save preferences" }),
  ).toBeDisabled();
  // Programmatic submit must also obey current state.
  await page
    .locator("#preferences")
    .evaluate((form) =>
      form.dispatchEvent(new Event("submit", { cancelable: true })),
    );
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([]);
  await page.evaluate(() =>
    (window as any)._update({ connection: "connected" }),
  );
  await page.getByRole("button", { name: "Save preferences" }).click();
  expect(
    await page.evaluate(() => (window as any)._commands.at(-1)),
  ).toMatchObject({ type: "save_settings", tick_volume: 250 });
});

test("DEV balance control submits credit only for an idle local timer", async ({ page }) => {
  await mock(page, { backend: "local" });
  await expect(page.locator(".bank-bar #dev-add-balance")).toHaveCount(0);
  const trigger = page.getByRole("button", { name: "DEV tools", exact: true });
  await trigger.click();
  await expect(page.locator("#dev-tools-popup")).toBeVisible();
  await trigger.click();
  await expect(page.locator("#dev-tools-popup")).toBeHidden();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.focus();
  await trigger.press("Enter");
  await expect(page.locator("#dev-tools-popup")).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const addBalance = page.getByRole("button", { name: "Add 60 minutes of test balance (DEV)" });
  const addFive = page.getByRole("button", { name: "Add 5 minutes of test balance (DEV)" });
  await expect(addFive).toBeFocused();
  await addFive.click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "dev_add_five_minutes",
  });
  await addBalance.click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "dev_add_break_balance",
  });
  await updateState(page, { balance_seconds: 3898 });
  await expect(page.locator("#dev-balance-value")).toHaveText("1:04:58");
  await page.keyboard.press("Escape");
  await expect(page.locator("#dev-tools-popup")).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.locator("#break-choose").click();
  await expect(page.locator("#break-hours")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#break-custom-popup")).toBeHidden();
  await page.getByRole("button", { name: "DEV tools", exact: true }).click();
  const resetBalance = page.getByRole("button", { name: "Reset test balance (DEV)" });
  await resetBalance.click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "dev_reset_break_balance",
  });
  await updateState(page, { balance_seconds: 0 });
  await expect(resetBalance).toBeDisabled();
  await expect(page.locator("#dev-balance-value")).toHaveText("0 menit");
  await expect(page.locator("#balance-value")).toHaveText("0 menit");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 850 });
  await page.getByRole("button", { name: "DEV tools", exact: true }).click();
  const menuBounds = await page.locator("#dev-tools-popup").boundingBox();
  expect(menuBounds!.x).toBeGreaterThanOrEqual(0);
  expect(menuBounds!.x + menuBounds!.width).toBeLessThanOrEqual(390);
  expect(menuBounds!.y).toBeGreaterThanOrEqual(0);
  expect(menuBounds!.y + menuBounds!.height).toBeLessThanOrEqual(850);
  await updateState(page, { balance_seconds: 300 });
  await updateState(page, { status: "running" });
  await expect(addBalance).toBeDisabled();
  await expect(addFive).toBeDisabled();
  await expect(resetBalance).toBeDisabled();
  await updateState(page, { status: "idle" });
  await page.evaluate(() => (window as any)._update({ backend: "server" }));
  await expect(addBalance).toBeDisabled();
  await expect(resetBalance).toBeDisabled();
});

test("local validation survives updates and clears when corrected", async ({
  page,
}) => {
  await mock(page);
  await page.locator("#break-choose").click();
  await expect(page.getByRole("spinbutton", { name: "Seconds" })).toHaveCount(0);
  await page.locator("#break-minutes").fill("6");
  await expect(page.locator(".break-custom-submit")).toBeDisabled();
  await page.evaluate(() => (window as any)._update({}));
  await expect(page.locator("#break-duration-error")).toHaveText(
    "Choose a positive duration within your balance.",
  );
  await page.locator("#break-minutes").fill("2");
  await expect(page.locator("#break-duration-error")).toBeEmpty();
  await page.getByRole("button", { name: "Start 2m break" }).click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "start_break",
    seconds: 120,
  });
  await page.locator("#add-subject").click();
  await page.locator("#new-subject").fill("   ");
  await page.locator("#subject-form button").click();
  await page.evaluate(() => (window as any)._update({}));
  await expect(page.locator("#dialog-error")).toHaveText(
    "Enter a subject name.",
  );
});

test("history reloads on reconnect and retains tab focus across ticks", async ({
  page,
}) => {
  await mock(page);
  await page.locator("#history-toggle").click();
  await expect
    .poll(() => page.evaluate(() => (window as any)._historyRequests))
    .toBe(1);
  await page.evaluate(() =>
    (window as any)._update({ connection: "disconnected" }),
  );
  await page.evaluate(() =>
    (window as any)._update({ connection: "connected" }),
  );
  await expect
    .poll(() => page.evaluate(() => (window as any)._historyRequests))
    .toBe(2);
  await page.getByRole("button", { name: "By subject", exact: true }).click();
  await page.evaluate(() => (window as any)._update({}));
  await expect(
    page.getByRole("button", { name: "By subject", exact: true }),
  ).toBeFocused();
  expect(await page.evaluate(() => (window as any)._historyRequests)).toBe(2);
});

test("manual zero is rejected locally and countdown zero waits for authority", async ({
  page,
}) => {
  await mock(page);
  await updateState(page, { mode: "manual" });
  await page.locator("#primary").click();
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([]);
  await expect(page.locator("#banner")).toContainText("Enter a duration");
  await updateState(page, {
    mode: "pomodoro",
    status: "running",
    timer: focusTimer(1),
  });
  await expect(page.locator("#countdown")).toHaveText("00:00", {
    timeout: 3000,
  });
  await expect(page.locator("#estimate")).toHaveText("Waiting for server");
  // Reaching zero visually must not send stop/finish commands.
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([]);
});

test("persistent action handlers use latest subject, balance and status", async ({
  page,
}) => {
  await mock(page);
  await updateState(page, { subject: "English", balance_seconds: 120 });
  await page.locator("[data-mode=manual]").click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "select",
    mode: "manual",
    subject: "English",
  });
  await page.locator("#balance-toggle").click();
  await page.locator("#break-all").click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "start_break",
    seconds: 120,
  });
  await updateState(page, { status: "running", timer: focusTimer() });
  await page.locator("#primary").click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "pause",
  });
  await updateState(page, { status: "paused" });
  await page.locator("#primary").click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
    type: "resume",
  });
});

for (const width of [680, 390]) {
  test(`motion and readable themes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 680 ? 850 : 700 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await mock(page);
    const longName = "LongSubject".repeat(9);
    await updateState(page, {
      subject: longName,
      subjects: ["Umum", longName],
    });
    await expect(page.locator("#subject")).toHaveAttribute("title", longName);
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const contrast = await page
        .locator(".timer-caption")
        .evaluate((caption) => {
          const rgb = (color: string) =>
            color.match(/\d+/g)!.slice(0, 3).map(Number);
          const luminance = (color: number[]) =>
            color
              .map((n) => {
                n /= 255;
                return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
              })
              .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
          const fg = luminance(rgb(getComputedStyle(caption).color));
          const bg = luminance(
            rgb(
              getComputedStyle(caption.closest(".timer-panel")!)
                .backgroundColor,
            ),
          );
          return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
    await page.locator("#settings").click();
    expect(
      await page
        .locator("#modal")
        .evaluate((dialog) => getComputedStyle(dialog).animationDuration),
    ).toBe("0.14s");
    await page.keyboard.press("Escape");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("#subject").click();
    expect(
      await page
        .locator("#subject-popup")
        .evaluate((popup) => getComputedStyle(popup).animationName),
    ).toBe("none");
    await page.keyboard.press("Escape");
    expect(
      await page
        .locator(".ring-fill")
        .evaluate((ring) => getComputedStyle(ring).transitionDuration),
    ).toBe("0s");
    await page.locator("#primary").hover();
    await page.mouse.down();
    expect(
      await page
        .locator("#primary")
        .evaluate((button) => getComputedStyle(button).transform),
    ).toBe("none");
    await page.mouse.up();
  });
}

async function freezeFeedbackClock(page: Page) {
  await page.clock.install({ time: new Date("2026-11-07T00:00:00Z") });
  await mock(page);
  await page.clock.pauseAt(new Date("2026-11-07T00:01:00Z"));
}

test("pending locks immediately without dimming and fast confirmation never flashes", async ({
  page,
}) => {
  await freezeFeedbackClock(page);
  await page.locator("#primary").hover();
  const hoverFilter = await page
    .locator("#primary")
    .evaluate((button) => getComputedStyle(button).filter);
  await page.evaluate(() => {
    (window as any)._holdCommand = true;
  });
  await page.locator("#primary").dispatchEvent("click");
  await expect(page.locator("#primary")).toBeDisabled();
  await expect(page.locator("#primary")).toHaveCSS("opacity", "1");
  await expect(page.locator("#primary")).toHaveCSS("filter", hoverFilter);
  await page.locator("#primary").dispatchEvent("click");
  expect(await page.evaluate(() => (window as any)._commands.length)).toBe(1);
  await page.evaluate(async () => {
    const w = window as any;
    await w._update({ pending: "quick-command" });
    w._finishCommand();
  });
  await page.clock.runFor(200);
  await expect(page.locator("#retry-pending")).toBeHidden();
  await page.evaluate(() => (window as any)._update({ pending: null }));
  await page.clock.runFor(1000);
  await expect(page.locator("#retry-pending")).toBeHidden();
  await expect(page.locator("#primary")).toBeEnabled();
  await expect(page.locator("#banner")).toBeEmpty();
});

for (const width of [680, 390]) {
  for (const theme of ["light", "dark"]) {
    test(`pending indicator stays in place at ${width}px ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: width === 680 ? 850 : 700 });
      await freezeFeedbackClock(page);
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      for (const motion of ["no-preference", "reduce"] as const) {
        await page.emulateMedia({ reducedMotion: motion });
        const before = await page.locator(".timer-panel").boundingBox();
        const countdownBefore = await page.locator("#countdown").boundingBox();
        const actionBefore = await page.locator("#primary").boundingBox();
        await page.evaluate(() =>
          (window as any)._update({ pending: "slow-command" }),
        );
        await page.clock.runFor(200);
        await page.evaluate(() => (window as any)._update({}));
        await page.clock.runFor(99);
        await expect(page.locator("#retry-pending")).toBeHidden();
        await page.clock.runFor(1);
        await expect(page.locator("#retry-pending")).toBeVisible();
        await expect(page.locator(".panel-heading [role=status]")).toHaveText(
          "Waiting\u2026",
        );
        expect(await page.locator(".timer-panel").boundingBox()).toEqual(
          before,
        );
        expect(await page.locator("#countdown").boundingBox()).toEqual(
          countdownBefore,
        );
        expect(await page.locator("#primary").boundingBox()).toEqual(
          actionBefore,
        );
        await expect(page.locator("#primary")).toHaveCSS("opacity", "1");
        // Protected Umum removal stays disabled and hidden in calm full view.
        await expect(page.locator("#delete-subject")).toBeHidden();
        await expect(page.locator("#delete-subject")).toBeDisabled();
        await page.locator("#retry-pending").dispatchEvent("click");
        expect(await page.evaluate(() => (window as any)._retryRequests)).toBe(
          motion === "reduce" ? 2 : 1,
        );
        await page.evaluate(() => (window as any)._update({ pending: null }));
        expect(await page.locator(".timer-panel").boundingBox()).toEqual(
          before,
        );
        await expect(page.locator("#retry-pending")).toBeHidden();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
    });
  }
}

test("pending timers do not survive replacement, failure or confirmation", async ({
  page,
}) => {
  await freezeFeedbackClock(page);
  await page.evaluate(() =>
    (window as any)._update({ pending: "old-command" }),
  );
  await page.clock.runFor(200);
  await page.evaluate(() =>
    (window as any)._update({ pending: "replacement-command" }),
  );
  await page.clock.runFor(100);
  await expect(page.locator("#retry-pending")).toBeHidden();
  await page.clock.runFor(200);
  await expect(page.locator("#retry-pending")).toBeVisible();
  await page.evaluate(() =>
    (window as any)._update({ connection: "disconnected" }),
  );
  await expect(page.locator("#retry-pending")).toBeDisabled();
  await expect(page.locator("#primary")).toHaveCSS("opacity", "0.42");
  await page.evaluate(() =>
    (window as any)._update({ connection: "connected" }),
  );
  await expect(page.locator("#retry-pending")).toBeEnabled();
  await page.evaluate(() =>
    (window as any)._update({ pending: null, error: "Rejected command" }),
  );
  await page.clock.runFor(1000);
  await expect(page.locator("#retry-pending")).toBeHidden();
  await expect(page.locator("#banner")).toContainText("Rejected command");
  await page.evaluate(() =>
    (window as any)._update({ pending: "cancelled-early", error: null }),
  );
  await page.clock.runFor(100);
  await page.evaluate(() => (window as any)._update({ pending: null }));
  await page.clock.runFor(500);
  await expect(page.locator("#retry-pending")).toBeHidden();
  await expect(page.locator("#primary")).toBeEnabled();
});

test("Settings pending keeps draft, opacity and geometry without a transient hint", async ({
  page,
}) => {
  await freezeFeedbackClock(page);
  await page.locator("#settings").dispatchEvent("click");
  await page.locator("#tick-volume").fill("250");
  // CSS entry animations use the browser timeline, not the mocked JS clock.
  await expect(page.locator("#modal")).toHaveCSS("transform", "none");
  const before = await page.locator("#modal").boundingBox();
  const volumeBefore = await page.locator("#tick-volume").boundingBox();
  await page.evaluate(() =>
    (window as any)._update({ pending: "save-settings" }),
  );
  await expect(page.locator("#preferences fieldset")).toHaveJSProperty(
    "disabled",
    true,
  );
  await expect(page.locator("#tick-volume")).toBeDisabled();
  await expect(page.locator("#preferences fieldset")).toHaveCSS("opacity", "1");
  await expect(
    page.getByRole("button", { name: "Save preferences" }),
  ).toHaveCSS("opacity", "1");
  await expect(page.locator("#preferences-hint")).toBeHidden();
  await expect(page.locator("#tick-volume")).toHaveValue("250");
  expect(await page.locator("#modal").boundingBox()).toEqual(before);
  await page.clock.runFor(300);
  await expect(page.locator("#retry-settings-pending")).toBeVisible();
  expect(await page.locator("#modal").boundingBox()).toEqual(before);
  expect(await page.locator("#tick-volume").boundingBox()).toEqual(
    volumeBefore,
  );
  await page.locator("#retry-settings-pending").dispatchEvent("click");
  expect(await page.evaluate(() => (window as any)._retryRequests)).toBe(1);
  await page.evaluate(() =>
    (window as any)._update({ connection: "disconnected" }),
  );
  await expect(
    page.getByRole("button", { name: "Save preferences" }),
  ).toHaveCSS("opacity", "0.42");
  await expect(page.locator("#preferences fieldset")).toHaveCSS(
    "opacity",
    "0.45",
  );
  await page.evaluate(() =>
    (window as any)._update({ pending: null, connection: "connected" }),
  );
  await expect(page.locator("#retry-settings-pending")).toBeHidden();
  await expect(page.locator("#tick-volume")).toHaveValue("250");
  await expect(page.locator("#tick-volume")).toBeEnabled();
});

test("failed IPC submission unlocks controls without delayed pending feedback", async ({
  page,
}) => {
  await freezeFeedbackClock(page);
  await page.evaluate(() => {
    (window as any)._holdCommand = true;
  });
  await page.locator("#primary").dispatchEvent("click");
  await expect(page.locator("#primary")).toBeDisabled();
  await page.evaluate(() =>
    (window as any)._finishCommand("Simulated IPC failure"),
  );
  await expect(page.locator("#primary")).toBeEnabled();
  await page.clock.runFor(1000);
  await expect(page.locator("#retry-pending")).toBeHidden();
  await expect(page.locator("#banner")).toContainText("Simulated IPC failure");
});

test("Reset shows the saved duration only after the engine confirms it", async ({ page }) => {
  await mock(page, { backend: "local" });
  await updateState(page, {
    status: "paused",
    timer: { phase: "focus", total_seconds: 1500, remaining_seconds: 1400, subject: "Umum" },
  });
  const reset = page.locator("#reset");
  const toast = page.locator("#save-toast");
  await page.evaluate(() => { (window as any)._holdCommand = true; });
  await reset.click();
  await page.waitForFunction(() => typeof (window as any)._finishCommand === "function");
  await page.evaluate(async () => {
    const w = window as any;
    await w._update({ pending: "reset-request" });
    w._finishCommand();
  });
  await expect(reset).toBeDisabled();
  await expect(toast).toBeHidden();

  await page.evaluate(() => (window as any)._update({ pending: null, error: "Storage write failed" }));
  await expect(page.locator("#banner")).toContainText("Storage write failed");
  await expect(toast).toBeHidden();

  await page.evaluate(() => { (window as any)._holdCommand = false; });
  await reset.click();
  await expect.poll(() => page.evaluate(() => (window as any)._commands.length)).toBe(2);
  await expect(toast).toBeHidden();
  await updateState(page, { status: "idle", timer: null, shared_progress: 101 });
  await page.evaluate(async () => {
    const w = window as any;
    await w._update({ error: null });
    await w.__TAURI_INTERNALS__.invoke("plugin:event|emit", {
      event: "restbank:reset",
      payload: { subject: "Umum", duration_seconds: 101 },
    });
  });
  await expect(toast).toHaveText("Saved 1m 41s to General");
  await expect(toast).toBeVisible();
});

async function enterCompact(page: Page) {
  await page
    .getByRole("button", { name: "Enter compact mode", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "compact");
  await page.setViewportSize({ width: 390, height: 480 });
}

test("compact details share DOM and commands, restore bounds and keep history local", async ({
  page,
}) => {
  await mock(page);
  await page.evaluate(() => {
    (window as any)._timerNode = document.querySelector(".timer-face");
    (window as any)._breakNode = document.querySelector("#break-all");
  });
  const original = await page.evaluate(() => ({
    size: (window as any)._native.size,
    position: (window as any)._native.position,
  }));
  await enterCompact(page);
  await expect(page.locator(".timer-toolbar-slot")).toBeHidden();
  await expect(page.locator("#compact-details")).toBeHidden();
  await expect(page.locator("#compact-toggle")).toBeVisible();
  const bottomGap = await page.locator(".compact-footer").evaluate(
    (footer) => innerHeight - footer.getBoundingClientRect().bottom,
  );
  expect(bottomGap).toBeGreaterThanOrEqual(0);
  expect(bottomGap).toBeLessThanOrEqual(30);
  expect(await page.evaluate(() => (window as any)._native.size)).toEqual({
    width: 390,
    height: 480,
  });
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([]);
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#compact-detail-toggle")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.setViewportSize({ width: 390, height: 740 });
  await expect(page.locator("#break-all")).toBeVisible();
  await page.locator("#break-all").click();
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([
    { type: "start_break", seconds: 300 },
  ]);
  expect(
    await page.evaluate(
      () =>
        document.querySelector(".timer-face") === (window as any)._timerNode &&
        document.querySelector("#break-all") === (window as any)._breakNode,
    ),
  ).toBe(true);
  await page.locator("#compact-history").click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "full");
  await expect(page.locator("#history-panel")).toBeVisible();
  expect(
    await page.evaluate(() => (window as any)._historyRequests),
  ).toBeGreaterThan(0);
  expect(
    await page.evaluate(() => ({
      size: (window as any)._native.size,
      position: (window as any)._native.position,
    })),
  ).toEqual(original);
  await page.setViewportSize({ width: 680, height: 850 });
  await enterCompact(page);
  await expect(page.locator("#compact-details")).toBeHidden();
  await page
    .getByRole("button", { name: "Return to full view", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "full");
  await page.locator("#primary").click();
  expect(await page.evaluate(() => (window as any)._commands)).toHaveLength(2);
  await page.reload();
  await expect(page.locator(".timer-toolbar-slot #settings")).toBeVisible();
  await expect(page.locator("#compact-details")).toBeHidden();
});

test("compact work area clamp, DPI and maximized restore", async ({ page }) => {
  await mock(page);
  await page.evaluate(() => {
    const w = window as any;
    w._monitor.scaleFactor = 1.5;
    w._monitor.workArea = {
      position: { x: -900, y: 40 },
      size: { width: 600, height: 780 },
    };
    w._native.position = { x: -400, y: 650 };
    w._native.restore = {
      size: { width: 680, height: 850 },
      position: { x: -800, y: 90 },
    };
    w._native.maximized = true;
  });
  await enterCompact(page);
  const n = await page.evaluate(() => (window as any)._native);
  expect(n.maximized).toBe(false);
  expect(n.size).toEqual({ width: 584, height: 720 });
  expect(n.position).toEqual({ x: -900, y: 61 });
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#compact-detail-toggle")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  expect(await page.evaluate(() => (window as any)._native.size.height)).toBe(
    741,
  );
  await page
    .getByRole("button", { name: "Return to full view", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "full");
  expect(await page.evaluate(() => (window as any)._native.maximized)).toBe(
    true,
  );
  expect(await page.evaluate(() => (window as any)._native.minimum)).toEqual({
    width: 584,
    height: 741,
  });
});

test("failed native resize rolls back without committing the view or sending commands", async ({
  page,
}) => {
  await mock(page);
  await page.evaluate(() => {
    (window as any)._native.fail = "set_position";
  });
  await page.locator("#compact-toggle").click();
  await expect(page.locator("#banner")).toContainText(
    "Could not change the window layout",
  );
  await expect(page.locator(".timer-toolbar-slot #settings")).toBeVisible();
  expect(await page.evaluate(() => (window as any)._native.size)).toEqual({
    width: 680,
    height: 850,
  });
  await enterCompact(page);
  await page.evaluate(() => {
    (window as any)._native.fail = "set_size";
  });
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#banner")).toContainText(
    "Simulated window failure",
  );
  await expect(page.locator("#compact-detail-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  expect(await page.evaluate(() => (window as any)._native.size)).toEqual({
    width: 390,
    height: 480,
  });
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([]);
  await page.evaluate(() => {
    (window as any)._native.fail = "set_size";
  });
  await page
    .getByRole("button", { name: "Return to full view", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "compact");
  await page
    .getByRole("button", { name: "Return to full view", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "full");
});

test("compact keeps manual draft, closes popovers and returns keyboard focus", async ({
  page,
}) => {
  await mock(page);
  await page.evaluate(() => {
    const w = window as any;
    w._view.snapshot.state.mode = "manual";
    return w._update({});
  });
  await page.getByRole("textbox", { name: "Minutes", exact: true }).fill("12");
  await page.locator("#subject").click();
  await expect(page.locator("#subject-popup")).toBeVisible();
  await enterCompact(page);
  await expect(page.locator("#subject-popup")).toBeHidden();
  await expect(page.locator("#compact-toggle")).toBeFocused();
  await expect(page.locator(".compact-subject")).toContainText(
    "Edit duration in full view",
  );
  await page.locator("#primary").click();
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([
    { type: "start", seconds: 720 },
  ]);
  await page
    .getByRole("button", { name: "Return to full view", exact: true })
    .click();
  await page.setViewportSize({ width: 680, height: 850 });
  await expect(
    page.getByRole("textbox", { name: "Minutes", exact: true }),
  ).toHaveValue("12");
});

for (const theme of ["light", "dark"] as const) {
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    test(`compact visual, details, focus and pending ${theme}/${reducedMotion}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await freezeFeedbackClock(page);
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      await enterCompact(page);
      for (const details of [false, true]) {
        if (details) {
          await page.locator("#compact-detail-toggle").click();
          await expect(page.locator("#compact-detail-toggle")).toHaveAttribute(
            "aria-expanded",
            "true",
          );
          await page.setViewportSize({ width: 390, height: 740 });
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        expect(
          await page
            .locator("#compact-detail-toggle")
            .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
        ).toBe(true);
        const before = await page.locator(".timer-face").boundingBox();
        await page.evaluate(() =>
          (window as any)._update({ pending: "compact-command" }),
        );
        await page.clock.runFor(299);
        await expect(page.locator("#retry-pending")).toBeHidden();
        await page.clock.runFor(1);
        await expect(page.locator("#retry-pending")).toBeVisible();
        expect(await page.locator(".timer-face").boundingBox()).toEqual(before);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await expect(page.locator("#primary")).toHaveCSS("opacity", "1");
        await page.evaluate(() => (window as any)._update({ pending: null }));
        const artifacts = join(tmpdir(), "pomo-compact-evidence-c94a");
        await mkdir(artifacts, { recursive: true });
        await page.screenshot({
          path: join(
            artifacts,
            `pomo-compact-${theme}-${reducedMotion}-${details}.png`,
          ),
          fullPage: true,
        });
      }
      await page.locator("#compact-detail-toggle").focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#compact-detail-toggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      await expect(page.locator("#compact-detail-toggle")).toBeFocused();
      await page.evaluate(() =>
        (window as any)._update({ connection: "disconnected" }),
      );
      await expect(page.locator("#primary")).toBeDisabled();
      await expect(page.locator("#estimate")).toContainText(
        "waiting for server",
      );
      await page.evaluate(() =>
        (window as any)._update({ connection: "connected" }),
      );
      await expect(page.locator("#primary")).toBeEnabled();
      await page.locator("#settings").click();
      await page.locator("#tick-volume").fill("250");
      await page.evaluate(() =>
        (window as any)._update({ pending: "settings-command" }),
      );
      await page.clock.runFor(300);
      await expect(page.locator("#retry-settings-pending")).toBeVisible();
      await expect(page.locator("#tick-volume")).toHaveValue("250");
      await page.keyboard.press("Escape");
      await expect(page.locator("#settings")).toBeFocused();
    });
  }
}

test("compact default height fits without scrolling and smaller windows can scroll", async ({ page }) => {
  await mock(page);
  await enterCompact(page);
  const measure = () => page.evaluate(() => ({
    height: innerHeight,
    content: document.documentElement.scrollHeight,
  }));
  const bounds = await measure();
  expect(bounds, JSON.stringify(bounds)).toMatchObject({ content: bounds.height });
  await page.setViewportSize({ width: 360, height: 400 });
  expect((await measure()).content).toBeGreaterThan(400);
});

test("compact reflects every timer state and preserves break and storage restrictions", async ({
  page,
}) => {
  await mock(page);
  await enterCompact(page);
  const states = [
    ["idle", "focus", "Start focus"],
    ["running", "focus", "Pause"],
    ["paused", "focus", "Resume"],
    ["choice", "focus", "Continue Focus"],
    ["alarm", "focus", "Stop Alarm"],
    ["running", "break", "Pause"],
    ["paused", "break", "Resume"],
    ["alarm", "break", "Stop Alarm"],
    ["running", "manual", "Pause"],
    ["paused", "manual", "Resume"],
    ["alarm", "manual", "Stop Alarm"],
  ];
  for (const [status, phase, label] of states) {
    await page.evaluate(
      ({ status, phase }) => {
        const w = window as any;
        const s = w._view.snapshot.state;
        s.status = status;
        s.mode = phase === "manual" ? "manual" : "pomodoro";
        s.timer =
          status === "idle" || status === "choice"
            ? null
            : {
                phase,
                total_seconds: 1500,
                remaining_seconds: 1085,
                subject: "Umum",
                suspended_focus: null,
                return_to_choice: false,
              };
        s.subject = "A".repeat(100);
        s.revision++;
        return w._update({});
      },
      { status, phase },
    );
    await expect(page.locator("#primary")).toContainText(label);
    await page.locator("#primary").click();
    const action = (
      {
        idle: "start",
        running: "pause",
        paused: "resume",
        choice: "continue_focus",
        alarm: "stop_alarm",
      } as Record<string, string>
    )[status];
    expect(
      await page.evaluate(() => (window as any)._commands.at(-1).type),
    ).toBe(action);
    if (phase === "break") {
      await expect(page.locator("#skip")).toBeVisible();
      if (status === "running") {
        await page.locator("#skip").click();
        expect(
          await page.evaluate(() => (window as any)._commands.at(-1).type),
        ).toBe("skip_break");
      } else await expect(page.locator("#skip")).toBeDisabled();
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#break-all")).toBeDisabled();
  await page.evaluate(() => {
    const w = window as any;
    w._view.snapshot.storage_error = "Test storage error";
    return w._update({});
  });
  await expect(page.locator("#banner")).toContainText("Test storage error");
  await expect(page.locator("#primary")).toBeDisabled();
  await page.locator("#retry-storage").click();
  expect(await page.evaluate(() => (window as any)._commands.at(-1).type)).toBe(
    "retry_storage",
  );
});

test("compact fractional DPI uses integer physical pixels and small screens scroll only vertically", async ({
  page,
}) => {
  await mock(page);
  await page.evaluate(() => {
    (window as any)._monitor.scaleFactor = 1.25;
  });
  await enterCompact(page);
  expect(await page.evaluate(() => (window as any)._native.size)).toEqual({
    width: 488,
    height: 600,
  });
  await page.setViewportSize({ width: 360, height: 400 });
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#compact-detail-toggle")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.locator("#compact-history").scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight > innerHeight,
    ),
  ).toBe(true);
  await page.locator("#compact-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "full");
});


test("Local settings hide connection credentials and persist backend/close preferences", async ({page}) => {
  await mock(page, {backend:"local",next_backend:"local",close_behavior:"tray"});
  await expect(page.locator("#connection-status")).toContainText("Local");
  await page.locator("#settings").click();
  await expect(page.getByRole("textbox", {name:"Server address"})).toBeHidden();
  await expect(page.locator("#close-behavior")).toHaveValue("tray");
  await page.locator("#backend-mode").selectOption("server");
  await page.locator("#close-behavior").selectOption("quit");
  await page.getByRole("button",{name:"Save application settings",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=> (window as any)._application)).toEqual({backend:"server",closeBehavior:"quit"});
  await page.evaluate(()=> (window as any)._update({next_backend:"server",close_behavior:"quit"}));
  await expect(page.locator("#mode-status")).toContainText("Quit application");
  await page.getByRole("button",{name:"Quit application",exact:true}).click();
  await expect.poll(()=>page.evaluate(()=> (window as any)._quitRequests)).toBe(1);
});

test("Mode switch locks while running/pending but close preference remains available", async ({page}) => {
  await mock(page,{backend:"local",next_backend:"local"});
  await page.evaluate(()=> {const w=window as any;return w._update({snapshot:{...w._view.snapshot,state:{...w._view.snapshot.state,status:'running'}}});});
  await page.locator("#settings").click();
  await expect(page.locator("#backend-mode")).toBeDisabled();
  await expect(page.locator("#close-behavior")).toBeEnabled();
  await page.evaluate(()=> (window as any)._update({connection:'disconnected',pending:null,backend:'server'}));
  await expect(page.locator("#backend-mode")).toBeEnabled();
  await page.evaluate(()=> (window as any)._update({pending:'in-flight'}));
  await expect(page.locator("#backend-mode")).toBeDisabled();
});

test("First Local launch imports once and retries a busy source without losing the choice", async ({page}) => {
  await mock(page,{backend:"local",next_backend:"local",initializing:true,import_available:true,snapshot:null,connection:'disconnected'});
  await expect(page.getByRole('heading',{name:'Start your Local timer'})).toBeVisible();
  await page.evaluate(()=> (window as any)._importError='Stop the source server, then Retry.');
  await page.getByRole('button',{name:'Import existing data',exact:true}).click();
  await expect(page.locator('#dialog-error')).toContainText('Stop the source server');
  await expect(page.getByRole('button',{name:'Retry import',exact:true})).toBeEnabled();
  await page.evaluate(()=> (window as any)._importError=null);
  await page.getByRole('button',{name:'Retry import',exact:true}).click();
  await expect(page.locator('dialog')).not.toBeVisible();
  await expect(page.locator('#primary')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=> (window as any)._imports)).toEqual([{import:true},{import:true}]);
});

test("Cancel Local setup quits without initializing a database", async ({page}) => {
  await mock(page,{backend:"local",initializing:true,import_available:true,snapshot:null,connection:'disconnected'});
  await page.getByRole('button',{name:'Cancel and quit',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=> (window as any)._quitRequests)).toBe(1);
  expect(await page.evaluate(()=> (window as any)._imports)).toBeUndefined();
});


for (const [seconds, label] of [
  [0, "0 menit"],
  [40, "40 detik"],
  [220, "03:40"],
  [300, "5 menit"],
  [3599, "59:59"],
  [3600, "60 menit"],
  [3900, "65 menit"],
  [3942, "1:05:42"],
] as const) {
  test(`break balance consistently displays ${label}`, async ({ page }) => {
    await mock(page);
    await updateState(page, { balance_seconds: seconds });
    await expect(page.locator("#balance-value")).toHaveText(label);
    await expect(page.locator("#break-5m")).toHaveCount(0);
    await expect(page.locator("#break-choose")).toBeEnabled({ enabled: seconds >= 60 });

    if (seconds >= 60) {
      await page.locator("#break-choose").click();
      const expectedMax = {
        220: "max 3 min", 300: "max 5 min", 3599: "max 59 min", 3600: "max 1h",
        3900: "max 1h 5m", 3942: "max 1h 5m",
      }[seconds];
      await expect(page.locator("#break-custom-max")).toHaveText(expectedMax!);
      await expect(page.locator("#break-hours")).toBeVisible();
      await expect(page.locator("#break-hours")).toBeEnabled({ enabled: seconds >= 3600 });
      if (seconds >= 3600) {
        await page.locator("#break-hours").fill("1");
        await page.locator("#break-minutes").fill("0");
      } else {
        await page.locator("#break-minutes").fill("1");
      }
      await page.locator(".break-custom-submit").click();
      expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
        type: "start_break",
        seconds: seconds >= 3600 ? 3600 : 60,
      });
      await page.locator("#break-choose").click();
      await page.keyboard.press("Escape");
      await expect(page.locator("#break-custom-popup")).toBeHidden();
    }
    if (seconds > 0) {
      await page.locator("#break-all").click();
      expect(await page.evaluate(() => (window as any)._commands.at(-1))).toEqual({
        type: "start_break",
        seconds,
      });
    } else {
      await expect(page.locator("#break-all")).toBeDisabled();
    }
    await page.locator("#compact-toggle").click();
    await expect(page.locator("#compact-balance")).toHaveText(label);
  });
}

test("compact History previews three sessions, fits content, and refreshes only when needed", async ({ page }) => {
  await mock(page);
  await enterCompact(page);
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#compact-history-list")).toContainText("Loading your sessions");
  const sendHistory = async (count: number) => page.evaluate(async (count) => {
    const sessions = Array.from({ length: count }, (_, i) => ({ subject: i === 0 ? '<Subject> ' + 'Long name '.repeat(20) : `Subject ${i}`, recorded_at: '2026-11-14T00:00:00Z', mode: 'pomodoro', duration_seconds: 1500 }));
    await (window as any).__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'restbank:history', payload: { type: 'history', sessions, summary: [] } });
  }, count);
  await sendHistory(0);
  await expect(page.locator("#compact-history-list")).toHaveText("No sessions yet.");
  await expect.poll(() => page.evaluate(() => (window as any)._native.size.height)).toBeLessThan(740);
  const emptyHeight = await page.evaluate(() => (window as any)._native.size.height);
  await sendHistory(1);
  await expect(page.locator("#compact-history-list .history-row")).toHaveCount(1);
  await sendHistory(5);
  await expect(page.locator("#compact-history-list .history-row")).toHaveCount(3);
  await expect(page.locator("#compact-history-list .history-row").first()).toContainText('<Subject>');
  await expect(page.locator("#compact-history-list .history-row").first()).toContainText('07:00');
  await expect(page.locator("#compact-history-list .history-row").first()).toContainText('25m 00s');
  await expect(page.locator("#compact-history-list subject")).toHaveCount(0);
  await expect(page.getByText("Focus target", { exact: true })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as any)._native.size.height)).toBeGreaterThan(emptyHeight);
  const height = await page.evaluate(() => (window as any)._native.size.height);
  await page.setViewportSize({ width: 390, height });
  await expect.poll(() => page.locator("#compact-details").evaluate(el => innerHeight - el.getBoundingClientRect().bottom)).toBe(16);
  await page.screenshot({ path: join(tmpdir(), "pomo-restbank-history-preview-light.png"), fullPage: true });
  await setColorTheme(page, "dark");
  await page.screenshot({ path: join(tmpdir(), "pomo-restbank-history-preview-dark.png"), fullPage: true });
  await page.locator("#compact-history").focus();
  const requests = await page.evaluate(() => (window as any)._historyRequests);
  const resizes = await page.evaluate(() => (window as any)._native.calls.filter((c: string) => c === 'set_size').length);
  await page.evaluate(async () => { const w = window as any; w._view.snapshot.state.tick_sequence++; await w._update({}); });
  await expect(page.locator("#compact-history")).toBeFocused();
  expect(await page.evaluate(() => (window as any)._historyRequests)).toBe(requests);
  expect(await page.evaluate(() => (window as any)._native.calls.filter((c: string) => c === 'set_size').length)).toBe(resizes);
  await page.evaluate(async () => { const w = window as any; w._view.snapshot.state.revision++; await w._update({}); });
  await expect.poll(() => page.evaluate(() => (window as any)._historyRequests)).toBe(requests + 1);
  await page.evaluate(() => (window as any)._update({ connection: 'disconnected' }));
  await expect(page.locator("#compact-history-list")).toContainText("Reconnect");
  await page.evaluate(() => (window as any)._update({ connection: 'connected' }));
  await expect.poll(() => page.evaluate(() => (window as any)._historyRequests)).toBe(requests + 2);
  await page.evaluate(() => (window as any)._update({ endpoint: 'ws://127.0.0.1:4318/v1/ws' }));
  await expect.poll(() => page.evaluate(() => (window as any)._historyRequests)).toBe(requests + 3);
  await expect(page.locator("#compact-history-list")).toContainText("Loading your sessions");
  await sendHistory(5);
  await expect(page.locator("#compact-history-list .history-row")).toHaveCount(3);
  await page.locator("#compact-history").click();
  await expect(page.locator("html")).toHaveAttribute("data-layout", "full");
  await expect(page.locator('[data-tab="recent"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator("#history-list .history-row")).toHaveCount(5);
});


test("automatic Details fitting preserves a manually resized window width", async ({ page }) => {
  await mock(page);
  await enterCompact(page);
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#compact-history-list")).toContainText("Loading");
  await expect.poll(() => page.evaluate(() => (window as any)._native.size.height)).not.toBe(600);
  await page.evaluate(() => { (window as any)._native.size.width = 360; });
  await page.setViewportSize({ width: 360, height: 700 });
  await page.evaluate(async () => (window as any).__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'restbank:history', payload: { type: 'history', sessions: [{ subject: 'Umum', recorded_at: '2026-11-14T00:00:00Z', duration_seconds: 1500, mode: 'pomodoro' }], summary: [] } }));
  await expect(page.locator("#compact-history-list .history-row")).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => (window as any)._native.size.width)).toBe(360);
  await expect.poll(() => page.locator("#compact-toggle").isEnabled()).toBe(true);
});


test("Details opens and closes with one native resize and no redundant window move", async ({ page }) => {
  await mock(page);
  await enterCompact(page);
  await page.evaluate(async () => (window as any).__TAURI_INTERNALS__.invoke('plugin:event|emit', {
    event: 'restbank:history', payload: { type: 'history', sessions: Array.from({ length: 3 }, (_, i) => ({ subject: `Subject ${i}`, recorded_at: '2026-11-14T00:00:00Z', duration_seconds: 1500, mode: 'pomodoro' })), summary: [] },
  }));
  const timer = await page.locator('.timer-face').boundingBox();
  for (const open of [true, false, true, false, true]) {
    await page.evaluate(() => { (window as any)._native.calls = []; });
    await page.locator('#compact-detail-toggle').click();
    await expect(page.locator('#compact-detail-toggle')).toHaveAttribute('aria-expanded', String(open));
    await expect(page.locator('#compact-toggle')).toBeEnabled();
    // Allow the post-render observer to run so a second resize cannot go unnoticed.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const calls = await page.evaluate(() => (window as any)._native.calls as string[]);
    expect(calls.filter(call => call === 'set_size')).toHaveLength(1);
    expect(calls.filter(call => call === 'set_position')).toHaveLength(0);
    expect(await page.locator('.timer-face').boundingBox()).toEqual(timer);
    if (open) {
      const measured = await page.locator('#compact-details').evaluate(el => Math.ceil(el.getBoundingClientRect().bottom + scrollY + 16));
      expect(await page.evaluate(() => (window as any)._native.size.height)).toBe(measured);
    } else {
      expect(await page.evaluate(() => (window as any)._native.size.height)).toBe(480);
    }
  }
  expect(await page.evaluate(() => (window as any)._commands)).toEqual([]);
});


test("compact locks manual resizing and maximize, Details still fits, and Full view restores flags", async ({ page }) => {
  await mock(page);
  await enterCompact(page);
  expect(await page.evaluate(() => [(window as any)._native.resizable, (window as any)._native.maximizable])).toEqual([false, false]);
  await page.locator('#compact-detail-toggle').click();
  await expect(page.locator('#compact-detail-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#compact-toggle')).toBeEnabled();
  expect(await page.evaluate(() => (window as any)._native.size.height)).toBeGreaterThan(480);
  expect(await page.evaluate(() => [(window as any)._native.resizable, (window as any)._native.maximizable])).toEqual([false, false]);
  await page.locator('#compact-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'full');
  expect(await page.evaluate(() => [(window as any)._native.resizable, (window as any)._native.maximizable])).toEqual([true, true]);
  await page.evaluate(() => { (window as any)._native.fail = 'set_maximizable'; });
  await page.locator('#compact-toggle').click();
  await expect(page.locator('#banner')).toContainText('Simulated window failure');
  await expect(page.locator('html')).toHaveAttribute('data-layout', 'full');
  expect(await page.evaluate(() => [(window as any)._native.resizable, (window as any)._native.maximizable])).toEqual([true, true]);
});


test("Details prepares content before native resize and retains pointer/keyboard focus without flashing", async ({ page }) => {
  await mock(page);
  await expect.poll(() => page.evaluate(() => (window as any)._native.webviewBackground)).toBe('#f5f5f8');
  await setColorTheme(page, "dark");
  await expect.poll(() => page.evaluate(() => (window as any)._native.background)).toBe('#0f1117');
  await expect.poll(() => page.evaluate(() => (window as any)._native.webviewBackground)).toBe('#0f1117');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(15, 17, 23)');
  await enterCompact(page);
  await page.evaluate(() => { (window as any)._native.resizeLayouts = []; });
  await page.locator('#compact-detail-toggle').click();
  await expect(page.locator('#compact-detail-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#compact-toggle')).toBeEnabled();
  expect(await page.evaluate(() => (window as any)._native.resizeLayouts)).toEqual([{ detailsHidden: false, overflow: 'hidden' }]);
  await expect(page.locator('#compact-detail-toggle')).toBeFocused();
  expect(await page.locator('#compact-detail-toggle').evaluate(el => el.matches(':focus-visible'))).toBe(false);
  await expect(page.locator('#compact-detail-toggle')).toHaveCSS('opacity', '1');
  await page.evaluate(() => { (window as any)._native.resizeLayouts = []; });
  await page.keyboard.press('Enter');
  await expect(page.locator('#compact-detail-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#compact-toggle')).toBeEnabled();
  expect(await page.evaluate(() => (window as any)._native.resizeLayouts[0].detailsHidden)).toBe(true);
  await expect(page.locator('#compact-detail-toggle')).toBeFocused();
  expect(await page.locator('#compact-detail-toggle').evaluate(el => el.matches(':focus-visible'))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
  await page.locator('#compact-detail-toggle').click();
  await expect(page.locator('#compact-detail-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#compact-toggle')).toBeEnabled();
  await page.evaluate(() => { (window as any)._native.fail = 'set_size'; });
  await page.locator('#compact-detail-toggle').click();
  await expect(page.locator('#banner')).toContainText('Simulated window failure');
  await expect(page.locator('#compact-details')).toBeVisible();
  await expect(page.locator('#compact-detail-toggle')).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => document.documentElement.style.overflowY)).toBe('');
});


test("History keeps the toolbar aligned with the timer at wide and narrow widths", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 680, height: 1200 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(1200);
  const geometry = () => page.evaluate(() => {
    const card = document.querySelector(".timer-panel")!.getBoundingClientRect();
    const toolbar = document.querySelector(".workspace-controls")!.getBoundingClientRect();
    const dial = document.querySelector(".timer-face")!.getBoundingClientRect();
    return {
      cardLeft: card.left,
      cardWidth: card.width,
      toolbarLeft: toolbar.left - card.left,
      toolbarRight: card.right - toolbar.right,
      dialWidth: dial.width,
    };
  });
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
    for (const size of [{ width: 1440, height: 830 }, { width: 390, height: 700 }, { width: 390, height: 560 }]) {
      await page.setViewportSize(size);
      const before = await geometry();
      await page.locator("#history-toggle").click();
      await expect(page.locator("#history-panel")).toBeVisible();
      const { cardLeft, ...alignment } = await geometry();
      const { cardLeft: initialLeft, ...initialAlignment } = before;
      expect(alignment).toEqual(initialAlignment);
      if (size.width < 980) expect(cardLeft).toBe(initialLeft);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.locator("#history-toggle").click();
      await expect(page.locator("#history-panel")).toBeHidden();
      expect(await geometry()).toEqual(before);
    }
  }
});

test('startup bounds include window frame and exclude the taskbar at high DPI', async ({ page }) => {
  await mock(page);
  await expect(page.locator('#countdown')).toBeVisible();
  const bounds = await page.evaluate(async () => {
    const w = window as any;
    w._monitor.scaleFactor = 2;
    w._monitor.workArea = { position: { x: -1920, y: 0 }, size: { width: 1920, height: 1040 } };
    w._native.position = { x: -1800, y: 120 };
    w._native.size = { width: 1360, height: 1700 };
    const path = '/src/window-layout.ts';
    const { WindowLayout } = await import(path);
    await new WindowLayout().fitStartup();
    return w._native;
  });
  expect(bounds.size).toEqual({ width: 1360, height: 1001 });
  expect(bounds.position).toEqual({ x: -1800, y: 0 });
  expect(bounds.minimum).toEqual({ width: 780, height: 1001 });
});


test("Manual contribution switch defaults off, submits preference, and follows authoritative state", async ({ page }) => {
  await mock(page);
  await updateState(page, { mode: "manual" });
  const toggle = page.getByRole("switch", { name: "Count toward Pomodoro" });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect.poll(() => page.evaluate(() => (window as any)._commands.at(-1))).toMatchObject({
    type: "save_settings", manual_counts_toward_pomodoro: true,
  });
  await updateState(page, { settings: { focus_scope: "shared", tick_sound: false, tick_volume: 100, manual_counts_toward_pomodoro: true } });
  await expect(toggle).toBeChecked();
  await updateState(page, { status: "running", timer: { phase: "manual", total_seconds: 300, remaining_seconds: 200, counts_toward_pomodoro: true } });
  await expect(toggle).toBeDisabled();
  await page.locator("#compact-toggle").click();
  await expect(toggle).not.toBeVisible();
  await page.locator("#compact-detail-toggle").click();
  await expect(page.locator("#manual-contribution-status")).toHaveText("Count toward Pomodoro: On");
});


test("Settings About shows the runtime application version", async ({ page }) => {
  await mock(page);
  await page.locator("#settings").click();
  const about = page.getByRole("region", { name: "About", exact: true });
  await expect(about).toContainText("Pomo Restbank");
  await expect(about).toContainText("Version 0.3.0");
  await expect(about).not.toContainText("License");
});


test("alarm duration defaults to 30 seconds and saves the selected duration", async ({ page }) => {
  await mock(page);
  await page.locator("#settings").click();
  await expect(page.locator("#alarm-duration")).toHaveValue("30");
  await page.locator("#alarm-duration").selectOption("60");
  await page.getByRole("button", { name: "Save preferences", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any)._commands.at(-1))).toMatchObject({
    type: "save_settings", alarm_sound_seconds: 60,
  });
});

test("calm full view hides Stop when idle and Delete subject when General or running", async ({ page }) => {
  await mock(page);
  await expect(page.locator("#reset")).toBeHidden();
  await expect(page.locator("#delete-subject")).toBeHidden();

  await updateState(page, { subject: "English" });
  await expect(page.locator("#delete-subject")).toBeVisible();
  await expect(page.locator("#delete-subject")).toBeEnabled();

  await updateState(page, {
    status: "running",
    timer: { phase: "focus", started_at_ms: Date.now(), remaining_seconds: 1500, target_seconds: 1500, elapsed_seconds: 0 },
  });
  await expect(page.locator("#reset")).toBeVisible();
  await expect(page.locator("#delete-subject")).toBeHidden();
});
