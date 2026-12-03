-- Older tagged webhooks could be recorded before a worker lost its API receipt.
-- Never re-send such a message. Only bind a provider ID when both directions agree.
WITH receipts AS (
  SELECT e.organization_id, e.recipient_id, min(e.provider_id) AS provider_id,
    min(e.received_at) AS received_at, count(DISTINCT e.provider_id) AS messages
  FROM newsletter.delivery_events e
  JOIN newsletter.recipients r ON r.organization_id = e.organization_id AND r.id = e.recipient_id
  WHERE r.provider_id IS NULL
  GROUP BY e.organization_id, e.recipient_id
), resolved AS (
  SELECT f.*,
    f.messages = 1
    AND NOT EXISTS (
      SELECT 1 FROM newsletter.delivery_events other
      WHERE other.organization_id = f.organization_id AND other.provider_id = f.provider_id
        AND other.recipient_id <> f.recipient_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM newsletter.recipients other
      WHERE other.organization_id = f.organization_id AND other.provider_id = f.provider_id
    ) AS confirmed
  FROM receipts f
), settled AS (
  UPDATE newsletter.recipients r
  SET status = CASE WHEN f.confirmed THEN 'accepted' ELSE 'unknown' END,
    provider_id = CASE WHEN f.confirmed THEN f.provider_id END,
    accepted_at = CASE WHEN f.confirmed THEN f.received_at END,
    error = CASE WHEN NOT f.confirmed THEN 'reconcile' END,
    uncertain = NOT f.confirmed, lease_id = NULL, leased_until = NULL, preference_token = NULL
  FROM resolved f
  WHERE r.organization_id = f.organization_id AND r.id = f.recipient_id AND r.provider_id IS NULL
  RETURNING r.organization_id, r.campaign_id, r.id
)
UPDATE newsletter.campaigns c SET status = 'completed'
WHERE c.status IN ('scheduled', 'sending', 'paused')
  AND EXISTS (
    SELECT 1 FROM settled s WHERE s.organization_id = c.organization_id AND s.campaign_id = c.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM newsletter.recipients r
    WHERE r.organization_id = c.organization_id AND r.campaign_id = c.id AND r.status IN ('sending','queued')
      AND NOT EXISTS (SELECT 1 FROM settled s WHERE s.organization_id = r.organization_id AND s.id = r.id)
  );
