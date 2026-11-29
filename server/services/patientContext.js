const mongoose = require('mongoose');
const Patient = require('../models/Patient');
const HealthHistory = require('../models/HealthHistory');
const logger = require('../utils/logger');

const cleanString = (val, maxLen = 80) => {
  if (!val && val !== 0) return '';
  return String(val).replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
};

const toCleanList = (val, maxItems = 10, maxLen = 80) => {
  if (!val) return [];
  let arr = [];
  if (Array.isArray(val)) {
    arr = val;
  } else if (typeof val === 'string') {
    arr = val.split(/[,;\n]+/);
  }
  return arr
    .map(s => cleanString(s, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
};

const calculateBMI = (heightVal, weightVal) => {
  const h = parseFloat(heightVal);
  const w = parseFloat(weightVal);
  if (!h || !w || h <= 0 || w <= 0) return null;
  const hMeters = h > 3 ? h / 100 : h;
  const bmi = w / (hMeters * hMeters);
  return bmi >= 10 && bmi <= 80 ? Number(bmi.toFixed(1)) : null;
};

const getPatientContext = async (patientId) => {
  try {
    if (!patientId) return null;

    let patient = null;
    if (mongoose.Types.ObjectId.isValid(patientId)) {
      patient = await Patient.findById(patientId).lean();
    }
    if (!patient) {
      patient = await Patient.findOne({ patientId }).lean();
    }
    if (!patient) return null;

    const histories = await HealthHistory.find({
      patient: patient._id,
      type: 'assessment',
    })
      .sort({ createdAt: -1 })
      .limit(3)
      .lean();

    const ctx = {};

    if (patient.age !== undefined && patient.age !== null) {
      const match = String(patient.age).match(/\d+/);
      if (match) {
        const parsedAge = parseInt(match[0], 10);
        if (!isNaN(parsedAge) && parsedAge >= 0 && parsedAge <= 120) {
          ctx.age = String(parsedAge);
        }
      }
    }

    const sex = cleanString(patient.gender || patient.sex);
    if (sex) ctx.sex = sex;

    const bmi = calculateBMI(
      patient.height || patient.vitals?.height,
      patient.weight || patient.vitals?.weight
    );
    if (bmi !== null) ctx.bmi = bmi;

    const rawConditions = [
      ...(Array.isArray(patient.conditions) ? patient.conditions : (patient.conditions ? [patient.conditions] : [])),
      ...(patient.condition ? [patient.condition] : []),
    ];
    const conditions = toCleanList(rawConditions);
    if (conditions.length > 0) ctx.conditions = conditions;

    const allergies = toCleanList(patient.allergies);
    if (allergies.length > 0) ctx.allergies = allergies;

    const medications = toCleanList(patient.medications);
    if (medications.length > 0) ctx.medications = medications;

    if (histories && histories.length > 0) {
      const now = Date.now();
      const priorAssessments = histories
        .map(h => {
          const date = h.createdAt || h.date || (h._id?.getTimestamp ? h._id.getTimestamp() : null);
          const daysAgo = date ? Math.max(0, Math.round((now - new Date(date).getTime()) / (1000 * 60 * 60 * 24))) : 0;
          const symptoms = cleanString(h.symptoms);
          const risk = cleanString(h.riskLevel);
          return { daysAgo, symptoms, risk };
        })
        .filter(a => a.symptoms || a.risk);

      if (priorAssessments.length > 0) {
        ctx.priorAssessments = priorAssessments;
      }
    }

    return Object.keys(ctx).length > 0 ? ctx : null;
  } catch (err) {
    logger.warn('Failed to load patient context');
    return null;
  }
};

const buildHistoryText = (ctx) => {
  if (!ctx || typeof ctx !== 'object') return '';

  const parts = [];

  if (ctx.age && ctx.sex) {
    parts.push(`Age/sex: ${ctx.age} ${ctx.sex}.`);
  } else if (ctx.age) {
    parts.push(`Age: ${ctx.age}.`);
  } else if (ctx.sex) {
    parts.push(`Sex: ${ctx.sex}.`);
  }

  if (ctx.conditions && ctx.conditions.length > 0) {
    parts.push(`Known conditions: ${ctx.conditions.join(', ')}.`);
  }

  if (ctx.medications && ctx.medications.length > 0) {
    parts.push(`Medications: ${ctx.medications.join(', ')}.`);
  }

  if (ctx.allergies && ctx.allergies.length > 0) {
    parts.push(`Allergies: ${ctx.allergies.join(', ')}.`);
  }

  if (ctx.priorAssessments && ctx.priorAssessments.length > 0) {
    const list = ctx.priorAssessments
      .map((a, i) => `#${i + 1} ${a.daysAgo} days ago - ${a.symptoms} (${a.risk})`)
      .join('; ');
    parts.push(`Prior assessments: ${list}.`);
  }

  return parts.join(' ').trim();
};

module.exports = {
  getPatientContext,
  buildHistoryText,
};

