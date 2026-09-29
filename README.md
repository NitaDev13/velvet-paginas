# Velvet Páginas

> Tu próxima historia, ya filtrada.

Velvet Páginas es un catálogo web de novela romántica, erótica, dark romance y romantasy. Permite buscar lecturas por nivel de spicy, trope, género, tipo de final y contenido, y organizar tu estantería personal con notas y etiquetas.

---

## Cómo funciona

### Filtro de spicy

Cada libro tiene un nivel de spicy del 1 al 5, con dos dimensiones:

- **Nivel**: de 1 (suave) a 5 (explícito)
- **Puerta**: cómo se tratan las escenas — *a puerta cerrada*, *fade to black* o *en página*

El nivel viene de la autora, de una fuente editorial o de un consenso de lectoras. Si falta, la web dice «sin consensusar» en lugar de inventar un número. Si dos fuentes no coinciden, el libro se marca como «en disputa».

### Búsqueda de lecturas

La página principal ofrece filtros combinables:

- **Género**: romance contemporáneo, new adult, dark romance, paranormal, fantasía, romantasy, romance erótico, romance juvenil
- **Trope**: slow burn, enemies to lovers, forced proximity, fated mates, y más de 30 opciones
- **Nivel de spicy**: de 1 a 5
- **Final**: HEA, HFN, abierto o por confirmar
- **Avisos de contenido**: violencia, duelo, adicción, y más

Los resultados se actualizan al instante. Tu estantería, notas y etiquetas se guardan en el navegador (localStorage), sin registro ni cuentas.

---

## Tecnologías

| Capa | Tecnología |
|------|-----------|
| **Generador** | Node.js ≥ 20, JavaScript vanilla (ES Modules) |
| **Estilos** | Tailwind CSS v4 |
| **Imágenes** | Sharp (procesamiento de portadas en WebP) |
| **Hosting** | Cloudflare Pages |
| **Base de datos** | Supabase (comentarios, votos, propuestas) |
| **Funciones serverless** | Cloudflare Workers (contacto, moderación) |
| **PWA** | Service Worker propio |

Sin frameworks en el navegador. El HTML se renderiza en el build y el JS del cliente solo recoge el relevo para filtrar.

---

## Estructura del proyecto

```
data/          Fuente de verdad (JSON)
  books.json     Catálogo canónico
  authors.json   Autoras
  taxonomy.json  Géneros, tropes, avisos, HEA y tipo de escena
  vibes.json     Atajos de búsqueda
src/           Código del cliente
  styles.css     Entrada de Tailwind
  app.js         Filtros, estantería, notas, etiquetas
  community.js   Comentarios y votos (Supabase)
  sw.js          Service worker
site/          Páginas fijas en HTML
tools/         Scripts del build
assets/        Marca y portadas de origen
dist/          Generado — lo único que se despliega
```

---

## Desarrollo

```bash
npm install
npm run build      # valida + compila + genera dist/
npm run dev        # build y servidor local en http://localhost:4321
```

`npm run build` falla si el catálogo no supera la validación. No es decorativo: impide publicar datos inventados o contradictorios.

---

## Despliegue

| Ajuste | Valor |
|--------|-------|
| Comando de compilación | `npm run build` |
| Directorio de salida | `dist` |
| Versión de Node | 20 o superior |

`dist/_headers`, `dist/sitemap.xml` y `dist/robots.txt` se generan automáticamente.

---

## Créditos

Velvet Páginas es un proyecto personal de **Tania Algarra**, programadora y autora de novela romántica y erótica.

Este proyecto es el resultado de un intenso trabajo de conceptualización, curación de contenidos y desarrollo personal. Para la optimización técnica, estructuración de datos y soporte en el código, se ha contado con la asistencia colaborativa de Open Code.

---

## Licencia

Proyecto privado. Todos los derechos reservados.
