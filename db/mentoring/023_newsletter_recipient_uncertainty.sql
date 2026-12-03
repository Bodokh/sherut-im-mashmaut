-- Older retries only retained the most recent error. Preserve any possible
-- acceptance until a receipt settles it, even if a later attempt was rejected.
ALTER TABLE newsletter.recipients ADD COLUMN uncertain boolean NOT NULL DEFAULT false;
UPDATE newsletter.recipients SET uncertain=true
WHERE status IN ('sending','unknown') OR (status='queued' AND attempts>0);
