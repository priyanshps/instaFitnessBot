import { Router } from "express";
import { sessionStore } from "../services/sessionStore.js";
import { getFitnessResponse, streamFitnessResponse } from "../services/aiService.js";

/**
 * Express router for handling AI fitness chat requests.
 */
const router = Router();

/**
 * POST /
 * Main endpoint for interacting with the AI fitness trainer.
 *
 * Request Body:
 * {
 *   message: string,
 *   stream?: boolean
 * }
 *
 * Features:
 * - Supports both normal responses and streaming responses
 * - Maintains conversation history per session
 * - Handles API rate limiting errors
 */
router.post("/", async (req, res) => {
  const { message, stream = false } = req.body;
  const sessionId = req.sessionId;

  /**
   * Validate incoming message
   */
  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "message is required" });
  }

  // Retrieve existing conversation history for the session
  const history = sessionStore.get(sessionId);

  try {

    /**
     * STREAMING RESPONSE MODE
     * Uses Server-Sent Events (SSE) to send AI response in chunks
     * for real-time chat experience.
     */
    if (stream) {
      // Configure SSE headers
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      let fullResponse = "";

      /**
       * Stream response chunks from the AI service
       */
      await streamFitnessResponse(history, message.trim(), (chunk) => {
        fullResponse += chunk;

        // Send chunk to client
        res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
      });

      /**
       * Save user message and AI response to session history
       */
      sessionStore.append(sessionId, {
        role: "user",
        content: message.trim(),
      });

      sessionStore.append(sessionId, {
        role: "assistant",
        content: fullResponse,
      });

      // Send completion signal to client
      res.write(`data: ${JSON.stringify({ done: true, sessionId })}\n\n`);
      res.end();

    } else {

      /**
       * STANDARD RESPONSE MODE
       * Waits for the full AI response before returning JSON.
       */
      const response = await getFitnessResponse(history, message.trim());

      // Store conversation messages
      sessionStore.append(sessionId, {
        role: "user",
        content: message.trim(),
      });

      sessionStore.append(sessionId, {
        role: "assistant",
        content: response,
      });

      // Send response to client
      res.json({
        sessionId,
        message: response,
        historyLength: sessionStore.get(sessionId).length,
      });
    }

  } catch (err) {
    console.error("AI service error:", err.message);

    /**
     * Detect API rate limit errors (429)
     */
    const is429 =
      err?.message?.includes("429") ||
      err?.message?.toLowerCase().includes("quota") ||
      err?.message?.toLowerCase().includes("too many requests");

    if (is429) {
      return res.status(429).json({
        error: "Rate limit reached. Please wait a moment and try again.",
        retryAfterSeconds: 30,
      });
    }

    /**
     * Generic server error response
     */
    res.status(500).json({
      error: "Failed to get response from AI trainer",
    });
  }
});

export default router;