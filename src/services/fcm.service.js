import { messaging } from '../config/fcm.js';
import { createLogger } from '../utils/logger.js';
import { readFcmToken } from './database.js';
import config from '../config/env.js';

const logger = createLogger('FCMService');

class FCMService {
  /**
   * Register or update FCM token for a user
   * (Now handled directly via Supabase on client, so this is just a placeholder/backup)
   */
  async registerToken(userId, token, deviceId) {
    try {
      logger.debug(`Registration request received for user ${userId} (Handled via Supabase)`);
      return { success: true };
    } catch (error) {
      logger.error(`Failed to register FCM token for user ${userId}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Send FCM notification to user's devices (Data-only for background processing)
   */
  async sendNotification(userId, messageData) {
    try {
      if (!messaging) {
        logger.warn('FCM not initialized, skipping notification');
        return { success: false, reason: 'FCM not configured' };
      }

      logger.debug(`Sending FCM notification to user ${userId}`, { 
        messageId: messageData.id 
      });

      // Fetch user's FCM tokens from Supabase
      const fcmTokensData = await readFcmToken(userId);
      
      // fcmTokensData is expected to be an array of tokens or a structure containing them
      // Based on database.js implementation, it returns data?.fcmtokens
      let tokens = [];
      if (Array.isArray(fcmTokensData)) {
        tokens = fcmTokensData;
      } else if (fcmTokensData && typeof fcmTokensData === 'object') {
          // If it's a JSONB object/array, handle accordingly
          tokens = Array.isArray(fcmTokensData) ? fcmTokensData : Object.values(fcmTokensData);
      } else if (typeof fcmTokensData === 'string') {
        tokens = [fcmTokensData];
      }

      if (tokens.length === 0) {
        logger.warn(`No FCM tokens found in database for user ${userId}`);
        return { success: false, reason: 'No tokens registered' };
      }

      logger.debug(`Found ${tokens.length} FCM token(s) for user ${userId} from database`);

      // Prepare FCM message data (all values must be strings)
      const data = {};
      if (messageData) {
        Object.keys(messageData).forEach(key => {
          if (messageData[key] !== undefined && messageData[key] !== null) {
            data[key] = String(messageData[key]);
          }
        });
      }

      // FCM Message structure: Data-only for background processing
      let fcmMessage = {
        data: data,
        android: {
          priority: 'high'
        },
        apns: {
          headers: {
            'apns-push-type': 'background',
            'apns-priority': '5' // 5 for background, 10 for alert
          },
          payload: {
            aps: {
              'content-available': 1
            }
          }
        }
      };

      if (config.verbose) {
        logger.debug('Final Data-Only FCM Message payload (template):', { 
          ...fcmMessage, 
          token: 'MASKED' 
        });
      }

      // Send to all devices
      const results = await Promise.allSettled(
        tokens.map(t => {
          const tokenStr = typeof t === 'string' ? t : (t.token || t.fcmToken);
          if (!tokenStr) return Promise.reject(new Error('Invalid token structure'));
          
          const msg = { ...fcmMessage, token: tokenStr };
          return messaging.send(msg);
        })
      );

      // Handle invalid tokens
      const invalidTokens = [];
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          logger.warn(`Failed to send to token:`, result.reason);
        } else {
          logger.debug(`FCM message sent successfully:`, result.value);
        }
      });

      const successCount = results.filter(r => r.status === 'fulfilled').length;
      logger.success(`FCM notification sent to ${successCount}/${tokens.length} device(s)`);

      return {
        success: successCount > 0,
        sent: successCount,
        total: tokens.length
      };
    } catch (error) {
      logger.error(`Failed to send FCM notification to user ${userId}:`, error);
      return { success: false, error: error.message };
    }
  }
}

export default new FCMService();
