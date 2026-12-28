# Gate shop

1. Edit `src/data.js` with the shop details and gates.
2. Upload these files (unzipped) to a new GitHub repository. `package.json` must be at the top level.
3. Cloudflare dashboard > D1: create a database named `gate-shop-db`.
4. Open its Console, paste the contents of `schema.sql`, run it.
5. Copy the database ID into `wrangler.jsonc` and commit.
6. Workers & Pages > Create > import your repository. Project name `gate-shop`.
   Build command `npm run build`, deploy command `npx wrangler deploy`.
7. In the Worker's Settings > Variables and Secrets, add a secret `ADMIN_PASSWORD` (long and unique).
8. Open your workers.dev address. Enquiries are at `/#admin`.
