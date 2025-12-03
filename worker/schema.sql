-- Sessions table to track conversation sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  last_activity INTEGER NOT NULL,
  user_agent TEXT,
  ip_hash TEXT
);

-- Messages table to store conversation history
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('user', 'model')),
  content TEXT NOT NULL,
  intent TEXT CHECK(intent IN ('biblical', 'emotional_support', 'unknown')),
  timestamp INTEGER NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

-- Index for faster session-based queries
CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, timestamp);

-- Index for timestamp-based cleanup
CREATE INDEX IF NOT EXISTS idx_sessions_activity ON sessions(last_activity);
