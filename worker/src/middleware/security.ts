import type { Context, Next } from 'hono';
import type { Env } from '../types';

/**
 * Security middleware for input validation and sanitization
 */
export async function securityMiddleware(c: Context<{ Bindings: Env }>, next: Next) {
    const maxLength = parseInt(c.env.MAX_MESSAGE_LENGTH || '1000');

    // Only validate POST requests with JSON body
    if (c.req.method === 'POST') {
        try {
            const body = await c.req.json();

            // Validate message length
            if (body.message && typeof body.message === 'string') {
                if (body.message.length > maxLength) {
                    return c.json({
                        error: 'Message too long',
                        maxLength
                    }, 400);
                }

                // Sanitize: Remove null bytes and control characters (except newlines/tabs)
                body.message = body.message.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '');

                // Check for empty message after sanitization
                if (!body.message.trim()) {
                    return c.json({ error: 'Message cannot be empty' }, 400);
                }
            }

            // Validate session ID format (UUID v4)
            if (body.sessionId && typeof body.sessionId === 'string') {
                const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
                if (!uuidRegex.test(body.sessionId)) {
                    return c.json({ error: 'Invalid session ID format' }, 400);
                }
            } else {
                return c.json({ error: 'Session ID is required' }, 400);
            }

            // Store sanitized body for route handlers
            c.set('validatedBody', body);
        } catch (error) {
            return c.json({ error: 'Invalid JSON body' }, 400);
        }
    }

    await next();
}

/**
 * Rate limiting middleware using in-memory store
 * Note: For production, consider using Cloudflare KV or Durable Objects
 */
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export async function rateLimitMiddleware(c: Context<{ Bindings: Env }>, next: Next) {
    const limit = parseInt(c.env.RATE_LIMIT_REQUESTS || '20');
    const windowMs = parseInt(c.env.RATE_LIMIT_WINDOW_MS || '60000');

    // Use IP address as identifier (hashed for privacy)
    const ip = c.req.header('CF-Connecting-IP') || 'unknown';
    const identifier = await hashString(ip);

    const now = Date.now();
    const record = rateLimitStore.get(identifier);

    // Clean up expired entries periodically
    if (Math.random() < 0.01) { // 1% chance
        for (const [key, value] of rateLimitStore.entries()) {
            if (value.resetAt < now) {
                rateLimitStore.delete(key);
            }
        }
    }

    if (!record || record.resetAt < now) {
        // Create new record
        rateLimitStore.set(identifier, {
            count: 1,
            resetAt: now + windowMs
        });
    } else {
        // Increment existing record
        record.count++;

        if (record.count > limit) {
            const retryAfter = Math.ceil((record.resetAt - now) / 1000);
            return c.json(
                {
                    error: 'Too many requests',
                    retryAfter,
                    limit
                },
                429,
                {
                    'Retry-After': retryAfter.toString(),
                    'X-RateLimit-Limit': limit.toString(),
                    'X-RateLimit-Remaining': '0',
                    'X-RateLimit-Reset': record.resetAt.toString()
                }
            );
        }
    }

    // Add rate limit headers
    const remaining = Math.max(0, limit - (record?.count || 1));
    c.header('X-RateLimit-Limit', limit.toString());
    c.header('X-RateLimit-Remaining', remaining.toString());
    c.header('X-RateLimit-Reset', (record?.resetAt || now + windowMs).toString());

    await next();
}

/**
 * CORS middleware with strict origin checking
 */
export function corsMiddleware(allowedOrigins: string[]) {
    return async (c: Context, next: Next) => {
        const origin = c.req.header('Origin');

        // Check if origin is allowed
        if (origin && allowedOrigins.includes(origin)) {
            c.header('Access-Control-Allow-Origin', origin);
            c.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
            c.header('Access-Control-Max-Age', '86400'); // 24 hours
        }

        // Handle preflight requests
        if (c.req.method === 'OPTIONS') {
            return c.text('', 204);
        }

        await next();
    };
}

/**
 * Security headers middleware
 */
export async function securityHeadersMiddleware(c: Context, next: Next) {
    await next();

    // Add security headers to response
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('X-XSS-Protection', '1; mode=block');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
}

/**
 * Error handling middleware
 */
export async function errorHandlerMiddleware(c: Context, next: Next) {
    try {
        await next();
    } catch (error) {
        console.error('Unhandled error:', error);

        // Don't expose internal error details in production
        const isDev = c.env.ENVIRONMENT === 'development';

        return c.json(
            {
                error: 'Internal server error',
                message: isDev ? (error as Error).message : 'Something went wrong',
            },
            500
        );
    }
}

/**
 * Hash a string using SHA-256 (for IP privacy)
 */
async function hashString(str: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
