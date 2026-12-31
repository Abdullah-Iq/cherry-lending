const list = (value) => (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export const env = {
  port: Number(process.env.PORT ?? 4000),
  allowedOrigins: list(process.env.ALLOWED_ORIGINS),
  appUrl: process.env.APP_URL ?? 'http://localhost:8081',
  serviceAccount: process.env.FIREBASE_SERVICE_ACCOUNT ?? '',
  cloudinary: {
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME ?? '',
    api_key: process.env.CLOUDINARY_API_KEY ?? '',
    api_secret: process.env.CLOUDINARY_API_SECRET ?? '',
  },
  // This server's own public address. Render sets the second one by itself.
  serverUrl: process.env.SERVER_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:4000',
  paddle: {
    apiKey: process.env.PADDLE_API_KEY ?? '',
    clientToken: process.env.PADDLE_CLIENT_TOKEN ?? '',
    webhookSecret: process.env.PADDLE_WEBHOOK_SECRET ?? '',
  },
  pkrPerUsd: Number(process.env.PKR_PER_USD || 280),
  googleKey: process.env.GOOGLE_MAPS_SERVER_KEY ?? '',
  tzOffset: Number(process.env.TIMEZONE_OFFSET_MINUTES ?? 300),
};

// This is a student project: refuse to touch real money.
if (env.paddle.apiKey && !env.paddle.apiKey.startsWith('pdl_sdbx_')) throw new Error('PADDLE_API_KEY must be a SANDBOX key (pdl_sdbx_...).');
if (env.paddle.clientToken && !env.paddle.clientToken.startsWith('test_')) throw new Error('PADDLE_CLIENT_TOKEN must be a SANDBOX token (test_...).');
if (!(env.pkrPerUsd > 0)) throw new Error('PKR_PER_USD must be a number above zero.');
