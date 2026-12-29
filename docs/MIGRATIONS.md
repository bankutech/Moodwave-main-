# Database Migration Lineage

This document records the authoritative schema setup order for **disposable/fresh** MySQL databases. Do not run destructive migrations against an existing user database without explicit backup and approval.

## Authoritative Order (Fresh Disposable DB)

1. `database.sql` — Base schema (`users`, `songs`, `live_streams`, `play_history`, `favorites`, `ratings`, views, procedures, triggers).
2. `upgrade.sql` — Incremental schema upgrades (sessions, `user_library`, indexes).
3. `migrate_database.sql` — Additional migration helpers for legacy columns.

## Non-Authoritative Reference Files

- `er_model_schema.sql` — Conceptual ER diagram schema only; do **not** run alongside `database.sql`.
- `MySQL.session.sql` — Tracked empty local query scratch file; do not commit credentials or personal queries here.

## Verification Status

- Live MySQL migrations were **not** executed against the user's configured database.
- API readiness returns `503` on `/healthz` when MySQL is unavailable, while `/livez` returns `200`.
- `GET /songs` returns header `X-MoodWave-Catalog: degraded-static` when serving the static catalog fallback, and `X-MoodWave-Catalog: database` when backed by MySQL.
- `GET /api/live-streams` returns `503` instead of a misleading empty array when MySQL is unreachable.
