require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const faniRoutes = require('./routes/fani');
const uploadRoutes = require('./routes/upload');
const recetasRoutes = require('./routes/recetas');
const productosRoutes = require('./routes/productos');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://localhost:5176',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5174',
    'https://plataforma-fan.netlify.app',
  ],
  credentials: true,
}));

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    service: 'Plataforma FAN API',
    fani: !!process.env.GROQ_API_KEY,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/fani', faniRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/recetas', recetasRoutes);
app.use('/api/productos', productosRoutes);

// Servir archivos subidos desde /uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use((err, req, res, next) => {
  console.error('[ERROR]', err.message);
  res.status(500).json({ error: 'Error interno del servidor' });
});

app.listen(PORT, () => {
  const apiKey = process.env.GROQ_API_KEY;
  console.log(`\n🌳  Plataforma FAN — Backend`);
  console.log(`    Servidor:  http://localhost:${PORT}`);
  console.log(`    Health:    http://localhost:${PORT}/api/health`);
  console.log(`    Auth:      http://localhost:${PORT}/api/auth/login`);
  console.log(`    FANI:      http://localhost:${PORT}/api/fani/consultar`);
  console.log(`    Groq:      ${apiKey ? '✓ configurado' : '✗ falta GROQ_API_KEY en .env'}\n`);
});
