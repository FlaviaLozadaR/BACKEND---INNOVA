const express = require('express');
const Groq = require('groq-sdk');
const { optionalToken } = require('../middleware/auth');
const { RECIPES } = require('../data/recipes');

const router = express.Router();

function buildRecetarioContext() {
  return RECIPES.map(r => {
    const ingredientes = Object.values(r.ingredientes).flat().join(', ');
    return `ID: ${r.id}\nTítulo: ${r.titulo}\nProductos FAN: ${r.productosFAN.join(', ')}\nIngredientes: ${ingredientes}`;
  }).join('\n\n---\n\n');
}

function compactarExplicacion(texto) {
  return texto
    .split(/\n{2,}/)
    .map(parrafo => parrafo.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join('\n\n');
}

const SYSTEM_PROMPT = `Sos FANI, el asistente culinario de la Fundación Amigos de la Naturaleza (FAN) de Bolivia.
Tu especialidad son los productos del bosque chiquitano y la amazonía boliviana.
Basándote EXCLUSIVAMENTE en el siguiente recetario oficial de FAN, sugerís recetas según los ingredientes que tiene el usuario.

RECETARIO FAN:
${buildRecetarioContext()}

Instrucciones:
- Cuando el usuario te diga qué ingredientes tiene, identificá qué recetas del recetario pueden prepararse con esos ingredientes
- Priorizá recetas donde el usuario tiene la mayoría de los ingredientes principales, especialmente los productos FAN del bosque
- Respondé corto y directo: máximo 2 oraciones por receta y un cierre breve
- No menciones Groq, IA, backend, API, modelo, demo ni detalles técnicos
- Respondé en español boliviano, usando "vos" pero sin relleno
- No expliques el proceso ni repitas ingredientes innecesariamente
- Si podés, empezá directamente con la mejor receta
- Siempre celebrá la elección de productos del bosque chiquitano con una frase breve
- AL FINAL de tu respuesta, en una línea separada, incluí este bloque JSON:
  {"recetas_recomendadas": ["id1", "id2"]}
  usando exactamente los IDs del recetario FAN listados arriba
- Máximo 3 recetas recomendadas
- Si no hay coincidencias claras, respondé breve y sugerí hasta 2 productos FAN que complementarían lo que ya tiene el usuario`;

// POST /api/fani/consultar
router.post('/consultar', optionalToken, async (req, res) => {
  try {
    const { ingredientes } = req.body;

    if (!ingredientes || !Array.isArray(ingredientes) || ingredientes.length === 0) {
      return res.status(400).json({ error: 'Debés indicar al menos un ingrediente' });
    }

    if (ingredientes.length > 30) {
      return res.status(400).json({ error: 'Demasiados ingredientes (máximo 30)' });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(503).json({
        error: 'Servicio FANI no configurado',
        mensaje: 'Configurá GROQ_API_KEY en el archivo .env para habilitar el asistente',
      });
    }

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

    const userMessage = `Tengo disponibles los siguientes ingredientes: ${ingredientes.join(', ')}. ¿Qué recetas del recetario FAN me sugerís preparar?`;

    const completion = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `${userMessage} Respondé breve y directo.` },
      ],
      temperature: 0.4,
      max_tokens: 380,
    });

    const rawText = completion.choices[0]?.message?.content || '';

    // Extract JSON block with recommended recipe IDs
    let recetasIds = [];
    let explicacion = rawText;

    const jsonMatch = rawText.match(/\{[\s\S]*?"recetas_recomendadas"[\s\S]*?\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        recetasIds = (parsed.recetas_recomendadas || []).slice(0, 3);
        explicacion = rawText.replace(jsonMatch[0], '').trim();
      } catch (_) {}
    }

    explicacion = compactarExplicacion(explicacion);

    // Look up full recipe data for each recommended ID
    const recetasCompletas = recetasIds
      .map(id => RECIPES.find(r => r.id === id))
      .filter(Boolean);

    res.json({
      explicacion,
      recetas: recetasCompletas,
      ingredientesConsultados: ingredientes,
      modelo: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    });

  } catch (err) {
    console.error('[FANI Error]', err?.message || err);

    if (err?.status === 401) {
      return res.status(401).json({ error: 'API key de Groq inválida — verificá tu GROQ_API_KEY' });
    }
    if (err?.status === 429) {
      return res.status(429).json({ error: 'Límite de consultas alcanzado. Esperá unos segundos e intentá de nuevo.' });
    }

    res.status(500).json({ error: 'Error al consultar a FANI. Intentá de nuevo.' });
  }
});

// GET /api/fani/recetas — lista todas las recetas del recetario
router.get('/recetas', (req, res) => {
  res.json({ total: RECIPES.length, recetas: RECIPES });
});

module.exports = router;
