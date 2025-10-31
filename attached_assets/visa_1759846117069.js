const express = require("express");
const router = express.Router();
const { handleVisaQuery } = require("../services/aiService");

// NOTE: In a production app, this ID would come from a JWT or session cookie.
// For this single-file environment, we use a simple mock ID.
const MOCK_USER_ID = "global_visa_user_session_1"; 

router.post("/", async (req, res) => {
  try {
    const { userMessage } = req.body;

    if (!userMessage) {
      return res.status(400).json({ error: "userMessage is required" });
    }

    // Pass the mock user ID to the AI handler for state and DB operations
    const aiResponse = await handleVisaQuery(MOCK_USER_ID, userMessage);
    res.json({ reply: aiResponse });

  } catch (err) {
    console.error("Visa API Route Error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

module.exports = router;
