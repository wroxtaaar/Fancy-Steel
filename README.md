# Fancy Steel Works

Online store on Cloudflare Workers and D1.

- Gates, prices, photos, orders and enquiries: open `/#admin` on the site.
- Shop name, phone and address: `src/data.js`.
- A push to `main` deploys. Tables are created automatically.
- `ADMIN_PASSWORD` is a secret in the Worker's settings.

Local run: put `ADMIN_PASSWORD=...` in `.dev.vars`, then `npm run build && npx wrangler dev`.
