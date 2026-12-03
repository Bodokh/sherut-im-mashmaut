-- Keep approval snapshots immutable. Membership and consent are rechecked at claim time.
CREATE TABLE newsletter.sms_templates (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  message text NOT NULL,
  language text NOT NULL CHECK (language IN ('he','en')),
  revision integer NOT NULL CHECK (revision > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id)
);

CREATE TABLE newsletter.sms_template_requests (
  organization_id uuid NOT NULL,
  actor_id text NOT NULL,
  key uuid NOT NULL,
  digest text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,actor_id,key)
);

CREATE TABLE newsletter.sms_campaigns (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  approved_by text NOT NULL,
  approval_key uuid NOT NULL,
  fingerprint text NOT NULL,
  request_digest text NOT NULL,
  name text NOT NULL,
  message text NOT NULL,
  language text NOT NULL CHECK (language IN ('he','en')),
  sender text NOT NULL,
  public_origin text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('local','micropay')),
  list_ids uuid[] NOT NULL,
  segment_ids uuid[] NOT NULL,
  segments integer NOT NULL CHECK (segments > 0),
  cost numeric CHECK (cost >= 0),
  currency text NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','sending','completed','cancelled')),
  scheduled_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,approved_by,approval_key),
  CHECK (cardinality(list_ids)+cardinality(segment_ids)>0)
);
CREATE INDEX sms_due ON newsletter.sms_campaigns (organization_id,mode,scheduled_at,id)
  WHERE status IN ('scheduled','sending','cancelled');
CREATE INDEX sms_history ON newsletter.sms_campaigns (organization_id,created_at,id);

CREATE TABLE newsletter.sms_recipients (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  contact_id uuid NOT NULL,
  content_hash text NOT NULL DEFAULT '',
  name text NOT NULL,
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{6,14}$'),
  segments integer NOT NULL CHECK (segments > 0),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','accepted','delivered','skipped','failed','unknown')),
  token_hash text UNIQUE,
  provider_id text,
  unsubscribed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id),
  FOREIGN KEY (organization_id,campaign_id) REFERENCES newsletter.sms_campaigns (organization_id,id),
  UNIQUE (organization_id,campaign_id,phone)
);
CREATE INDEX sms_pending ON newsletter.sms_recipients (organization_id,campaign_id,status,updated_at,id)
  WHERE status IN ('queued','sending');
CREATE INDEX sms_receipts ON newsletter.sms_recipients (organization_id,provider_id,phone) WHERE provider_id IS NOT NULL;

-- Local simulation retains the exact text that would have been submitted.
-- No body containing a live unsubscribe token is persisted here.
CREATE TABLE newsletter.sms_outbox (
  organization_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,recipient_id),
  FOREIGN KEY (organization_id,recipient_id) REFERENCES newsletter.sms_recipients (organization_id,id)
);
CREATE INDEX sms_contact_history ON newsletter.sms_recipients (organization_id,contact_id);
CREATE INDEX email_contact_history ON newsletter.recipients (organization_id,subscriber_id);
