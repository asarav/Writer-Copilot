# Global Record Search and Learning

`search_records` is a read-only command over active structured records: entities, world
profiles, scenes, events, frames, timelines, character knowledge and reveals, world rules and
transitions, meaning records, visual assets, boards, and location map regions. It matches titles
and summary fields only, never manuscript bodies. Results are capped and sorted by exact, prefix,
substring, field, and kind order.

The **Go to** palette (`Ctrl/Cmd+K`) shows matching records with a debounce and loading/error/
no-match states. Choosing a result opens the owning project surface. Manuscript search stays
separate. No schema or index change is required.

Project desk Overview has a dismissible **Start here** card with state-aware steps and a
**Terms** dialog that defines canon, rights, frame, evidence, review, and signal.
