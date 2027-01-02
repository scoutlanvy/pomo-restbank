import type { State } from "../../ipc-types";
import type { Commands } from "../commands";
import type { Dialog } from "../dialog";
import { setText } from "../dom";
import { escape, subjectColor, subjectLabel } from "../markup";

export function createSubjects(
  workspace: HTMLElement,
  getState: () => State,
  commands: Commands,
  dialog: Dialog,
) {
  let renderedSubjects = "";

  function bind() {
    renderedSubjects = "";
    const trigger = workspace.querySelector<HTMLButtonElement>("#subject")!;
    const popup = workspace.querySelector<HTMLElement>("#subject-popup")!;
    const menu = popup.querySelector<HTMLElement>("#subject-menu")!;
    const rename = menu.querySelector<HTMLButtonElement>("#context-rename")!;
    const remove = menu.querySelector<HTMLButtonElement>("#context-delete")!;
    let contextName = "";
    let contextRow: HTMLButtonElement | null = null;
    let menuScrollTop = 0;

    trigger.popoverTargetElement = popup;
    trigger.popoverTargetAction = "toggle";
    trigger.addEventListener("click", () => {
      if (trigger.disabled) return;
      const rect = trigger.getBoundingClientRect();
      const anchor = workspace.querySelector<HTMLElement>(".subject-controls")!.getBoundingClientRect();
      const width = Math.max(Math.round(anchor.right - rect.left), 140);
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      const top = Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 280));
      popup.style.left = `${left}px`;
      popup.style.width = `${width}px`;
      popup.style.top = `${top}px`;
    });
    popup.addEventListener("toggle", () => {
      const open = popup.matches(":popover-open");
      trigger.setAttribute("aria-expanded", String(open));
      if (open) popup.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
      if (!open) menu.hidden = true;
    });
    popup.addEventListener("click", (event) => {
      if (!menu.hidden && !(event.target as Element).closest("#subject-menu")) {
        menu.hidden = true;
        return;
      }
      const row = (event.target as Element).closest<HTMLButtonElement>(".subject-option");
      if (!row || trigger.disabled) return;
      popup.hidePopover();
      trigger.focus();
      void commands.send({ type: "select", mode: getState().mode, subject: row.dataset.name! });
    });
    popup.addEventListener("scroll", () => {
      if (!menu.hidden && Math.abs(popup.scrollTop - menuScrollTop) > 2) {
        menu.hidden = true;
      }
    });
    popup.addEventListener("contextmenu", (event) => {
      const row = (event.target as Element).closest<HTMLButtonElement>(".subject-option");
      if (!row) return;
      event.preventDefault();
      event.stopPropagation();
      contextName = row.dataset.name!;
      contextRow = row;
      if (contextName === "Umum") {
        menu.hidden = true;
        return;
      }
      rename.disabled = false;
      remove.disabled = false;
      menuScrollTop = popup.scrollTop;
      menu.style.top = `${popup.scrollTop}px`;
      menu.style.left = "0px";
      menu.hidden = false;
      const menuHeight = menu.offsetHeight || 72;
      const visibleTop = popup.scrollTop + 4;
      const visibleBottom = popup.scrollTop + popup.clientHeight - menuHeight - 4;
      const clampedTop = Math.min(Math.max(visibleTop, row.offsetTop), Math.max(visibleTop, visibleBottom));
      menu.style.top = `${clampedTop}px`;
      menu.style.left = `${Math.max(6, popup.clientWidth - menu.offsetWidth - 6)}px`;
      rename.focus({ preventScroll: true });
    });
    rename.addEventListener("click", () => {
      if (contextName === "Umum" || trigger.disabled) return;
      popup.hidePopover();
      trigger.focus();
      openRenameSubject(contextName);
    });
    remove.addEventListener("click", () => {
      if (contextName === "Umum" || trigger.disabled) return;
      popup.hidePopover();
      trigger.focus();
      confirmRemoval(contextName);
    });
    popup.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) {
        event.preventDefault();
        event.stopPropagation();
        menu.hidden = true;
        contextRow?.focus();
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const items = !menu.hidden
          ? Array.from(menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"))
          : Array.from(popup.querySelectorAll<HTMLButtonElement>(".subject-option"));
        if (!items.length) return;
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const step = event.key === "ArrowDown" ? 1 : items.length - 1;
        items[(index + step) % items.length]?.focus();
      }
    });

    workspace.querySelector("#add-subject")!.addEventListener("click", openAddSubject);
    workspace.querySelector("#delete-subject")!.addEventListener("click", () => {
      confirmRemoval(getState().subject);
    });
  }

  function render(state: State) {
    const unavailable = !commands.available() || state.status !== "idle";
    const subject = workspace.querySelector<HTMLButtonElement>("#subject")!;
    setText(subject.querySelector(".subject-name"), subjectLabel(state.subject));
    const dot = subject.querySelector<HTMLElement>(".subject-dot");
    if (dot) dot.style.background = subjectColor(state.subject);
    const lockedByTimer = state.status !== "idle";
    subject.title = lockedByTimer
      ? `${subjectLabel(state.subject)} — Stop the timer to change subject`
      : subjectLabel(state.subject);
    commands.lockControl(subject, unavailable);
    const addSubject = workspace.querySelector<HTMLButtonElement>("#add-subject")!;
    addSubject.title = lockedByTimer ? "Stop the timer to add subject" : "Add subject";
    commands.lockControl(addSubject, unavailable);
    const deleteSubject = workspace.querySelector<HTMLButtonElement>("#delete-subject")!;
    deleteSubject.title = lockedByTimer
      ? "Stop the timer to delete subject"
      : "Delete selected subject";
    deleteSubject.hidden = state.subject === "Umum" || lockedByTimer;
    commands.lockControl(deleteSubject, unavailable || state.subject === "Umum");

    const popup = workspace.querySelector<HTMLElement>("#subject-popup")!;
    const subjectKey = JSON.stringify(state.subjects);
    if (subjectKey !== renderedSubjects) {
      popup.querySelectorAll(".subject-option").forEach((row) => row.remove());
      popup.querySelector<HTMLElement>("#subject-menu")!.hidden = true;
      const rows = state.subjects.map((name) => {
        const label = escape(name);
        return `<button class="subject-option" role="option" data-name="${label}">${escape(subjectLabel(name))}</button>`;
      }).join("");
      popup.insertAdjacentHTML("afterbegin", rows);
      renderedSubjects = subjectKey;
    }
    popup.querySelectorAll<HTMLButtonElement>(".subject-option").forEach((row) => {
      row.setAttribute("aria-selected", String(row.dataset.name === state.subject));
    });
    if (subject.disabled && popup.matches(":popover-open")) popup.hidePopover();
  }

  function openAddSubject() {
    dialog.open("A new subject", `
      <form id="subject-form">
        <label>
          Subject name
          <input id="new-subject" maxlength="100" placeholder="What are you learning?" required autofocus>
        </label>
        <button class="primary" type="submit">Add subject</button>
      </form>
    `);
    const form = dialog.content.querySelector("#subject-form")!;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = form.querySelector<HTMLInputElement>("#new-subject")!.value.trim();
      if (!name) {
        dialog.setError("Enter a subject name.");
        return;
      }
      dialog.close();
      void commands.send({ type: "add_subject", name });
    });
  }

  function openRenameSubject(oldName: string) {
    dialog.open("Rename subject", `
      <form id="rename-subject-form">
        <label>
          New name
          <input id="rename-subject-input" maxlength="100" value="${escape(oldName)}" required autofocus>
        </label>
        <div class="dialog-actions">
          <button class="secondary" type="button" id="cancel-rename">Cancel</button>
          <button class="primary" type="submit">Save name</button>
        </div>
      </form>
    `);
    const form = dialog.content.querySelector("#rename-subject-form")!;
    const input = form.querySelector<HTMLInputElement>("#rename-subject-input")!;
    input.focus();
    input.select();
    form.querySelector("#cancel-rename")!.addEventListener("click", () => dialog.close());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const newName = input.value.trim();
      if (!newName) {
        dialog.setError("Enter a subject name.");
        return;
      }
      if (newName === oldName) {
        dialog.close();
        return;
      }
      dialog.close();
      void commands.send({ type: "rename_subject", old_name: oldName, new_name: newName });
    });
  }

  function confirmRemoval(name: string) {
    const pending = getState().pending_focus?.[name] ?? 0;
    const pendingWarning = pending > 0
      ? `<p>${pending} seconds of pending focus will be lost.</p>`
      : "";
    dialog.open("Remove this subject?", `
      <p>Remove <strong>${escape(name)}</strong> from the list? Its history and saved progress will be kept.</p>
      ${pendingWarning}
      <div class="dialog-actions">
        <button class="secondary" id="cancel-delete">Cancel</button>
        <button class="primary danger" id="confirm-delete">Remove subject</button>
      </div>
    `);
    dialog.content.querySelector("#cancel-delete")!.addEventListener("click", dialog.close);
    dialog.content.querySelector("#confirm-delete")!.addEventListener("click", () => {
      dialog.close();
      void commands.send({ type: "delete_subject", name });
    });
  }

  return { bind, render };
}
