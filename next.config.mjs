import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // El publish manda textura + original en base64: el route acepta un
    // original de hasta 10 MB (≈13.4 MB en base64). El default de Next (10 MB)
    // trunca el body cuando pasa por middleware y rompe el JSON del publish.
    middlewareClientMaxBodySize: '16mb',
  },
  // Alias '@/*' desde tsconfig (TS ≥6 quitó 'baseUrl'; Next 15.5 lo necesita explícito acá).
  webpack: (config) => {
    config.resolve.alias['@'] = projectRoot;
    return config;
  },
  turbopack: {
    resolveAlias: { '@': projectRoot },
  },
};

export default nextConfig;
