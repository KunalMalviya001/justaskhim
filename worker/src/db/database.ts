import type { Env, Session, Message } from '../types';

/**
 * Database service for managing sessions and messages in D1
 */
export class DatabaseService {
    constructor(private db: D1Database) { }

    /**
     * Create or update a session
     * @param sessionId Session ID
     * @param userAgent User agent string
     * @param ipHash Hashed IP address
     */
    async upsertSession(sessionId: string, userAgent?: string, ipHash?: string): Promise<void> {
        const now = Date.now();

        await this.db
            .prepare(`
        INSERT INTO sessions (id, created_at, last_activity, user_agent, ip_hash)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          last_activity = excluded.last_activity,
          user_agent = excluded.user_agent,
          ip_hash = excluded.ip_hash
      `)
            .bind(sessionId, now, now, userAgent || null, ipHash || null)
            .run();
    }

    /**
     * Get session by ID
     * @param sessionId Session ID
     * @returns Session or null if not found
     */
    async getSession(sessionId: string): Promise<Session | null> {
        const result = await this.db
            .prepare('SELECT * FROM sessions WHERE id = ?')
            .bind(sessionId)
            .first<Session>();

        return result;
    }

    /**
     * Save a message to the database
     * @param message Message to save
     * @param sessionId Session ID for the message
     */
    async saveMessage(message: Message, sessionId: string): Promise<void> {
        await this.db
            .prepare(`
        INSERT INTO messages (id, session_id, role, content, intent, timestamp)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
            .bind(
                message.id,
                sessionId,
                message.role,
                message.content,
                message.intent || null,
                message.timestamp
            )
            .run();
    }

    /**
     * Get conversation history for a session
     * @param sessionId Session ID
     * @param limit Maximum number of messages to retrieve
     * @returns Array of messages
     */
    async getHistory(sessionId: string, limit: number = 10): Promise<Message[]> {
        const results = await this.db
            .prepare(`
        SELECT id, session_id, role, content, intent, timestamp
        FROM messages
        WHERE session_id = ?
        ORDER BY timestamp DESC
        LIMIT ?
      `)
            .bind(sessionId, limit)
            .all<Message>();

        // Reverse to get chronological order
        return results.results?.reverse() || [];
    }

    /**
     * Delete old sessions (cleanup)
     * @param olderThanMs Delete sessions older than this many milliseconds
     * @returns Number of sessions deleted
     */
    async cleanupOldSessions(olderThanMs: number): Promise<number> {
        const cutoffTime = Date.now() - olderThanMs;

        const result = await this.db
            .prepare('DELETE FROM sessions WHERE last_activity < ?')
            .bind(cutoffTime)
            .run();

        return result.meta.changes || 0;
    }

    /**
     * Get total message count for a session
     * @param sessionId Session ID
     * @returns Message count
     */
    async getMessageCount(sessionId: string): Promise<number> {
        const result = await this.db
            .prepare('SELECT COUNT(*) as count FROM messages WHERE session_id = ?')
            .bind(sessionId)
            .first<{ count: number }>();

        return result?.count || 0;
    }
}
