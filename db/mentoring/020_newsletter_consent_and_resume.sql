ALTER TABLE newsletter.preference_tokens
  DROP CONSTRAINT preference_tokens_kind_check,
  ADD CONSTRAINT preference_tokens_kind_check CHECK (kind IN ('confirm', 'manage', 'unsubscribe')),
  ADD COLUMN source text NOT NULL DEFAULT 'website-footer';
ALTER TABLE newsletter.preference_tokens ALTER COLUMN source DROP DEFAULT;
ALTER TABLE newsletter.campaigns ADD COLUMN resumed_by text;
