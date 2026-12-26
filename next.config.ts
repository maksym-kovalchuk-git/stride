import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev-сервер не з localhost: без цього сторінка не отримає dev-ресурси й HMR.
  // *.trycloudflare.com — тунель для callback LiqPay;
  // site.local — 127.0.0.1 у hosts: LiqPay блокує оплату, відправлену з localhost
  allowedDevOrigins: ['*.trycloudflare.com', 'site.local'],
  experimental: {
    serverActions: {
      // Фото товару йде в server action одним файлом до 4 МБ (перевірка в uploadProductImage);
      // за замовчуванням тіло обмежене 1 МБ. 5mb — із запасом на обгортку multipart
      bodySizeLimit: '5mb',
    },
  },
};

export default nextConfig;
