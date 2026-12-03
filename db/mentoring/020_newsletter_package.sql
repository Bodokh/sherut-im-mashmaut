-- Copied from @local/newsletter-studio/migrations/001_drafts.sql.
CREATE SCHEMA IF NOT EXISTS newsletter;

-- A revision is both the immutable preview and the receipt for the save.
-- Keep attribution even after the author's grant has been revoked.
CREATE TABLE newsletter.revisions (
  organization_id uuid NOT NULL,
  draft_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  author_user_id text NOT NULL CHECK (length(btrim(author_user_id)) BETWEEN 1 AND 200),
  idempotency_key text NOT NULL CHECK (length(btrim(idempotency_key)) BETWEEN 1 AND 200),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id, draft_id, revision),
  UNIQUE (organization_id, author_user_id, idempotency_key)
);

CREATE FUNCTION newsletter.reject_revision_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Newsletter revisions are append-only' USING ERRCODE = '55000';
END
$$;

CREATE TRIGGER newsletter_revisions_immutable
  BEFORE UPDATE OR DELETE ON newsletter.revisions
  FOR EACH ROW EXECUTE FUNCTION newsletter.reject_revision_change();

-- Sherut-specific constraints and migration of revisions created under 019.
-- This runs inside the host migration transaction. The lock prevents old
-- workers from saving revisions between the copy and the cutover.
SET LOCAL lock_timeout = '5s';
LOCK TABLE mentoring.newsletter_revisions IN ACCESS EXCLUSIVE MODE;
ALTER TABLE newsletter.revisions ADD CONSTRAINT newsletter_revisions_organization_fk
  FOREIGN KEY (organization_id) REFERENCES mentoring.organizations (id);

INSERT INTO newsletter.revisions
  (organization_id, draft_id, revision, author_user_id, idempotency_key, content, created_at)
SELECT organization_id, draft_id, revision, author_user_id, idempotency_key, content, created_at
FROM mentoring.newsletter_revisions;

-- Keep the old name usable by workers deployed before the package extraction.
DROP TABLE mentoring.newsletter_revisions;
DROP FUNCTION mentoring.reject_newsletter_revision_change();
CREATE VIEW mentoring.newsletter_revisions AS
  SELECT organization_id, draft_id, revision, author_user_id, idempotency_key, content, created_at
  FROM newsletter.revisions;
