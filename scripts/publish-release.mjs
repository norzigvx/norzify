import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const SUPABASE_URL = 'https://npncfsowrcdmriidzmhd.supabase.co';
const KEY_DIR = 'C:\\Users\\user\\.norzify-keys';
const SECRETS_PATH = path.join(KEY_DIR, 'publish-secrets.json');
const PRIV_KEY_PATH = path.join(KEY_DIR, 'update-signing-private.pem');

const PROJECT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const DOWNLOADS_DIR = 'C:\\Users\\user\\Downloads';

function loadSecrets() {
  if (!fs.existsSync(SECRETS_PATH)) {
    throw new Error(`Secrets file not found: ${SECRETS_PATH}`);
  }
  return JSON.parse(fs.readFileSync(SECRETS_PATH, 'utf8'));
}

async function main() {
  const notes = process.argv.slice(2).join(' ').trim() || 'Обновление Norzify';
  const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_DIR, 'package.json'), 'utf8'));
  const version = String(pkg.version || '').trim();
  const buildNumber = Number(pkg.norziBuild) || 0;
  if (!version || !buildNumber) {
    throw new Error('Invalid version or norziBuild in package.json');
  }

  const secrets = loadSecrets();
  const serviceKey = String(secrets.supabaseServiceRoleKey || '').trim();
  if (!serviceKey) {
    throw new Error('Missing supabaseServiceRoleKey in publish-secrets.json');
  }
  if (!fs.existsSync(PRIV_KEY_PATH)) {
    throw new Error(`Ed25519 private key not found: ${PRIV_KEY_PATH}`);
  }

  // 1. Copy Norzify-Setup.exe & gzip app.asar into Downloads
  const setupSrc = path.join(PROJECT_DIR, 'release', 'Norzify-Setup.exe');
  const setupDst = path.join(DOWNLOADS_DIR, 'Norzify-Setup.exe');
  const asarSrc = path.join(PROJECT_DIR, 'release', 'win-unpacked', 'resources', 'app.asar');
  const asarGzDst = path.join(DOWNLOADS_DIR, 'norzify-update.asar.gz');

  if (!fs.existsSync(asarSrc)) {
    throw new Error(`Built app.asar not found: ${asarSrc}. Run "npm run dist" first.`);
  }
  if (fs.existsSync(setupSrc)) {
    fs.copyFileSync(setupSrc, setupDst);
  }

  const asarBuf = fs.readFileSync(asarSrc);
  const gzBuf = zlib.gzipSync(asarBuf, { level: zlib.constants.Z_BEST_COMPRESSION });
  fs.writeFileSync(asarGzDst, gzBuf);

  const fileSizeMb = Number((gzBuf.length / (1024 * 1024)).toFixed(1));
  const sha256 = crypto.createHash('sha256').update(gzBuf).digest('hex');
  const privKey = fs.readFileSync(PRIV_KEY_PATH, 'utf8');
  const signature = crypto.sign(null, gzBuf, privKey).toString('base64');

  console.log(`Release: v${version} (Build #${buildNumber})`);
  console.log(`norzify-update.asar.gz: ${gzBuf.length} bytes (${fileSizeMb} MB)`);
  console.log(`SHA-256: ${sha256}`);
  console.log(`Ed25519: ${signature}`);

  // 2. Upload norzify-update.asar.gz to Supabase Storage bucket "updates" (with upsert)
  console.log('Uploading norzify-update.asar.gz to Supabase Storage...');
  const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/updates/norzify-update.asar.gz`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/gzip',
      'x-upsert': 'true'
    },
    body: gzBuf
  });
  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Supabase Storage upload failed (${uploadRes.status}): ${errText}`);
  }
  console.log('Supabase Storage upload: OK');

  // 3. Insert release record into public.app_releases (skip duplicate build_number if already published)
  const checkRes = await fetch(
    `${SUPABASE_URL}/rest/v1/app_releases?select=id,build_number&build_number=eq.${buildNumber}&limit=1`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      }
    }
  );
  const existing = checkRes.ok ? await checkRes.json() : [];
  const downloadUrl = `${SUPABASE_URL}/storage/v1/object/public/updates/norzify-update.asar.gz`;

  if (Array.isArray(existing) && existing.length > 0) {
    const updRes = await fetch(`${SUPABASE_URL}/rest/v1/app_releases?build_number=eq.${buildNumber}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify({
        version,
        notes,
        download_url: downloadUrl,
        file_size_mb: fileSizeMb,
        signature
      })
    });
    if (!updRes.ok) {
      throw new Error(`app_releases update failed (${updRes.status}): ${await updRes.text()}`);
    }
    console.log(`Supabase app_releases: UPDATED v${version} (#${buildNumber})`);
  } else {
    const insRes = await fetch(`${SUPABASE_URL}/rest/v1/app_releases`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify({
        version,
        build_number: buildNumber,
        notes,
        download_url: downloadUrl,
        file_size_mb: fileSizeMb,
        signature
      })
    });
    if (!insRes.ok) {
      throw new Error(`app_releases insert failed (${insRes.status}): ${await insRes.text()}`);
    }
    console.log(`Supabase app_releases: INSERTED v${version} (#${buildNumber})`);
  }

  // 4. Optional: create GitHub Release + upload Norzify-Setup.exe if githubToken is provided
  const ghToken = String(secrets.githubToken || '').trim();
  if (ghToken && fs.existsSync(setupDst)) {
    console.log(`Creating GitHub Release v${version}...`);
    const relRes = await fetch('https://api.github.com/repos/norzigvx/norzify/releases', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        tag_name: `v${version}`,
        name: `Norzify v${version}`,
        body: `${notes}\n\n**SHA-256 (norzify-update.asar.gz):** \`${sha256}\``
      })
    });
    if (relRes.ok) {
      const relJson = await relRes.json();
      const uploadUrl = String(relJson.upload_url || '').replace(/\{.*\}$/, '') + '?name=Norzify-Setup.exe';
      const exeBuf = fs.readFileSync(setupDst);
      const assetRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ghToken}`,
          'Content-Type': 'application/octet-stream'
        },
        body: exeBuf
      });
      console.log('GitHub Release asset upload:', assetRes.ok ? 'OK' : `HTTP ${assetRes.status}`);
    } else {
      console.log('GitHub Release create skipped/failed:', relRes.status);
    }
  }

  console.log('DONE: Release published automatically!');
}

main().catch((err) => {
  console.error('PUBLISH FAILED:', err.message || err);
  process.exit(1);
});
