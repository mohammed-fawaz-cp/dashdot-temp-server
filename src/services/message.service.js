import { createLogger } from '../utils/logger.js';
import fcmService from './fcm.service.js';

const logger = createLogger('MessageService');

// In-memory presence store (resets on server restart)
const presenceStore = new Map(); // userId -> { isOnline, lastSeen, socketId }

class MessageService {
  /**
   * Send a message through the server
   * - Always uses FCM (headless data-only notifications)
   * - No online/offline checking needed
   */
  async sendMessage(senderId, recipientId, encryptedMessage) {
    try {
      logger.debug(`Forwarding encrypted message from ${senderId} to ${recipientId}`);

      // Forward encrypted blob to FCM (server cannot decrypt)
      await fcmService.sendNotification(recipientId, encryptedMessage);

      logger.success(`Encrypted message forwarded via FCM to ${recipientId}`);
      return { success: true, method: 'fcm' };
    } catch (error) {
      logger.error(`Failed to forward message from ${senderId} to ${recipientId}:`, error);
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
