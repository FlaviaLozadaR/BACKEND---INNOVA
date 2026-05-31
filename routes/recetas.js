// Rutas CRUD recetario — Plataforma FAN (persistencia Supabase)
const express = require('express');
const supabase = require('../db/supabase');
const { RECIPES } = require('../data/recipes');

const router = express.Router();

// Mapeo frontend → fila Supabase
function toRow(r) {
  return {
    id: r.id,
    titulo: r.titulo,
    autores: r.autores || '',
    imagen: r.imagen || '/bosque-logo.jpeg',
    producto_principal: r.productoPrincipal ?? r.producto_principal ?? '',
    productos_fan: r.productosFAN ?? r.productos_fan ?? [],
    ingredientes: r.ingredientes || {},
    preparacion: r.preparacion || [],
    estado: r.estado || 'borrador',
    vistas: Number(r.vistas) || 0,
    categoria: r.categoria || 'Plato principal',
    tiempo: parseInt(r.tiempo) || 30,
    porciones: parseInt(r.porciones) || 4,
    dificultad: r.dificultad || 'Fácil',
    descripcion: r.descripcion || '',
    notas: r.notas || '',
  };
}

// Mapeo fila Supabase → respuesta API
function fromRow(row) {
  return {
    ...row,
    productoPrincipal: row.producto_principal,
    productosFAN: row.productos_fan,
    creadaEn: row.creada_en,
    actualizadaEn: row.actualizada_en,
  };
}

// Seed inicial si la tabla está vacía
async function seedIfEmpty() {
  try {
    const { count } = await supabase
      .from('recetas')
      .select('*', { count: 'exact', head: true });

    if (count > 0) return;

    const vistas = [1284,892,2156,567,445,1100,330,789,654,1843,430,567,345,678,456,1234,789,543,890,234];
    const categorias = ['Plato principal','Desayunos','Condimentos','Postres','Repostería','Sopas','Ensaladas'];
    const dificultades = ['Media','Fácil','Difícil','Media','Fácil'];

    const rows = RECIPES.map((r, i) => toRow({
      ...r,
      estado: 'publicada',
      vistas: vistas[i] || 300,
      categoria: categorias[i % 7],
      tiempo: 30,
      porciones: 4,
      dificultad: dificultades[i % 5],
      productoPrincipal: r.productosFAN?.[0] || '',
    }));

    await supabase.from('recetas').insert(rows);
    console.log('[recetas] Seed inicial completado —', rows.length, 'recetas insertadas');
  } catch (err) {
    console.error('[recetas] Error en seed:', err.message);
  }
}

// GET /api/recetas
router.get('/', async (req, res) => {
  try {
    await seedIfEmpty();
    const { estado, q } = req.query;

    let query = supabase.from('recetas').select('*').order('creada_en', { ascending: false });
    if (estado && estado !== 'todas') query = query.eq('estado', estado);
    if (q) query = query.ilike('titulo', `%${q}%`);

    const { data, error } = await query;
    if (error) throw error;

    const recetas = data.map(fromRow);
    res.json({ total: recetas.length, recetas });
  } catch (err) {
    console.error('[recetas GET /]', err.message);
    res.status(500).json({ error: 'Error al obtener recetas' });
  }
});

// GET /api/recetas/:id
router.get('/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('recetas').select('*').eq('id', req.params.id).single();
    if (error) return res.status(404).json({ error: 'Receta no encontrada' });
    res.json(fromRow(data));
  } catch (err) {
    res.status(500).json({ error: 'Error al obtener receta' });
  }
});

// POST /api/recetas
router.post('/', async (req, res) => {
  try {
    if (!req.body.titulo?.trim()) return res.status(400).json({ error: 'El nombre es requerido' });

    const id = 'receta-' + Date.now();
    const row = toRow({ ...req.body, id, estado: req.body.estado || 'borrador', vistas: 0 });

    const { data, error } = await supabase.from('recetas').insert(row).select().single();
    if (error) throw error;

    res.status(201).json(fromRow(data));
  } catch (err) {
    console.error('[recetas POST]', err.message);
    res.status(500).json({ error: 'Error al crear receta' });
  }
});

// PUT /api/recetas/:id
router.put('/:id', async (req, res) => {
  try {
    const updates = { ...toRow({ ...req.body, id: req.params.id }), actualizada_en: new Date().toISOString() };
    delete updates.id; // no sobreescribir la PK

    const { data, error } = await supabase
      .from('recetas').update(updates).eq('id', req.params.id).select().single();
    if (error) throw error;

    res.json(fromRow(data));
  } catch (err) {
    console.error('[recetas PUT]', err.message);
    res.status(500).json({ error: 'Error al actualizar receta' });
  }
});

// DELETE /api/recetas/:id
router.delete('/:id', async (req, res) => {
  try {
    const { error } = await supabase.from('recetas').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ ok: true });
  } catch (err) {
    console.error('[recetas DELETE]', err.message);
    res.status(500).json({ error: 'Error al eliminar receta' });
  }
});

module.exports = router;
