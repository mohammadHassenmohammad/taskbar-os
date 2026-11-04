// Pure Web Notification Service (Standard Web Notification API)
export const NotificationService = {
  async requestPermissions() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    try {
      const webPerm = await Notification.requestPermission();
      return webPerm === 'granted';
    } catch (_permErr) {
      return false;
    }
  },

  async scheduleTacticalAlert({ id, title, body, date, sound = 'default', extra = {} }) {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    
    if (Notification.permission !== 'granted') {
      const granted = await this.requestPermissions();
      if (!granted) return;
    }

    const now = new Date();
    const delay = date ? date.getTime() - now.getTime() : 0;

    const showNotif = () => {
      try {
        new Notification(title, {
          body,
          icon: '/favicon.ico',
          tag: String(id || 'alert'),
          data: extra
        });
      } catch (err) {
        console.warn('Web Notification display error:', err);
      }
    };

    if (delay <= 0) {
      showNotif();
    } else {
      setTimeout(showNotif, delay);
    }
  },

  async clearPendingAlerts() {
    // Web notifications automatically handle clearance
    return true;
  }
};
