-- Look up a callback that arrives before the send response has been recorded.
CREATE INDEX sms_waiting_for_task_id ON newsletter.sms_recipients (organization_id,phone)
  WHERE status='sending' AND provider_id IS NULL;
