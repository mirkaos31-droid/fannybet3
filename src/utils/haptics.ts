/**
 * Modern Mobile Haptic Feedback Utility
 * - Android / Chrome: Uses Navigator Vibration API
 * - iOS / Safari 17.4+: Uses native WebKit <input type="checkbox" switch> Taptic Engine trigger
 */

let iosSwitchLabel: HTMLLabelElement | null = null;

const isIOSDevice = (): boolean => {
    if (typeof navigator === 'undefined') return false;
    return (
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
};

const ensureIOSSwitchLabel = (): HTMLLabelElement | null => {
    if (typeof document === 'undefined' || !document.body) return null;
    if (iosSwitchLabel && document.body.contains(iosSwitchLabel)) return iosSwitchLabel;

    const id = 'fanny-ios-haptic-switch';
    const existing = document.getElementById(id)?.parentElement as HTMLLabelElement | null;
    if (existing) {
        iosSwitchLabel = existing;
        return iosSwitchLabel;
    }

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.setAttribute('switch', '');
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    input.style.cssText =
        'position:fixed;top:0;left:0;width:2px;height:2px;opacity:0.01;pointer-events:none;margin:0;padding:0;';

    const label = document.createElement('label');
    label.htmlFor = id;
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText =
        'position:fixed;top:0;left:0;width:2px;height:2px;opacity:0.01;pointer-events:none;margin:0;padding:0;';

    label.appendChild(input);
    document.body.appendChild(label);
    iosSwitchLabel = label;
    return iosSwitchLabel;
};

// Pre-mount switch on iOS so WebKit lays it out before the very first user tap
if (typeof window !== 'undefined' && isIOSDevice()) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => ensureIOSSwitchLabel(), { once: true });
    } else {
        ensureIOSSwitchLabel();
    }
}

const triggerIOSSwitchHaptic = () => {
    try {
        const label = ensureIOSSwitchLabel();
        label?.click();
    } catch {
        // Ignore silent failures on unsupported browsers
    }
};

const vibrateOrFallback = (pattern: number | number[]) => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
            const triggered = navigator.vibrate(pattern);
            if (triggered) return;
        } catch {
            // Fall through to iOS fallback if needed
        }
    }

    if (isIOSDevice()) {
        triggerIOSSwitchHaptic();
    }
};

export const haptics = {
    /**
     * Crisp subtle tap (25ms on Android, Taptic Engine on iOS 17.4+)
     */
    tap: () => {
        vibrateOrFallback(25);
    },

    /**
     * Distinct double vibration for confirmation, saved bets, or winning events
     */
    success: () => {
        vibrateOrFallback([30, 45, 40]);
    },

    /**
     * Strong pulse for errors or warning events
     */
    warning: () => {
        vibrateOrFallback([45, 50, 45]);
    }
};
