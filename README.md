# RDL Library

A dashboard for research leads: who they are, where we found them (LinkedIn, X, arXiv, alphaXiv), the papers worth reading, and whether someone on the team has verified them. Leads are grouped by company, and both leads and companies can be imported from CSV.

- **Leads**: name, job title, company, profile snippet, source link, any number of paper links, and a Verified mark that records who verified it and when.
- **Lead search**: searches every field, with filters for source, verified status, company and "has papers".
- **Companies**: leads grouped by company, plus company details (website, industry, location, notes).
- **CSV import** on Leads and Companies. Columns are matched by name; a Papers cell can hold several links separated by spaces, `;` or `|`. Re-importing updates existing leads (same source link, or same name and company) and merges their papers.
- Left sidebar navigation, dark/light mode, and login with one shared team password.

## How it's built

- `public/`: the app itself, plain HTML, CSS and JavaScript (no build step).
- `api/session.js`: log in (your name + the team password), log out, and "who am I". Sessions are signed, HttpOnly cookies that last 30 days.
- `api/data.js`: read all leads and companies, save rows, delete a row. Every call requires a logged-in session.
- Database: Postgres on Vercel (Neon). The app creates its one table, `rdl_items`, by itself on first use.

## Deploy on Vercel

1. Go to https://vercel.com/new and import this GitHub repository. Framework preset: **Other**. Leave the build command empty.
2. Add a database: in the Vercel project, open **Storage → Create Database → Neon (Postgres)** and connect it to this project. This adds `DATABASE_URL` for you.
3. Under **Settings → Environment Variables**, add:
   - `APP_PASSWORD`: the password your team will use to log in.
   - `SESSION_SECRET` (optional but recommended): any long random string. Changing it logs everyone out.
4. Redeploy (**Deployments → ⋯ → Redeploy**) so the new variables take effect. Every push to `main` deploys again automatically.

Without `DATABASE_URL` and `APP_PASSWORD` the app runs in **demo mode**: no real login, and data is saved in the visitor's browser only.

To change the team password, edit `APP_PASSWORD` and redeploy. People who are already logged in stay logged in until they log out or their 30 days run out, unless you also change `SESSION_SECRET`.

## Local development

```
npm install
npx vercel link       # connect to the Vercel project
npx vercel env pull   # copy its environment variables into .env.local
npx vercel dev
```
