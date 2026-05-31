const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'fan-dev-secret-key';

function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Token de acceso requerido' });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (_) {
    return res.status(403).json({ error: 'Token inválido o expirado' });
  }
}

function requireSuscriptor(req, res, next) {
  if (!req.user || req.user.role !== 'suscriptor') {
    return res.status(403).json({ error: 'Esta función es exclusiva para suscriptores' });
  }
  next();
}

function optionalToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (token) {
    try { req.user = jwt.verify(token, JWT_SECRET); } catch (_) {}
  }
  next();
}

module.exports = { verifyToken, requireSuscriptor, optionalToken, JWT_SECRET };
