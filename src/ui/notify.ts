export function requestDesktopNotificationPermissionIfNeeded(enabled: boolean): void {
  if (!enabled || typeof Notification === "undefined") return;
  try {
    if (Notification.permission === "default") {
      void Notification.requestPermission().catch(() => {});
    }
  } catch {
    // ignore permission prompt errors
  }
}

export function sendDesktopNotification(enabled: boolean, title: string, body: string): void {
  if (!enabled || typeof Notification === "undefined") return;
  try {
    if (Notification.permission === "granted") {
      const n = new Notification(title, { body });
      n.onclick = () => {
        try {
          window.focus();
        } catch {
          // ignore
        }
      };
    } else if (Notification.permission === "default") {
      void Notification.requestPermission().then((perm) => {
        if (perm === "granted") {
          const n = new Notification(title, { body });
          n.onclick = () => window.focus();
        }
      }).catch(() => {});
    }
  } catch {
    // ignore Notification API restrictions
  }
}
