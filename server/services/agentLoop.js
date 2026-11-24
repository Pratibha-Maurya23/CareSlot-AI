const fs = require('fs');
const path = require('path');
const { callLLM, callLLMMessages } = require('./groqClient');
const logger = require('../utils/logger');
const { retrieveContext, formatEvidence } = require('./ragService');

const MAX_QUESTIONS = Number(process.env.MAX_QUESTIONS) || 8;

const getPrompt = (id) => {
  const prompts = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../prompts/prompts.json'), 'utf8')
  );
  return prompts.find(p => p.id === id)?.content || '';
};

const cleanJSON = (raw) => {
  let cleaned = raw.replace(/```json\n?/gi, '').replace(/```\n?/gi, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1) {
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
  }
  return cleaned;
};

// Step 1: Ask follow-up question — now passes full history as real chat turns
const questioningAgent = async (symptoms, history) => {
  const systemPrompt = getPrompt('questioning_system');

  // ✅ Build proper multi-turn message array so model sees full conversation
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Patient initial symptoms: ${symptoms}` },
  ];

  // Replay conversation history as actual chat turns
  for (const turn of history) {
    if (turn.role === 'user' || turn.role === 'assistant') {
      messages.push({ role: turn.role, content: turn.content });
    }
  }

  messages.push({
    role: 'user',
    content: 'Based on the conversation so far, what is the ONE most important follow-up question you still need to ask? Do not repeat any question already asked.'
  });

  return await callLLMMessages(messages);
};

// Step 2: Assess urgency
const triageAgent = async (symptoms, history) => {
  const systemPrompt = getPrompt('triage_system');

  // Build retrieval query from symptoms plus only role==='user' turns in history
  const userTurns = (history || [])
    .filter(turn => turn.role === 'user' && turn.content)
    .map(turn => turn.content.trim());
  const userFollowUps = userTurns.filter(text => text !== symptoms.trim());
  const query = [symptoms.trim(), ...userFollowUps].filter(Boolean).join('. ');

  logger.debug(`RAG retrieval query: ${query}`);

  const items = await retrieveContext(query, 5);
  logger.debug(`RAG top titles: ${items.map(i => i.title).join(', ')}`);

  let userMessage = `
    Patient symptoms: ${symptoms}
    Full conversation: ${JSON.stringify(history)}
    Assess urgency and return ONLY this JSON:
    {
      "risk": "EMERGENCY|HIGH|NORMAL",
      "confidence": 0.0-1.0,
      "reason": "explanation",
      "keySymptoms": ["symptom1", "symptom2"]
    }
  `;

  if (items && items.length > 0) {
    userMessage += `\nRetrieved reference cases:\n${formatEvidence(items)}\n`;
  }

  const raw = await callLLM(systemPrompt, userMessage);
  const evidence = items.map(i => ({ title: i.title, risk: i.risk, score: i.score }));

  try {
    const parsed = JSON.parse(cleanJSON(raw));
    return typeof parsed === 'object' && parsed !== null
      ? { ...parsed, evidence }
      : { risk: 'HIGH', confidence: 0, reason: raw, keySymptoms: [], evidence };
  } catch {
    return { risk: 'HIGH', confidence: 0, reason: raw, keySymptoms: [], evidence };
  }
};

// Step 3: Decide action
const decisionAgent = async (triageResult, symptoms) => {
  const systemPrompt = getPrompt('decision_system');
  const userMessage = `
    Triage result: ${JSON.stringify(triageResult)}
    Original symptoms: ${symptoms}
    Return ONLY this JSON:
    {
      "action": "BOOK_APPOINTMENT|EMERGENCY_CALL|SELF_CARE",
      "recommendation": "what patient should do",
      "specialistNeeded": "cardiology|general|etc"
    }
  `;
  const raw = await callLLM(systemPrompt, userMessage);
  let result;
  try {
    result = JSON.parse(cleanJSON(raw));
  } catch {
    result = { action: 'BOOK_APPOINTMENT', recommendation: raw, specialistNeeded: 'general' };
  }

  if (triageResult && triageResult.risk === 'EMERGENCY') {
    result.action = 'EMERGENCY_CALL';
    result.recommendation = 'Call 108 (emergency services) immediately. Do not drive yourself. Sit down, stay calm and keep your phone with you until help arrives.';
  }

  return result;
};

// Step 0: Controller — decides ASK or TRIAGE
const controllerAgent = async (symptoms, history, questionCount) => {
  const systemPrompt = getPrompt('controller_system');

  // Same multi-turn format as questioningAgent
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Patient initial symptoms: ${symptoms}` },
  ];

  // Replay conversation history as actual chat turns
  for (const turn of history) {
    if (turn.role === 'user' || turn.role === 'assistant') {
      messages.push({ role: turn.role, content: turn.content });
    }
  }

  messages.push({
    role: 'user',
    content: `Questions asked so far: ${questionCount}. Based on the conversation, return your decision as JSON.`
  });

  const raw = await callLLMMessages(messages);
  try {
    return JSON.parse(cleanJSON(raw));
  } catch {
    // Parse failure: safe fallback — use questioningAgent
    return { decision: 'ASK', red_flag: false, confidence: 0, missing: [], question: '' };
  }
};

// MAIN AGENT LOOP
const runAgentLoop = async (session) => {
  const { symptoms, conversationHistory, questionCount } = session;

  logger.debug(`Agent loop triggered for session ${session._id}, questionCount: ${questionCount}`);

    // ── Controller: agent decides whether to ask or triage ──────────────────
    const c = await controllerAgent(symptoms, conversationHistory, questionCount);

    logger.debug(`Controller decision for session ${session._id}: decision=${c.decision}, red_flag=${c.red_flag}, confidence=${c.confidence}, missing=${JSON.stringify(c.missing)}`);

    // Append to agentTrace
    if (!session.agentTrace) session.agentTrace = [];
    session.agentTrace.push({
      questionCount,
      decision: c.decision,
      red_flag: c.red_flag,
      confidence: c.confidence,
      missing: c.missing,
      question: c.question,
      timestamp: new Date().toISOString(),
    });

    // ── Triage decision logic ───────────────────────────────────────────────
    const shouldTriage =
      (c.red_flag === true)
      || (c.decision === 'TRIAGE' && c.confidence >= 0.8)
      || (questionCount >= MAX_QUESTIONS);

    // Never triage on first turn unless red_flag
    const willTriage = shouldTriage && (questionCount > 0 || c.red_flag === true);

    if (!willTriage) {
      // Use controller's question if provided, else fall back to questioningAgent
      const question = (c.question && c.question.trim())
        ? c.question.trim()
        : await questioningAgent(symptoms, conversationHistory);

      // ✅ Save agent's question into history so next call sees it
      session.conversationHistory.push({ role: 'assistant', content: question });
      await session.save();

      logger.debug(`Agent generated follow-up question for session ${session._id}`);

      return {
        state: 'QUESTIONING',
        nextQuestion: question,
      done: false,
      };
    }

    // Enough info — triage now
    logger.info(`Running final triage & decision agents for session ${session._id}`);
    await session.save(); // save trace before expensive LLM calls

    const triage = await triageAgent(symptoms, conversationHistory);
    const decision = await decisionAgent(triage, symptoms);

    // Determine stoppedBy reason
    let stoppedBy;
    if (c.red_flag === true) stoppedBy = 'red_flag';
    else if (questionCount >= MAX_QUESTIONS) stoppedBy = 'max_questions';
    else stoppedBy = 'confident';

    return {
      state: 'DECIDED',
      triage,
      decision,
    done: true,
      controller: {
        questionsAsked: questionCount,
        redFlag: c.red_flag,
        confidence: c.confidence,
        stoppedBy,
      },
    };
  };

  module.exports = { runAgentLoop };