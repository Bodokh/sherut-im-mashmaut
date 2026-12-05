-- Roll the window at query time. Recipient history is indexed by organization
-- and contact in 010, and linked events by organization and recipient in 004.
CREATE FUNCTION newsletter.contact_engagement(org uuid, contact uuid)
RETURNS jsonb LANGUAGE sql STABLE STRICT AS $$
  WITH mail AS (
    SELECT count(DISTINCT r.campaign_id) FILTER (WHERE e.kind='opened') AS opens,
           count(DISTINCT r.campaign_id) FILTER (WHERE e.kind='clicked') AS clicks
    FROM newsletter.recipients r
    JOIN newsletter.campaigns c ON c.organization_id=r.organization_id AND c.id=r.campaign_id
    JOIN newsletter.delivery_events e ON e.organization_id=r.organization_id AND e.recipient_id=r.id
    WHERE r.organization_id=org AND r.subscriber_id=contact AND c.mode<>'local'
      AND e.kind IN ('opened','clicked') AND e.occurred_at BETWEEN now()-interval '2160 hours' AND now()
  ), sms AS (
    SELECT count(DISTINCT r.campaign_id) AS clicks
    FROM newsletter.sms_recipients r
    JOIN newsletter.sms_campaigns c ON c.organization_id=r.organization_id AND c.id=r.campaign_id
    WHERE r.organization_id=org AND r.contact_id=contact AND c.mode<>'local'
      AND r.click_count>0 AND r.last_clicked_at BETWEEN now()-interval '2160 hours' AND now()
  )
  SELECT jsonb_build_object(
    'score',least(100,mail.opens*5+(mail.clicks+sms.clicks)*20),
    'emailOpens',mail.opens,'emailClicks',mail.clicks,'smsClicks',sms.clicks
  ) FROM mail CROSS JOIN sms
$$;
