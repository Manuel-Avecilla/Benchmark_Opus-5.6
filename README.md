# Quinto City (nombre provisional)

Montequinto (Dos Hermanas, Sevilla) en 3D y en el navegador, con el aire de los GTA de 2001. El mapa se genera a partir de datos geográficos reales.

![El juego](docs/img/juego.jpg)

## Jugar en local
Requiere [Node.js](https://nodejs.org) 22 o posterior y un navegador de escritorio reciente.

```bash
npm install
```
```bash
npm run dev
```
Abre la dirección que aparece en la terminal.

## Desarrollo
- `npm run build`: comprueba tipos y genera `dist/`.
- `npm test`: prueba automática en Chromium; antes hay que ejecutar `npm run build` y tener Playwright instalado.
- Regenerar el mapa (opcional, `public/world/` ya está incluido): `pip install -r tools/requirements.txt`, `python3 tools/fetch.py`, `python3 tools/build.py`, `python3 tools/verify.py`.

La documentación del proyecto está en [docs/](docs/README.md).

## Licencias
- Código: ver [LICENSE](LICENSE).
- Datos del mapa (`public/world/`): [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). © colaboradores de OpenStreetMap, Overture Maps Foundation. Relieve y colores derivados de MDT y PNOA, CC BY 4.0 scne.es.
- Tipografías (`public/fonts/`): Bowlby One y Barlow Condensed, SIL Open Font License 1.1.

Proyecto sin relación con Rockstar Games ni Take-Two.
