const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { verifyToken, JWT_SECRET } = require('../middleware/auth');
const supabase = require('../db/supabase');

const router = express.Router();

// Usuarios fijos para la demo — no persisten en BD, siempre disponibles
const DEMO_USERS = [
  {
    id: 'demo-suscriptor',
    nombre: 'Marcela Áñez',
    email: 'suscriptor@fan.org',
    password: bcrypt.hashSync('fan2024', 10),
    role: 'suscriptor',
    iniciales: 'MA',
    canal: 'whatsapp',
    telefono: '+591 70123456',
    intereses: ['almendra-chiquitana', 'asai', 'totai'],
    alertasRecibidas: 42,
    creado_en: new Date('2024-01-15').toISOString(),
  },
  {
    id: 'demo-visitante',
    nombre: 'Visitante Demo',
    email: 'visitante@fan.org',
    password: bcrypt.hashSync('fan2024', 10),
    role: 'visitante',
    iniciales: 'VD',
    canal: null,
    telefono: null,
    intereses: [],
    alertasRecibidas: 0,
    creado_en: new Date('2024-03-01').toISOString(),
  },
];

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

function findDemo(identifier) {
  return DEMO_USERS.find(u =>
    u.id === identifier || u.email.toLowerCase() === String(identifier).toLowerCase()
  );
}

// Trae usuario real de Supabase con sus intereses
async function getDbUser(field, value) {
  const { data: user, error } = await supabase
    .from('usuarios')
    .select('*')
    .eq(field, typeof value === 'string' ? value.toLowerCase() : value)
    .single();

  if (error || !user) return null;

  const { data: prefs } = await supabase
    .from('suscriptor_preferencias')
    .select('producto_id')
    .eq('usuario_id', user.id);

  return { ...user, intereses: (prefs || []).map(p => p.producto_id) };
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña requeridos' });
    }

    // Demo primero
    const demo = findDemo(email);
    if (demo) {
      if (!(await bcrypt.compare(password, demo.password))) {
        return res.status(401).json({ error: 'Credenciales incorrectas' });
      }
      return res.json({ token: makeToken(demo), user: safeUser(demo) });
    }

    // Usuario real en Supabase
    const user = await getDbUser('email', email);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }

    res.json({ token: makeToken(user), user: safeUser(user) });
  } catch (e) {
    console.error('[login]', e.message);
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
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const emailLower = email.toLowerCase().trim();

    if (findDemo(emailLower)) {
      return res.status(409).json({ error: 'El email ya está registrado' });
    }

    const existing = await getDbUser('email', emailLower);
    if (existing) {
      return res.status(409).json({ error: 'El email ya está registrado' });
    }

    const iniciales = nombre.trim().split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);

    const { data: newUser, error } = await supabase
      .from('usuarios')
      .insert({
        nombre: nombre.trim(),
        email: emailLower,
        password: await bcrypt.hash(password, 10),
        role: 'visitante',
        iniciales,
        suscrito: false,
      })
      .select()
      .single();

    if (error) {
      console.error('[register]', error.message);
      return res.status(500).json({ error: 'Error al registrar usuario' });
    }

    const user = { ...newUser, intereses: [] };
    res.status(201).json({ token: makeToken(user), user: safeUser(user) });
  } catch (e) {
    console.error('[register]', e.message);
    res.status(500).json({ error: 'Error al registrar usuario' });
  }
});

// GET /api/auth/me
router.get('/me', verifyToken, async (req, res) => {
  const demo = findDemo(req.user.id);
  if (demo) return res.json(safeUser(demo));

  const user = await getDbUser('id', req.user.id);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
  res.json(safeUser(user));
});

// PATCH /api/auth/me — actualizar perfil
router.patch('/me', verifyToken, async (req, res) => {
  // Los usuarios demo no se editan
  const demo = findDemo(req.user.id);
  if (demo) return res.json({ token: makeToken(demo), user: safeUser(demo) });

  const { nombre, canal, intereses, telefono } = req.body;
  const updates = {};
  if (nombre) updates.nombre = nombre.trim();
  if (canal !== undefined) updates.canal = canal;
  if (telefono !== undefined) updates.telefono = telefono;

  if (Object.keys(updates).length > 0) {
    await supabase.from('usuarios').update(updates).eq('id', req.user.id);
  }

  if (intereses !== undefined) {
    await supabase.from('suscriptor_preferencias').delete().eq('usuario_id', req.user.id);
    if (intereses.length > 0) {
      await supabase.from('suscriptor_preferencias').insert(
        intereses.map(pid => ({ usuario_id: req.user.id, producto_id: pid }))
      );
    }
  }

  const user = await getDbUser('id', req.user.id);
  res.json({ token: makeToken(user), user: safeUser(user) });
});

// PATCH /api/auth/me/suscribir — convierte visitante en suscriptor
router.patch('/me/suscribir', verifyToken, async (req, res) => {
  const demo = findDemo(req.user.id);
  if (demo) return res.json({ token: makeToken(demo), user: safeUser(demo) });

  const { canal, intereses } = req.body;

  await supabase.from('usuarios').update({
    role: 'suscriptor',
    suscrito: true,
    suscrito_en: new Date().toISOString(),
    ...(canal ? { canal } : {}),
  }).eq('id', req.user.id);

  if (intereses?.length > 0) {
    await supabase.from('suscriptor_preferencias').delete().eq('usuario_id', req.user.id);
    await supabase.from('suscriptor_preferencias').insert(
      intereses.map(pid => ({ usuario_id: req.user.id, producto_id: pid }))
    );
  }

  const user = await getDbUser('id', req.user.id);
  res.json({ token: makeToken(user), user: safeUser(user) });
});

// PATCH /api/auth/me/baja — dar de baja al suscriptor
router.patch('/me/baja', verifyToken, async (req, res) => {
  const demo = findDemo(req.user.id);
  if (demo) return res.json({ ok: true });

  await supabase.from('usuarios').update({
    role: 'visitante',
    suscrito: false,
    dado_de_baja: true,
  }).eq('id', req.user.id);

  const user = await getDbUser('id', req.user.id);
  res.json({ token: makeToken(user), user: safeUser(user) });
});

// GET /api/auth/usuarios — lista todos (admin/demo)
router.get('/usuarios', verifyToken, async (req, res) => {
  const { data: dbUsers } = await supabase
    .from('usuarios')
    .select('*')
    .order('creado_en', { ascending: false });

  res.json([
    ...DEMO_USERS.map(safeUser),
    ...(dbUsers || []).map(safeUser),
  ]);
});

module.exports = router;
