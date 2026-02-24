/// <reference types="vite/client" />
import type { Message, Intent } from "../types";

// Get API URL from environment variable
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8787";
// const API_URL = "http://localhost:8787";
// console.log(API_URL);

export interface ChatResponse {
  text: string;
  intent: Intent;
  sessionId: string;
  timestamp: number;
  version?: string;
}

export interface ChatError {
  error: string;
  message?: string;
  retryAfter?: number;
}

/**
 * Send a message to the Jesus Chatbot API
 */
export const sendMessageToJesus = async (
  currentInput: string,
  sessionId: string,
  history?: Message[],
  version?: string,
): Promise<ChatResponse> => {
  try {
    const url = version
      ? `${API_URL}/api/chat?version=${version}`
      : `${API_URL}/api/chat`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: currentInput,
        sessionId,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        const errorData = (await response.json()) as ChatError;
        const retryAfter = errorData.retryAfter || 60;
        throw new Error(
          `Too many requests. Please wait ${retryAfter} seconds before trying again.`,
        );
      }

      if (response.status >= 500) {
        throw new Error("Server error. Please try again in a moment.");
      }

      const errorData = (await response.json()) as ChatError;
      throw new Error(
        errorData.message || errorData.error || "Failed to send message",
      );
    }

    return (await response.json()) as ChatResponse;
  } catch (error) {
    console.error("API Error:", error);

    if (error instanceof TypeError && error.message.includes("fetch")) {
      throw new Error(
        "Cannot connect to the server. Please check your internet connection.",
      );
    }

    throw error;
  }
};

/**
 * Get conversation history
 */
export const getConversationHistory = async (
  sessionId: string,
): Promise<Message[]> => {
  try {
    const response = await fetch(`${API_URL}/api/history/${sessionId}`);

    if (!response.ok) {
      throw new Error("Failed to retrieve conversation history");
    }

    const data = await response.json();
    return data.messages || [];
  } catch (error) {
    console.error("History retrieval error:", error);
    return [];
  }
};

/**
 * Clear conversation history
 */
export const clearConversationHistory = async (
  sessionId: string,
): Promise<void> => {
  const response = await fetch(`${API_URL}/api/history/${sessionId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Failed to clear conversation history");
  }
};

/**
 * Sync a single message to the server history
 */
export const syncMessageToHistory = async (
  sessionId: string,
  role: string,
  text: string,
): Promise<void> => {
  const response = await fetch(`${API_URL}/api/history/${sessionId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      role,
      text,
    }),
  });

  if (!response.ok) {
    throw new Error("Failed to sync message to history");
  }
};

/**
 * API health check
 */
export const checkAPIHealth = async (): Promise<boolean> => {
  try {
    const response = await fetch(`${API_URL}/api/health`);
    return response.ok;
  } catch (error) {
    console.error("Health check failed:", error);
    return false;
  }
};

/**
 * Get ephemeral token for Gemini Live
 */
export const getEphemeralToken = async (
  model: string,
): Promise<{ token: string }> => {
  const response = await fetch(`${API_URL}/api/token?model=${model}`, {
    method: "POST",
  });
  if (!response) {
    throw new Error("Failed to get ephemeral token");
  }
  return response.json();
};
/**
 * Pick active model (primary or failover)
 */
export const getActiveModel = (): string => {
  const PRIMARY_MODEL = "gemini-2.5-flash-native-audio-preview-12-2025";
  const SECONDARY_MODEL = "gemini-2.5-flash-native-audio-preview-12-2025";

  const failoverUntil = localStorage.getItem("gemini-failover-until");

  if (failoverUntil) {
    const expireTime = parseInt(failoverUntil, 10);
    if (Date.now() < expireTime) {
      return SECONDARY_MODEL;
    } else {
      localStorage.removeItem("gemini-failover-until");
    }
  }

  return PRIMARY_MODEL;
};

/**
 * Enable failover for 1 hour
 */
export const enableFailover = () => {
  const ONE_HOUR = 60 * 60 * 1000;
  localStorage.setItem(
    "gemini-failover-until",
    (Date.now() + ONE_HOUR).toString(),
  );
};
