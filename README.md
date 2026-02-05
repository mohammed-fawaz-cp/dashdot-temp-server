# DashDot Messaging Server

Lightweight, In-Memory Node.js relay server with Socket.io and FCM integration.

## Features

✅ **Real-time messaging** via Socket.io  
✅ **Offline delivery** via FCM push notifications  
✅ **Dual ACK system** (server-ack + client-ack)  
✅ **In-Memory Operation** (Stateless, no DB required)  
✅ **User presence** tracking (online/offline/last seen)  
✅ **Typing indicators**  
✅ **Read receipts**  

## Prerequisites

- **Node.js** 18+ and npm
- **Firebase** project with FCM enabled ([console.firebase.google.com](https://console.firebase.google.com))

## Quick Start

### 1. Install Dependencies

```bash
cd server
npm install
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and fill in your credentials:

```env
# Server
PORT=3000
VERBOSE=true

# JWT Secret (generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
JWT_SECRET=your-jwt-secret

# App Salt for phone hashing
APP_SALT=your-app-salt

# Firebase (download JSON from Firebase Console > Project Settings > Service Accounts)
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
```

### 3. Add Firebase Credentials

Download your Firebase service account JSON:
1. Go to Firebase Console > Project Settings > Service Accounts
2. Click "Generate New Private Key"
3. Save as `firebase-service-account.json` in the `server` folder

### 4. Start the Server

**Development mode** (with auto-reload):
```bash
npm run dev
```

**Production mode**:
```bash
npm start
```

Server will start on `http://localhost:3000` (or your configured PORT)

## API Endpoints

### REST API

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check & server stats |
| POST | `/api/fcm/register` | Register FCM token (In-Memory) |
| POST | `/api/contacts/sync` | Sync contacts (Disabled in stateless mode) |
| POST | `/api/contacts/hash` | Batch hash phone numbers |
| POST | `/api/contacts/register` | Register user's phone hash (No-op) |
| GET | `/api/presence/:userId` | Get user online status |
| POST | `/api/messages/send` | Send message (HTTP fallback) |

### Socket.io Events

**Client → Server:**
- `send-message` - Send a message
- `client-ack` - Acknowledge message delivery
- `typing` - Typing indicator
- `message-read` - Mark message as read

**Server → Client:**
- `deliver-message` - Deliver message to recipient
- `server-ack` - Acknowledge message received by server
- `user-typing` - User is typing
- `message-read` - Message read by recipient

## Message Flow Example

### 1. Both Users Online

```javascript
// Client A sends message
socket.emit('send-message', {
  recipientId: 'user-b-id',
  message: {
    id: 'msg-123',
    type: 'text',
    content: 'Hello!'
  }
});

// Server immediately sends ACK to Client A
socket.on('server-ack', (data) => {
  // { messageId: 'msg-123', status: 'received', queued: false }
});

// Server delivers to Client B (online)
// Client B receives message
socket.on('deliver-message', (message) => {
  // Display message
  
  // Send client ACK to server
  socket.emit('client-ack', {
    messageId: 'msg-123',
    senderId: 'user-a-id'
  });
});

// Client A receives client ACK (message delivered)
socket.on('client-ack', (data) => {
  // { messageId: 'msg-123', status: 'delivered' }
  // Update UI: show delivered checkmark
});
```

### 2. Recipient Offline

```javascript
// Client A sends message
socket.emit('send-message', {
  recipientId: 'user-b-id',
  message: { id: 'msg-456', content: 'Hi!' }
});

// Server sends ACK (message queued)
socket.on('server-ack', (data) => {
  // { messageId: 'msg-456', status: 'received', queued: true }
});

// Server stores in Supabase message_queue
// Server sends FCM notification to User B

// When User B comes online:
// - Socket connects
// - Server auto-delivers queued messages
// - Client B sends client-ack
// - Server forwards ACK to Client A
```

## Environment Variables

### Required

- `SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key (full permissions)
- `JWT_SECRET` - Secret for JWT validation
- `APP_SALT` - Salt for phone number hashing

### Optional

- `PORT` - Server port (default: 3000)
- `NODE_ENV` - Environment: development/production
- `VERBOSE` - Enable detailed logging (true/false)
- `ALLOWED_ORIGINS` - CORS origins (comma-separated)
- `MESSAGE_RETRY_MAX` - Max retry attempts (default: 3)
- `MESSAGE_QUEUE_INTERVAL_MS` - Queue processing interval (default: 5000)
- `MAX_MESSAGES_PER_MINUTE` - Rate limit (default: 60)
- `MAX_CONTACTS_PER_SYNC` - Max contacts per sync request (default: 1000)

## VERBOSE Mode

The `VERBOSE` environment variable controls logging behavior:

**`VERBOSE=true`** (Development):
- Shows all logs (debug, info, warnings, errors)
- Logs every Socket.io event
- Logs HTTP requests
- Shows startup configuration
- Displays available endpoints

**`VERBOSE=false`** (Production):
- Shows only warnings and errors
- Minimal logging for performance
- Critical issues only

## Deployment

### Option 1: Railway

1. Install Railway CLI: `npm i -g @railway/cli`
2. Login: `railway login`
3. Initialize: `railway init`
4. Add environment variables in Railway dashboard
5. Deploy: `railway up`

### Option 2: Render

1. Connect your GitHub repo to Render
2. Create new Web Service
3. Build command: `npm install`
4. Start command: `npm start`
5. Add environment variables in Render dashboard

### Option 3: AWS/DigitalOcean

1. Set up Node.js server (Ubuntu/Debian)
2. Install Node.js 18+
3. Clone repository
4. Install dependencies: `npm install --production`
5. Set up PM2 for process management:
   ```bash
   npm install -g pm2
   pm2 start src/index.js --name dashdot-server
   pm2 startup
   pm2 save
   ```
6. Configure nginx as reverse proxy (optional)

## Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Set `VERBOSE=false` (or remove for minimal logging)
- [ ] Use strong `JWT_SECRET` and `APP_SALT`
- [ ] Enable Supabase Row Level Security (RLS)
- [ ] Set up HTTPS with SSL certificate
- [ ] Configure firewall (allow only ports 80, 443)
- [ ] Set up monitoring (e.g., PM2, New Relic)
- [ ] Configure log rotation
- [ ] Set appropriate `ALLOWED_ORIGINS`
- [ ] Enable Supabase connection pooling

## Troubleshooting

### FCM not working

- Ensure `firebase-service-account.json` is in the correct path
- Check Firebase console for valid credentials
- Verify FCM tokens are being registered correctly

### Socket.io connection issues

- Check `ALLOWED_ORIGINS` includes your client URL
- Verify client is sending `userId` in handshake query
- Check firewall allows WebSocket connections

### Messages not delivering

- Check user presence in `user_presence` table
- Verify message queue in Supabase
- Check server logs with `VERBOSE=true`

## Architecture

```
┌─────────────┐
│   Client A  │ ◄──┐
└─────────────┘    │
       │           │
       ▼           │
┌─────────────────────┐
│  Socket.io Server   │
│  (Node.js / Relay)  │
└─────────────────────┘
       │           ▲
       ▼           │
┌─────────────┐    │
│   Client B  │────┘
└─────────────┘

       │
       ▼
┌─────────────┐
│  FCM Push   │ (offline clients)
└─────────────┘
```

## License

MIT

## Support

For issues or questions, please create an issue on GitHub.
