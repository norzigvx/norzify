import crypto from 'crypto';
import fs from 'fs';

const filePath = process.argv[2] || 'C:\\Users\\user\\Downloads\\norzify-update.asar.gz';
const privKeyPath = process.argv[3] || 'C:\\Users\\user\\.norzify-keys\\update-signing-private.pem';

if (!fs.existsSync(filePath)) {
  console.error('Update file not found:', filePath);
  process.exit(1);
}
if (!fs.existsSync(privKeyPath)) {
  console.error('Private key not found:', privKeyPath);
  process.exit(1);
}

const data = fs.readFileSync(filePath);
const privKey = fs.readFileSync(privKeyPath, 'utf8');
const signature = crypto.sign(null, data, privKey).toString('base64');
const sha256 = crypto.createHash('sha256').update(data).digest('hex');

console.log('FILE:', filePath);
console.log('SIZE:', data.length);
console.log('SHA256:', sha256);
console.log('ED25519_SIGNATURE:', signature);
