import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import config from './config/env.js';
import logger from './utils/logger.js';
import socketService from './services/socket.service.js';
import messageService from './services/message.service.js';
import fcmService from './services/fcm.service.js';

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Express app
const app = express();
const httpServer = createServer(app);

// Middleware
app.use(cors({
  origin: config.allowedOrigins,
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files from views directory
app.use('/views', express.static(path.join(__dirname, 'views')));

// Request logging middleware (only in verbose mode)
if (config.verbose) {
  app.use((req, res, next) => {
    logger.debug(`${req.method} ${req.path}`, {
      ip: req.ip,
      body: req.method === 'POST' ? req.body : undefined
    });
    next();
  });
}

// Initialize Socket.io
socketService.initialize(httpServer);

// --- REST API Routes ---

/**
 * OTP Success Page
 * GET /success-otp
 */
app.get('/success-otp', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'success-otp.html'));
});

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    onlineUsers: socketService.getOnlineUsersCount(),
    environment: config.nodeEnv
  };

  if (config.verbose) {
    logger.info('Health check requested', health);
  }

  res.json(health);
});

/**
 * Register FCM token
 * POST /api/fcm/register
 * Body: { userId, token, deviceId }
 */
app.post('/api/fcm/register', async (req, res) => {
  try {
    const { userId, token, deviceId } = req.body;

    if (!userId || !token) {
      return res.status(400).json({
        success: false,
        error: 'userId and token are required'
      });
    }

    const result = await fcmService.registerToken(userId, token, deviceId);
    
    res.json(result);
  } catch (error) {
    logger.error('FCM token registration failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get user presence
 * GET /api/presence/:userId
 */
app.get('/api/presence/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const isOnline = await messageService.isUserOnline(userId);

    res.json({
      success: true,
      userId: userId,
      isOnline: isOnline
    });
  } catch (error) {
    logger.error('Get presence failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Send message via HTTP (fallback if Socket.io not available)
 * POST /api/messages/send
 * Body: { senderId, recipientId, message }
 */
app.post('/api/messages/send', async (req, res) => {
  try {
    const { senderId, recipientId, message } = req.body;

    if (!senderId || !recipientId || !message) {
      return res.status(400).json({
        success: false,
        error: 'senderId, recipientId, and message are required'
      });
    }

    const result = await messageService.sendMessage(
      senderId,
      recipientId,
      message,
      socketService
    );

    res.json(result);
  } catch (error) {
    logger.error('Message send failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Send message ACK via HTTP (for offline/background clients)
 * POST /api/messages/ack
 * Body: { messageId, senderId, recipientId, status }
 */
app.post('/api/messages/ack', (req, res) => {
  try {
    const { messageId, senderId, recipientId, status } = req.body;

    if (!messageId || !senderId || !recipientId) {
      return res.status(400).json({
        success: false,
        error: 'messageId, senderId, and recipientId are required'
      });
    }

    logger.debug(`HTTP ACK received for message ${messageId}`, {
      from: recipientId,
      to: senderId,
      status: status || 'delivered'
    });

    // Forward ACK to original sender via Socket.io
    const delivered = socketService.sendToUser(senderId, 'client-ack', {
      messageId: messageId,
      recipientId: recipientId,
      status: status || 'delivered',
      timestamp: new Date().toISOString()
    });

    res.json({
      success: true,
      forwarded: delivered
    });
  } catch (error) {
    logger.error('ACK forwarding failed:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * 404 handler
 */
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

/**
 * Error handler
 */
app.use((error, req, res, next) => {
  logger.error('Unhandled error:', error);
  
  res.status(500).json({
    success: false,
    error: config.nodeEnv === 'production' 
      ? 'Internal server error' 
      : error.message
  });
});

// --- Background Jobs ---

/**
 * Process message queue periodically
 */
setInterval(() => {
  messageService.processMessageQueue(socketService);
}, config.messageQueue.intervalMs);

logger.debug(`Message queue processor started (interval: ${config.messageQueue.intervalMs}ms)`);

// --- Server Startup ---

httpServer.listen(config.port, () => {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║                                                        ║');
  console.log('║       🚀 DashDot Messaging Server - RUNNING 🚀        ║');
  console.log('║                                                        ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');
  
  logger.success(`Server listening on port ${config.port}`);
  logger.info(`Environment: ${config.nodeEnv}`);
  logger.info(`Verbose mode: ${config.verbose ? 'ENABLED' : 'DISABLED'}`);
  logger.info(`CORS origins: ${config.allowedOrigins.join(', ')}`);
  
  if (config.verbose) {
    console.log('\n📋 Available Endpoints:');
    console.log('   GET  /health');
    console.log('   POST /api/fcm/register');
    console.log('   GET  /api/presence/:userId');
    console.log('   POST /api/messages/send');
    console.log('\n🔌 Socket.io Events:');
    console.log('   Client → Server: send-message, client-ack, typing, message-read');
    console.log('   Server → Client: deliver-message, server-ack, user-typing, message-read');
    console.log('');
  }
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.warn('SIGTERM received, shutting down gracefully...');
  
  httpServer.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.warn('SIGINT received, shutting down gracefully...');
  
  httpServer.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

export default app;
