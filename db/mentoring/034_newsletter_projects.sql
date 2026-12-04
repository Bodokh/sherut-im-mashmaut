-- A project has exactly two approved channel snapshots in the same organization.
ALTER TABLE newsletter.sms_campaigns ADD COLUMN without_email boolean NOT NULL DEFAULT false;
CREATE TABLE newsletter.projects (
  organization_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  email_id uuid NOT NULL,
  sms_id uuid NOT NULL,
  approved_by text NOT NULL,
  approval_key uuid NOT NULL,
  request_digest text NOT NULL,
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,approved_by,approval_key),
  UNIQUE (organization_id,email_id),
  UNIQUE (organization_id,sms_id),
  FOREIGN KEY (organization_id,email_id) REFERENCES newsletter.campaigns,
  FOREIGN KEY (organization_id,sms_id) REFERENCES newsletter.sms_campaigns
);
CREATE INDEX newsletter_email_calendar ON newsletter.campaigns(organization_id,scheduled_at);
CREATE INDEX newsletter_sms_calendar ON newsletter.sms_campaigns(organization_id,scheduled_at);
