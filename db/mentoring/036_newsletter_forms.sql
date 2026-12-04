CREATE TABLE newsletter.forms (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('signup','event','donation')),
  language text NOT NULL CHECK (language IN ('he','en')),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 100),
  description text NOT NULL CHECK (length(description) <= 2000),
  published boolean NOT NULL DEFAULT false,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,id,kind)
);
CREATE INDEX forms_recent ON newsletter.forms (organization_id,created_at DESC,id);

-- An RSVP is not consent to marketing. Neither form changes channel preferences.
CREATE TABLE newsletter.form_entries (
  organization_id uuid NOT NULL,
  form_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('event','donation')),
  email text NOT NULL CHECK (email=lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  name text NOT NULL DEFAULT '',
  personalization boolean NOT NULL DEFAULT false,
  receipt text,
  amount_agorot bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  verified_by text,
  PRIMARY KEY (organization_id,id),
  FOREIGN KEY (organization_id,form_id,kind) REFERENCES newsletter.forms(organization_id,id,kind),
  CHECK ((verified_at IS NULL) = (verified_by IS NULL)),
  CHECK ((kind='event' AND name<>'' AND receipt IS NULL AND amount_agorot IS NULL) OR
    (kind='donation' AND verified_at IS NOT NULL AND receipt IS NOT NULL AND
      length(receipt) BETWEEN 1 AND 80 AND amount_agorot IS NOT NULL AND amount_agorot>0))
);
CREATE UNIQUE INDEX one_registration ON newsletter.form_entries(organization_id,form_id,email) WHERE kind='event';
CREATE UNIQUE INDEX one_donation ON newsletter.form_entries(organization_id,lower(receipt)) WHERE kind='donation';
CREATE INDEX entries_personalized ON newsletter.form_entries(organization_id,email,kind,verified_at DESC)
  WHERE verified_at IS NOT NULL AND personalization;
CREATE INDEX entries_recent ON newsletter.form_entries(organization_id,form_id,created_at DESC,id);
CREATE INDEX confirmed_signup_source ON newsletter.consent_events(organization_id,source,occurred_at DESC) WHERE action='confirmed';

-- Count an opt-in on confirmation, even if the subscriber later changes preferences.
CREATE VIEW newsletter.form_conversions AS
  SELECT e.organization_id,e.form_id,e.kind,e.email,e.verified_at AS occurred_at,e.amount_agorot,e.personalization
  FROM newsletter.form_entries e WHERE e.verified_at IS NOT NULL
  UNION ALL
  SELECT f.organization_id,f.id,f.kind,s.email,c.occurred_at,NULL::bigint,false
  FROM newsletter.forms f
  JOIN newsletter.consent_events c ON c.organization_id=f.organization_id AND c.source='form:' || f.id::text
    AND c.action='confirmed'
  JOIN newsletter.subscribers s ON s.organization_id=c.organization_id AND s.id=c.subscriber_id
  WHERE f.kind='signup';
