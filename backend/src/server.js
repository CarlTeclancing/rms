import { isAllowedOrigin } from './config/origins.js';
import { env } from './config/env.js';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { Server } from 'socket.io';
import { initRealtime } from './services/realtime.service.js';
import { generateDueChopPassOrders } from './services/chopPass.service.js';

const server = app.listen(env.port, () => {
  console.log(`Restaurant Management System API running on port ${env.port}`);
});

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error('Socket origin not allowed'));
    },
    credentials: true
  }
});

initRealtime(server, { io });

const chopPassTimer = setInterval(() => {
  generateDueChopPassOrders().catch(error => console.error('ChopPass scheduling failed:', error));
}, 60 * 60 * 1000);
chopPassTimer.unref();
generateDueChopPassOrders().catch(error => console.error('ChopPass scheduling failed:', error));

const shutdown = async () => {
  clearInterval(chopPassTimer);
  await prisma.$disconnect();
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
