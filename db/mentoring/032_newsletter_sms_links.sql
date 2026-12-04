-- One optional, staff-approved CTA per campaign. Link and opt-out secrets
-- are independent. Only counters and timestamps are kept for engagement.
ALTER TABLE newsletter.sms_campaigns ADD COLUMN tracked_url text;
ALTER TABLE newsletter.sms_recipients
  ADD COLUMN click_token_hash text,
  ADD COLUMN click_count integer NOT NULL DEFAULT 0 CHECK (click_count >= 0),
  ADD COLUMN first_clicked_at timestamptz,
  ADD COLUMN last_clicked_at timestamptz;
CREATE UNIQUE INDEX sms_click_token ON newsletter.sms_recipients(click_token_hash)
  WHERE click_token_hash IS NOT NULL;
