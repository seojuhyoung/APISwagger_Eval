/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    typedRoutes: true,
  },
  // 사내 도구라 외부 트래킹 비활성화
  poweredByHeader: false,
};

export default nextConfig;
