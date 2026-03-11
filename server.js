import express from "express";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";
import chatRouter from "./routes/chat.js";
import { sessionStore } from "./services/sessionStore.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "FitBot AI Trainer" });
});

// Auto-assign session ID if not provided
app.use((req, res, next) => {
  req.sessionId = req.headers["x-session-id"] || uuidv4();
  res.setHeader("x-session-id", req.sessionId);
  next();
});

// Routes
app.use("/api/chat", chatRouter);

// Reset session
app.delete("/api/session/:sessionId", (req, res) => {
  const { sessionId } = req.params;
  sessionStore.clear(sessionId);
  res.json({ message: "Session cleared", sessionId });
});

// Get session history
app.get("/api/session/:sessionId/history", (req, res) => {
  const { sessionId } = req.params;
  const history = sessionStore.get(sessionId);
  res.json({ sessionId, messages: history });
});

app.listen(PORT, () => {
  console.log(`\n🏋️  FitBot AI Trainer running on http://localhost:${PORT}`);
  console.log(`   POST /api/chat              - Send a message`);
  console.log(`   GET  /api/session/:id/history - Get chat history`);
  console.log(`   DELETE /api/session/:id     - Clear session\n`);
});