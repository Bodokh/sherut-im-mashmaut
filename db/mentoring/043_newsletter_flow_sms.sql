-- A reviewed workflow message is pinned to a single enrollment. It cannot
-- fall back to a segment or list, even if the workflow is edited later.
ALTER TABLE newsletter.sms_campaigns
  ADD COLUMN flow_run_id uuid,
  ADD FOREIGN KEY (organization_id, flow_run_id) REFERENCES newsletter.flow_runs (organization_id, id),
  DROP CONSTRAINT sms_campaigns_check,
  ADD CONSTRAINT sms_campaigns_audience CHECK (
    (flow_run_id IS NULL AND cardinality(list_ids) + cardinality(segment_ids) > 0)
    OR (flow_run_id IS NOT NULL AND cardinality(list_ids) + cardinality(segment_ids) = 0)
  );
CREATE UNIQUE INDEX sms_flow_run ON newsletter.sms_campaigns (organization_id, flow_run_id)
  WHERE flow_run_id IS NOT NULL;
