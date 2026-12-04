-- Limits are opt-in. Existing approvals and provider receipts remain untouched.
CREATE TABLE newsletter.send_limits (
  organization_id uuid PRIMARY KEY,
  revision integer NOT NULL CHECK (revision > 0),
  monthly_budget numeric(12,2) CHECK (monthly_budget >= 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  daily_messages integer CHECK (daily_messages BETWEEN 1 AND 10000),
  duplicate_hours integer CHECK (duplicate_hours BETWEEN 1 AND 720),
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE newsletter.campaigns ADD COLUMN content_hash text;
ALTER TABLE newsletter.sms_recipients ADD COLUMN claimed_at timestamptz,
  ADD COLUMN limit_reason text CHECK (limit_reason IN ('frequency','duplicate','budget'));
-- Legacy SMS records only have the latest status timestamp. Using this later
-- timestamp conservatively includes recently reconciled receipts.
UPDATE newsletter.sms_recipients SET claimed_at=updated_at WHERE status NOT IN ('queued','skipped');

-- Reserve spend at the exact point the worker commits to contacting a provider.
-- Never refund uncertain claims, including provider timeouts.
CREATE TABLE newsletter.sms_spend (
  organization_id uuid NOT NULL,
  month date NOT NULL,
  currency text NOT NULL,
  amount numeric NOT NULL CHECK (amount >= 0),
  PRIMARY KEY (organization_id,month,currency)
);
INSERT INTO newsletter.sms_spend (organization_id,month,currency,amount)
 SELECT r.organization_id,date_trunc('month',r.claimed_at AT TIME ZONE 'Asia/Jerusalem')::date,
   c.currency,sum(c.cost * r.segments / c.segments)
 FROM newsletter.sms_recipients r JOIN newsletter.sms_campaigns c
   ON c.organization_id=r.organization_id AND c.id=r.campaign_id
 WHERE r.claimed_at IS NOT NULL AND c.cost IS NOT NULL
 GROUP BY 1,2,3;
