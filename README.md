BenchMind

Your lab OS. A personal lab management web app for tracking experiments, cultures, virus stocks, vector designs, protocols, plans and papers, with a set of bench calculators built around real lab workflows.

Live at https://benchmind-seven.vercel.app (auto-deploys from main on push).

Features
Area	What it does
Home	Today's planned tasks (one-click checkboxes), at-a-glance lab status, lab activity heatmap, AI weekly summary, recently used calculators
Calculators	19+ calculators grouped by Cell Culture, Molecular and Protein: MOI, resuspension, seeding, viability, dilution, % solution, Nanodrop/purity, molarity, serial/fold dilution, master mix, Tm, gene expression (ΔΔCt), Molecular Cloning (NEBuilder HiFi assembly + restriction digest), AAV qPCR, Bradford/BCA, WB loading and more. Each keeps recent runs, can copy results and print
Lab	Experiments notebook (plate layout designer for 6- to 96-well plates, gels, slides; NB page and next-step fields; Google Sheets export), Protocols, Sticky Notes
Planner	Weekly grid. Click a task's colored dot to mark it done
Cultures / Virus Stocks	Culture tracking with split schedules, virus stock inventory and low-stock flags
Progress	PhD-wide Gantt-style progress tracker
Vector Design	AAV vector design tracker
Research	Paper Tracker (structured reading notes, filters, Cards/Table views, manual Sync to Drive), AI paper summarizer, Find Related
Lab Timers	Bench timers
Global	Spotlight search (⌘K), dark mode, Settings (Drive status, sign-out)
Tech stack
Frontend: React + Vite + Tailwind
Backend: Supabase (Postgres, Auth, Row Level Security, Storage)
Integrations: Google OAuth + Google Drive/Sheets API, Gemini API for AI features
Hosting: Vercel
Backups: GitHub Actions workflow running .github/scripts/backup.cjs, which dumps table data as JSON (it does not include Storage files)

Environment variables

Create a .env in the project root. Never commit it or paste its values anywhere.

Variable	Purpose
VITE_SUPABASE_URL	Supabase project URL
VITE_SUPABASE_ANON_KEY	Supabase anon (public) key
VITE_GOOGLE_CLIENT_ID	Google OAuth client ID (Drive/Sheets)
VITE_GOOGLE_CLIENT_SECRET	Google OAuth client secret
Gemini API key	For the AI features (check your .env for the exact variable name)

Anything prefixed VITE_ is bundled into the client, so it is visible in the browser. Treat these as public-facing keys, and keep real secrets server-side.

Google OAuth

The Google Cloud OAuth client must list these Authorized JavaScript origins:

http://localhost:5173
http://localhost:5174
https://benchmind-seven.vercel.app

If Drive connect throws Error 400: origin_mismatch, this is the first place to check. Make sure the dev server is actually on one of the listed ports. Google tokens also expire after about an hour, so if Drive actions start failing (empty folder list, "Failed to create folder"), reconnect Drive from Settings.

Project structure
src/
  features/
    calculators/   calculatorCatalog.js registers every calculator
    lab/           LabPage, ExperimentNotebook, Protocols, Sticky Notes
    home/          HomePage
    ...            planner, cultures, virus stocks, progress, vector design, research
  components/shared/   CalculatorHistory, DriveFolderPicker, LastUpdatedLabel ...
  lib/                 supabase client, driveService.js (Google Drive/Sheets helpers)
  contexts/            AuthContext

To add a calculator, create the component in src/features/calculators/ and add an entry { id, icon, name, description, category, component } to calculatorCatalog.js.

Database and security
Every table has Row Level Security enabled, with policies like auth.uid() = user_id, so each user only ever sees their own rows.
Sign-up requires email verification (mailer_autoconfirm is off).
Supabase Data API grants (effective Oct 30, 2026): new tables in public are no longer exposed automatically. Any migration that creates a table must include explicit grants:
sql
grant select on public.your_table to anon;
grant select, insert, update, delete on public.your_table to authenticated;
grant select, insert, update, delete on public.your_table to service_role;

Existing tables are unaffected. Adding columns to an existing table needs no grants.

Schema changes are run by hand in the Supabase SQL Editor, then verified with a query against information_schema.columns (don't trust an agent's "done"). After an ALTER TABLE, run notify pgrst, 'reload schema';.
Storage: private bucket nb-photos, with policies limiting each user to their own user_id/ folder. Files are served with signed URLs.
Papers table note

papers serves both the Paper Tracker and the older AI summarizer. Do not remove the original columns (authors, abstract, ai_summary, tags, notes, year, journal, doi, drive_url, added_at).

Git workflow

Two local folders (Antigravity and Codex) push to the same repo, so pushes are sometimes rejected:

bash
git add . && git commit -m "..." && git push
# if rejected:
git pull --rebase && git push
# then sync the OTHER folder so it isn't stale:
cd <other folder> && git pull

Commit only when the state is clean enough to roll back to. Always verify on production (Vercel) in an incognito window after pushing.

Conventions and pitfalls
Import the Supabase client as a named import: import { supabase } from '../lib/supabase'.
No <form> tags. Use onClick plus an Enter onKeyDown instead.
Watch for mock data: coding agents like to inject fake useState arrays. Always verify the real data source.
Use the literal µ character, never an escape code.
Make one surgical change per task. Start a fresh agent task for each unrelated fix, so diffs don't get bundled.
For ambiguous bugs (auth, schema, migrations, cross-account behavior), ask for "investigate and report back, don't fix yet" first.
A notify pgrst, 'reload schema' fixes a stale API cache. If the error persists, check that the columns actually exist.
A toast or modal that is built but never placed in the JSX return tree will silently render nothing. Check this when a feature "does nothing."
Status

Recently shipped: email verification, Row Level Security on all tables, Planner one-click task toggle, Paper Tracker (filters, Cards/Table views, Sync to Drive), Molecular Cloning calculator, experiment NB page and next-step fields.

In progress: NB page photo attachments on experiments (built, awaiting testing).

Next up:

Calculators: "Save to experiment" (appends results to an experiment's Math Notes)
AI provider fallback chain (Groq primary, Gemini fallback) to avoid rate-limit cooldowns
Gel/Blot Annotator (lane labels, marker calibration, annotated figure export)

Backlog: confluence estimator, AI protocol scanning, paper to mindmap, paper to poster, protocol/vector diagram generator, automated literature search (PubMed / Semantic Scholar).

License

Private personal project. All rights reserved.
