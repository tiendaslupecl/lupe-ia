import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Genera un servidor autocontenido en .next/standalone,
  // usado por el Dockerfile para una imagen mínima.
  output: 'standalone',
};

export default nextConfig;
