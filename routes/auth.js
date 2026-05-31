const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { verifyToken, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// In-memory user store — reemplazar con base de datos real en producción
const USERS = [
  {
    id: 1,
    nombre: 'Marcela Áñez',
    email: 'suscriptor@fan.org',
    password: bcrypt.hashSync('fan2024', 10),
    role: 'suscriptor',
    iniciales: 'MA',
    canal: 'whatsapp',
    telefono: '+591 70123456',
    intereses: ['almendra-chiquitana', 'asaí', 'motacú'],
    alertasRecibidas: 42,
    creadoEn: new Date('2024-01-15').toISOString(),
  },
  {
    id: 2,
    nombre: 'Visitante Demo',
    email: 'visitante@fan.org',
    password: bcrypt.hashSync('fan2024', 10),
    role: 'visitante',
    iniciales: 'VD',
    canal: null,
    intereses: [],
    alertasRecibidas: 0,
    creadoEn: new Date('2024-03-01').toISOString(),
  },
];

let nextId = 3;

function makeToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, nombre: user.nombre },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function safeUser(user) {
  const { password: _, ...u } = user;
  return u;
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña requeridos' });
    }

    const user = USERS.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }

    res.json({ token: makeToken(user), user: safeUser(user) });
  } catch (_) {
    res.status(500).json({ error: 'Error al iniciar sesión' });
  }
});

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { nombre, email, password } = req.body;
    if (!nombre || !email || !password) {
      return res.status(400).json({ error: 'Nombre, email y contraseña requeridos' });
    }
    if (USERS.find(u => u.email.toLowerCase() === email.toLowerCase())) {
      return res.status(409).json({ error: 'El email ya está registrado' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const iniciales = nombre.trim().split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);
    const newUser = {
      id: nextId++,
      nombre: nombre.trim(),
      email: email.toLowerCase().trim(),
      password: await bcrypt.hash(password, 10),
      role: 'visitante',
      iniciales,
      canal: null,
      intereses: [],
      alertasRecibidas: 0,
      creadoEn: new Date().toISOString(),
    };

    USERS.push(newUser);
    res.status(201).json({ token: makeToken(newUser), user: safeUser(newUser) });
  } catch (_) {
    res.status(500).json({ error: 'Error al registrar usuario' });
  }
});

// GET /api/auth/me
router.get('/me', verifyToken, (req, res) => {
  const user = USERS.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  res.json(safeUser(user));
});

// PATCH /api/auth/me — actualizar perfil
router.patch('/me', verifyToken, async (req, res) => {
  const user = USERS.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

  const { nombre, canal, intereses, telefono } = req.body;
  if (nombre) user.nombre = nombre.trim();
  if (canal !== undefined) user.canal = canal;
  if (intereses) user.intereses = intereses;
  if (telefono !== undefined) user.telefono = telefono;

  res.json({ token: makeToken(user), user: safeUser(user) });
});

// PATCH /api/auth/me/suscribir — convierte visitante en suscriptor
router.patch('/me/suscribir', verifyToken, (req, res) => {
  const user = USERS.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

  const { canal, intereses } = req.body;
  user.role = 'suscriptor';
  if (canal) user.canal = canal;
  if (intereses) user.intereses = intereses;

  res.json({ token: makeToken(user), user: safeUser(user) });
});

// GET /api/auth/usuarios — lista usuarios (solo para admin/demo)
router.get('/usuarios', verifyToken, (req, res) => {
  res.json(USERS.map(safeUser));
});

module.exports = router;
