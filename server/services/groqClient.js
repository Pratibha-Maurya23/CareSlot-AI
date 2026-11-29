const Groq = require('groq-sdk');
const logger = require('../utils/logger');
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || 'gsk_placeholder_key' });

// Original: system + single user message
const callLLM = async (systemPrompt, userMessage) => {
  return callLLMMessages([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userMessage }
  ]);
};

// ✅ New: accepts full messages array (for multi-turn history)
const callLLMMessages = async (messages) => {
  try {
    const completion = await groq.chat.completions.create({
      model: 'qwen/qwen3.8-27b',
      messages,
      temperature: 0.3,
    });
    return completion.choices[0].message.content;
  } catch (err) {
    logger.error(`LLM (Groq) request failed: status=${err.status} message=${err.message}`);
    return "Could you tell me more about your symptoms?";
  }
};

module.exports = { callLLM, callLLMMessages };