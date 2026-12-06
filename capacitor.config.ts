import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'de.flo.abnehmapp',
  appName: 'Abnehm-App',
  webDir: 'dist',
  backgroundColor: '#050706',
  android: { backgroundColor: '#050706' },
  plugins: {
    SystemBars: { style: 'DARK' },
    CapacitorUpdater: {
      // Updates steuert die App selbst (src/lib/updater.ts) über GitHub Releases
      autoUpdate: false,
      appReadyTimeout: 15000,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      resetWhenUpdate: true,
      // keine Verbindung zu Capgo-Servern
      updateUrl: '',
      statsUrl: '',
      channelUrl: '',
    },
    LocalNotifications: {
      iconColor: '#34E07A',
    },
  },
}

export default config
