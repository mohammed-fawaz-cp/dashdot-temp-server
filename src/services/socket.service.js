import { Server } from 'socket.io';
import { createLogger } from '../utils/logger.js';
import messageService from './message.service.js';
import config from '../config/env.js';

const logger = createLogger('SocketService');

class SocketService {
  constructor() {
    this.io = null;
    this.userSockets = new Map(); // userId -> Set of socket IDs
  }

  /**
   * Initialize Socket.io server
   */
  initialize(httpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: config.allowedOrigins,
        methods: ['GET', 'POST'],
        credentials: true
      },
      pingTimeout: 60000,
      pingInterval: 25000
    });

    this.setupEventHandlers();
    logger.success('Socket.io initialized');

    return this.io;
  }

  /**
   * Setup Socket.io event handlers
   */
  setupEventHandlers() {
    this.io.on('connection', async (socket) => {
      logger.socket('connection', socket.handshake.query.userId || 'unknown');

      // Authenticate user
      const userId = await this.authenticateSocket(socket);
      if (!userId) {
        logger.warn('Socket authentication failed, disconnecting');
        socket.disconnect();
        return;
      }

      // Store socket mapping
      if (!this.userSockets.has(userId)) {
        this.userSockets.set(userId, new Set());
      }
      this.userSockets.get(userId).add(socket.id);

      // Update user presence to online
      await messageService.updateUserPresence(userId, true, socket.id);

      // Join user-specific room
      socket.join(`user:${userId}`);

      logger.success(`User ${userId} connected (Socket: ${socket.id})`);

      // Deliver queued messages
      await messageService.deliverQueuedMessages(userId, this);

      // --- Event Handlers ---

      /**
       * Send message event
       */
      socket.on('send-message', async (data) => {
        try {
          logger.socket('send-message', userId, {
            to: data.recipientId,
            messageId: data.message.id
          });

          const { recipientId, message } = data;

          // Send message through message service
          const result = await messageService.sendMessage(
            userId,
            recipientId,
            message,
            this
          );

          // Send server ACK back to sender
          socket.emit('server-ack', {
            messageId: message.id,
            status: result.success ? 'received' : 'failed',
            queued: result.queued || false,
            timestamp: new Date().toISOString()
          });

          logger.debug(`Server ACK sent for message ${message.id}`);
        } catch (error) {
          logger.error('send-message error:', error);
          socket.emit('server-ack', {
            messageId: data.message?.id,
            status: 'failed',
            error: error.message
          });
        }
      });

      /**
       * Client ACK - recipient confirms message delivery
       */
      socket.on('client-ack', async (data) => {
        try {
          logger.socket('client-ack', userId, {
            messageId: data.messageId,
            from: data.senderId
          });

          const { messageId, senderId } = data;

          // Forward client ACK to original sender
          this.sendToUser(senderId, 'client-ack', {
            messageId: messageId,
            recipientId: userId,
            status: 'delivered',
            timestamp: new Date().toISOString()
          });

          logger.debug(`Client ACK forwarded to sender ${senderId}`);
        } catch (error) {
          logger.error('client-ack error:', error);
        }
      });

      /**
       * Typing indicator
       */
      socket.on('typing', (data) => {
        logger.socket('typing', userId, { to: data.recipientId });

        this.sendToUser(data.recipientId, 'user-typing', {
          userId: userId,
          isTyping: data.isTyping
        });
      });

      /**
       * Message read receipt
       */
      socket.on('message-read', (data) => {
        logger.socket('message-read', userId, {
          messageId: data.messageId,
          from: data.senderId
        });

        this.sendToUser(data.senderId, 'message-read', {
          messageId: data.messageId,
          readBy: userId,
          timestamp: new Date().toISOString()
        });
      });

      /**
       * Disconnect event
       */
      socket.on('disconnect', async () => {
        logger.socket('disconnect', userId);

        // Remove socket from mapping
        const userSocketSet = this.userSockets.get(userId);
        if (userSocketSet) {
          userSocketSet.delete(socket.id);
          
          // If no more sockets for this user, mark as offline
          if (userSocketSet.size === 0) {
            this.userSockets.delete(userId);
            await messageService.updateUserPresence(userId, false);
            logger.info(`User ${userId} marked offline`);
          } else {
            logger.debug(`User ${userId} still has ${userSocketSet.size} connection(s)`);
          }
        }
      });
    });
  }

  /**
   * Authenticate socket connection
   * TODO: Implement proper JWT validation
   */
  async authenticateSocket(socket) {
    try {
      // Get userId from query parameters
      const userId = socket.handshake.query.userId;
      
      if (!userId) {
        logger.warn('No userId provided in socket handshake');
        return null;
      }

      // TODO: Validate JWT token
      // const token = socket.handshake.auth.token;
      // const decoded = jwt.verify(token, config.jwtSecret);

      return userId;
    } catch (error) {
      logger.error('Socket authentication error:', error);
      return null;
    }
  }

  /**
   * Send event to specific user (all their sockets)
   */
  sendToUser(userId, event, data) {
    try {
      const socketIds = this.userSockets.get(userId);
      
      if (!socketIds || socketIds.size === 0) {
        logger.debug(`User ${userId} not connected, cannot send event ${event}`);
        return false;
      }

      this.io.to(`user:${userId}`).emit(event, data);
      logger.debug(`Event "${event}" sent to user ${userId} (${socketIds.size} socket(s))`);
      
      return true;
    } catch (error) {
      logger.error(`Failed to send to user ${userId}:`, error);
      return false;
    }
  }

  /**
   * Broadcast to all connected clients
   */
  broadcast(event, data) {
    try {
      this.io.emit(event, data);
      logger.debug(`Broadcast event: ${event}`);
    } catch (error) {
      logger.error('Broadcast error:', error);
    }
  }

  /**
   * Get online users count
   */
  getOnlineUsersCount() {
    return this.userSockets.size;
  }
}

export default new SocketService();
