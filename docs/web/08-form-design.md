# Form Design

Rules for every form surface in `apps/web`. `06-ui-patterns.md` owns the component *contracts* (which hook, mapping, lifecycle); `DESIGN.md` (repo root) owns the visual tokens. This doc owns the middle layer: **which form surface to use, and how any of them must behave**.

Each rule cites the primary source that owns it; the full evidence is in `docs/research/2026-11-22-modern-form-design.md` (GOV.UK, USWDS, Material 3, Apple HIG, Carbon, Atlassian, NN/g, WCAG / ARIA APG). Live examples: `/design-system/forms`.

## Rule 0 — pick the smallest surface that fits

| Context | Use when | Implementation |
| --- | --- | --- |
| **Full page** | Creating or editing an entity; more than about six fields; the task deserves its own URL | `EntityEditorPage` (wraps `FormPage`, adds form context, inline `FormError`, unsaved-changes guard) |
| **Section view ↔ edit** | One group of fields on an otherwise read-only page, where losing the surrounding context would hurt | a local toggle + `useEntityForm`; keep a committed baseline and reset on cancel |
| **Dialog** | A short, one-decision task (roughly ≤5 fields) launched from a list, not repeated often | `formDialog({ content })` + `FormRoot` + `FormDialogFooter` |
| **Sheet / drawer** | The same short task, but the user benefits from staying beside the page (pickers, filters, previews) | `Sheet` or `Drawer` + `FormRoot` + that container's footer |
| **Complex form** | Many sections, conditional fields, or a branchy flow | Long page with sections for repeat expert use; `WizardPage` when the flow is infrequent, linear and branchy |

A dialog interrupts, so it costs attention (M3 — Dialogs; Carbon — Modal usage). Reach for a full page the moment a "quick" dialog starts needing a second column, its own scroll, or cross-field editing. When in doubt: **promote it to a page** — promotion is cheap, a cramped dialog is not.

## Rule 1 — structure

- **Single column.** Multi-column layouts interrupt the vertical scan and are the most common source of mis-filled fields. Use two or three fields on one row only when they are short and logically one answer (`city / state / postcode`) (NN/g — Web Form Design; Carbon — Forms pattern; USWDS — Form). In this codebase, `grid sm:grid-cols-2` is only for that case — not to save vertical space.
- **Labels above the field, always visible.** Never use a placeholder as the label (GOV.UK — Text input; Carbon; Atlassian). The field adapters already do this (`TextField`, `SelectField`, …) — don't bypass them.
- **Hint text sits between the label and the control**, stays visible while editing, and is one short sentence (Carbon — Forms pattern; GOV.UK — Text input). Use `description` on the adapter, not placeholder text. Add a hint only when the format or a consequence is not obvious ("EAN-13, the 13 digits printed under the bars", "Inactive materials are hidden from recipes"); "Required. Enter the name." is noise.
- **Group with titled sections.** A full-page form groups its fields into `FormSection`s, keeping related fields together and unrelated ones apart (USWDS — Form; Atlassian — Form usage). A `FormSection` is the two-column settings grammar, not a card: on `lg+` a 16rem title column sits beside the fields column (`lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-x-12`), sections are separated by a hairline `border-t` and `py-8`, and below `lg` the title stacks above the fields. No icon, no card. Give a section a `description` only when it adds a fact the title does not (a consequence, a constraint); never restate the title. A section holding a wide table or line items may use `layout="stacked"`. Use a `<fieldset>`/`<legend>` for a group inside a section that shares one question.
- **Two-option choice = compact radio group.** A choice between two visible options (Store / Warehouse, Company-wide / Per location) is an inline `RadioGroup` (`flex flex-wrap gap-x-6 gap-y-2`) inside a `<fieldset>`, not a select.
- **Empty state inside a section = one muted line.** When a section has nothing to list, render one `text-sm text-muted-foreground` line with the action beside it ("No locations yet. Add location"). `EmptyState` is only for a whole list or page that is empty.
- **Width matches expected content.** Don't stretch a code, quantity, or date field to full width; size the control to the answer (GOV.UK — Text input; Carbon). Wide fields invite over-filling.
- **Reveal conditionally, don't disable.** When a field only applies after a choice, show it after the choice rather than showing a greyed-out field (Carbon — Forms pattern; GOV.UK — Structuring forms).

## Rule 2 — field anatomy

Order is fixed: **label → hint (`description`) → control → error.** Everything is programmatically associated already:

- `Label htmlFor` → the control (adapters generate a stable id; an explicit `id` is supported).
- `aria-describedby` → both the hint and the error element, when present.
- `aria-invalid` → set when there is an error, which swaps the input border/halo to `destructive` in `DESIGN.md`'s input contract.
- Errors render as `text-xs text-destructive`, deduped by `formatFieldError`.

- **Optional fields** end their label string with ` (optional)`; the adapters render that suffix muted next to the label through `FieldLabelText` (`lib/form/field-label.tsx`), and it stays part of the accessible name.
- **Placeholders supplement, never replace.** Keep them as an example (`"MAT-001"`), and only when the format isn't obvious (Carbon — Forms pattern; NN/g).
- **Autofill matters.** Set `autoComplete` on identity/contact fields (`email`, `tel`, `name`, `street-address`, `postal-code`) — WCAG 2.2 1.3.5 is AA (GOV.UK — Text input). `TextField` passes native props through, so `autoComplete` is available; use it.
- **Avoid `type="number"` and `maxlength`.** Both hide feedback and behave badly on touch; use a text field with `inputMode` plus a counter when a limit matters (GOV.UK — Text input). The numeric adapters wrap a real number control for quantities — that is deliberate, not a violation.
- **Error text replaces hint text when both would occupy the same slot** (Material 3 — Text fields): don't show a hint and an error stacked indefinitely; the error is the message that matters while it's invalid.

## Rule 3 — validation and errors

- **Timing.** Validate an *entered, invalid* value on blur; check *required/empty* on submit — never scold the user for a field they merely tabbed past (GOV.UK — Recover from validation errors; NN/g — Errors in Forms). This satisfies both the strict (GOV.UK) and inline (Carbon/Atlassian) camps. In practice: the schema runs `onChange`+`onSubmit`, and adapters only reveal the message once the field is touched.
- **Errors are per-field, inline, and in text.** Colour alone fails WCAG 3.3.1 — an error must say what is wrong and how to fix it, next to the field (WCAG 3.3.1; NN/g — Errors in Forms). The message wording is `how to fix`, not `what failed` (WCAG 3.3.3; GOV.UK — Error message).
- **A summary is for long forms, on submit.** Inline errors are mandatory; a top-of-form summary is optional and worth adding only when the form is long or multi-section, because it gives a global view and a focus target (GOV.UK — Error summary; NN/g — Errors in Forms). When added: move focus to it, link each entry to its field, and prefix the page title with "Error:".
- **Server errors map to the same UI.** A field-shaped rejection goes on the field; anything else becomes one form-level alert. Never swallow it and never keep entered data from the user (Carbon — Forms pattern; NN/g — Website Forms Usability). `useEntityForm` already routes a thrown mutation into `<form.FormError />`; keep the values.
- **Don't disable submit to signal "incomplete".** Disabling hides the path forward and can hold the errors off-screen (Atlassian — Form usage; USWDS — Form). Let the user submit and show the errors; disable **only while a request is in flight**, to prevent duplicates.

## Rule 4 — actions

- **One primary, labelled with its verb.** "Save changes"/"Create material", not "Submit" (Carbon — Forms pattern; Atlassian — Form usage). Secondary (Cancel) is visually quieter and never the primary colour.
- **Placement is consistent, not copied per screen.** Full-page: one action bar at the bottom of the form, aligned to the form column, Cancel then primary, right-aligned (`FormPage`). It has a `bg-background` surface and a hairline top border, and is `sticky` so it only pins when the form is taller than the viewport; a short form shows it in flow. Dialog/sheet: primary at the trailing edge, Cancel to its left (`FormDialogFooter`). Keeping the primary trailing everywhere is the system's one deviation from Carbon's left-primary in-page rule, and is deliberate — one convention beats two.
- **No Reset / Clear.** It costs data and is almost never what the user wants (NN/g — Website Forms Usability). Use Cancel.
- **Destructive actions are not the primary.** They get a confirmation (`useWorkflowAction` / `confirm`) and the soft-wash destructive treatment (see `DESIGN.md`) (Carbon — Modal usage; Atlassian — Form usage).
- **Feedback while submitting.** The button swaps its label for spinner + label and disables, so a double-submit is impossible (Carbon — Forms pattern; Atlassian — Form usage). `LoadingButton` / `FormDialogFooter` do this.
- **Guard unsaved work.** Full-page editors wire `useUnsavedChangesGuard`; a dirty route change or tab close confirms first. Never drop edits silently (Atlassian — Form usage; NN/g — Confirmation dialogs). Dialogs with more than one field should confirm on close-with-edits too.

## Rule 5 — full-page forms

- Readable width (`max-w-4xl`, left-aligned with the header), `FormSection`s, the action bar at the bottom. `EntityEditorPage` provides all of it — don't rebuild it.
- The back affordance is the header breadcrumb. No Back button in the page header or the action bar; Cancel leaves the form.
- Long forms keep the footer pinned and scroll the body; the header stays put.
- The page owns submit state, the form-level error, and the unsaved guard. A feature only supplies fields and the mutation (see `06-ui-patterns.md`).

## Rule 6 — section view ↔ edit

Primary-source coverage is thin (Carbon has none on purpose; Atlassian's *inline edit* is the only real spec), so these rules are ours, modelled on Atlassian:

- **Read and edit views share layout, type, and spacing** — only the values become controls. A layout jump on toggle reads as a different page (Atlassian — Inline edit usage). Detail pages use `DetailSection` (the same component as `FormSection`) with `SettingsRow`s, and the edit page uses `FormSection`s with the same titles and fields.
- **A visible Edit affordance sits with the section heading** (or an "Edit" link per group), and the section gives a hover/focus cue that it is editable.
- **Save and Cancel stay visible while editing.** Cancel reverts to the committed baseline (`form.reset()`), never to empty.
- **Esc cancels; Enter saves** where the form is unambiguous. Warn before discarding pending edits.
- **Large text areas don't save or discard on blur** — a stray click must not lose or commit a draft (Atlassian — Inline edit usage).
- Use `useEntityForm` with a committed `baseline`; on save, update the baseline and re-key the read view. `useEntityEditor.baselineAfterSave` is the same idea for on-page editors.

## Rule 7 — dialog / sheet / drawer forms

- **Short, infrequent, one-decision only.** If it needs sections, a scroll of more than a screen, or cross-field editing, it is a page (M3 — Dialogs; Carbon — Modal usage).
- **Fixed header and footer, scrolling body.** `DialogContent` already clips the bands; let the body scroll, never the whole surface, and never sideways (Carbon — Modal usage).
- **Focus: in on open, trapped while open, back to the invoker on close** (ARIA APG — Dialog Modal). `Dialog`/`Sheet` provide the trap; the initial focus should land on the first field (Carbon — Modal usage).
- **Close behaviour.** Escape / backdrop / "×" = cancel without saving; Cancel = revert; the primary completes and closes. Validate before closing — an invalid form keeps the dialog open with the field marked (Carbon — Modal usage). `FormDialog` blocks close (Escape, backdrop, Cancel) while a submit is in flight. With render-prop `content`, `FormRoot` reports the submit to the dialog, so build the form with `FormRoot` and close the dialog only from `onSaved`. A form without `FormRoot` is not protected.
- **Sheet vs dialog is a container choice, not a rules choice** — the same single-column, label-above, inline-error rules apply inside both.

## Rule 8 — complex forms

- **Long page vs wizard by audience, not by size.** Expert, repeating users get one page with section headings and (for very long forms) anchored section nav; infrequent, linear, branchy flows get `WizardPage` (GOV.UK — Structuring forms; Carbon — Forms pattern). Transfers are the reference wizard. Goods receipts moved to a single-page document editor (`DocumentLayout`: supplier, items and a sticky summary with the total) because the user is an expert who repeats it.
- **A wizard gates *forward navigation* per step, but the schema is authoritative at submit** — a step can't be skipped by tabbing (`WizardPage` doc comment).
- **Repeating rows** (arrays / line items) get a stable client key, a real label per row (not "row 1"), and an explicit remove action per row — `LineItemEditor` owns this; see `06-ui-patterns.md`.
- **Conditional fields that invalidate an earlier answer** must tell the user before clearing it (USWDS — Progress easily).
- **Partial progress survives.** A failed submit or a refetch never wipes the draft (see `06-ui-patterns.md` for the editor/baseline contract).

## Rule 9 — accessibility

- Every control has a **visible** `<label>` — `aria-label` alone can still fail WCAG 3.3.2 (WCAG — Labels or Instructions).
- `aria-describedby` (hint + error) and `aria-invalid` are mandatory; the adapters wire them.
- **Text + position, not colour**, signals an error; the message is a live region (`role="alert"` on form-level errors, e.g. `FormError`).
- **DOM order is focus order** — never reorder fields with CSS (USWDS — Form).
- **Required indication reaches assistive tech**, not just the eye: follow Carbon's majority rule — mark the minority (usually "*(optional)*" in this app), state the convention once, and include the word in the accessible name (Carbon — Forms pattern; NN/g — Marking Required Fields).
- No essential information or error text in a tooltip (Carbon — Forms pattern; NN/g — Errors in Forms).

## Rule 10 — mobile and touch

- Single column; controls at least 44px tall on `(pointer: coarse)` — already a global rule in `DESIGN.md`.
- Match the keyboard to the field: `inputMode`/`type` for numeric and tel entry (Atlassian — Form usage; Apple HIG — Text fields).
- Full-width, stacked actions; dialogs may present as bottom sheets.

## Anti-patterns (don't ship)

Reset/Clear; placeholder-as-label; validating an untouched field on blur; a summary as the *only* error signal; tooltips/toasts for errors; colour-only errors; disabling submit for "incomplete"; columns in dialogs; "All fields are required" at the top; top-pinned actions on a page form; losing entered data on error or refresh. (Full evidence in the research doc.)

## Applying this to the current code

| Rule | Status in `apps/web` |
| --- | --- |
| Labels above, hints, `aria-describedby`/`aria-invalid` | Enforced by the field adapters in `lib/form/fields/`. |
| Single column + `sm:grid-cols-2` only for related short fields | Convention; watch it in review. |
| Validate entered-invalid on blur, required on submit | Schema runs `onChange`+`onSubmit`; adapters reveal only once touched. |
| Don't disable submit for "incomplete" | Done: `FormPage` and `FormDialogFooter` disable only while submitting. A failed save is retried with the same submit button. |
| Error summary on submit for long forms | Not built. Add when a real long form needs it. |
| Required/optional convention | " (optional)" at the end of the label; `FieldLabelText` renders it muted. |
| Field width matches content | Size via `className` (`sm:max-w-*`) or a fixed grid column. |
| Section view ↔ edit | Full-page detail and edit share the section grammar (`DetailSection` = `FormSection`). No in-place toggle component; model on Rule 6 when the first real case lands. |
| Titled sections | `FormSection` (two-column on `lg+`, hairline dividers, no card, no icon). All full-page forms use it. There is no aside. |
