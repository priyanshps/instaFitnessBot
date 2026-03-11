const sessions = new Map();

/**
 * Session expiration time (TTL).
 * Sessions inactive for more than 1 hour will be automatically cleared.
 */
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

export const sessionStore = {

  /**
   * Retrieve conversation history for a given session.
   *
   * If the session does not exist, an empty array is returned.
   * If the session has expired, it is removed and an empty array is returned.
   *
   * @param {string} sessionId - Unique identifier for the user session
   * @returns {Array} Conversation messages
   */
  get(sessionId) {
    const session = sessions.get(sessionId);

    // If session does not exist, return empty history
    if (!session) return [];

    // Check if the session has expired
    if (Date.now() - session.lastAccessed > SESSION_TTL_MS) {
      sessions.delete(sessionId);
      return [];
    }

    // Update last accessed time to keep session alive
    session.lastAccessed = Date.now();

    return session.messages;
  },

  /**
   * Append a new message to a session's conversation history.
   * Creates the session if it does not already exist.
   *
   * @param {string} sessionId - Unique identifier for the session
   * @param {Object} message - Message object ({ role, content })
   */
  append(sessionId, message) {
    // Create a new session if it doesn't exist
    if (!sessions.has(sessionId)) {
      sessions.set(sessionId, {
        messages: [],
        lastAccessed: Date.now(),
      });
    }

    const session = sessions.get(sessionId);

    // Add the message to the session history
    session.messages.push(message);

    // Update the last access time
    session.lastAccessed = Date.now();
  },

  /**
   * Clear a session completely.
   * Removes all conversation history for the given session.
   *
   * @param {string} sessionId - Session identifier
   */
  clear(sessionId) {
    sessions.delete(sessionId);
  },

  /**
   * Retrieve all active session IDs.
   * Mainly useful for debugging or monitoring purposes.
   *
   * @returns {Array<string>} List of active session IDs
   */
  listSessions() {
    return [...sessions.keys()];
  },
};