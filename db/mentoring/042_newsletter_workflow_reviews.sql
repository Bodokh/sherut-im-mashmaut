-- Workflow definitions stay immutable. Runs own the outcome of each enrollment.
ALTER TABLE newsletter.flow_runs
  ADD COLUMN membership_ended boolean NOT NULL DEFAULT false,
  ADD COLUMN reason text
  CHECK (reason IN ('archived','leftList','exit','paused','dismissed','approved','completed'));

CREATE INDEX flow_history ON newsletter.flow_runs (organization_id,due_at DESC,id DESC);
CREATE INDEX flow_member_exit ON newsletter.flow_runs (organization_id,list_id,contact_id)
  WHERE list_id IS NOT NULL AND NOT membership_ended;

-- Approval, not a subsequent provider callback, completes the staff review.
-- Both changes roll back together if the recipient snapshot fails.
CREATE FUNCTION newsletter.complete_email_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE newsletter.flow_runs SET status='done',done_by=NEW.approved_by,done_at=NEW.created_at,reason='approved'
    WHERE organization_id=NEW.organization_id AND draft_id=NEW.draft_id AND status='open';
  RETURN NEW;
END;
$$;
CREATE TRIGGER flow_email_approved AFTER INSERT ON newsletter.campaigns
  FOR EACH ROW EXECUTE FUNCTION newsletter.complete_email_review();

UPDATE newsletter.flow_runs r SET status='done',done_by=c.approved_by,done_at=c.created_at,reason='approved'
  FROM newsletter.campaigns c
  WHERE (r.organization_id,r.draft_id)=(c.organization_id,c.draft_id) AND r.status='open';

-- Rejoining a list cannot reactivate a pending send. Keep approved outcomes
-- intact for reporting, even if the member leaves after delivery.
UPDATE newsletter.flow_runs r SET membership_ended=true,
  status=CASE WHEN status='done' THEN status ELSE 'cancelled' END,
  reason=CASE WHEN status='done' THEN reason ELSE 'leftList' END,
  done_at=CASE WHEN status='done' THEN done_at ELSE clock_timestamp() END
  WHERE list_id IS NOT NULL AND status<>'cancelled' AND NOT EXISTS (
    SELECT FROM newsletter.contact_members m
    WHERE (m.organization_id,m.list_id,m.contact_id)=(r.organization_id,r.list_id,r.contact_id)
  );

CREATE FUNCTION newsletter.exit_removed_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE newsletter.flow_runs SET membership_ended=true,
    status=CASE WHEN status='done' THEN status ELSE 'cancelled' END,
    reason=CASE WHEN status='done' THEN reason ELSE 'leftList' END,
    done_at=CASE WHEN status='done' THEN done_at ELSE clock_timestamp() END
    WHERE organization_id=OLD.organization_id AND list_id=OLD.list_id AND contact_id=OLD.contact_id
      AND NOT membership_ended AND status<>'cancelled';
  RETURN OLD;
END;
$$;
CREATE TRIGGER flow_member_removed AFTER DELETE ON newsletter.contact_members
  FOR EACH ROW EXECUTE FUNCTION newsletter.exit_removed_member();
