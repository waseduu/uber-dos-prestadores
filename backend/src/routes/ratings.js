import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const ratingSchema = z.object({
  service_id: z.string().uuid('ID de serviço inválido'),
  rated_id: z.string().uuid('ID de usuário inválido'),
  score: z.number().int().min(1, 'Mínimo 1 estrela').max(5, 'Máximo 5 estrelas'),
  comment: z.string().max(500).optional().default(''),
});

const router = Router();

router.post('/', authMiddleware, validate(ratingSchema), async (req, res) => {
  const { service_id, rated_id, score, comment } = req.body;

  try {
    const svc = await pool.query(
      'SELECT * FROM services WHERE id = $1',
      [service_id]
    );
    if (svc.rows.length === 0)
      return res.status(404).json({ error: 'Service not found' });
    if (svc.rows[0].status !== 'completed')
      return res.status(400).json({ error: 'Can only rate completed services' });
    if (svc.rows[0].client_id !== req.user.id && svc.rows[0].accepted_by !== req.user.id)
      return res.status(403).json({ error: 'Not part of this service' });

    const existing = await pool.query(
      'SELECT id FROM ratings WHERE service_id = $1',
      [service_id]
    );
    if (existing.rows.length > 0)
      return res.status(409).json({ error: 'Already rated this service' });

    const result = await pool.query(
      `INSERT INTO ratings (service_id, rater_id, rated_id, score, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [service_id, req.user.id, rated_id, score, comment || '']
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/user/:userId', async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      `SELECT r.*, u.name as rater_name
       FROM ratings r
       JOIN users u ON r.rater_id = u.id
       WHERE r.rated_id = $1
       ORDER BY r.created_at DESC`,
      [userId]
    );

    const stats = await pool.query(
      `SELECT COUNT(*)::int as total,
              ROUND(AVG(score)::numeric, 1) as average
       FROM ratings WHERE rated_id = $1`,
      [userId]
    );

    res.json({
      ratings: result.rows,
      stats: stats.rows[0],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
