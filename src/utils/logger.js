import config from '../config/env.js';

/**
 * Logger utility that respects VERBOSE environment variable
 * - If VERBOSE=true: Shows all logs (debug, info, warn, error)
 * - If VERBOSE=false: Shows only errors and warnings
 */
class Logger {
  constructor(context = 'App') {
    this.context = context;
  }

  _getTimestamp() {
    return new Date().toISOString();
  }

  _formatMessage(level, message, data) {
    const timestamp = this._getTimestamp();
    const prefix = `[${timestamp}] [${level}] [${this.context}]`;
    
    if (data) {
      return `${prefix} ${message} ${JSON.stringify(data)}`;
    }
    return `${prefix} ${message}`;
  }

  /**
   * Debug level - only shows when VERBOSE=true
   */
  debug(message, data = null) {
    if (config.verbose) {
      console.log(this._formatMessage('DEBUG', message, data));
    }
  }

  /**
   * Info level - only shows when VERBOSE=true
   */
  info(message, data = null) {
    if (config.verbose) {
      console.log(this._formatMessage('INFO', message, data));
    }
  }

  /**
   * Warning level - always shows
   */
  warn(message, data = null) {
    console.warn(this._formatMessage('WARN', message, data));
  }

  /**
   * Error level - always shows
   */
  error(message, error = null) {
    if (error instanceof Error) {
      console.error(this._formatMessage('ERROR', message, {
        message: error.message,
        stack: config.verbose ? error.stack : undefined
      }));
    } else {
      console.error(this._formatMessage('ERROR', message, error));
    }
  }

  /**
   * Success - only shows when VERBOSE=true
   */
  success(message, data = null) {
    if (config.verbose) {
      console.log(this._formatMessage('✓ SUCCESS', message, data));
    }
  }

  /**
   * Socket event logging - only when VERBOSE=true
   */
  socket(event, userId, data = null) {
    if (config.verbose) {
      console.log(this._formatMessage('SOCKET', `${event} (User: ${userId})`, data));
    }
  }
}

// Factory function to create logger instances
export const createLogger = (context) => new Logger(context);

// Default logger
export default new Logger('Server');
