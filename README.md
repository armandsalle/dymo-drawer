# test-dymo

Version SDK officiel DYMO.

Objectif : imprimer depuis une app web avec seulement DYMO Label / DYMO Connect + driver installés côté client.

## Architecture

```txt
App web
  -> dymo.connect.framework.js
  -> DYMO Web Service local https://127.0.0.1:41951
  -> DYMO LabelWriter
```

Notre serveur Node ne fait qu’héberger la page de test. Il n’imprime pas.

## Installer / lancer

```bash
cd test-dymo
pnpm install
cp .env.example .env
# puis remplir OPENAI_API_KEY dans .env
pnpm dev
```

Ouvrir :

```txt
http://localhost:3010
```

Build production :

```bash
pnpm build
pnpm start
```

Puis ouvrir :

```txt
http://localhost:3010
```

Test SVG fixe sans IA :

```bash
pnpm build
pnpm test:svg-print
```

Puis ouvrir :

```txt
http://localhost:3010/test-svg-print.html
```

## Vérifier le service DYMO

Dans le navigateur client :

```txt
https://127.0.0.1:41951/DYMO/DLS/Printing/Check
```

ou :

```txt
https://127.0.0.1:41951/Samples/sample.html
```

## Fichiers

- `index.html` : entrée Vite
- `src/app.js` : détection imprimantes, génération UI, preview, impression
- `public/dymo.connect.framework.js` : SDK JS DYMO officiel copié localement, copié par Vite dans `dist/`
- `server.ts` : serveur statique + API `/api/generate-image` port `3010`
- `lib/ai.ts` : génération PNG via OpenAI image model

## Notes

- Le port `41951` appartient au DYMO Web Service. Ne pas l’utiliser pour notre app.
- Pour une vraie app web distante, la page peut appeler le service local DYMO depuis le navigateur de l’utilisateur.
- Risque navigateur : accès localhost/local network parfois bloqué selon Chrome/Edge/politiques sécurité.
- Le format actuel est un XML DYMO `30334 2-1/4 in x 1-1/4 in`. Adapter `PaperName`, `Bounds`, objets, etc. selon le rouleau réel.
- L’image IA est générée en PNG, seuillée noir/blanc côté navigateur, puis insérée dans le label DYMO.
