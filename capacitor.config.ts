import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.watchhub.app',
  appName: 'WatchHub',
  webDir: 'dist',
  android: {
    // Addons and the local streaming server are often plain http://
    allowMixedContent: true,
  },
  server: {
    androidScheme: 'https',
    cleartext: true,
  },
  plugins: {
    // Route fetch() through native HTTP: addons without CORS headers still work in the apps.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
