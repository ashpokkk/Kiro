const path = require("path");
const express = require("express");
const { runAgent } = require("./agent");
const { sanitizeInventory } = require("./inventory");
const { sanitizeHistory, sanitizeUrgency } = require("./session");
const knowledge = require("./knowledge");

const MODES = ["general", "apocalypse"];
const MAX_MESSAGE_LENGTH = 2000;

const app = express();
app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/knowledge", (req, res) => {
  res.json(knowledge.all());
});

app.post("/api/chat", async (req, res) => {
  const { message, mode, inventory, history, previousUrgency } = req.body || {};

  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "message is required" });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ error: "message is too long" });
  }
  if (!MODES.includes(mode)) {
    return res.status(400).json({ error: "mode must be general or apocalypse" });
  }

  try {
    const result = await runAgent({
      message: message.trim(),
      mode,
      inventory: sanitizeInventory(inventory),
      history: sanitizeHistory(history),
      previousUrgency: sanitizeUrgency(previousUrgency),
    });
    res.json(result);
  } catch (err) {
    console.error("agent error:", err.message);
    res.status(500).json({ error: "agent failed" });
  }
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Survival Guardian running at http://localhost:${port}`);
});
