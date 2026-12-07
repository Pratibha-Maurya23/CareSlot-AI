const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const logger = require('../utils/logger');

// Helper: generate JWT token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

// Helper: cookie configuration for auth token
const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
});

// Helper: format patient response (all health fields)
const formatPatient = (p) => ({
  id: p._id,
  patientId: p.patientId,
  name: p.name,
  email: p.email,
  role: 'patient',
  phone: p.phone,
  age: p.age,
  height: p.height,
  weight: p.weight,
  bloodGroup: p.bloodGroup,
  gender: p.gender,
  conditions: p.conditions,
  medications: p.medications,
  allergies: p.allergies,
  address: p.address,
  priority: p.priority,
  status: p.status,
});

// Helper: format doctor response
const formatDoctor = (d) => ({
  id: d._id,
  doctorId: d.doctorId,
  name: d.name,
  email: d.email,
  role: d.role || 'doctor',
  specialization: d.specialization,
  phone: d.phone,
  qualification: d.qualification,
  experience: d.experience,
  department: d.department,
  consultationFee: d.consultationFee,
  bio: d.bio,
  rating: d.rating,
});

// @desc    Register a new patient
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const {
      name, email, password,
      age, height, weight, bloodGroup, gender,
      conditions, medications, allergies, address, phone,
    } = req.body;

    // Check if patient already exists
    const existing = await Patient.findOne({ email });
    if (existing) {
      logger.warn('Patient registration failed: email already exists');
      return res.status(400).json({ success: false, message: 'Email already registered.' });
    }

    // Create patient in patients collection
    const patient = await Patient.create({
      name, email, password,
      age: age || '',
      height: height || '',
      weight: weight || '',
      bloodGroup: bloodGroup || '',
      gender: gender || '',
      conditions: conditions || [],
      medications: medications || '',
      allergies: allergies || '',
      address: address || '',
      phone: phone || '',
    });

    const token = generateToken(patient._id);
    res.cookie('token', token, getCookieOptions());

    logger.info(`New patient registered: ID ${patient._id}`);

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user: formatPatient(patient),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Register a new doctor
// @route   POST /api/auth/register-doctor
// @access  Public
const registerDoctor = async (req, res, next) => {
  try {
    const {
      name, email, password, phone,
      specialization, qualification, experience, department, consultationFee
    } = req.body;

    // Check if doctor already exists
    const existing = await Doctor.findOne({ email });
    if (existing) {
      logger.warn('Doctor registration failed: email already exists');
      return res.status(400).json({ success: false, message: 'Email already registered.' });
    }

    // Create doctor in doctors collection
    const doctor = await Doctor.create({
      name, email, password, phone,
      specialization,
      qualification: qualification || '',
      experience: experience || 0,
      department: department || '',
      consultationFee: consultationFee || 500,
    });

    const token = generateToken(doctor._id);
    res.cookie('token', token, getCookieOptions());

    logger.info(`New doctor registered: ID ${doctor._id}`);

    res.status(201).json({
      success: true,
      message: 'Doctor account created successfully.',
      token,
      user: formatDoctor(doctor),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login (Patient or Doctor)
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password.' });
    }

    // ── Check Patient ──────────────────────────────────────────────────
    const patient = await Patient.findOne({ email }).select('+password');
    if (patient) {
      const isMatch = await patient.matchPassword(password);
      if (isMatch) {
        if (!patient.isActive) {
          logger.warn(`Login rejected: patient account deactivated (ID: ${patient._id})`);
          return res.status(401).json({ success: false, message: 'Account has been deactivated.' });
        }
        const token = generateToken(patient._id);
        res.cookie('token', token, getCookieOptions());
        logger.info(`Patient logged in: ID ${patient._id}`);
        return res.json({
          success: true,
          message: 'Login successful.',
          token,
          user: formatPatient(patient),
        });
      }
    }

    // ── Check Doctor ───────────────────────────────────────────────────
    const doctor = await Doctor.findOne({ email }).select('+password');
    if (doctor) {
      const isMatch = await doctor.matchPassword(password);
      if (isMatch) {
        if (!doctor.isActive) {
          logger.warn(`Login rejected: doctor account deactivated (ID: ${doctor._id})`);
          return res.status(401).json({ success: false, message: 'Doctor account deactivated.' });
        }
        const token = generateToken(doctor._id);
        res.cookie('token', token, getCookieOptions());
        logger.info(`Doctor logged in: ID ${doctor._id}`);
        return res.json({
          success: true,
          message: 'Login successful (Doctor Access).',
          token,
          user: formatDoctor(doctor),
        });
      }
    }

    // ── Check Admin / System User ──────────────────────────────────────
    const systemUser = await User.findOne({ email }).select('+password');
    if (systemUser) {
      const isMatch = await systemUser.matchPassword(password);
      if (isMatch) {
        const token = generateToken(systemUser._id);
        res.cookie('token', token, getCookieOptions());
        logger.info(`Admin logged in: ID ${systemUser._id}`);
        return res.json({
          success: true,
          message: 'Login successful (Admin Access).',
          token,
          user: {
            id: systemUser._id,
            name: systemUser.name,
            email: systemUser.email,
            role: systemUser.role || 'admin',
          },
        });
      }
    }

    logger.warn('Failed login attempt');
    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user / clear cookie
// @route   POST /api/auth/logout
// @access  Public
const logout = async (req, res) => {
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0),
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
  });
  logger.info('User logged out / cookie cleared');
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
};

// @desc    Get current logged-in user
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  const u = req.user;

  if (u.role === 'doctor') {
    return res.json({
      success: true,
      user: formatDoctor(u)
    });
  }

  res.json({
    success: true,
    user: formatPatient(u)
  });
};


const FORGOT_PASSWORD_MSG = 'If an account exists, a reset link has been sent';
const RESET_INVALID_MSG = 'Reset link is invalid or has expired';

// Helper: send password reset email (or dev console fallback)
const sendResetEmail = async (toEmail, resetUrl) => {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;

  if (!SMTP_HOST || !SMTP_HOST.trim()) {
    if (process.env.NODE_ENV === 'development') {
      console.log(`Password reset link (dev): ${resetUrl}`);
    } else {
      logger.error('Password reset email not sent: SMTP configuration missing');
    }
    return;
  }

  const port = Number(SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    ...(SMTP_USER && SMTP_PASS ? { auth: { user: SMTP_USER, pass: SMTP_PASS } } : {}),
  });

  await transporter.sendMail({
    from: MAIL_FROM || SMTP_USER || 'no-reply@careslot.ai',
    to: toEmail,
    subject: 'CareSlot AI — Password Reset',
    text: `You requested a password reset. Open this link within 15 minutes:\n\n${resetUrl}\n\nIf you did not request this, please ignore this email.`,
    html: `<p>You requested a password reset. Click the link below within 15 minutes:</p><p><a href="${resetUrl}">Reset Password</a></p><p>If you did not request this, please ignore this email.</p>`,
  });
};

// @desc    Request password reset link
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res, next) => {
  try {
    const rawEmail = req.body?.email;
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';

    if (email) {
      const account =
        (await Patient.findOne({ email })) ||
        (await Doctor.findOne({ email })) ||
        (await User.findOne({ email }));

      if (account) {
        const token = crypto.randomBytes(32).toString('hex');
        account.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
        account.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
        await account.save();

        const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');
        const resetUrl = `${clientUrl}/reset-password?token=${token}`;

        try {
          await sendResetEmail(account.email, resetUrl);
        } catch (mailErr) {
          logger.error(`Password reset email delivery failed: code=${mailErr.code || 'UNKNOWN'}`);
        }
      }
    }

    return res.status(200).json({ success: true, message: FORGOT_PASSWORD_MSG });
  } catch (error) {
    next(error);
  }
};

// @desc    Reset password with valid single-use token
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body || {};

    if (!token || typeof token !== 'string') {
      return res.status(400).json({ success: false, message: RESET_INVALID_MSG });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const query = {
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    };

    const account =
      (await Patient.findOne(query).select('+resetPasswordToken +resetPasswordExpires')) ||
      (await Doctor.findOne(query).select('+resetPasswordToken +resetPasswordExpires')) ||
      (await User.findOne(query).select('+resetPasswordToken +resetPasswordExpires'));

    if (!account) {
      logger.warn('Password reset rejected: invalid or expired token');
      return res.status(400).json({ success: false, message: RESET_INVALID_MSG });
    }

    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      !/[a-zA-Z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters and contain at least one letter and one number.',
      });
    }

    account.password = password;
    account.resetPasswordToken = undefined;
    account.resetPasswordExpires = undefined;
    await account.save();

    logger.info(`Password reset completed: ID ${account._id}`);
    return res.status(200).json({ success: true, message: 'Password has been reset successfully.' });
  } catch (error) {
    next(error);
  }
};

module.exports = { register, registerDoctor, login, logout, getMe, forgotPassword, resetPassword };
