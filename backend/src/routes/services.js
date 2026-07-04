import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { redis, SERVICE_CHANNEL } from '../redis.js';
import { authMiddleware } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const createSchema = z.object({
  title: z.string().min(3, 'Título deve ter no mínimo 3 caracteres').max(255),
  description: z.string().max(1000).optional().default(''),
  lat: z.number().min(-90).max(90).optional().default(0),
  lng: z.number().min(-180).max(180).optional().default(0),
});

const statusSchema = z.object({
  status: z.enum(['in_progress', 'completed', 'cancelled']),
});

const router = Router();

router.get('/', authMiddleware, async (req, res) => {
  const { role, id } = req.user;
  try {
    let result;
    if (role === 'client') {
      result = await pool.query(
        `SELECT s.*, u.name as accepted_name
         FROM services s
         LEFT JOIN users u ON s.accepted_by = u.id
         WHERE s.client_id = $1
         ORDER BY s.created_at DESC`,
        [id]
      );
    } else {
      result = await pool.query(
        `SELECT s.*, u.name as client_name
         FROM services s
         JOIN users u ON s.client_id = u.id
         WHERE s.accepted_by = $1 OR s.status = 'pending'
         ORDER BY s.created_at DESC`,
        [id]
      );
    }
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', authMiddleware, validate(createSchema), async (req, res) => {
  if (req.user.role !== 'client')
    return res.status(403).json({ error: 'Only clients can create services' });

  const { title, description, lat, lng } = req.body;

  try {
    const result = await pool.query(
      `INSERT INTO services (client_id, title, description, lat, lng)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user.id, title, description || '', lat || 0, lng || 0]
    );

    const service = { ...result.rows[0], client_name: req.user.name };
    redis.publish(SERVICE_CHANNEL, JSON.stringify(service));

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/accept', authMiddleware, async (req, res) => {
  if (req.user.role !== 'provider')
    return res.status(403).json({ error: 'Only providers can accept services' });

  const { id } = req.params;
  try {
    const result = await pool.query(
      `UPDATE services
       SET status = 'accepted', accepted_by = $1, accepted_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND status = 'pending'
       RETURNING *`,
      [req.user.id, id]
    );

    if (result.rows.length === 0) {
      const check = await pool.query('SELECT status FROM services WHERE id = $1', [id]);
      if (check.rows.length === 0)
        return res.status(404).json({ error: 'Service not found' });
      return res.status(409).json({ error: 'Service already accepted or unavailable' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/status', authMiddleware, validate(statusSchema), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validTransitions = {
    'accepted': ['in_progress'],
    'in_progress': ['completed'],
  };

  try {
    const current = await pool.query('SELECT * FROM services WHERE id = $1', [id]);
    if (current.rows.length === 0)
      return res.status(404).json({ error: 'Service not found' });

    const svc = current.rows[0];
    if (svc.accepted_by !== req.user.id && svc.client_id !== req.user.id)
      return res.status(403).json({ error: 'Not authorized' });

    if (svc.status === 'pending' && status !== 'cancelled')
      return res.status(400).json({ error: 'Cannot transition from pending' });

    if (status === 'cancelled' && svc.client_id !== req.user.id)
      return res.status(403).json({ error: 'Only client can cancel' });

    const allowed = validTransitions[svc.status];
    if (allowed && !allowed.includes(status))
      return res.status(400).json({ error: `Cannot transition from ${svc.status} to ${status}` });

    const result = await pool.query(
      `UPDATE services SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, id]
    );

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
