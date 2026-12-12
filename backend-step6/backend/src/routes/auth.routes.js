const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const c = require('../controllers/auth.controller');
const { nodeEnv } = require('../config/env');
const s = require('../validators/auth.schemas');

const router = Router();

// Slow down password guessing: 10 attempts per 15 minutes per IP (100 in development)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: nodeEnv === 'production' ? 10 : 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
});

router.post('/register', authLimiter, validate({ body: s.registerSchema }), c.register);
router.post('/login', authLimiter, validate({ body: s.loginSchema }), c.login);
router.post('/forgot-password', authLimiter, validate({ body: s.forgotPasswordSchema }), c.forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: s.resetPasswordSchema }), c.resetPassword);

router.get('/me', authenticate, c.me);
router.patch('/me', authenticate, validate({ body: s.updateProfileSchema }), c.updateProfile);
router.post('/change-password', authenticate, validate({ body: s.changePasswordSchema }), c.changePassword);

// Logout: the token is stored on the client, so the frontend simply deletes it.
router.post('/logout', authenticate, (req, res) => res.json({ message: 'Signed out' }));

module.exports = router;
