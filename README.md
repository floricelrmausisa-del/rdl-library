# RDL Library

A dashboard for research leads: who they are, where we found them (LinkedIn, X, arXiv, alphaXiv), the papers worth reading, and whether someone on the team has verified them. Leads are grouped by company, and both leads and companies can be imported from CSV.

- **Leads**: name, job title, company, profile snippet, source link, any number of paper links, and a Verified mark that records who verified it and when.
- **Lead search**: searches every field, with filters for source, verified status, company and "has papers".
- **Companies**: leads grouped by company, plus company details (website, industry, location, notes).
- **CSV import** on Leads and Companies. Columns are matched by name; a Papers cell can hold several links separated by spaces, `;` or `|`. Re-importing updates existing leads (same source link, or same name and company) and merges their papers.
- Left sidebar navigation, dark/light mode, email + password login.

Plain HTML, CSS and JavaScript in `public/` (no build step), one Vercel function in `api/config.js`, and Supabase for login and the database.

## Setup

### 1. Supabase (login + database, free tier is enough)
1. Create a project at https://supabase.com/dashboard.
2. **SQL Editor → New query**: paste `supabase/schema.sql` and run it.
3. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up" so only people you invite get in.
4. **Authentication → Users → Add user**: create an account (email + password) for each teammate.
5. **Project Settings → API**: copy the **Project URL** and the **anon public** key.

### 2. Vercel
1. https://vercel.com/new → import this GitHub repository. Framework preset: **Other**. No build command.
2. **Environment Variables**: add `SUPABASE_URL` and `SUPABASE_ANON_KEY` with the values from step 1.5.
3. Deploy. Every push to `main` redeploys automatically.

Without those two variables the app runs in **demo mode**: no real login, and data is saved in the visitor's browser only.

## Local development
```
npm i -g vercel
vercel dev
```
