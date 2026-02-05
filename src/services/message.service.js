import { createLogger } from '../utils/logger.js';
import fcmService from './fcm.service.js';

const logger = createLogger('MessageService');

// In-memory presence store (resets on server restart)
const presenceStore = new Map(); // userId -> { isOnline, lastSeen, socketId }

class MessageService {
  /**
   * Send a message through the server
   * - If recipient is online: deliver via Socket.io
   * - If recipient is offline: try to send via FCM
   */
  async sendMessage(senderId, recipientId, messageData, socketService) {
    try {
      logger.debug(`Processing message from ${senderId} to ${recipientId}`, {
        messageId: messageData.id,
        type: messageData.type
      });

      // Check if recipient is online
      const isOnline = await this.isUserOnline(recipientId);

      if (isOnline) {
        // Recipient is online - send via Socket.io
        logger.debug(`Recipient ${recipientId} is online, sending via Socket`);
        
        const delivered = socketService.sendToUser(recipientId, 'deliver-message', {
          ...messageData,
          senderId: senderId
        });

        if (delivered) {
          logger.success(`Message delivered to online user ${recipientId}`);
          return { success: true, method: 'socket', queued: false };
        } else {
          // Socket delivery failed, try FCM
          logger.warn(`Socket delivery failed for ${recipientId}, attempting FCM`);
          await fcmService.sendNotification(recipientId, {
            ...messageData,
            senderId: senderId
          });
          return { success: true, method: 'fcm', queued: false };
        }
      } else {
        // Recipient is offline - send FCM
        logger.debug(`Recipient ${recipientId} is offline, attempting FCM`);
        
        await fcmService.sendNotification(recipientId, {
          ...messageData,
          senderId: senderId
        });

        return { success: true, method: 'fcm', queued: false };
      }
    } catch (error) {
      logger.error(`Failed to send message from ${senderId} to ${recipientId}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Queue a message for offline delivery
   * (Disabled in Serverless Mode)
   */
  async queueMessage(senderId, recipientId, messageData) {
    // In serverless mode, we rely on Supabase directly or FCM.
    // We do NOT store messages in this Node.js relay.
    logger.debug('Queueing skipped (Stateless Server Mode)');
    return { success: true };
  }

  /**
   * Deliver queued messages to a user
   * (Disabled in Serverless Mode)
   */
  async deliverQueuedMessages(userId, socketService) {
    return { delivered: 0 };
  }

  /**
   * Check if user is online
   */
  async isUserOnline(userId) {
    const presence = presenceStore.get(userId);
    return presence?.isOnline || false;
  }

  /**
   * Update user online status
   */
  async updateUserPresence(userId, isOnline, socketId = null) {
    try {
      presenceStore.set(userId, {
        isOnline,
        lastSeen: new Date().toISOString(),
        socketId: isOnline ? socketId : null
      });

      logger.debug(`User ${userId} presence updated: ${isOnline ? 'online' : 'offline'}`);
      return { success: true };
    } catch (error) {
      logger.error(`Failed to update presence for user ${userId}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Process message queue
   * (Disabled in Serverless Mode)
   */
  async processMessageQueue(socketService) {
    // No-op
  }
}

export default new MessageService();
