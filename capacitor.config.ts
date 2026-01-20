import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.waslny.app',
  appName: 'waslny',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true 
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    Browser: {
      presentationStyle: "fullscreen"
    },
    // --- أضف هذا الجزء الآن ليعمل تسجيل الدخول ---
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ["google.com"],
      // ضع هنا الـ Web Client ID الذي استخرجته من Google Cloud
      googleClientId: "851969305124-q00ua0ds1oh5run7sem1omqcel4pdpbk.apps.googleusercontent.com",
    }
  },
};

export default config;