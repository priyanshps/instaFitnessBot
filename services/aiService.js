import { GoogleGenAI } from "@google/genai";
import { FITNESS_SYSTEM_PROMPT } from "./systemPrompt.js";

/**
 * Initialize Gemini AI client using API key from environment variables.
 */
const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

/**
 * Gemini model to be used for generating responses.
 * gemini-2.0-flash is optimized for fast responses.
 */
const MODEL = "gemini-2.0-flash";

/**
 * Maximum retry attempts when hitting rate limits.
 */
const MAX_RETRIES = 3;

/**
 * Utility function to pause execution for a given time.
 * Used for implementing exponential backoff during retries.
 * 
 * @param {number} ms - Time in milliseconds to wait
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry wrapper with exponential backoff.
 * Retries the provided function when API rate limits (429) occur.
 * 
 * Backoff strategy:
 * 2 seconds → 4 seconds → 8 seconds
 * 
 * @param {Function} fn - Async function to execute
 * @param {number} retries - Number of retry attempts
 */
async function withRetry(fn, retries = MAX_RETRIES) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {

      // Detect if the error is caused by rate limiting
      const is429 =
        err?.message?.includes("429") ||
        err?.status === 429 ||
        err?.message?.toLowerCase().includes("too many requests") ||
        err?.message?.toLowerCase().includes("quota");

      // Retry only for rate limit errors
      if (is429 && attempt < retries) {
        const delay = Math.pow(2, attempt) * 1000; // exponential backoff

        console.warn(
          `⚠️ Rate limited. Retrying in ${delay / 1000}s... (attempt ${attempt}/${retries})`
        );

        await sleep(delay);
      } else {
        throw err;
      }
    }
  }
}

/**
 * Convert internal conversation history format
 * to the format expected by the Gemini API.
 * 
 * Internal format:
 * { role: "user" | "assistant", content: "message text" }
 * 
 * Gemini format:
 * { role: "user" | "model", parts: [{ text: "message text" }] }
 * 
 * @param {Array} messages - Conversation history
 */
function toGeminiHistory(messages) {
  return messages.map((msg) => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }));
}

/**
 * Generate a full response from the Gemini model.
 * 
 * This function:
 * 1. Creates a new chat session
 * 2. Sends the user message
 * 3. Returns the complete response text
 * 
 * @param {Array} conversationHistory - Previous conversation messages
 * @param {string} userMessage - New message from user
 * @returns {Promise<string>} AI generated response
 */
export async function getFitnessResponse(conversationHistory, userMessage) {
  return withRetry(async () => {

    // Create a chat instance with model and system prompt
    const chat = genAI.chats.create({
      model: MODEL,
      config: { systemInstruction: FITNESS_SYSTEM_PROMPT },
      history: toGeminiHistory(conversationHistory),
    });

    // Send message and wait for full response
    const response = await chat.sendMessage({ message: userMessage });

    return response.text;
  });
}

/**
 * Stream response from Gemini in real-time.
 * 
 * Instead of waiting for the full response, text chunks
 * are delivered progressively as they are generated.
 * 
 * Useful for:
 * - Chat UIs
 * - Real-time typing effects
 * - Faster perceived response times
 * 
 * @param {Array} conversationHistory - Previous messages
 * @param {string} userMessage - New user message
 * @param {Function} onChunk - Callback executed for every text chunk
 * @returns {Promise<string>} Full generated response
 */
export async function streamFitnessResponse(
  conversationHistory,
  userMessage,
  onChunk
) {
  return withRetry(async () => {

    // Initialize chat session
    const chat = genAI.chats.create({
      model: MODEL,
      config: { systemInstruction: FITNESS_SYSTEM_PROMPT },
      history: toGeminiHistory(conversationHistory),
    });

    // Start streaming response
    const stream = await chat.sendMessageStream({ message: userMessage });

    let fullText = "";

    // Process chunks as they arrive
    for await (const chunk of stream) {
      const text = chunk.text;

      if (text) {
        fullText += text;

        // Send chunk to caller (UI / websocket / etc.)
        onChunk(text);
      }
    }

    // Return the full assembled response
    return fullText;
  });
}