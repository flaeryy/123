-- Run each statement outside a transaction. No data migration is required.
CREATE INDEX CONCURRENTLY IF NOT EXISTS games_finished_at_idx
  ON games (finished_at) WHERE status = 'finished';

CREATE INDEX CONCURRENTLY IF NOT EXISTS users_leaderboard_idx
  ON users (wins DESC, username, id) WHERE games_played > 0;
