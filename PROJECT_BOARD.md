# Project Board

This is a living working-memory document for this repository.
It is intentionally lightweight. Humans and coding agents should update it when useful discoveries, ideas, plans, optimizations, problems, or follow-up work arise during normal development.
Do not turn this into a duplicate issue tracker or a dump of temporary thoughts.

## Inbox

Quick captures that still need classification.

## Ideas & Opportunities

Potential improvements, features, optimizations, or architectural ideas.

## Discoveries & Tips

Useful technical discoveries, undocumented behavior, shortcuts, implementation tricks, platform behavior, or reusable knowledge discovered while working.

## Experiments / Investigations

Things worth testing or researching before deciding whether to implement them.

## Open Questions

Important unresolved questions or uncertainties.

## Planned / Todo

Concrete work that is worth doing but is not part of the current task.

Use Markdown checkboxes where useful:

- [ ] Example item

## Done

Completed items that are still useful to retain because they document an important decision, discovery, or implementation.

- [x] 2026-12-02 — SOURCE-04 prepared a scoped source-integrity correction from
  main `04420b7d9e999b54528359843d1a88652adcbc93` on the isolated
  `source-integrity/web-push-f798ad97` branch. The worker already encodes its
  notification query; removing a second decode prevents valid percent text from
  aborting page startup and preserves encoded shortcut parameters
  (ARCH-WEBPUSH-001). Setup now requires a successful subscription HTTP
  acknowledgement (ARCH-WEBPUSH-002). Body parsing preserves the value after
  the first equals sign (ARCH-WEBPUSH-003).
  - Full tracked baseline bytes/modes were independently restored first.
  - Actual-source offline fixtures: baseline 5 PASS / 6 expected FAIL; repair
    11 PASS, 0 FAIL, 0 skip. See `README.md` and `tests/web-push.test.cjs`.
  - Endpoint, VAPID configuration, permission flow and successful setup behavior
    are preserved. Provider/storage rules, deployment and physical-device
    acceptance remain with their existing owners; no live notification ran.

Example:

- [x] Example improvement
  - Implemented: YYYY-MM-DD
  - Commit/PR: ...
  - Notes: ...

## Archive

Older completed/superseded items that still have historical value.
