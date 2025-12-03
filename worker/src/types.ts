// Type definitions for the Worker environment

export interface Env {
    DB: D1Database;
    GEMINI_API_KEY: string;
    ENVIRONMENT?: string;
    MAX_MESSAGE_LENGTH?: string;
    RATE_LIMIT_REQUESTS?: string;
    RATE_LIMIT_WINDOW_MS?: string;
    DEFAULT_VERSION?: string; // 'default' or 'v1'
}

export interface ChatRequest {
    message: string;
    sessionId: string;
    history?: Message[];
}

export interface ChatResponse {
    text: string;
    intent: Intent;
    sessionId: string;
    timestamp: number;
    version?: string; // 'default' or 'v1'
}

export interface Message {
    id: string;
    role: 'user' | 'model';
    content: string;
    intent?: Intent;
    timestamp: number;
}

export type Intent = 'biblical' | 'emotional_support' | 'unknown';

export interface Session {
    id: string;
    created_at: number;
    last_activity: number;
    user_agent?: string;
    ip_hash?: string;
}

export interface RateLimitInfo {
    count: number;
    resetAt: number;
}
