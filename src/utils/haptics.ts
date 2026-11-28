/**
 * Modern Mobile Haptic Feedback Utility
 * Uses the native Navigator Vibration API when available on iOS/Android PWAs.
 */
export const haptics = {
    /**
     * Very subtle tap (10-12ms) for 1-X-2 selections, tab switches, and likes
     */
    tap: () => {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
                navigator.vibrate(12);
            } catch {
                // Ignore silent failures if vibration is disabled by OS/browser
            }
        }
    },

    /**
     * Crisp double vibration for confirmation, saved bets, or winning events
     */
    success: () => {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
                navigator.vibrate([18, 40, 25]);
            } catch {}
        }
    },

    /**
     * Distinct pulse for errors or warning events
     */
    warning: () => {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
                navigator.vibrate([35, 50, 35]);
            } catch {}
        }
    }
};
