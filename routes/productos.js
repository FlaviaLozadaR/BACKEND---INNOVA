// Rutas CRUD catálogo de productos — Plataforma FAN (persistencia Supabase)
const express = require('express');
const supabase = require('../db/supabase');
const { PRODUCTS } = require('../data/products');

const router = express.Router();

function toRow(p) {
  return {
    id: p.id,
    nombre: p.nombre,
    cientifico: p.cientifico || '',
    tipo: p.tipo || '',
    categoria: p.categoria || '',
    meses_temporada: p.m ?? p.meses_temporada ?? [],
    cosecha: p.cosecha || '',
    origen: p.origen || 'chiquitania',
    regiones: p.regiones || [],
    descripcion: p.desc ?? p.descripcion ?? '',
    usos: p.usos || [],
    presentaciones: p.presentaciones || [],
    fuente: p.fuente || '',
    color: p.color || '#2D6A4F',
    activo: p.activo !== false,
  };
}

function fromRow(row) {
  return {
    ...row,
    m: row.meses_temporada,
    desc: row.descripcion,
  };
}

async function seedIfEmpty() {
  try {
    const { count } = await supabase
      .from('productos')
      .select('*', { count: 'exact', head: true });

    if (count > 0) return;

    const rows = PRODUCTS.map(toRow);
    await supabase.from('productos').insert(rows);
    console.log('[productos] Seed inicial completado —', rows.length, 'productos insertados');
  } catch (err) {
    console.error('[productos] Error en seed:', err.message);
  }
}

// GET /api/productos
router.get('/', async (req, res) => {
  try {
    await seedIfEmpty();
    const { q } = req.query;

    let query = supabase.from('productos').select('*').order('nombre');
    if (q) query = query.ilike('nombre', `%${q}%`);

    const { data, error } = await query;
    if (error) throw error;

    res.json({ total: data.length, productos: data.map(fromRow) });
  } catch (err) {
    console.error('[productos GET /]', err.message);
    res.status(500).json({ error: 'Error al obtener productos' });
  }
});

// GET /api/productos/:id
router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('productos').select('*').eq('id', req.params.id).single();
    if (error) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(fromRow(data));
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener producto' });
  }
});

// POST /api/productos
router.post('/', async (req, res) => {
  try {
    if (!req.body.nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido' });

    // Generar ID desde el nombre
    const id = req.body.nombre
      .toLowerCase()
      .normalize('NFD').replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const row = toRow({ ...req.body, id });
    const { data, error } = await supabase.from('productos').insert(row).select().single();
    if (error) throw error;

    res.status(201).json(fromRow(data));
  } catch (err) {
    console.error('[productos POST]', err.message);
    res.status(500).json({ error: 'Error al crear producto' });
  }
});

// PUT /api/productos/:id
router.put('/:id', async (req, res) => {
  try {
    const updates = toRow({ ...req.body, id: req.params.id });
    delete updates.id;

    const { data, error } = await supabase
      .from('productos').update(updates).eq('id', req.params.id).select().single();
    if (error) throw error;

    res.json(fromRow(data));
  } catch (err) {
    console.error('[productos PUT]', err.message);
    res.status(500).json({ error: 'Error al actualizar producto' });
  }
});

// DELETE /api/productos/:id
router.delete('/:id', async (req, res) => {
  try {
    const { error } = await supabase.from('productos').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Error al eliminar producto' });
  }
});

module.exports = router;
