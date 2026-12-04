-- Private review links never authorize sends or hold delivery credentials.
CREATE TABLE newsletter.campaign_proposals (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  author_user_id text NOT NULL CHECK (length(btrim(author_user_id)) BETWEEN 1 AND 200),
  idempotency_key uuid NOT NULL,
  project jsonb NOT NULL CHECK (jsonb_typeof(project) = 'object'),
  estimate jsonb NOT NULL CHECK (jsonb_typeof(estimate) = 'object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id, id),
  UNIQUE (organization_id, author_user_id, idempotency_key)
);
