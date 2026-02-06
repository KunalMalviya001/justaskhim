import { Hono } from 'hono';
import { GeminiService } from './services/gemini';
import { GeminiServiceV1 } from './services/gemini-v1';
import { DatabaseService } from './db/database';
import {
    securityMiddleware,
    rateLimitMiddleware,
    corsMiddleware,
    securityHeadersMiddleware,
    errorHandlerMiddleware
} from './middleware/security';
import type { Env, ChatRequest, ChatResponse, Message } from './types';

// Create Hono app with environment bindings
// Create Hono app with environment bindings and variables
const app = new Hono<{
    Bindings: Env,
    Variables: { validatedBody: ChatRequest }
}>();

// Define allowed origins (update after deployment)
const ALLOWED_ORIGINS = [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://justaskhim.pages.dev',
    // Add your custom domain here after setup
];

// Global middleware
app.use('*', errorHandlerMiddleware);
app.use('*', corsMiddleware(ALLOWED_ORIGINS));
app.use('*', securityHeadersMiddleware);

// Rate limiting on API routes only
app.use('/api/*', rateLimitMiddleware);

// Security validation on POST routes
app.use('/api/chat', securityMiddleware);

/**
 * Health check endpoint
 */
app.get('/api/health', (c) => {
    const defaultVersion = c.env.DEFAULT_VERSION || 'default';
    return c.json({
        status: 'ok',
        version: defaultVersion,
        availableVersions: ['default', 'v1', 'v2'],
        timestamp: Date.now(),
        environment: c.env.ENVIRONMENT || 'production'
    });
});

/**
 * Get current version endpoint
 * GET /api/version
 */
app.get('/api/version', (c) => {
    const defaultVersion = c.env.DEFAULT_VERSION || 'default';
    return c.json({
        current: defaultVersion,
        available: ['default', 'v1', 'v2'],
        description: {
            default: 'Gemini 2.5 Flash Native Audio (Voice Mode)',
            v1: 'Legacy Text Mode (Original Prompts)',
            v2: 'Gemini 2.5 Flash Native Audio (Voice Mode)'
        }
    });
});

/**
 * Main chat endpoint
 * POST /api/chat
 * Body: { message: string, sessionId: string }
 */
app.post('/api/chat', async (c) => {
    try {
        // Validate API key exists
        if (!c.env.GEMINI_API_KEY) {
            console.error('GEMINI_API_KEY is not set');
            return c.json(
                {
                    error: 'Configuration error',
                    message: 'API key is not configured. Please set GEMINI_API_KEY secret.'
                },
                500
            );
        }

        // Get validated body from security middleware
        const body = c.get('validatedBody') as ChatRequest;
        if (!body) {
            return c.json({ error: 'Invalid request body' }, 400);
        }

        const { message, sessionId } = body;

        // Get version from query parameter, header, or environment variable (default: "default")
        const versionParam = c.req.query('version') || c.req.header('X-API-Version');
        const version = versionParam || c.env.DEFAULT_VERSION || 'default';

        // Initialize appropriate service based on version
        const gemini = version === 'v1'
            ? new GeminiServiceV1(c.env.GEMINI_API_KEY)
            : new GeminiService(c.env.GEMINI_API_KEY);
        const db = new DatabaseService(c.env.DB);

        // Get or create session
        const ip = c.req.header('CF-Connecting-IP') || 'unknown';
        const ipHash = await hashIP(ip);
        const userAgent = c.req.header('User-Agent');

        await db.upsertSession(sessionId, userAgent, ipHash);

        // Get conversation history (last 10 messages)
        const history = await db.getHistory(sessionId, 10);

        // Check if we're in production
        const isProduction = c.env.ENVIRONMENT !== 'development';

        // Generate response using Gemini with model fallback
        const { text, intent } = await gemini.chat(message, history, isProduction);

        // Save user message
        const userMessage: Message = {
            id: `${sessionId}-${Date.now()}-user`,
            role: 'user',
            content: message,
            timestamp: Date.now()
        };
        await db.saveMessage(userMessage, sessionId);

        // Save AI response
        const aiMessage: Message = {
            id: `${sessionId}-${Date.now()}-model`,
            role: 'model',
            content: text,
            intent,
            timestamp: Date.now()
        };
        await db.saveMessage(aiMessage, sessionId);

        // Return response
        const response: ChatResponse = {
            text,
            intent,
            sessionId,
            timestamp: Date.now(),
            version // Include version in response for debugging
        };

        return c.json(response);
    } catch (error) {
        console.error('Chat endpoint error:', error);

        // Return production-friendly error message
        const isDev = c.env.ENVIRONMENT === 'development';
        return c.json(
            {
                error: 'Failed to process message',
                message: "I can't answer this at the moment. Please try again in a moment.",
                ...(isDev && { details: error instanceof Error ? error.message : String(error) })
            },
            500
        );
    }
});

/**
 * Generate Ephemeral Token for Gemini Live API
 * POST /api/token
 */
app.post('/api/token', async (c) => {
    try {
        const apiKey = c.env.GEMINI_API_KEY;
        if (!apiKey) {
            return c.json({ error: 'API key not configured' }, 500);
        }

        const model = c.req.query('model') || 'gemini-2.5-flash-native-audio-dialog';
        const url = `https://generativelanguage.googleapis.com/v1alpha/models/${model}:createEphemeralToken?key=${apiKey}`;

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({}),
        });

        if (!response.ok) {
            const error = await response.text();
            console.error('Failed to create ephemeral token:', error);
            return c.json({ error: 'Failed to create ephemeral token', details: error }, response.status as any);
        }

        const data = await response.json();
        // Explicitly return only the token to ensure no other data (like key info) is leaked
        return c.json({ token: data.token });
    } catch (error) {
        console.error('Token endpoint error:', error);
        return c.json({ error: 'Internal server error' }, 500);
    }
});

/**
 * Get conversation history
 * GET /api/history/:sessionId
 */
app.get('/api/history/:sessionId', async (c) => {
    try {
        const sessionId = c.req.param('sessionId');

        // Validate session ID format
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(sessionId)) {
            return c.json({ error: 'Invalid session ID format' }, 400);
        }

        const db = new DatabaseService(c.env.DB);
        const history = await db.getHistory(sessionId, 50); // Get more for history view

        return c.json({
            sessionId,
            messages: history,
            count: history.length
        });
    } catch (error) {
        console.error('History endpoint error:', error);
        return c.json({ error: 'Failed to retrieve history' }, 500);
    }
});

/**
 * Clear conversation history (optional feature)
 * DELETE /api/history/:sessionId
 */
app.delete('/api/history/:sessionId', async (c) => {
    try {
        const sessionId = c.req.param('sessionId');

        // Validate session ID format
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(sessionId)) {
            return c.json({ error: 'Invalid session ID format' }, 400);
        }

        const db = new DatabaseService(c.env.DB);

        // Delete all messages for this session
        await c.env.DB
            .prepare('DELETE FROM messages WHERE session_id = ?')
            .bind(sessionId)
            .run();

        return c.json({
            success: true,
            message: 'History cleared',
            sessionId
        });
    } catch (error) {
        console.error('Clear history error:', error);
        return c.json({ error: 'Failed to clear history' }, 500);
    }
});

/**
 * Root endpoint
 */
app.get('/', (c) => {
    return c.json({
        name: 'Jesus Chatbot API',
        version: 'default (current)',
        description: 'Latest version with OUTPUT_ANALYSIS.md improvements',
        endpoints: {
            health: 'GET /api/health',
            chat: 'POST /api/chat',
            history: 'GET /api/history/:sessionId',
            clearHistory: 'DELETE /api/history/:sessionId'
        }
    });
});

/**
 * 404 handler
 */
app.notFound((c) => {
    return c.json({ error: 'Not found' }, 404);
});

/**
 * Add message to conversation history
 * POST /api/history
 */
app.post('/api/history', async (c) => {
    try {
        const body = await c.req.json();
        const { sessionId, role, content } = body;

        if (!sessionId || !role || !content) {
            return c.json({ error: 'Missing required fields' }, 400);
        }

        const db = new DatabaseService(c.env.DB);

        // Ensure session exists
        const ip = c.req.header('CF-Connecting-IP') || 'unknown';
        const ipHash = await hashIP(ip);
        const userAgent = c.req.header('User-Agent');
        await db.upsertSession(sessionId, userAgent, ipHash);

        const message: Message = {
            id: `${sessionId}-${Date.now()}-${role}`,
            role: role as 'user' | 'model',
            content,
            intent: 'unknown', // Voice chat generally has text-based intent as unknown for now
            timestamp: Date.now()
        };

        await db.saveMessage(message, sessionId);

        return c.json({ success: true, messageId: message.id });
    } catch (error) {
        console.error('Save history error:', error);
        return c.json({ error: 'Failed to save message' }, 500);
    }
});

/**
 * Hash IP address for privacy
 */
async function hashIP(ip: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(ip);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export default app;
