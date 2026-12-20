import fs from 'node:fs';
import path from 'node:path';

/**
 * Updates app ID and app name across web, PWA, and config files from app.config.json.
 * Usage: node scripts/rename-app.mjs [--id com.example.myapp] [--name "My App"] [--arabic "تطبيقي"]
 */
const args = process.argv.slice(2);
const configPath = path.resolve('app.config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--id' && args[i + 1]) config.appId = args[++i];
  if (args[i] === '--name' && args[i + 1]) {
    config.name = args[++i];
    config.shortName = config.name.slice(0, 12);
  }
  if (args[i] === '--arabic' && args[i + 1]) config.arabicName = args[++i];
}

fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');

const fullTitle = `${config.name} — ${config.arabicName}`;
const updateFile = (relPath, replacer) => {
  const full = path.resolve(relPath);
  if (!fs.existsSync(full)) return;
  const before = fs.readFileSync(full, 'utf8');
  const after = replacer(before);
  if (before !== after) {
    fs.writeFileSync(full, after);
    console.log(`Updated ${relPath}`);
  }
};

updateFile('metadata.json', (src) => {
  const parsed = JSON.parse(src);
  parsed.name = fullTitle;
  return JSON.stringify(parsed, null, 2) + '\n';
});

updateFile('index.html', (src) =>
  src
    .replace(/<title>.*?<\/title>/, `<title>${fullTitle}</title>`)
    .replace(/content="Notsy — نوتسي"/g, `content="${fullTitle}"`)
    .replace(/name="apple-mobile-web-app-title" content=".*?"/, `name="apple-mobile-web-app-title" content="${config.shortName}"`)
);

updateFile('capacitor.config.json', (src) => {
  const parsed = JSON.parse(src);
  parsed.appId = config.appId;
  parsed.appName = config.name;
  return JSON.stringify(parsed, null, 2) + '\n';
});

console.log(`Done. Current config: ${config.appId} / ${fullTitle}`);
