import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Validate required environment variables
const requiredEnvVars = [
  'JWT_SECRET',
  'APP_SALT'
];

const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
if (missingVars.length > 0) {
  console.error('❌ Missing required environment variables:', missingVars.join(', '));
  console.error('Please check your .env file');
  process.exit(1);
}

// Configuration object
const config = {
  // Server
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  verbose: process.env.VERBOSE === 'true',
  
  // Firebase
  firebase: {
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || join(__dirname, '../../firebase-service-account.json'),
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY
  },
  
  // Security
  jwtSecret: process.env.JWT_SECRET,
  appSalt: process.env.APP_SALT,
  
  // CORS
  allowedOrigins: process.env.ALLOWED_ORIGINS 
    ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
    : ['http://localhost:3000'],
  
  // Message Queue (In-Memory now, but keeping config for potential future use)
  messageQueue: {
    retryMax: parseInt(process.env.MESSAGE_RETRY_MAX || '3', 10),
    intervalMs: parseInt(process.env.MESSAGE_QUEUE_INTERVAL_MS || '5000', 10)
  },
  
  // Rate Limiting
  rateLimit: {
    maxMessagesPerMinute: parseInt(process.env.MAX_MESSAGES_PER_MINUTE || '60', 10),
    maxContactsPerSync: parseInt(process.env.MAX_CONTACTS_PER_SYNC || '1000', 10)
  }
};

// Startup validation log
if (config.verbose) {
  console.log('🔧 Configuration loaded:');
  console.log(`   Port: ${config.port}`);
  console.log(`   Environment: ${config.nodeEnv}`);
  console.log(`   Verbose: ${config.verbose}`);
  console.log(`   Allowed Origins: ${config.allowedOrigins.join(', ')}`);
}

export default config;
