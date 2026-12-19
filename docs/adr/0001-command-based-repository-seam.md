# Command-based Repository seam

The persistence seam (`Repository`) previously exposed `atomicTransform`, which forced every adapter to load all five collections into memory and run a synchronous JavaScript callback inside a live database transaction. To make the storage engine genuinely swappable—especially for Tauri 2 native SQLite over async IPC—we replaced the callback seam with a single, exhaustive, discriminated-union write command interface returning serializable reminder effect data, alongside dedicated bulk backup operations for `Backup payload` export and import.

## Considered Options

- **Keep `atomicTransform` (full-snapshot callback):** Rejected because synchronous callbacks over all tables cannot cross an async IPC bridge and force full-database reads even for single-field updates like Settings.
- **Interactive async transaction callback (`withTransaction(tx => ...)`):** Rejected because multi-roundtrip async callbacks inside an open SQL transaction break down over Tauri IPC and risk holding write locks across bridge latency.
- **Many individual typed write methods (~27 methods on `Repository`):** Rejected in favor of one exhaustive discriminated-union command method so the write surface stays minimal, TypeScript enforces exhaustiveness across every adapter at compile time, and the whole write seam maps 1:1 to a single Tauri `invoke` call.

## Consequences

- JavaScript-hosted adapters (`DexieRepository`, `InMemoryRepository`, and any future SQLite WASM adapter) reuse the existing pure `src/domain/` rules inside a single adapter-owned transaction against fresh stored state, keeping business rules in one place.
- Callers supply pre-generated IDs, batch IDs, `nowIso`, and `todayDate` in each command, keeping storage adapters deterministic and free of `Clock` or `IdGenerator` dependencies.
- Stateless input checks run in `application` before crossing the seam; stateful checks (existence, soft-deleted parent, past reminder, merged backup integrity) run atomically inside the adapter transaction.
- Post-commit `NotificationScheduler` work consumes plain serializable effect payloads instead of `postCommit` closures.
- Bulk `Backup payload` export/import stays explicitly separated from everyday write commands.
- Existing `Repository` read methods remain unchanged in this phase; read-side deepening is handled separately.
