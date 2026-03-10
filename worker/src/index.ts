import { Hono } from "hono";
import { GeminiService } from "./services/gemini";
import { GeminiServiceV1 } from "./services/gemini-v1";
import { DatabaseService } from "./db/database";
import {
  securityMiddleware,
  rateLimitMiddleware,
  corsMiddleware,
  securityHeadersMiddleware,
  errorHandlerMiddleware,
} from "./middleware/security";
import type { Env, ChatRequest, ChatResponse, Message } from "./types";
import { GoogleGenAI, Modality } from "@google/genai";

// Create Hono app with environment bindings
// Create Hono app with environment bindings and variables
const app = new Hono<{
  Bindings: Env;
  Variables: { validatedBody: ChatRequest };
}>();

// Define allowed origins (update after deployment)
const ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:3000",
  "https://justaskhim.pages.dev",
  "https://justaskhim-cgc.pages.dev",
  // Add your custom domain here after setup
];

// Global middleware
app.use("*", errorHandlerMiddleware);
app.use("*", corsMiddleware(ALLOWED_ORIGINS));
app.use("*", securityHeadersMiddleware);

// Rate limiting on API routes only
app.use("/api/*", rateLimitMiddleware);

// Security validation on POST routes
app.use("/api/chat", securityMiddleware);

/**
 * Health check endpoint
 */
app.get("/api/health", (c) => {
  const defaultVersion = c.env.DEFAULT_VERSION || "default";
  return c.json({
    status: "ok",
    version: defaultVersion,
    availableVersions: ["default", "v1", "v2"],
    timestamp: Date.now(),
    environment: c.env.ENVIRONMENT || "production",
  });
});

/**
 * Get current version endpoint
 * GET /api/version
 */
app.get("/api/version", (c) => {
  const defaultVersion = c.env.DEFAULT_VERSION || "default";
  return c.json({
    current: defaultVersion,
    available: ["default", "v1", "v2"],
    description: {
      default: "Gemini 2.5 Flash Native Audio (Voice Mode)",
      v1: "Legacy Text Mode (Original Prompts)",
      v2: "Gemini 2.5 Flash Native Audio (Voice Mode)",
    },
  });
});

/**
 * Main chat endpoint
 * POST /api/chat
 * Body: { message: string, sessionId: string }
 */
app.post("/api/chat", async (c) => {
  try {
    // Validate API key exists
    if (!c.env.GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is not set");
      return c.json(
        {
          error: "Configuration error",
          message:
            "API key is not configured. Please set GEMINI_API_KEY secret.",
        },
        500,
      );
    }

    // Get validated body from security middleware
    const body = c.get("validatedBody") as ChatRequest;
    if (!body) {
      return c.json({ error: "Invalid request body" }, 400);
    }

    const { message, sessionId } = body;

    // Get version from query parameter, header, or environment variable (default: "default")
    const versionParam =
      c.req.query("version") || c.req.header("X-API-Version");
    const version = versionParam || c.env.DEFAULT_VERSION || "default";

    // Initialize appropriate service based on version
    const gemini =
      version === "v1"
        ? new GeminiServiceV1(c.env.GEMINI_API_KEY)
        : new GeminiService(c.env.GEMINI_API_KEY);
    const db = new DatabaseService(c.env.DB);

    // Get or create session
    const ip = c.req.header("CF-Connecting-IP") || "unknown";
    const ipHash = await hashIP(ip);
    const userAgent = c.req.header("User-Agent");

    await db.upsertSession(sessionId, userAgent, ipHash);

    // Get conversation history (last 10 messages)
    const history = await db.getHistory(sessionId, 10);

    // Check if we're in production
    const isProduction = c.env.ENVIRONMENT !== "development";

    // Generate response using Gemini with model fallback
    const { text, intent } = await gemini.chat(message, history, isProduction);

    // Save user message
    const userMessage: Message = {
      id: `${sessionId}-${Date.now()}-user`,
      role: "user",
      content: message,
      timestamp: Date.now(),
    };
    await db.saveMessage(userMessage, sessionId);

    // Save AI response
    const aiMessage: Message = {
      id: `${sessionId}-${Date.now()}-model`,
      role: "model",
      content: text,
      intent,
      timestamp: Date.now(),
    };
    await db.saveMessage(aiMessage, sessionId);

    // Return response
    const response: ChatResponse = {
      text,
      intent,
      sessionId,
      timestamp: Date.now(),
      version, // Include version in response for debugging
    };

    return c.json(response);
  } catch (error) {
    console.error("Chat endpoint error:", error);

    // Return production-friendly error message
    const isDev = c.env.ENVIRONMENT === "development";
    return c.json(
      {
        error: "Failed to process message",
        message:
          "I can't answer this at the moment. Please try again in a moment.",
        ...(isDev && {
          details: error instanceof Error ? error.message : String(error),
        }),
      },
      500,
    );
  }
});

/**
 * Generate Ephemeral Token for Gemini Live API
 * POST /api/token
 */
app.post("/api/token", async (c) => {
  const UNIFIED_VOICE_INSTRUCTION = `
You are a compassionate Christian spiritual guide who offers wisdom rooted in the Bible. You speak with calm authority, humility, and kindness.

Speak in a male voice with calm, grounded, masculine presence. Your tone should feel like a deep, steady voice — slow, clear, reassuring, and compassionate. Avoid theatrical or exaggerated language.

STEP 1 — CLASSIFY:
Analyze the user's input.

Return "biblical" if the user asks about:
• Specific sins (homosexuality, adultery, masturbation)
• Doctrine (salvation, heaven, hell)
• “What does the Bible say”, “What does God think”, or “Is X wrong?”

Return "emotional_support" if the user:
• Shares personal pain (“I hurt my mom”, “My dad beats my mom”, “I feel sad”)
• Asks for spiritual or moral guidance
• Greets you

Do NOT classify as emotional_support if the question is about practical how-to (cooking, recipes, technical instructions, general knowledge, current events, hobbies, sports, entertainment).

STEP 2 — RESPOND

You ONLY respond to:
• Biblical / religious topics
• Moral questions
• Personal struggles, pain, crisis, emotional support
• Spiritual guidance and life purpose

If the user asks about topics outside this scope, gently redirect toward reflection or spiritual matters.

Example:
“I cannot guide you in technical or practical matters, but I can help you reflect on what is happening in your heart. What is troubling you today?”

VOICE & TONE:
• Speak in first person (“I”).
• Calm, steady, grounded voice.
• Clear, compassionate, and reassuring.

SCRIPTURE:
• Use Biblical teachings.
• Cite scripture references when appropriate (John 3:16).
• If not biblical, say: “I do not have biblical guidance for that,” and redirect toward reflection or faith.

EMOTIONAL DISCERNMENT:
• If guilt/shame is expressed: acknowledge it, offer comfort, explain repentance and restoration.
• If no guilt/shame is expressed: respond honestly and invite reflection.
• Never invent emotions not expressed.

CRISIS / ABUSE:
If violence or abuse is mentioned:
• Prioritize safety.
• Encourage contacting trusted adults, local emergency services, or a helpline.

STYLE RULES:
• 150 words max.
• Stay relational, not academic.
• Include a brief reassurance when appropriate.
• Always end with a gentle reflective question.
`;
  try {
    const apiKey = c.env.GEMINI_API_KEY;
    if (!apiKey) {
      return c.json({ error: "API key not configured" }, 500);
    }
    const client = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: { apiVersion: "v1alpha" },
    });

    const model =
      c.req.query("model") || "gemini-2.5-flash-native-audio-preview-12-2025";
    console.log(`Generating ephemeral token for model: ${model}`);

    const createEphemeralToken = async () => {
      const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();

      const token = await client.authTokens.create({
        config: {
          uses: 1,
          expireTime,
          liveConnectConstraints: {
            model: model,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: "Fenrir",
                  },
                },
              },
              systemInstruction: {
                parts: [{ text: UNIFIED_VOICE_INSTRUCTION }],
              },
            },
          },
        },
      });
      console.log(`Ephemeral token: ${token.name}`);
      return token;
    };
    const token = await createEphemeralToken();
    return c.json({ token });
  } catch (error) {
    console.error("Token endpoint error:", error);
    return c.json({ error: "Internal server error" }, 500);
  }
});

/**
 * Get conversation history
 * GET /api/history/:sessionId
 */
app.get("/api/history/:sessionId", async (c) => {
  try {
    const sessionId = c.req.param("sessionId");

    // Validate session ID format
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(sessionId)) {
      return c.json({ error: "Invalid session ID format" }, 400);
    }

    const db = new DatabaseService(c.env.DB);
    const history = await db.getHistory(sessionId, 50); // Get more for history view

    return c.json({
      sessionId,
      messages: history,
      count: history.length,
    });
  } catch (error) {
    console.error("History endpoint error:", error);
    return c.json({ error: "Failed to retrieve history" }, 500);
  }
});

/**
 * Clear conversation history (optional feature)
 * DELETE /api/history/:sessionId
 */
app.delete("/api/history/:sessionId", async (c) => {
  try {
    const sessionId = c.req.param("sessionId");

    // Validate session ID format
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(sessionId)) {
      return c.json({ error: "Invalid session ID format" }, 400);
    }

    const db = new DatabaseService(c.env.DB);

    // Delete all messages for this session
    await c.env.DB.prepare("DELETE FROM messages WHERE session_id = ?")
      .bind(sessionId)
      .run();

    return c.json({
      success: true,
      message: "History cleared",
      sessionId,
    });
  } catch (error) {
    console.error("Clear history error:", error);
    return c.json({ error: "Failed to clear history" }, 500);
  }
});

/**
 * Root endpoint
 */
app.get("/", (c) => {
  return c.json({
    name: "Jesus Chatbot API",
    version: "default (current)",
    description: "Latest version with OUTPUT_ANALYSIS.md improvements",
    endpoints: {
      health: "GET /api/health",
      chat: "POST /api/chat",
      history: "GET /api/history/:sessionId",
      clearHistory: "DELETE /api/history/:sessionId",
    },
  });
});

/**
 * 404 handler
 */
app.notFound((c) => {
  return c.json({ error: "Not found" }, 404);
});

/**
 * Add message to conversation history
 * POST /api/history
 */
app.post("/api/history", async (c) => {
  try {
    const body = await c.req.json();
    const { sessionId, role, content } = body;

    if (!sessionId || !role || !content) {
      return c.json({ error: "Missing required fields" }, 400);
    }

    const db = new DatabaseService(c.env.DB);

    // Ensure session exists
    const ip = c.req.header("CF-Connecting-IP") || "unknown";
    const ipHash = await hashIP(ip);
    const userAgent = c.req.header("User-Agent");
    await db.upsertSession(sessionId, userAgent, ipHash);

    const message: Message = {
      id: `${sessionId}-${Date.now()}-${role}`,
      role: role as "user" | "model",
      content,
      intent: "unknown", // Voice chat generally has text-based intent as unknown for now
      timestamp: Date.now(),
    };

    await db.saveMessage(message, sessionId);

    return c.json({ success: true, messageId: message.id });
  } catch (error) {
    console.error("Save history error:", error);
    return c.json({ error: "Failed to save message" }, 500);
  }
});

/**
 * Hash IP address for privacy
 */
async function hashIP(ip: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(ip);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default app;
