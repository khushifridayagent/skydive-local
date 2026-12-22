# Skydive Local crest acceptance

- Asset: `assets/skydive-local-crest.svg` (original vector artwork; no Marvel or third-party character mark).
- Masthead and favicon reference the local asset only.
- The SVG contains no script, foreign object, or external resource reference.
- `tests/brand-smoke.ps1` checks the local asset path, both UI references, and fixed masthead dimensions.
- Native Windows and cross-process UIA fixture workflows remain separate gates; a hosted pass is not physical-laptop acceptance.
- Physical Windows visual inspection at the owner's display scale remains pending.

- Validation alias branch: `lab/skydive-priority-final-20261222` runs both native Windows and cross-process UIA acceptance workflows against this exact source tree.
