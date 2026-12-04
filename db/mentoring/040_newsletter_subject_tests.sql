-- Assignment is fixed at approval, including during retries and after opt-outs.
ALTER TABLE newsletter.recipients ADD COLUMN subject_variant text
  CHECK (subject_variant IN ('A','B'));
