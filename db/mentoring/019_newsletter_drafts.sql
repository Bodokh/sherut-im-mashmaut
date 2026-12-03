-- A newsletter-only grant must never create a mentoring identity.
CREATE TABLE mentoring.newsletter_managers (
  organization_id uuid NOT NULL REFERENCES mentoring.organizations (id),
  auth_user_id text NOT NULL CHECK (length(btrim(auth_user_id)) BETWEEN 1 AND 200),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, auth_user_id)
);

-- A revision is both the immutable preview and the receipt for the save.
-- Keep attribution even after the author's grant has been revoked.
CREATE TABLE mentoring.newsletter_revisions (
  organization_id uuid NOT NULL REFERENCES mentoring.organizations (id),
  draft_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  author_user_id text NOT NULL CHECK (length(btrim(author_user_id)) BETWEEN 1 AND 200),
  idempotency_key text NOT NULL CHECK (length(btrim(idempotency_key)) BETWEEN 1 AND 200),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id, draft_id, revision),
  UNIQUE (organization_id, author_user_id, idempotency_key)
);

CREATE FUNCTION mentoring.reject_newsletter_revision_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Newsletter revisions are append-only' USING ERRCODE = '55000';
END
$$;

CREATE TRIGGER newsletter_revisions_immutable
  BEFORE UPDATE OR DELETE ON mentoring.newsletter_revisions
  FOR EACH ROW EXECUTE FUNCTION mentoring.reject_newsletter_revision_change();
