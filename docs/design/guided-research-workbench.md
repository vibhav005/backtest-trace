# Guided Research Workbench

**Status:** Implemented on `feat/guided-research-workbench`; pending review

**Last reviewed:** 2026-12-05

## Design intent

Backtest Trace is an investigation tool, not a trading terminal. The interface
therefore leads with the question a result must answer: what did the rule do,
with which evidence and assumptions? A restrained research-lab visual language
uses navy for primary actions, blue for guidance, amber for cautions, white
working surfaces, serif display headings, and system UI text for controls.

The generated [design-system source](../../design-system/backtest-trace/MASTER.md)
records the selected Swiss/editorial direction and reusable tokens. The app uses
local system-serif fallbacks rather than downloading the recommended web fonts,
preserving the browser-local, no-new-dependency boundary.

## First-use journey

A five-step native dialog opens once per browser profile and can always be
reopened from the header. It explains purpose, playbooks, data evidence,
settings, and receipt reconciliation. Users can move forward or backward, skip,
press Escape, or finish the tour. Focus begins inside the dialog and returns to
the tour trigger when it closes. Completion is stored only in `localStorage`.

## Progressive guidance

The page now presents four checkpoints before the workbench. Every major area
has a short "Why this matters" or "How to read this section" explanation.
Complex inputs have persistent helper text and explicit labels. Fixed strategy
assumptions remain available beside the editable settings instead of being
hidden in documentation.

The audit ledger retains all columns. On narrow screens it is a named,
keyboard-focusable horizontal scroll region while the page itself remains fixed
to the viewport.

## Accessibility and responsive contract

- Native buttons, inputs, details, and dialog semantics are retained.
- Focus indicators and text status supplement color; controls are at least 44px.
- Reduced-motion preference disables smooth scrolling and transitions.
- Browser coverage checks heading order, accessible names, field focus order,
  tour focus restoration, and page containment at 390px and 375px.
- The main workflow remains usable without completing the tour.

The tour and guidance change presentation only. Strategy, execution, money,
storage, and worker behavior are unchanged.
