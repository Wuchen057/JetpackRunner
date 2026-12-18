import { sys } from 'cc';

/**
 * Only high-impact gameplay events trigger vibration:
 * - 'heavy': wall-breach bomb blast, fatal obstacle impact
 * - 'medium': energy shield shatter
 * (Intentionally omitted for scientist KO / powerup pickup / coins.)
 */
export type HapticLevel = 'heavy' | 'medium';

export class HapticBridge {
    private static enabled = true;

    public static setEnabled(enabled: boolean): void {
        HapticBridge.enabled = enabled;
    }

    public static isEnabled(): boolean {
        return HapticBridge.enabled;
    }

    public static trigger(level: HapticLevel): void {
        if (!HapticBridge.enabled) return;

        const durationSec = level === 'heavy' ? 0.085 : 0.042;
        const durationMs = level === 'heavy' ? 85 : 42;

        // 1. HarmonyOS NEXT / OpenHarmony official non-blocking vibrator polyfill
        //    (provided by entry/src/main/ets/cocos/oh-adapter/sys-ability-polyfill.ets on the worker thread;
        //    NEVER use synchronous native.reflection.callStaticMethod(..., true) inside touch handlers!)
        if (sys.isNative) {
            try {
                const g = globalThis as unknown as {
                    vibrate?: (sec: number) => void;
                    jsb?: { Device?: { vibrate?: (sec: number) => void } };
                };
                if (typeof g.vibrate === 'function') {
                    g.vibrate(durationSec);
                    return;
                }
                if (g.jsb && g.jsb.Device && typeof g.jsb.Device.vibrate === 'function') {
                    g.jsb.Device.vibrate(durationSec);
                    return;
                }
            } catch (err) {
                console.warn('[HapticBridge] Native vibrate unavailable:', err);
            }
            return;
        }

        // 2. Mobile browser fallback (safe no-op on desktop)
        try {
            const nav = typeof navigator !== 'undefined' ? navigator : null;
            if (nav && typeof nav.vibrate === 'function') {
                nav.vibrate(durationMs);
            }
        } catch {
            // Ignore unsupported environments
        }
    }
}
