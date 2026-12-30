# Skydive Local — Windows acceptance evidence update
Date: 2026-12-25

## Exact hosted Windows run

- Branch under review: `lab/windows-native-acceptance`
- Candidate commit: `f9e17c2c288d49127e284f451211e8b37d024bf6`
- Exact push workflow: [run 49792612989](https://github.com/khushifridayagent/skydive-local/actions/runs/49792612989)
- Job: [native / job 153403784778](https://github.com/khushifridayagent/skydive-local/actions/runs/49792612989)
- Result: completed successfully on a hosted Windows runner.

## Actual job evidence

- Windows PowerShell core guard suite: **57 checks passed**.
- Native smoke suite: **21 checks passed**.
- Runner created two native Windows fixture windows and observed real HWNDs.
- Preview performed no write.
- One-use approval, cancellation and fresh approval gates behaved as expected.
- Native write was followed by exact readback.
- Replay was refused.
- Undo required separate approval and restored the original fixture text.
- Changed binding was refused without writing.
- Closed fixture became inaccessible.

This is stronger than a mocked unit test: the job executed native Windows/STA fixture operations on GitHub's hosted Windows runner.

## Scope limitation

This does **not** prove operation on the user's physical Windows laptop, nor does it authorize control of arbitrary desktop applications. The verified fixture remains a controlled test window. Physical-device validation and a separately authorized desktop capability review remain open.

## Acceptance checklist

- [x] Exact candidate commit identified.
- [x] Hosted Windows workflow completed successfully.
- [x] 57 core guard checks passed.
- [x] 21 native Windows smoke checks passed.
- [x] Native write/readback and separately approved undo verified.
- [ ] Physical Windows laptop acceptance.
- [ ] Threat-model and permission review for any expanded desktop functionality.
- [ ] Explicitly authorized, bounded desktop pilot with stop/interruption and exact readback.
- [ ] No unattended arbitrary desktop control until all above gates pass.

No production deployment, arbitrary desktop permission, external action or publishing was performed.
