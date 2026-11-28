import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';
import { getProfile, saveProfile } from '../controllers/profile.controller';
import { getMetrics } from '../controllers/metrics.controller';

export const profileRoutes = Router();

profileRoutes.get('/profile', requireAuth, getProfile);
profileRoutes.put('/profile', requireAuth, saveProfile);
profileRoutes.get('/metrics', requireAuth, getMetrics);
