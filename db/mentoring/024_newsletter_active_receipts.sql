-- Shared provider events can arrive before a worker commits its message ID.
CREATE INDEX newsletter_recipients_active_receipts ON newsletter.recipients (organization_id, email)
  WHERE status IN ('sending','queued') AND (status='sending' OR uncertain);
