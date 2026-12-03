-- One identity per organization. Email subscribers keep their existing IDs,
-- preferences and suppression history. Phone-only profiles need no fake email.
CREATE TABLE newsletter.contacts (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  phone text CHECK (phone ~ '^\+[1-9][0-9]{6,14}$'),
  name text NOT NULL DEFAULT '',
  language text NOT NULL DEFAULT 'he' CHECK (language IN ('he','en')),
  tags text[] NOT NULL DEFAULT '{}',
  source text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now(),
  archived boolean NOT NULL DEFAULT false,
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,phone)
);
CREATE INDEX contacts_created ON newsletter.contacts(organization_id,created_at DESC,id);
CREATE FUNCTION newsletter.attach_subscriber_contact() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO newsletter.contacts(organization_id,id,created_at)
    VALUES (NEW.organization_id,NEW.id,NEW.created_at)
    ON CONFLICT (organization_id,id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER attach_subscriber_contact AFTER INSERT ON newsletter.subscribers
  FOR EACH ROW EXECUTE FUNCTION newsletter.attach_subscriber_contact();
INSERT INTO newsletter.contacts(organization_id,id,created_at)
  SELECT organization_id,id,created_at FROM newsletter.subscribers
  ON CONFLICT (organization_id,id) DO NOTHING;

CREATE TABLE newsletter.contact_lists (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id)
);
CREATE UNIQUE INDEX contact_list_names ON newsletter.contact_lists(organization_id,lower(name));
CREATE TABLE newsletter.contact_members (
  organization_id uuid NOT NULL,
  list_id uuid NOT NULL,
  contact_id uuid NOT NULL,
  PRIMARY KEY (organization_id,list_id,contact_id),
  FOREIGN KEY (organization_id,list_id) REFERENCES newsletter.contact_lists ON DELETE CASCADE,
  FOREIGN KEY (organization_id,contact_id) REFERENCES newsletter.contacts
);
CREATE INDEX contact_members_contact ON newsletter.contact_members(organization_id,contact_id,list_id);

-- Keep opt-outs even if the destination is not yet in the contact directory.
CREATE TABLE newsletter.sms_permissions (
  organization_id uuid NOT NULL,
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{6,14}$'),
  status text NOT NULL CHECK (status IN ('subscribed','unsubscribed')),
  PRIMARY KEY (organization_id,phone)
);
CREATE TABLE newsletter.sms_consent_events (
  organization_id uuid NOT NULL,
  id bigint GENERATED ALWAYS AS IDENTITY,
  phone text NOT NULL,
  status text NOT NULL CHECK (status IN ('subscribed','unsubscribed')),
  actor_user_id text,
  evidence text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id,id),
  FOREIGN KEY (organization_id,phone) REFERENCES newsletter.sms_permissions,
  CHECK (status='unsubscribed' OR (actor_user_id IS NOT NULL AND length(btrim(evidence)) >= 3))
);
CREATE INDEX sms_consent_history ON newsletter.sms_consent_events(organization_id,phone,id DESC);

CREATE VIEW newsletter.contact_directory AS
 SELECT c.organization_id,c.id,c.phone,s.email,
   coalesce(s.name,c.name) AS name, coalesce(s.language,c.language) AS language,
   coalesce(s.tags,c.tags) AS tags, coalesce(s.topics,'{}') AS topics,
   coalesce(s.source,c.source) AS source,c.created_at,c.archived,
   coalesce(p.status,'unknown') AS sms_status,
   CASE WHEN s.archived OR s.suppression IS NOT NULL THEN 'suppressed'
        ELSE coalesce(s.status,'none') END AS email_status,
   concat_ws(':',c.xmin::text,s.xmin::text,p.xmin::text) AS revision
 FROM newsletter.contacts c
 LEFT JOIN newsletter.subscribers s USING (organization_id,id)
 LEFT JOIN newsletter.sms_permissions p USING (organization_id,phone);
