# Contributing

Thanks for considering a contribution to Skydive Local.

## Before opening an issue

- Use synthetic examples only. Do not attach private documents, credentials, account identifiers, or real support records.
- Include the browser/operating-system or Node.js version, exact steps, expected result, observed result, and a minimal reproducible example.
- State whether the issue reproduces with the repository's included samples.

## Development and tests

The document interpreter and CLI have no third-party runtime dependencies. Use Node.js 24 or later.

Run the deterministic test suites:

```sh
node --test tests/core.test.js tests/cli.test.js
```

Run the synthetic performance probe:

```sh
node tests/bench.js
```

The browser acceptance harness is optional for application users. It requires Python 3.12 or later, Playwright 1.62.0, and its Chromium browser:

```sh
python -m pip install playwright==1.62.0
python -m playwright install chromium
python tests/browser.py
```

The browser test opens the local `file://` entry and uses synthetic fixtures. It does not test physical microphones, other desktop applications, or general computer-use accuracy.

## Pull requests

- Keep changes small and explain the user-visible behavior or risk being addressed.
- Add or update regression tests for behavior changes.
- Run the relevant test commands above and include the exact results in the PR.
- Preserve the review-before-apply model, local-only data handling, explicit user approval, and cancellation behavior.
- Do not add telemetry, remote scripts, background uploads, model credentials, OS input hooks, or automatic external actions without a separately reviewed design.
- Do not add dependencies without explaining why they are needed and how they affect offline use.
- Update the documentation when a limitation or security boundary changes.

## License status

There is currently no explicit project license in this repository. Do not assume that the code may be reused, modified, or redistributed outside the permissions GitHub grants for viewing and forking public repositories. The owner must select and add a project license before the repository can be presented as clearly licensed open-source software.
