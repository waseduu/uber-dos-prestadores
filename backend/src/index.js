import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import dotenv from 'dotenv';
dotenv.config();

import { pool } from './db.js';
import { redis } from './redis.js';
import { setupSocket } from './socket.js';
import authRoutes from './routes/auth.js';
import servicesRoutes from './routes/services.js';
import ratingsRoutes from './routes/ratings.js';

const app = express();
const httpServer = createServer(app);
const io = setupSocket(httpServer);

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/ratings', ratingsRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down...');
  await pool.end();
  redis.quit();
  process.exit(0);
});
