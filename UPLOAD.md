Endpoint de subida de archivos

POST /api/upload
- campo: `file` (multipart/form-data)
- acepta: jpeg, jpg, png, webp, gif, pdf
- tamaño máximo: 10 MB

Respuesta:
{
  "url": "http://localhost:3001/uploads/<filename>",
  "filename": "<filename>"
}

Ejemplo curl:

```bash
curl -X POST http://localhost:3001/api/upload \
  -F "file=@/ruta/a/mi/imagen.jpg"
```

Notas:
- Reiniciar el servidor (`npm run dev` o `npm start`) después de instalar dependencias.
- Instalar dependencias si es necesario:

```bash
cd Backend
npm install
```
