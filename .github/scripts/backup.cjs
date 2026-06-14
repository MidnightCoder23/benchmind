const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const TABLES = [
  'cultures', 'experiment_cultures', 'experiments', 'media_reagents',
  'papers', 'passage_history', 'planner_tasks', 'project_tasks',
  'projects', 'protocols', 'sticky_notes', 'users',
  'virus_stock_usage', 'virus_stocks', 'vector_designs'
];

const BACKUP_DIR = path.join(process.cwd(), 'backups');
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function fetchTable(table) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*`, {
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    }
  });
  if (!res.ok) throw new Error(`Failed to fetch ${table}: ${res.status} ${res.statusText}`);
  return res.json();
}

function deleteOldBackups() {
  const files = fs.readdirSync(BACKUP_DIR);
  const now = Date.now();
  for (const file of files) {
    if (file === '.gitkeep') continue;
    const filePath = path.join(BACKUP_DIR, file);
    const { mtimeMs } = fs.statSync(filePath);
    if (now - mtimeMs > THIRTY_DAYS_MS) {
      fs.unlinkSync(filePath);
      console.log(`Deleted old backup: ${file}`);
    }
  }
}

async function main() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
  deleteOldBackups();

  const date = new Date().toISOString().slice(0, 10);

  for (const table of TABLES) {
    try {
      const data = await fetchTable(table);
      const filename = path.join(BACKUP_DIR, `${table}_${date}.json`);
      fs.writeFileSync(filename, JSON.stringify(data, null, 2));
      console.log(`✓ ${table} — ${data.length} rows`);
    } catch (err) {
      console.error(`✗ ${table} — ${err.message}`);
      process.exit(1);
    }
  }
}

main();
