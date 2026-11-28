-- Additive only: historical recorded estimates remain intact and are repriced on reads.
ALTER TABLE openai_usage_events ADD COLUMN cached_prompt_tokens INTEGER;
ALTER TABLE openai_usage_events ADD COLUMN cache_write_prompt_tokens INTEGER;
ALTER TABLE openai_usage_events ADD COLUMN pricing_version TEXT;
INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('146_openai_usage_pricing.sql','codex_local_release','Cached input usage and pricing provenance; no historical usage rewrite.');
