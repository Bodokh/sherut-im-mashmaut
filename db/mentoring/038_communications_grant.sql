-- Existing email managers keep their current rights until an active CEO opts in.
ALTER TABLE mentoring.newsletter_managers
  ADD COLUMN communications boolean NOT NULL DEFAULT false;
