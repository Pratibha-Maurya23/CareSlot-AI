const mongoose = require('mongoose');

const SessionSchema = new mongoose.Schema({
  symptoms:            { type: String, required: true },
  conversationHistory: [{ role: String, content: String }],
  questionCount:       { type: Number, default: 0 },
  triageResult:        { type: Object },
  decisionResult:      { type: Object },
  agentTrace:          [mongoose.Schema.Types.Mixed],
  patientContext:      { type: mongoose.Schema.Types.Mixed },
  status:              { type: String, default: 'active' },
  patientName:         { type: String },
  patientId:           { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Session', SessionSchema);