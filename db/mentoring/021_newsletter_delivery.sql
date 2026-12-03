CREATE TABLE newsletter.subscribers (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email=lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  name text NOT NULL DEFAULT '',
  language text NOT NULL CHECK (language IN ('he','en')),
  tags text[] NOT NULL DEFAULT '{}',
  topics text[] NOT NULL DEFAULT '{}' CHECK (topics <@ ARRAY['events','stories','support']),
  source text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','subscribed','unsubscribed')),
  suppression text CHECK (suppression IN ('manual','bounced','complained','suppressed')),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  imported_batch uuid,
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,email)
);
CREATE INDEX newsletter_subscribers_by_batch ON newsletter.subscribers (organization_id,imported_batch)
  WHERE imported_batch IS NOT NULL;

CREATE TABLE newsletter.segments (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  rules jsonb NOT NULL,
  archived boolean NOT NULL DEFAULT false,
  PRIMARY KEY (organization_id,id)
);

CREATE TABLE newsletter.consent_events (
  organization_id uuid NOT NULL,
  id bigint GENERATED ALWAYS AS IDENTITY,
  subscriber_id uuid NOT NULL,
  actor_user_id text,
  campaign_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  action text NOT NULL,
  source text NOT NULL,
  evidence text NOT NULL DEFAULT '',
  PRIMARY KEY (organization_id,id),
  FOREIGN KEY (organization_id,subscriber_id) REFERENCES newsletter.subscribers(organization_id,id)
);
CREATE INDEX newsletter_consent_history ON newsletter.consent_events(organization_id,subscriber_id,id DESC);
CREATE INDEX newsletter_unsubscribe_totals ON newsletter.consent_events(organization_id,campaign_id)
  WHERE action='unsubscribed';

CREATE TABLE newsletter.preference_tokens (
  organization_id uuid NOT NULL,
  digest text NOT NULL,
  subscriber_id uuid NOT NULL,
  campaign_id uuid,
  kind text NOT NULL CHECK (kind IN ('confirm','manage')),
  language text NOT NULL CHECK (language IN ('he','en')),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id,digest),
  FOREIGN KEY (organization_id,subscriber_id) REFERENCES newsletter.subscribers(organization_id,id)
);
CREATE INDEX newsletter_tokens_by_subscriber ON newsletter.preference_tokens(organization_id,subscriber_id);

CREATE TABLE newsletter.signup_limits (
  organization_id uuid NOT NULL,
  digest text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL,
  PRIMARY KEY (organization_id,digest)
);
CREATE INDEX newsletter_signup_expiry ON newsletter.signup_limits (expires_at);

-- One approval per issue. A new issue always gets a fresh draft id.
CREATE TABLE newsletter.campaigns (
  organization_id uuid NOT NULL,
  id uuid NOT NULL,
  draft_id uuid NOT NULL,
  revision integer NOT NULL,
  subject text NOT NULL,
  language text NOT NULL CHECK (language IN ('he', 'en')),
  approved_by text NOT NULL,
  fingerprint text NOT NULL,
  segment_ids uuid[] NOT NULL,
  topic text,
  sender text NOT NULL,
  reply_to text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('local', 'resend')),
  template jsonb NOT NULL,
  token_marker text NOT NULL,
  status text NOT NULL CHECK (status IN ('scheduled','sending','paused','completed','cancelled')),
  scheduled_at timestamptz NOT NULL,
  requested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,draft_id),
  FOREIGN KEY (organization_id,draft_id,revision) REFERENCES newsletter.revisions (organization_id,draft_id,revision)
);
CREATE INDEX newsletter_campaigns_due ON newsletter.campaigns (organization_id,scheduled_at)
  WHERE status IN ('scheduled','sending');

CREATE TABLE newsletter.recipients (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  subscriber_id uuid NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','accepted','failed','unknown','skipped')),
  provider_id text,
  error text,
  attempts integer NOT NULL DEFAULT 0,
  first_attempt_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  leased_until timestamptz,
  lease_id uuid,
  preference_token text,
  accepted_at timestamptz,
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,campaign_id,subscriber_id),
  UNIQUE (organization_id,campaign_id,email),
  CHECK ((status='accepted') = (provider_id IS NOT NULL)),
  CHECK ((status='sending') = (lease_id IS NOT NULL AND leased_until IS NOT NULL)),
  FOREIGN KEY (organization_id,campaign_id) REFERENCES newsletter.campaigns (organization_id,id)
);
CREATE UNIQUE INDEX newsletter_recipients_provider ON newsletter.recipients (organization_id,provider_id)
  WHERE provider_id IS NOT NULL;
CREATE INDEX newsletter_recipients_ready ON newsletter.recipients (organization_id,campaign_id,next_attempt_at,id)
  WHERE status IN ('queued','sending');

-- Retain only the event fields used for campaign reports and suppression.
-- An untagged event may beat the worker committing its provider message ID.
CREATE TABLE newsletter.delivery_events (
  organization_id uuid NOT NULL,
  event_id text NOT NULL,
  provider_id text NOT NULL,
  recipient_id uuid,
  kind text NOT NULL CHECK (kind IN ('sent','delivered','delivery_delayed','failed','bounced','suppressed','complained','opened','clicked')),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  link text,
  reason text,
  suppression text CHECK (suppression IN ('bounced','complained','suppressed')),
  PRIMARY KEY (organization_id,event_id),
  FOREIGN KEY (organization_id,recipient_id) REFERENCES newsletter.recipients(organization_id,id)
);
CREATE INDEX newsletter_events_recipient ON newsletter.delivery_events(organization_id,recipient_id);
CREATE INDEX newsletter_events_pending ON newsletter.delivery_events(organization_id,provider_id)
  WHERE recipient_id IS NULL;
