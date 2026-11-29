const fs = require('fs');
const path = require('path');

// Ensure logs directory exists
const logsDir = path.join(__dirname, '..', 'logs');
if (!fs.existsSync(logsDir)) {
  try {
    fs.mkdirSync(logsDir, { recursive: true });
  } catch (err) {
    console.error('Failed to create logs directory:', err.message);
  }
}

const appLogPath = path.join(logsDir, 'app.log');
const errorLogPath = path.join(logsDir, 'error.log');
const agentLogPath = path.join(logsDir, 'agent.log');

const MAX_LOG_SIZE = 5 * 1024 * 1024; // 5 MB
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

const getConsoleLevel = () => {
  const envLevel = String(process.env.LOG_CONSOLE_LEVEL || 'warn').toLowerCase();
  return Object.prototype.hasOwnProperty.call(LEVELS, envLevel) ? LEVELS[envLevel] : LEVELS.warn;
};

const shouldLogConsole = (level) => LEVELS[level] <= getConsoleLevel();

const formatTimestamp = () => new Date().toISOString();

const appendToFile = (filePath, line) => {
  try {
    if (fs.existsSync(filePath)) {
      const { size } = fs.statSync(filePath);
      if (size >= MAX_LOG_SIZE) {
        const backupPath = `${filePath}.1`;
        if (fs.existsSync(backupPath)) {
          fs.unlinkSync(backupPath);
        }
        fs.renameSync(filePath, backupPath);
      }
    }
    fs.appendFileSync(filePath, line + '\n', 'utf8');
  } catch (err) {
    console.error('Failed to write to log file:', err.message);
  }
};

const formatMeta = (meta) =>
  meta ? ` | ${typeof meta === 'object' ? JSON.stringify(meta) : meta}` : '';

const logger = {
  info: (message, meta = '') => {
    const metaStr = formatMeta(meta);
    const logLine = `[${formatTimestamp()}] [INFO]: ${message}${metaStr}`;
    if (shouldLogConsole('info')) {
      console.log(`\x1b[36m[INFO]\x1b[0m ${message}${metaStr}`);
    }
    appendToFile(appLogPath, logLine);
  },

  warn: (message, meta = '') => {
    const metaStr = formatMeta(meta);
    const logLine = `[${formatTimestamp()}] [WARN]: ${message}${metaStr}`;
    if (shouldLogConsole('warn')) {
      console.warn(`\x1b[33m[WARN]\x1b[0m ${message}${metaStr}`);
    }
    appendToFile(appLogPath, logLine);
  },

  error: (message, error = '') => {
    const errDetails =
      error instanceof Error
        ? error.stack || error.message
        : typeof error === 'object' && error !== null
        ? JSON.stringify(error)
        : error;
    const errStr = errDetails ? ` | Details: ${errDetails}` : '';
    const logLine = `[${formatTimestamp()}] [ERROR]: ${message}${errStr}`;
    if (shouldLogConsole('error')) {
      console.error(`\x1b[31m[ERROR]\x1b[0m ${message}${errStr}`);
    }
    appendToFile(appLogPath, logLine);
    appendToFile(errorLogPath, logLine);
  },

  agent: (message, meta = '') => {
    const metaStr = formatMeta(meta);
    const logLine = `[${formatTimestamp()}] [AGENT]: ${message}${metaStr}`;
    if (shouldLogConsole('info')) {
      console.log(`\x1b[35m[AGENT]\x1b[0m ${message}${metaStr}`);
    }
    appendToFile(agentLogPath, logLine);
  },

  http: (req, res, durationMs) => {
    const status = res.statusCode;
    const durStr = durationMs !== undefined ? `${durationMs}ms` : '';
    const urlPath = (req.originalUrl || req.url || '').split('?')[0];
    const logLine = `[${formatTimestamp()}] [HTTP]: ${req.method} ${urlPath} ${status} ${durStr}`;
    appendToFile(appLogPath, logLine);
  },

  debug: (message, meta = '') => {
    if (shouldLogConsole('debug')) {
      const metaStr = formatMeta(meta);
      console.log(`\x1b[90m[DEBUG]\x1b[0m ${message}${metaStr}`);
    }
  },
};

module.exports = logger;
