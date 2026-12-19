# NGL Viewer for Galaxy

Galaxy visualization for 3D molecular structures in PDB format, built on [NGL](https://github.com/nglviewer/ngl) and [Galaxy Charts](https://galaxyproject.github.io/galaxy-charts/). Users choose the display mode, colour scheme, quality, radius, opacity, assembly, background and spin.

## Development

```bash
npm install
npm run dev
```

The dev server shows `test-data/newbox.pdb`. To view a dataset from a Galaxy server, set `GALAXY_ROOT`, `GALAXY_KEY` and `GALAXY_DATASET_ID`.

## Tests

```bash
npm run test:unit
npm run test:e2e
```

`npm run build` writes the plugin to `static/`.
