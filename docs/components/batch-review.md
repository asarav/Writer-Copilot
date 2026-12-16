# Batch Review

The shared Review queue and Continuity surfaces support selection and batch actions. Every item
runs through its existing single-record rule in its own transaction. The response lists each
item's outcome (`updated`, `skipped`, or `failed`) with a reason and returns summary counts.

- Reject/Dismiss works for pending, ambiguous, and open items.
- Confirm works only where the single-record rule needs no new author input. Ambiguous or
  incomplete items are skipped with a reason.
- Each changed record keeps its normal audit event; one `review.batch_resolved` audit event
  records the action, item outcomes, and optional note.
- UI offers checkboxes, select-all-eligible, a confirmation dialog, an optional note, and a
  results dialog. Selection clears when filters change. No schema change.
