interface TelegramWebApp {
  ready?: () => void;
  expand?: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
}

interface TelegramWindow extends Window {
  Telegram?: {
    WebApp?: TelegramWebApp;
  };
}

function getWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return (window as TelegramWindow).Telegram?.WebApp ?? null;
}

/**
 * Safely configures the Telegram Mini App WebView when opened inside Telegram,
 * expanding to full height and disabling vertical swipe-to-dismiss during gameplay.
 */
export function initTelegramMiniApp(): boolean {
  const tg = getWebApp();
  if (!tg) return false;
  try {
    tg.ready?.();
    tg.expand?.();
    tg.disableVerticalSwipes?.();
    tg.setHeaderColor?.('#1a1614');
    tg.setBackgroundColor?.('#f4e6d2');
    return true;
  } catch {
    return false;
  }
}

export function triggerTelegramHaptic(style: 'light' | 'medium' = 'light'): void {
  const tg = getWebApp();
  if (!tg?.HapticFeedback?.impactOccurred) return;
  try {
    tg.HapticFeedback.impactOccurred(style);
  } catch {
    // Ignore outside Telegram environment
  }
}
