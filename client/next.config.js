/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Minimize bundle size
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' 
      ? { exclude: ['error', 'warn'] } 
      : false,
  },
  // Optimize images
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60,
  },
  // Enable webpack 5
  webpack: (config) => {
    // This allows import of 'uuid' and other node modules
    config.resolve.fallback = { 
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
      bufferutil: false,
      'utf-8-validate': false,
      'supports-color': false,
    };
    
    return config;
  },
}

module.exports = nextConfig
