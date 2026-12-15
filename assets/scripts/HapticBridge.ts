import { native, sys } from 'cc';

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

        // 1. HarmonyOS NEXT native bridge (ArkTS @ohos.vibrator)
        if (sys.isNative && sys.os === sys.OS.OPENHARMONY) {
            try {
                if (native && native.reflection && typeof native.reflection.callStaticMethod === 'function') {
                    // Cocos OpenHarmony JavaScriptArkTsBridge accepts (clsPath, methodName, paramStr, isSync)
                    (native.reflection.callStaticMethod as unknown as (
                        clsPath: string,
                        methodName: string,
                        paramStr: string,
                        isSync: boolean
                    ) => unknown)(
                        'entry/src/main/ets/common/HapticBridge',
                        'triggerHaptic',
                        level,
                        true
                    );
                    return;
                }
            } catch (err) {
                console.warn('[HapticBridge] HarmonyOS vibrate bridge unavailable:', err);
            }
        }

        // 2. Mobile browser fallback (safe no-op on desktop)
        try {
            const nav = typeof navigator !== 'undefined' ? navigator : null;
            if (nav && typeof nav.vibrate === 'function') {
                nav.vibrate(level === 'heavy' ? 85 : 42);
            }
        } catch {
            // Ignore unsupported environments
        }
    }
}
