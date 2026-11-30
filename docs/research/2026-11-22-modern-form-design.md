# Modern Form Design — Primary-Source Research

Research date: 2026-11-22. Scope: form UX for the Ikki ERP web app (React 19 + Vite + Tailwind CSS v4 + shadcn/base-ui + TanStack Form).

Method: claims are drawn from the design systems and standards that own them (government design systems, Material/Apple HIG, enterprise design systems, W3C, NN/g). Every claim is cited inline. Where sources conflict, the conflict is called out and a recommendation is given for the ERP context (internal, authenticated, high-volume, data-dense).

---

## 1. Layout & structure

**Single column is the default; multi-column only for short, logically-related fields.**
- NN/g: "Present fields in a single column layout. Multiple columns interrupt the vertical momentum… Exceptions: short and/or logically related fields such as *City*, *State*, and *Zip Code* can be presented on the same row." (NN/g — Website Forms Usability, https://www.nngroup.com/articles/web-form-design/)
- Carbon concurs and cites NN/g by name: "Carbon generally recommends single-column forms, simply because multicolumn forms are more prone to misinterpretation… Two to three inputs on a single line will not cause problems if they logically belong together." Examples given: `[first name][mi][last name]`, `[city][state][zip]` (Carbon — Forms pattern, https://www.carbondesignsystem.com/patterns/forms-pattern/).
- Atlassian: "Use one form column as it's easier to follow and comprehend. People using screen magnifiers may also miss content in a second column." (Atlassian Design System — Form usage, https://atlassian.design/components/form/usage)
- USWDS frames it as an accessibility requirement: "Use simple vertical layouts… because of limited vision that makes it hard to scan from right to left." (USWDS — Form, https://designsystem.digital.gov/components/form/)

**Labels go above the field.**
- GOV.UK: "You should align labels above the text input they refer to. They should be short, direct and written in sentence case. Do not use colons at the end of labels." (GOV.UK — Text input, https://design-system.service.gov.uk/components/text-input/)
- Carbon: top-aligned is the default and the only arrangement offered — "consistent left edge, a close proximity between label and input… good for scannability and quick form completion." (Carbon — Forms pattern)
- Atlassian: "Labels… should be concise, left-aligned, and placed above a form field." (Atlassian — Form usage)
- NN/g qualifies: above the field for mobile and shorter desktop forms; beside the field is acceptable "for extremely long desktop forms" (NN/g — Website Forms Usability). For an ERP, prefer above-the-field consistently.

**Width should match expected input length.**
- GOV.UK: "Use fixed width inputs for content that has a specific, known length. Postcode inputs should be postcode-sized, phone number inputs should be phone number-sized." (GOV.UK — Text input)
- Carbon: "The field widths should reflect the intended length of the content while still aligning to the responsive column… grid." (Carbon — Forms pattern)
- Atlassian defines discrete widths (75/150/250/350/500px), each reflecting intended content length (Atlassian — Form usage)
- NN/g gives the rationale empirically: oversized fields invite over-filling; city of residence for 2,130 users ranged 3–22 chars, 99.9% ≤19 → 19 chars is a reasonable city width (NN/g — Website Forms Usability).

**Group with fieldsets/sections; use section headings.**
- USWDS: "Group each set of thematically related controls in a `fieldset` element. Use the `legend` element to offer a label within each one… Embed multiple fieldsets and legends for more complex forms." (USWDS — Form)
- Atlassian: "Use sections to group form fields into smaller parts. Include a concise section title…" (Atlassian — Form usage)
- Carbon: group headings "should be larger than the field labels but obviously smaller than the form heading" (Carbon — Forms pattern).
- GOV.UK supports making the label/legend (or fieldset legend) the page heading when a page asks one question (GOV.UK — Making labels and legends headings, https://design-system.service.gov.uk/get-started/labels-legends-headings/).

**Required vs optional marking — sources disagree.**
- GOV.UK: do **not** use asterisks or a `required` attribute; instead mark optional fields with "(optional)" — "in most contexts, add '(optional)' to the labels of optional fields" (GOV.UK — Question pages, https://design-system.service.gov.uk/patterns/question-pages/; GOV.UK — Recover from validation errors, https://design-system.service.gov.uk/patterns/validation/).
- USWDS: "Mark required fields as required by using a red asterisk (*)" **and** a legend ("A red asterisk (*) indicates a required field") **and** "Mark optional fields as 'optional.'" (USWDS — Form)
- Atlassian: always include the legend "Required fields are marked with an asterisk *", use a red asterisk after the label (Atlassian — Form usage).
- NN/g: always mark required fields; asterisk is fine, but "marking the optional fields does lighten the user's cognitive load"; never rely on an "All fields are required" instruction at the top (NN/g — Marking Required Fields in Forms, https://www.nngroup.com/articles/required-fields/).
- Carbon resolves the tension elegantly: mark the **minority** — "If the majority of the fields are required, mark only the optional field labels with *(optional)*. If the majority of the fields are optional, mark only the required field labels with *(required)*." (Carbon — Forms pattern)
- Recommendation for Ikki ERP: use Carbon's majority rule (ERP create/edit forms are mostly-optional), state the convention once per form, and attach the word (not just a glyph) to the accessible name.

**Progressive disclosure / branching.**
- Carbon: reveal extra content based on prior selections "allows the user to focus on relevant information while keeping workflows short" (Carbon — Forms pattern).
- Atlassian: use progressive disclosure for fields only needed after a specific decision (Atlassian — Form usage).
- GOV.UK: use branching so "people only have to answer questions that are relevant to them" (GOV.UK — Structuring forms, https://www.gov.uk/service-manual/design/form-structure).

---

## 2. Field anatomy

Order and presence of parts (label → control → hint/help → error), consistently:

- **Label is mandatory and visible.** "All text inputs must have labels, and in most cases the label should be visible." (GOV.UK — Text input) Atlassian: "Labels are required for all form inputs." The only exception both allow is a search field with a search icon and accessible label (Atlassian — Form usage).
- **Hint/help text sits between label and input** and is always visible while editing: "Helper text appears below the input label and assists the user to provide the right information. Helper text is always available, even when the field is focused…" (Carbon — Forms pattern). Keep it short: GOV.UK — "Keep hint text to a single short sentence, without any full stops" and no links in hint text (GOV.UK — Text input).
- **Avoid placeholder text as a substitute for label or hint.** GOV.UK: "Do not use placeholder text in place of a label, or for hints or examples." (GOV.UK — Text input) Atlassian: "Don't use placeholder text – it isn't accessible and won't be read out by assistive technologies." (Atlassian — Form usage) Carbon permits placeholder only for format examples that are not essential, since it disappears on input (Carbon — Forms pattern). NN/g: "Avoid placeholder text… placeholder text causes many usability problems." (NN/g — Website Forms Usability) Apple uniquely encourages a placeholder hint *in addition* to a label (Apple HIG — Text fields, https://developer.apple.com/design/human-interface-guidelines/text-fields) — treat Apple's guidance as platform-specific to native iOS/macOS, not the web.
- **Input sizing** — see §1 width matching. Carbon default field height 40px, with fixed spacing tokens (Carbon — Forms pattern).
- **`autocomplete` is not optional in production.** GOV.UK: "If… there is a relevant input purpose, you'll need to use the `autocomplete` attribute to meet WCAG 2.2 success criterion 1.3.5 Identify input purpose, level AA." (GOV.UK — Text input) Atlassian: use standard HTML autofill tokens to reduce typing and error (Atlassian — Form usage).
- **Avoid `input type=number` and `maxlength`.** "With `<input type="number">` there's a risk of users accidentally incrementing a number when they're trying to do something else… And if the user tries to enter something that's not a number, there's no explicit feedback." `maxlength` "means there is no feedback to users that their text input is truncated… Some assistive technologies do not tell users if an input has a `maxlength`." (GOV.UK — Text input). Use a character counter component instead when a limit matters.
- **Helper/error replace vs. stack (Material 3).** "For text fields that validate their content… replace supporting text with error text. Swapping supporting text with error text prevents new lines of text from bumping content and changing the layout." Do not show error text *and* supporting text simultaneously (Material 3 — Text fields, https://m3.material.io/components/text-fields/guidelines). This directly affects component layout in a design system: reserve the helper slot.
- **Material 3 anatomy to mirror in our components:** container, label (floats to top on focus/fill), leading icon (purpose), trailing icon (features/error), input text, supporting/error text (M3 — Text fields).

---

## 3. Validation & errors

**Two camps on *when* to validate — call this out explicitly.**

- GOV.UK (strict): "Do not validate when the user moves away from a field. Wait until they try to move to the next part of the service - usually by clicking the 'continue' or 'submit' button at the bottom of the page." Rationale: blur validation fires on fields the user has simply tabbed past. (GOV.UK — Recover from validation errors)
- Inline-on-blur camp: Carbon — "real-time, inline validation… should happen as soon as the field loses focus" (Carbon — Forms pattern); Apple — for an email address, validate when switching fields (Apple HIG — Text fields); NN/g — "avoid showing an error until the user has finished with the field and moved to the next field" and "Aim for inline validation whenever possible" (NN/g — 10 Design Guidelines for Reporting Errors in Forms, https://www.nngroup.com/articles/errors-forms-design-guidelines/); Atlassian — "Validate forms inline so people using keyboards don't have to navigate far to get feedback." (Atlassian — Form usage)
- Resolution for Ikki ERP: **do not validate an empty required field merely because it lost focus** (this is the failure mode GOV.UK warns against and NN/g's Best Buy counterexample). Validate on blur **only after the user has entered something and it is invalid**; validate "required/empty" on submit. This satisfies both camps and matches Material 3's "error text replaces supporting text" model.

**Always pair an error summary (on submit) with per-field errors — but only the summary is optional.**
- GOV.UK is unconditional: "Always show an error summary when there is a validation error, even if there's only one." It must "move keyboard focus to the error summary," "link to each of the answers that have validation errors," and put **'Error: '** at the start of the page `<title>` (GOV.UK — Error summary, https://design-system.service.gov.uk/components/error-summary/; GOV.UK — Recover from validation errors).
- NN/g: a validation summary "can give the user a global understanding of all the errors" but "shouldn't be used as the only form of error indication" (NN/g — Errors in Forms). Inline per-field errors are the non-negotiable part.
- Recommendation: inline per-field errors are mandatory; show a top-of-form error summary **on submit** for long/multi-section forms (matches both), and move focus to it. Include "Error:" in the document title and in the accessible name of the message.

**Wording and placement.**
- Place the message adjacent to the field, in text, and never rely on color alone (NN/g — Errors in Forms; WCAG 3.3.1 "the error is described to the user in text", https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html).
- Describe *how to fix*, not just that it failed — WCAG 3.3.3 Error Suggestion: "suggestions are provided to the user" where known (https://www.w3.org/WAI/WCAG22/Understanding/error-suggestion.html). M3: "error text should describe how to avoid the error" (M3 — Text fields).
- GOV.UK pattern: red text after the question text and hint, red border on the field, hidden "Error:" prefix for screen readers; refer to the specific sub-field ("you must enter a year") when the error is within a composite (GOV.UK — Error message, https://design-system.service.gov.uk/components/error-message/). Avoid generic copy: "'An error occurred'", "'This field is required'" (GOV.UK — Error message).
- Add an icon for scanning/color-independence: "the error icon is an important second visual indicator… strongly recommended" (M3 — Text fields); NN/g: "an icon to the left of your error message… will draw attention… and help users who are colorblind" (NN/g — Errors in Forms).

**Server-side errors.**
- Map to the same inline UI: "Inline notifications come into play when server-side errors are involved… use an inline notification as well as inline error messaging wherever possible." (Carbon — Forms pattern)
- Keep entered data: erroneous input "should be preserved so users can correct it" (NN/g — Website Forms Usability); "Persist forms on refresh so user data isn't lost" (Atlassian — Form usage).
- For unknown/uncatchable errors, show a form-level alert rather than guessing a field (WCAG 3.3.1 note: inline vs. summary vs. alert is a design choice; requirement is text).

**Disable submit vs. allow-and-error — the weight of evidence is against disabling.**
- Atlassian: "Never disable a submit button, even if all of the required fields aren't filled in. Instead, describe what needs to be done with clear instructions and validation and error messages." (Atlassian — Form usage)
- USWDS: "Avoid disabled states, especially for text inputs… keep form elements enabled. Offer contextual helper text… helpful error messages and inline validation." If you must, use `aria-disabled="true"` (not the `disabled` attribute) plus JS to block clicks (USWDS — Form).
- Carbon is conditional: disable the primary button until requirements are met **only for short forms** (errors and button are co-visible); for longer forms "do not disable primary action buttons because the error messages and the primary action button may not be visible on the screen simultaneously." Always disable **during submission** to prevent duplicates (Carbon — Forms pattern).
- Recommendation for Ikki ERP: allow-and-error (never disable for "form incomplete"); disable only while a request is in flight.

---

## 4. Actions (submit / cancel / destructive / guards)

**Label the button with the action, not "Submit".**
- Carbon: "Abstract terms like 'Submit' give the user the impression that the form is generic… tell the user specifically what action your button will perform." (Carbon — Forms pattern)
- Atlassian: "The button label should state the action the button performs"; align it with the heading ("if your form has an action (verb) in the heading, use the same action in the button label") (Atlassian — Form usage).
- GOV.UK uses "Continue" for multi-page question steps (GOV.UK — Button, https://design-system.service.gov.uk/components/button/) — appropriate for wizards, not for final save.

**Placement: left in-page, right in dialogs.**
- Carbon: primary is **left** of secondary on in-page forms; **right** (confirming button closest to the edge) within progressive forms, wizards, and forms in dialogs/side panels. Dialogs/side panels use full-bleed button groups across the container bottom (Carbon — Forms pattern).
- Atlassian: left-aligned for single-page and multi-step forms; right-aligned for modal dialogs and focused tasks; center for login (Atlassian — Form usage).
- M3 dialogs: buttons aligned to the trailing edge; confirming action closest to the edge; max two actions; dismissive action left of the confirming one (M3 — Dialogs, https://m3.material.io/components/dialogs/guidelines).
- Carbon explicitly warns against top-pinned buttons in dedicated-page forms; if pinned actions are needed, "look into a pinned footer or tray" (Carbon — Forms pattern).

**Cancel / reset / destructive.**
- Avoid Reset/Clear: "The risk of accidental deletion outweighs the unlikely need to 'start over'." If a Cancel is needed (sensitive data), give it "significantly less visual prominence than the Submit button." (NN/g — Website Forms Usability)
- Avoid multiple action buttons in the footer; use one primary plus optionally one secondary (Atlassian — Form usage).
- Destructive actions: use a **warning/danger** treatment. GOV.UK provides a warning button variant (GOV.UK — Button); Carbon uses a "danger modal" whose primary button is replaced by a danger button, for destructive/irreversible actions (Carbon — Modal usage, https://www.carbondesignsystem.com/components/modal/usage/); Atlassian requires a confirmation dialog with an explicit final confirmation (Atlassian — Form usage).

**Feedback and double-submit.**
- "Ensure the primary action button provides feedback that the form is being submitted" (e.g. spinner) (Atlassian — Form usage).
- Disable the primary button while submitting to prevent duplicates (Carbon — Forms pattern; USWDS lists this as a legitimate disabled-state use).

**Unsaved-changes guard.**
- No design system mandates a specific wording here; the converging principle is preserving user work. Atlassian: "Persist forms on refresh so user data isn't lost" (Atlassian — Form usage); USWDS: allow save-and-resume (USWDS — Progress easily, https://designsystem.digital.gov/patterns/complete-a-complex-form/progress-easily/). NN/g's confirmation-dialog guidance (https://www.nngroup.com/articles/confirmation-dialog/) supports a confirmation for destructive/lossy navigation but not for routine actions. Recommendation: warn before discarding dirty state on route change/close; never silently drop edits.

---

## 5. Dialog / sheet / drawer forms

**Use a dialog only for short, infrequent, interruptive tasks.**
- Carbon: "Use a modal to present critical information or request user input that's needed to complete a user's workflow. Modals interrupt… for short and non-frequent tasks… if a user needs to repeatably perform a task, consider making the task completable on the main page." (Carbon — Modal usage)
- M3: "Dialogs are purposefully interruptive, so they should be used sparingly… A less disruptive alternative is… a dropdown menu." Don't use a dialog for low/medium-priority info (M3 — Dialogs).
- Recommendation: for a full create/edit entity form, prefer a full page. Use a dialog/sheet for short tasks (a few fields, one decision); use a full-screen dialog only for a short multi-task sequence (M3 — Dialogs).

**Size.** Carbon offers xs/s/m/l with max heights; "If your modal has too much scrolling because of a maximum height limitation, consider using the next modal size up. If the large modal height is still not enough space then a full page might be needed instead." Never scroll horizontally; use a larger size (Carbon — Modal usage). M3 full-screen dialogs fill the screen for multi-task flows (M3 — Dialogs).

**Scrolling / footer.** Body scrolls; header and footer stay fixed; content fades at the bottom to signal more content; button group bleeds to the bottom edge (Carbon — Modal usage; Carbon — Forms pattern).

**Focus trap / initial focus / close.**
- APG Dialog (Modal) pattern: focus moves into the dialog on open, is trapped while open, Tab/Shift+Tab don't leave, and focus returns to the invoker on close (W3C ARIA APG — Dialog (Modal), https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
- Carbon: "set the initial focus to the first location that accepts user input… if the modal contains a form then the focus should automatically be set to the first field." (Carbon — Modal usage)
- Closing: the "x" closes without submitting; Cancel "undid all applied changes"; the primary action completes and closes (Carbon — Modal usage). Atlassian: never disable the Cancel button in destructive confirmations (Atlassian — Form usage).
- Validate before closing: "Validate a user's entries before the modal is closed. If any entry is invalid then the modal should remain open with the entry marked in an error state and include an inline error message." (Carbon — Modal usage)

---

## 6. In-place view ↔ edit section toggle

Primary-source coverage is thin — treat this as the least-standardized area.

- Atlassian **inline edit** is the clearest spec: "People can toggle between read view and edit view without leaving the page… Use this instead of a form when you have information that may already exist and can be edited." Key rules (Atlassian — Inline edit usage, https://atlassian.design/components/inline-edit/usage):
  - **Identical styling** between read view and edit view — "To avoid confusing experiences, ensure read view and edit view components have identical styling."
  - **Keep action controls visible**; for large text areas set `keepEditViewOpenOnBlur` so clicking away doesn't discard/save unfinished work.
  - Optimized for keyboard: **Return saves, Esc cancels**; controls appear at the end of the field.
  - **Give the editable region visual affordance** so sighted users recognize it as editable.
  - Don't nest inline edit inside a form; use it for a field that stands alone.
- Carbon: "Carbon does not have consolidated guidance around inline editing. Since it's something a lot of products approach in different ways, we'd like to offer more robust, centralized guidance in the future." (Carbon — Forms pattern) — i.e. no normative rule to follow; component-level design is on us.
- Alternative proven pattern (edit on a separate page): GOV.UK **Check answers** pattern + **Summary list** "Change" links (https://design-system.service.gov.uk/patterns/check-answers/, https://design-system.service.gov.uk/components/summary-list/). Good for review-before-submit; heavier for inline toggling.
- Message wording for validation mirrors §3 for the field in edit view.

Recommendation for Ikki ERP section-level toggle: mirror Atlassian — read and edit views share layout/typography; the Edit affordance sits with the section heading (or as a Change link per field group); explicit Save/Cancel controls remain visible; Esc cancels, Enter saves where unambiguous; warn on cancel if edits are pending; never lose the in-progress value on blur for large inputs.

---

## 7. Complex forms (wizards vs. long page, sections, arrays, conditions)

**Wizards / one-thing-per-page — strong government consensus, with a documented counter-case.**
- GOV.UK: "Start by splitting the form across multiple pages with each page containing just one thing." Benefits: understand the ask, focus, recover from errors, mobile, and "save a user's answers automatically as they go." User research tells you when to merge pages (GOV.UK — Structuring forms). But: "Asking a question does not necessarily mean you should use one form field. For example, date of birth is best captured with 3 text fields." (GOV.UK — Structuring forms)
- Carbon multistep: spreads fields across screens with a progress indicator; "There should be a logical relationship between the fields on each screen and a linear relationship between sections." Saves progress and allows going back (Carbon — Forms pattern).
- USWDS: broaden to complex forms generally — progressive disclosure, "Break questions into small, meaningful chunks. Only show questions on one micro-topic at a time," and allow save-and-resume (USWDS — Progress easily).
- Trade-off to weigh for ERP: wizards reduce cognitive load but add clicks and make cross-field editing harder. For an internal ERP where users are expert and repeat the task, a **longer single page with anchored section nav** (or accordion sections) is often better; reserve one-thing-per-page for infrequent, high-stakes, or branchy flows. GOV.UK itself says to merge pages when research shows it suits repeat users.

**Sections / navigation within a long form.**
- Sections with concise titles and descriptions (Atlassian — Form usage); group headings sized between field label and form heading (Carbon — Forms pattern); vertical rhythm tokens — Carbon: 40px field height, 32px between inputs on dedicated pages, 48px between last input and buttons; contained forms tighten to 24/16px (Carbon — Forms pattern).

**Accordion forms (a caution).**
- Carbon: "As a general rule, this technique should not be used in dialog forms… accordion forms can greatly enhance completion speed… However the same research also suggests that confusion can arise… whether they apply only to sections vs. the full form." (Carbon — Forms pattern)

**Conditional fields / branching.**
- Reveal on decision (progressive disclosure; §1). USWDS warns with conditional fields: "If changes to answers may impact steps already completed, inform the user of potential impacts and confirm before invalidating previous form entries." (USWDS — Progress easily)

**Partial save / resume.**
- Recurring across sources: persist progress. GOV.UK saves answers per page (Structuring forms); USWDS — "allow users to save and resume long… forms rather than assuming a form will be completed in a single session"; "If users can save and resume the form, tell them so up front." (USWDS — Progress easily) Atlassian — persist on refresh (Form usage).

**Repeating groups / arrays (our dynamic field arrays).**
- No single government spec; generalizes from: label each row against its parent fieldset/legend (USWDS fieldset/legend guidance, USWDS — Form), give each row an explicit, removable action, and use M3/Atlassian rule "never disable the submit" for incomplete rows. Carbon's "two to three inputs on a single line" grouping (Forms pattern) is a practical template for a compact array row.

---

## 8. Accessibility

- **Every control has a visible label associated with it.** `aria-label`/`aria-labelledby` alone passes 4.1.2 but can still fail 3.3.2 if there is no visible label (WCAG 2.2 — Labels or Instructions, https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html). Use `<label for>`; never rely on placeholder as the name (Atlassian — Form usage).
- **Describe the field and its error programmatically.** Java­Script-injected error text should be associated via `aria-describedby` — e.g. `aria-describedby="passport-issued-hint passport-issued-error"` (GOV.UK — Error message) — and the invalid state marked with `aria-invalid` (W3C WAI forms tutorials, https://www.w3.org/WAI/tutorials/forms/). The GOV.UK error component also prepends a visually-hidden "Error:" so SR users hear "Error: …" (GOV.UK — Error message).
- **Error announced in text, not only color** (WCAG 3.3.1). Prefer a live region / alert or focus move; GOV.UK moves keyboard focus to the error summary and adds "Error:" to the page title (GOV.UK — Error summary).
- **Required indication must reach assistive tech**, not just be a red glyph; mark the field with the `required` state semantically *and/or* include "optional"/"required" in the accessible name — note GOV.UK deliberately avoids the `required` attribute (GOV.UK — Recover from validation errors), while USWDS instructs using `required` (USWDS — Form). Pick one and keep the visible text and accessible name consistent.
- **Group related controls** in `<fieldset>` + `<legend>` (USWDS — Form). Note USWDS's documented caveat: "VoiceOver on iOS currently does not support fieldset and legend elements for forms" and suggests `aria-labelledby` on each input (USWDS — Form).
- **Keyboard order = DOM order.** "Don't control element order with CSS… Screen readers narrate form elements in the order they appear in the HTML." (USWDS — Form) Test Tab order follows visual order (NN/g — Website Forms Usability).
- **Dialog focus management**: trap focus, initial focus to first field, restore on close (APG Dialog; Carbon — Modal usage).
- **Don't use tooltips for essential info or errors** — "Alert icons are hard to notice… users may not realize that an error message is displayed." (NN/g — Errors in Forms) Carbon: "Never house essential information in a tooltip." (Carbon — Forms pattern)
- **Target size / contrast**: required markers must not be low-contrast; avoid pale grays (NN/g — Marking Required Fields).
- **Native HTML5 validation is not the answer.** It gives generic, non-persistent messages, may not magnify, and shows only the first error at a time (WCAG 3.3.1 note). GOV.UK says add `novalidate` to the form (GOV.UK — Recover from validation errors).

---

## 9. Mobile / touch

- **Design mobile-first / assume mobile.** USWDS: "Consider the touch screen experience and how forms can be delivered in bandwidth-challenged environments." (USWDS — Progress easily) NN/g: keep single-column; above-field labels are the mobile norm (NN/g — Website Forms Usability).
- **Match the keyboard to the input.** "On mobile, match the keyboard to the input type. For example: if asking for a phone number, bring up the numbers keys." (Atlassian — Form usage) Apple: show the appropriate keyboard type per input (Apple HIG — Text fields).
- **Fluid widths that shrink to the viewport.** GOV.UK fixed-width inputs "will shrink to fit" if wider than the viewport (GOV.UK — Text input).
- **Provide a clear/erase affordance** for text entry on touch (Apple clears button guidance, Apple HIG — Text fields).
- **Avoid `input type=number`** partly for mobile: "Some devices do not allow users to enter negative values using the on-screen keypad." (GOV.UK — Text input)
- **Minimize typing** where possible and prefer selection controls on small screens; watch out for hidden horizontal options (NN/g — Website Forms Usability, Starbucks decaf example).

---

## 10. Anti-patterns (from high-trust sources)

- **Reset/Clear buttons** — risk of accidental data loss; omit (NN/g — Website Forms Usability).
- **Placeholder-as-label / placeholder-as-hint** — inaccessible and disappears (GOV.UK — Text input; Atlassian — Form usage; NN/g — Website Forms Usability).
- **Validating on blur before the user has typed** — errors on fields merely tabbed through (GOV.UK — Recover from validation errors; NN/g "Best Buy" example, NN/g — Errors in Forms).
- **Validation summary as the only error indicator** — forces search and memory (NN/g — Errors in Forms).
- **Tooltips/toasts for errors** — undiscoverable (NN/g — Errors in Forms; Carbon — Forms pattern).
- **Color-only error signalling** — fails WCAG 3.3.1 and colorblind users; pair with text + icon (WCAG — Error Identification; M3 — Text fields).
- **Disabling the submit button** — hides the path forward and can put errors off-screen; allow-and-error instead (Atlassian — Form usage; USWDS — Form). Disable only during submit.
- **Disabled form inputs generally** — low contrast, no SR feedback, not focusable (USWDS — Form).
- **Multi-column forms / columns in modals** — misinterpretation and off-screen content (Carbon — Forms pattern; Atlassian — Form usage; NN/g — Website Forms Usability).
- **"All fields are required" at the top instead of marking required** — users don't read/remember, then scan to infer (NN/g — Marking Required Fields).
- **Top-pinned action buttons on dedicated-page forms** — awkward relationship with content at submit time (Carbon — Forms pattern).
- **`input type=number` and `maxlength` without feedback** (GOV.UK — Text input).
- **Modals for low/medium priority or frequently repeated tasks** (M3 — Dialogs; Carbon — Modal usage).
- **Overusing modals for errors** — disruptive, forces remembering instructions (NN/g — Errors in Forms).
- **Ambiguous dialog titles like "Are you sure?"** (M3 — Dialogs).
- **Losing entered data on error/refresh** (NN/g — Website Forms Usability; Atlassian — Form usage).

---

## Where the sources disagree, and how to resolve for an ERP

| Topic | Positions | Resolution for Ikki ERP |
|---|---|---|
| Validation timing | GOV.UK: submit only. Carbon/Apple/NN/g/Atlassian: inline on blur. | Inline on blur **only if the user entered a value that is invalid**; required/empty checked on submit. |
| Error summary | GOV.UK: always. NN/g: summary good but never alone. WCAG: either is fine. USWDS/M3/Carbon: inline (+ alert for server). | Inline always; add a focused top summary on submit for multi-section forms. |
| Required marking | GOV.UK: never asterisk/`required`, mark optional. USWDS/Atlassian/M3: red asterisk + legend. NN/g: always mark required. Carbon: mark the minority. | Carbon majority rule + one stated convention + wording in the accessible name. |
| Disable submit | Atlassian/USWDS: never. Carbon: only short forms. M3 dialogs: disable confirming until a choice. | Allow-and-error; disable only while submitting. |
| Button placement | GOV.UK: left. Carbon/Atlassian: left in-page, right in dialogs/wizards. | Left in full-page forms; right (trailing) in dialog/sheet footers. |
| In-place edit | Atlassian: full spec. Carbon: explicitly no guidance. GOV.UK: separate check-answers page. | Follow Atlassian inline-edit rules; warn on discard. |

Authority notes: for **accessibility** the W3C (WCAG/ARIA APG) and USWDS/GOV.UK are highest authority; for **enterprise density and dialogs/side panels** Carbon and Atlassian are the closest analogs to an ERP; for **empirical form-usability** NN/g (and Baymard, not fetched here) own the evidence.

---

## Recommended decisions for Ikki ERP (summary)

1. Full-page create/edit: single column, above-field labels, width ∝ content, fieldsets/sections with headings.
2. Required: mark the minority (Carbon rule), one legend, both glyph and word in the accessible name.
3. Validation: inline-on-blur for non-empty invalid values; required on submit; never before first input.
4. Errors: per-field inline + text + icon + `aria-invalid`/`aria-describedby`; on submit add a focused summary and "Error:" in the title.
5. Actions: verb-labelled primary, left in-page / right in dialog footers; no Reset; warning/danger treatment for destructive; spinner + disable during submit; dirty-state guard.
6. Dialog/sheet: only for short, infrequent tasks; fixed header/footer, scrolling body, focus trap; validate before close; full page when content is large.
7. In-place section edit: identical read/edit styling, visible Save/Cancel, Esc cancels / Enter saves, warn on discard, edit affordance near the section heading.
8. Complex forms: prefer long page + section nav for repeat expert use; wizard for infrequent/branchy; persist progress; confirm before invalidating completed steps.
9. Accessibility: visible `<label>`, `aria-describedby`/`aria-invalid`, DOM order, dialog focus management, no essential info in tooltips, `novalidate` + custom errors.
10. Mobile: match input types to keyboards, fluid-to-viewport widths, clear affordances, minimize typing.

---

## Sources

Government design systems
- GOV.UK Design System — Error message: https://design-system.service.gov.uk/components/error-message/
- GOV.UK Design System — Error summary: https://design-system.service.gov.uk/components/error-summary/
- GOV.UK Design System — Text input: https://design-system.service.gov.uk/components/text-input/
- GOV.UK Design System — Button: https://design-system.service.gov.uk/components/button/
- GOV.UK Design System — Making labels and legends headings: https://design-system.service.gov.uk/get-started/labels-legends-headings/
- GOV.UK Design System — Recover from validation errors: https://design-system.service.gov.uk/patterns/validation/
- GOV.UK Design System — Question pages: https://design-system.service.gov.uk/patterns/question-pages/
- GOV.UK Design System — Check answers: https://design-system.service.gov.uk/patterns/check-answers/
- GOV.UK Design System — Summary list: https://design-system.service.gov.uk/components/summary-list/
- GOV.UK Service Manual — Structuring forms: https://www.gov.uk/service-manual/design/form-structure
- USWDS — Form: https://designsystem.digital.gov/components/form/
- USWDS — Complete a complex form (Progress easily): https://designsystem.digital.gov/patterns/complete-a-complex-form/progress-easily/

Enterprise / platform design systems
- Material Design 3 — Text fields: https://m3.material.io/components/text-fields/guidelines
- Material Design 3 — Dialogs: https://m3.material.io/components/dialogs/guidelines
- Atlassian Design System — Form (usage): https://atlassian.design/components/form/usage
- Atlassian Design System — Inline edit (usage): https://atlassian.design/components/inline-edit/usage
- IBM Carbon — Forms pattern: https://carbondesignsystem.com/patterns/forms-pattern/
- IBM Carbon — Modal (usage): https://carbondesignsystem.com/components/modal/usage/
- Apple Human Interface Guidelines — Text fields: https://developer.apple.com/design/human-interface-guidelines/text-fields
- Shopify Polaris — Text field: https://polaris.shopify.com/components/text-field *(redirected to API docs at fetch time; not usable as a quote source — revisit if Polaris guidance is needed)*

Research / standards
- Nielsen Norman Group — Website Forms Usability: Top 10 Recommendations: https://www.nngroup.com/articles/web-form-design/
- Nielsen Norman Group — 10 Design Guidelines for Reporting Errors in Forms: https://www.nngroup.com/articles/errors-forms-design-guidelines/
- Nielsen Norman Group — Marking Required Fields in Forms: https://www.nngroup.com/articles/required-fields/
- Nielsen Norman Group — Confirmation dialogs: https://www.nngroup.com/articles/confirmation-dialog/
- Baymard Institute — best-practice articles index: https://baymard.com/research-articles *(body content gated at fetch time; figures not quoted here)*
- W3C WCAG 2.2 — 3.3.1 Error Identification: https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html
- W3C WCAG 2.2 — 3.3.2 Labels or Instructions: https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html
- W3C WCAG 2.2 — 3.3.3 Error Suggestion: https://www.w3.org/WAI/WCAG22/Understanding/error-suggestion.html
- W3C WAI Forms Tutorial — Labeling Controls: https://www.w3.org/WAI/tutorials/forms/labels/
- W3C WAI Forms Tutorial — Form Instructions: https://www.w3.org/WAI/tutorials/forms/instructions/
- W3C WAI Forms Tutorial — User Notifications: https://www.w3.org/WAI/tutorials/forms/notifications/
- W3C ARIA Authoring Practices — Dialog (Modal): https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
