const PREFIX = 'biforma:';

export function isBoolean(value: unknown): value is boolean {
    return typeof value === 'boolean';
}

export function isBooleanRecord(value: unknown): value is Record<number, boolean> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
    return Object.values(value).every((entry) => typeof entry === 'boolean');
}

export const storage = {
    get<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
        try {
            const raw = localStorage.getItem(PREFIX + key);
            if (raw === null) return fallback;
            const parsed: unknown = JSON.parse(raw);
            return isValid(parsed) ? parsed : fallback;
        } catch {
            return fallback;
        }
    },

    set(key: string, value: unknown): boolean {
        try {
            localStorage.setItem(PREFIX + key, JSON.stringify(value));
            return true;
        } catch {
            return false;
        }
    },
};
