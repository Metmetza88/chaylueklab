import assert from 'node:assert/strict';
import { cp, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ref = process.argv[2];
assert.match(ref ?? '', /^[a-z0-9]{20}$/, 'Supply the Supabase project reference as the first argument');
const endpoint = `https://${ref}.supabase.co/functions/v1/express-network`;
const output = await mkdtemp(join(tmpdir(), 'express-frontend-'));

const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'none'",
].join('; ');

const config = {
  framework: null,
  installCommand: '',
  buildCommand: '',
  outputDirectory: 'public',
  rewrites: [{ source: '/api/:path*', destination: `${endpoint}/api/:path*` }],
  headers: [{
    source: '/(.*)',
    headers: [
      { key: 'Content-Security-Policy', value: policy },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
    ],
  }],
};

await cp(new URL('./public/', import.meta.url), join(output, 'public'), { recursive: true });
await writeFile(join(output, 'vercel.json'), JSON.stringify(config, null, 2));
console.log(output);
