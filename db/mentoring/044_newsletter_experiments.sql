-- An experiment's audience is frozen at approval. Held rows remain queued but
-- have an infinite next_attempt_at until the worker freezes one winning arm.
ALTER TABLE newsletter.recipients
  ADD COLUMN experiment_remainder boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT experiment_held CHECK (
    NOT experiment_remainder OR subject_variant IS NOT NULL OR
    (status IN ('queued','skipped') AND attempts=0 AND next_attempt_at='infinity'::timestamptz)
  );

ALTER TABLE newsletter.campaigns
  ADD COLUMN experiment_due_at timestamptz,
  ADD COLUMN experiment_winner text CHECK (experiment_winner IN ('A','B')),
  ADD COLUMN experiment_fallback boolean,
  ADD COLUMN experiment_comparison jsonb,
  ADD CONSTRAINT experiment_decision CHECK (
    (experiment_winner IS NULL AND experiment_fallback IS NULL AND experiment_comparison IS NULL)
    OR (experiment_winner IS NOT NULL AND experiment_fallback IS NOT NULL
      AND experiment_comparison IS NOT NULL AND experiment_due_at IS NOT NULL AND template ? 'experiment')
  );

CREATE INDEX experiments_waiting ON newsletter.campaigns (organization_id,mode,experiment_due_at)
  WHERE experiment_due_at IS NOT NULL AND experiment_winner IS NULL AND status IN ('scheduled','sending');
