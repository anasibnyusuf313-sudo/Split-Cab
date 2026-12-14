// Builds the home page and the three apps, then puts them in ONE folder (dist/) for one Vercel project.
import { execSync } from 'node:child_process';
import { rmSync, mkdirSync, cpSync, existsSync } from 'node:fs';

const parts = [
  ['landing', '/', ''],
  ['passenger-app', '/passenger/', 'passenger'],
  ['driver-app', '/driver/', 'driver'],
  ['admin-panel', '/admin/', 'admin']
];

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');

for (const [dir, base, out] of parts) {
  console.log(`\n=== Building ${dir} (base ${base}) ===`);
  execSync(`npx --prefix ${dir} vite build --base=${base}`, { cwd: dir, stdio: 'inherit' });
  if (!existsSync(`${dir}/dist`)) throw new Error(`${dir}/dist missing`);
  cpSync(`${dir}/dist`, out ? `dist/${out}` : 'dist', { recursive: true });
}
console.log('\nDone. Everything is in dist/');
