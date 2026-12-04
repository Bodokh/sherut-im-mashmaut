-- Drafts copy content, so removing a library entry never changes a saved revision.
CREATE TABLE newsletter.email_library (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('template', 'image')),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  author_user_id text NOT NULL CHECK (length(btrim(author_user_id)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id, id)
);
CREATE UNIQUE INDEX email_library_names ON newsletter.email_library (organization_id, kind, lower(name));
CREATE INDEX email_library_latest ON newsletter.email_library (organization_id, kind, created_at DESC, id);
