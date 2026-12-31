-- Stored scores are history. A correction must be a new revision.
CREATE TRIGGER `daily_scores_immutable` BEFORE UPDATE ON `daily_scores`
BEGIN
  SELECT RAISE(ABORT, 'daily_scores is append-only: insert a new revision');
END;
