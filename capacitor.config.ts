import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'applycancelbus.app',
  appName: 'Đặt/Hủy Bus',
  webDir: 'dist',
  server: {
    // HTTP page so the WebView can call an HTTP API (https://localhost + http://API = mixed content).
    androidScheme: 'http',
    cleartext: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#ffffff',
    },
    CapacitorSQLite: {
      iosDatabaseLocation: 'Library/CapacitorDatabase',
      iosIsEncryption: false,
      androidIsEncryption: false,
      electronIsEncryption: false,
      electronWindowsLocation: 'C:\\ProgramData\\SRC VIP\\Databases',
      electronMacLocation: 'Databases',
      electronLinuxLocation: 'Databases',
    },
  },
}

export default config
