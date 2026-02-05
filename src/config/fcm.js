import admin from 'firebase-admin';
import config from './env.js';
import logger from '../utils/logger.js';
import { readFileSync, existsSync } from 'fs';

let firebaseApp = null;

try {
  let credential;

  // Try loading from JSON file first
  if (existsSync(config.firebase.serviceAccountPath)) {
    logger.info(`Loading Firebase credentials from: ${config.firebase.serviceAccountPath}`);
    const serviceAccount = JSON.parse(
      readFileSync(config.firebase.serviceAccountPath, 'utf8')
    );
    credential = admin.credential.cert(serviceAccount);
  } 
  // Fallback to environment variables
  else if (config.firebase.projectId && config.firebase.clientEmail && config.firebase.privateKey) {
    logger.info('Loading Firebase credentials from environment variables');
    credential = admin.credential.cert({
      projectId: config.firebase.projectId,
      clientEmail: config.firebase.clientEmail,
      privateKey: config.firebase.privateKey.replace(/\\n/g, '\n')
    });
  } 
  else {
    logger.warn('⚠️  Firebase credentials not found. FCM notifications will be disabled.');
    logger.warn('   Please set FIREBASE_SERVICE_ACCOUNT_PATH or individual Firebase env vars');
  }

  if (credential) {
    firebaseApp = admin.initializeApp({
      credential: credential
    });
    logger.success('Firebase Admin SDK initialized successfully');
  }
} catch (error) {
  logger.error('Failed to initialize Firebase Admin SDK:', error);
  logger.warn('⚠️  FCM notifications will be disabled');
}

export default firebaseApp;
export const messaging = firebaseApp ? admin.messaging() : null;
