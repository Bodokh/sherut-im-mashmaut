-- A rule may change while a contact is waiting. Freeze the definition once
-- per edit, without copying its text into every enrolled contact's queue row.
CREATE TABLE newsletter.flows (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  list_id uuid,
  source_flow_id uuid,
  CHECK (source_flow_id IS NULL OR (list_id IS NULL AND source_flow_id<>id)),
  FOREIGN KEY (organization_id,source_flow_id) REFERENCES newsletter.flows(organization_id,id),
  revision integer NOT NULL DEFAULT 1,
  version integer NOT NULL DEFAULT 1,
  enabled boolean NOT NULL DEFAULT true,
  archived boolean NOT NULL DEFAULT false,
  changed_by text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id,id),
  CHECK (NOT archived OR NOT enabled)
);
CREATE INDEX flows_trigger ON newsletter.flows(organization_id,list_id,source_flow_id) WHERE enabled;
CREATE TABLE newsletter.flow_versions (
  organization_id uuid NOT NULL,
  flow_id uuid NOT NULL,
  version integer NOT NULL,
  spec jsonb NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id,flow_id,version),
  FOREIGN KEY (organization_id,flow_id) REFERENCES newsletter.flows
);
CREATE TABLE newsletter.flow_runs (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL,
  flow_id uuid NOT NULL,
  version integer NOT NULL,
  list_id uuid,
  source_campaign_id uuid,
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','open','cancelled','done')),
  matched boolean,
  draft_id uuid,
  done_by text,
  done_at timestamptz,
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,flow_id,contact_id),
  FOREIGN KEY (organization_id,flow_id,version) REFERENCES newsletter.flow_versions,
  FOREIGN KEY (organization_id,contact_id) REFERENCES newsletter.contacts
);
CREATE UNIQUE INDEX flow_draft_target ON newsletter.flow_runs(organization_id,draft_id) WHERE draft_id IS NOT NULL;
CREATE INDEX flow_inbox ON newsletter.flow_runs(organization_id,status,due_at,id) WHERE status IN ('waiting','open');

-- Capture committed inserts only. Initial installation never backfills old
-- contacts. The shared row lock serializes enrollment with pause and edit.
CREATE FUNCTION newsletter.enroll_flow() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target uuid;
  membership uuid;
  originating_list uuid;
  source_flow uuid;
  source_campaign uuid;
  enrolled_at timestamptz := statement_timestamp();
  rule record;
BEGIN
  IF TG_TABLE_NAME = 'contacts' THEN
    target := NEW.id;
  ELSIF TG_TABLE_NAME = 'contact_members' THEN
    target := NEW.contact_id;
    membership := NEW.list_id;
    originating_list := membership;
  ELSE
    SELECT r.flow_id,r.list_id INTO source_flow,originating_list
    FROM newsletter.campaigns c JOIN newsletter.flow_runs r
      ON (r.organization_id,r.draft_id)=(c.organization_id,c.draft_id)
    WHERE c.organization_id=NEW.organization_id AND c.id=NEW.campaign_id AND r.contact_id=NEW.subscriber_id;
    IF NOT FOUND THEN RETURN NEW; END IF;
    target := NEW.subscriber_id;
    source_campaign := NEW.campaign_id;
    enrolled_at := coalesce(NEW.accepted_at,enrolled_at);
  END IF;
  -- Read the immutable version in a fresh statement after the lock. An edit
  -- may have committed a newer version while this transaction was waiting.
  FOR rule IN SELECT id,version FROM newsletter.flows
    WHERE organization_id=NEW.organization_id AND enabled
      AND list_id IS NOT DISTINCT FROM membership AND source_flow_id IS NOT DISTINCT FROM source_flow
    ORDER BY id FOR SHARE
  LOOP
    INSERT INTO newsletter.flow_runs(organization_id,flow_id,version,contact_id,list_id,source_campaign_id,due_at)
    SELECT NEW.organization_id,rule.id,rule.version,target,originating_list,source_campaign,
      enrolled_at + make_interval(hours => (v.spec->>'delayHours')::int)
    FROM newsletter.flow_versions v
    WHERE v.organization_id=NEW.organization_id AND v.flow_id=rule.id AND v.version=rule.version
    ON CONFLICT (organization_id,flow_id,contact_id) DO NOTHING;
  END LOOP;
  RETURN NEW;
END;
$$;
CREATE TRIGGER flow_contact_added AFTER INSERT ON newsletter.contacts
  FOR EACH ROW EXECUTE FUNCTION newsletter.enroll_flow();
CREATE TRIGGER flow_member_added AFTER INSERT ON newsletter.contact_members
  FOR EACH ROW EXECUTE FUNCTION newsletter.enroll_flow();

CREATE TRIGGER flow_email_accepted AFTER UPDATE OF status ON newsletter.recipients
  FOR EACH ROW WHEN (OLD.status <> 'accepted' AND NEW.status = 'accepted')
  EXECUTE FUNCTION newsletter.enroll_flow();

-- Keep the old ID so deletion can never turn a list trigger into an all-contacts trigger.
CREATE FUNCTION newsletter.pause_deleted_list_flows() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE newsletter.flows SET enabled=false,revision=revision+1,changed_at=clock_timestamp()
    WHERE organization_id=OLD.organization_id AND list_id=OLD.id AND enabled;
  UPDATE newsletter.flow_runs r SET status='cancelled'
    WHERE r.organization_id=OLD.organization_id AND r.status='waiting' AND r.list_id=OLD.id;
  RETURN OLD;
END;
$$;
CREATE TRIGGER flow_list_deleted AFTER DELETE ON newsletter.contact_lists
  FOR EACH ROW EXECUTE FUNCTION newsletter.pause_deleted_list_flows();
