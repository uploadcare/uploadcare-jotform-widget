---
title: "The upload panel uses the uploader's own inline modal option instead of CSS overrides"
author: Nd0ut
date: 2026-12-02
branch: feat/no-ref/file-uploader-v2
cost: { minutes: 16, tokens: 119838 }
id: l-aab3e3a0
scope: repo
status: active
src: agent
touches:
  - README.md
  - package-lock.json
  - package.json
  - test/server.mjs
  - test/setup.mjs
  - test/stand/index.html
  - test/stand/jotform.js
  - test/widget.test.js
  - vitest.config.mjs
  - widget-v2/index.html
---

## Decided
The Regular and Minimal layouts open their dialog as a panel under the button through the uploader's built-in inline modal presentation. It opens the dialog in the page flow with no backdrop and no scroll lock, and an outside click or Escape closes it. Check the uploader's config for an option before overriding its CSS.

## Tried and ruled out
Forcing the same look with CSS on the top-layer dialog: a margin-top driven by a custom property recomputed on every resize, plus a transparent backdrop. It worked but needed JS to keep the offset in sync and broke easily (the frame was once too short because the offset was set after measuring).

## Watch out
The inline dialog is still absolutely positioned: it hangs below the content and does not add to the body height. The frame sizing must keep measuring the open dialog's bottom edge, and the dialog must still be observed for size changes. The panel sits flush under the button (gap 0), not 8px below.

In the code:
- widget-v2/index.js: `modalPresentation: 'inline'` on uc-config (available in @uploadcare/file-uploader 1.37.0); `resize()` still reads `dialog[open]` bottoms; `watch(20)` still observes the dialog.
- widget-v2/index.html: only `uc-modal > dialog[open] { max-height: 560px }` and the closed-dialog `display: none` remain.
- test/widget.test.js: "sizes the frame to the modal panel" expects `{gap: 0, modal: false}`.
