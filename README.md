# Čuj — backend (NestJS)

> ⚠️ **Produkcija NE ide preko ovog Nest backenda.** Produkcioni API je Cloudflare Worker (`zvucne-knjige-api`, Hono) u `../zvucne-knjige/worker/` — deploy: `cd ../zvucne-knjige/worker && npm run deploy`. Frontend u produkciji zove `https://zvucne-knjige-api.tictac992.workers.dev/api`.
>
> Ovaj NestJS je **paralelna implementacija istih ruta za lokalni razvoj** (port 3000). Svaka nova ruta se radi na oba mesta (Worker + Nest) da dev i prod budu u paritetu; uživo proradi tek kad se Worker deployuje. V. odeljak „Arhitektura i deploy“ u `../zvucne-knjige/README.md`.

- Pokretanje: `cp .env.example .env` (popuniti Supabase/R2 vrednosti), `npm install`, `npm run start:dev` (:3000)
- Provera: `npm test`, `npm run build`
- Tabele se prave ručno u Supabase SQL Editoru (`supabase/*.sql`, npr. `listening-sessions.sql`, `local-progress.sql`) — konfiguracija radi sa `synchronize: false`, ORM ništa ne migrira sam.
