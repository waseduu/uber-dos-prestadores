import { Server } from 'socket.io';
import { redis, SERVICE_CHANNEL, CHAT_CHANNEL, LOCATION_CHANNEL } from './redis.js';
import { pool } from './db.js';
import { authSocket } from './middleware/auth.js';

export function setupSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });

  io.use(authSocket);

  io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`[WS] ${user.name} (${user.role}) connected`);

    socket.join(`user:${user.id}`);
    if (user.role === 'provider') {
      socket.join('providers');
    }

    socket.on('accept_service', async (serviceId, callback) => {
      if (user.role !== 'provider') {
        return callback?.({ error: 'Only providers can accept' });
      }

      try {
        const result = await pool.query(
          `UPDATE services
           SET status = 'accepted', accepted_by = $1, accepted_at = NOW(), updated_at = NOW()
           WHERE id = $2 AND status = 'pending'
           RETURNING *`,
          [user.id, serviceId]
        );

        if (result.rows.length === 0) {
          return callback?.({ error: 'Service already taken' });
        }

        const service = result.rows[0];

        io.to(`user:${service.client_id}`).emit('service_accepted', {
          ...service,
          provider_name: user.name,
        });

        io.to('providers').emit('service_taken', { id: serviceId });

        callback?.(null, service);
      } catch (err) {
        callback?.({ error: err.message });
      }
    });

    socket.on('update_location', async (data) => {
      const { lat, lng, service_id } = data;
      if (!lat || !lng) return;

      await pool.query(
        'UPDATE users SET lat = $1, lng = $2 WHERE id = $3',
        [lat, lng, user.id]
      );

      if (service_id) {
        const svc = await pool.query(
          'SELECT client_id FROM services WHERE id = $1',
          [service_id]
        );
        if (svc.rows.length > 0) {
          io.to(`user:${svc.rows[0].client_id}`).emit('provider_location', {
            provider_id: user.id,
            provider_name: user.name,
            lat,
            lng,
            service_id,
          });
        }
      }
    });

    socket.on('chat_send', async (data) => {
      const { service_id, content } = data;
      if (!service_id || !content) return;

      try {
        const result = await pool.query(
          `INSERT INTO messages (service_id, sender_id, content)
           VALUES ($1, $2, $3)
           RETURNING *`,
          [service_id, user.id, content]
        );

        const msg = {
          ...result.rows[0],
          sender_name: user.name,
          sender_role: user.role,
        };

        const svc = await pool.query(
          'SELECT client_id, accepted_by FROM services WHERE id = $1',
          [service_id]
        );
        if (svc.rows.length > 0) {
          const { client_id, accepted_by } = svc.rows[0];
          io.to(`user:${client_id}`).emit('chat_message', msg);
          if (accepted_by) {
            io.to(`user:${accepted_by}`).emit('chat_message', msg);
          }
        }
      } catch (err) {
        console.error('Chat error:', err.message);
      }
    });

    socket.on('disconnect', () => {
      console.log(`[WS] ${user.name} disconnected`);
    });
  });

  // Single Redis subscriber for broadcasting
  const sub = redis.duplicate();
  sub.subscribe(SERVICE_CHANNEL, CHAT_CHANNEL, LOCATION_CHANNEL);

  sub.on('message', (channel, message) => {
    const data = JSON.parse(message);

    switch (channel) {
      case SERVICE_CHANNEL:
        io.to('providers').emit('new_service', data);
        break;

      case CHAT_CHANNEL:
        if (data.service_id) {
          io.to(`user:${data.client_id}`).emit('chat_message', data);
          if (data.accepted_by) {
            io.to(`user:${data.accepted_by}`).emit('chat_message', data);
          }
        }
        break;

      case LOCATION_CHANNEL:
        io.emit('location_update', data);
        break;
    }
  });

  return io;
}
