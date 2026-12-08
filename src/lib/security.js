/**
 * Security utilities for URL sanitization, input validation,
 * admin authorization checks, cryptographic password generation, and safe error formatting.
 */

const SUPER_ADMIN_ILJ_IDS = ['ILJ-001', 'ILJ-002', 'ILJ-007'];

function hasControlCharacters(value) {
    for (let i = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        if (code <= 0x1f || code === 0x7f) {
            return true;
        }
    }
    return false;
}

const POSTGREST_TOKEN_RE = /^[A-Za-z0-9+/=_-]+$/;

const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
const DIGIT_CHARS = '0123456789';
const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{}';
const ALL_PASSWORD_CHARS =
    UPPERCASE_CHARS + LOWERCASE_CHARS + DIGIT_CHARS + SYMBOL_CHARS;

const UNSAFE_ERROR_PATTERNS = [
    /\b(sql|sqlerrm|postgres|postgresql|pg_[a-z_]+|pgrst\d*)\b/i,
    /\b(relation|column|constraint|schema|table|trigger|function)\s+["'`]/i,
    /\b(duplicate key|violates\s+[a-z\s]+constraint|syntax error at or near)\b/i,
    /\b(service_role|anon_key|apikey|api_key|bearer\s+[a-z0-9._-]+|jwt|password_hash|encrypted_password|vault\.secrets|x-admin-secret)\b/i,
    /\b(econnrefused|enotfound|etimedout)\b/i,
    /\bat\s+[^\s(]+\s+\([^)]+:\d+:\d+\)/i,
    /https?:\/\/[^\s]*supabase\.co/i,
];

/**
 * Validates and normalizes an external (or optionally relative) URL.
 * Allows only `http:` and `https:` protocols for absolute URLs,
 * and single-slash relative paths when `allowRelative` is true.
 *
 * @param {string} url
 * @param {{ allowRelative?: boolean }} [options]
 * @returns {string | null}
 */
export function sanitizeExternalUrl(url, { allowRelative = false } = {}) {
    if (typeof url !== 'string') return null;

    const trimmed = url.trim();
    if (!trimmed || hasControlCharacters(trimmed)) {
        return null;
    }

    if (allowRelative && trimmed.startsWith('/')) {
        // Reject protocol-relative URLs (//evil.com) or backslash confusion (/\)
        if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
            return null;
        }
        try {
            const parsedRelative = new URL(trimmed, 'https://example.invalid');
            if (parsedRelative.origin !== 'https://example.invalid') {
                return null;
            }
            return trimmed;
        } catch {
            return null;
        }
    }

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return null;
        }
        return parsed.href;
    } catch {
        return null;
    }
}

/**
 * Validates a PostgREST lookup/filter token to prevent filter syntax injection.
 *
 * @param {string} token
 * @returns {string | null}
 */
export function sanitizePostgrestToken(token) {
    if (typeof token !== 'string') return null;
    const trimmed = token.trim();
    if (!trimmed || !POSTGREST_TOKEN_RE.test(trimmed)) {
        return null;
    }
    return trimmed;
}

/**
 * Validates a browser File before uploading to storage or parsing.
 *
 * @param {File | null | undefined} file
 * @param {{ allowedMimeTypes?: string[], allowedExtensions?: string[], maxBytes?: number }} [options]
 * @returns {{ valid: true } | { valid: false, error: string }}
 */
export function validateUploadFile(
    file,
    {
        allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'],
        allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'],
        maxBytes = 6 * 1024 * 1024,
    } = {}
) {
    if (!file || typeof file !== 'object') {
        return { valid: false, error: 'No file selected.' };
    }

    if (typeof file.size !== 'number' || file.size <= 0) {
        return { valid: false, error: 'Selected file is empty or invalid.' };
    }

    if (typeof maxBytes === 'number' && maxBytes > 0 && file.size > maxBytes) {
        const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
        return { valid: false, error: `File size must be ${maxMb} MB or less.` };
    }

    const normalizedExtensions = (allowedExtensions || [])
        .map((ext) => String(ext).trim().replace(/^\./, '').toLowerCase())
        .filter(Boolean);

    if (normalizedExtensions.length > 0) {
        const fileName = typeof file.name === 'string' ? file.name.trim() : '';
        const parts = fileName.split('.');
        const ext = parts.length > 1 ? parts.pop().toLowerCase() : '';
        if (!ext || !normalizedExtensions.includes(ext)) {
            return {
                valid: false,
                error: `Unsupported file format. Allowed extensions: ${normalizedExtensions.join(', ')}.`,
            };
        }
    }

    const normalizedMimeTypes = (allowedMimeTypes || [])
        .map((mime) => String(mime).trim().toLowerCase())
        .filter(Boolean);

    if (normalizedMimeTypes.length > 0) {
        const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
        if (!mime || !normalizedMimeTypes.includes(mime)) {
            return {
                valid: false,
                error: 'Unsupported file type. Please upload an allowed file format.',
            };
        }
    }

    return { valid: true };
}

/**
 * Returns a cryptographically random integer in [0, max) using rejection sampling.
 *
 * @param {number} max
 * @returns {number}
 */
function getSecureRandomInt(max) {
    if (max <= 0) return 0;
    const cryptoApi = globalThis.crypto;
    if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
        throw new Error('Cryptographic random generator is not available.');
    }

    const limit = Math.floor(0x100000000 / max) * max;
    const buffer = new Uint32Array(1);
    let value;
    do {
        cryptoApi.getRandomValues(buffer);
        value = buffer[0];
    } while (value >= limit);

    return value % max;
}

/**
 * Generates a strong random password using crypto.getRandomValues() with unbiased rejection sampling.
 *
 * @param {number} [length=12]
 * @returns {string}
 */
export function generateSecurePassword(length = 12) {
    const parsedLength = Number(length);
    const targetLength =
        Number.isFinite(parsedLength) && parsedLength >= 4
            ? Math.floor(parsedLength)
            : 12;

    const chars = [
        UPPERCASE_CHARS[getSecureRandomInt(UPPERCASE_CHARS.length)],
        LOWERCASE_CHARS[getSecureRandomInt(LOWERCASE_CHARS.length)],
        DIGIT_CHARS[getSecureRandomInt(DIGIT_CHARS.length)],
        SYMBOL_CHARS[getSecureRandomInt(SYMBOL_CHARS.length)],
    ];

    while (chars.length < targetLength) {
        chars.push(ALL_PASSWORD_CHARS[getSecureRandomInt(ALL_PASSWORD_CHARS.length)]);
    }

    // Fisher-Yates shuffle to avoid predictable character positions
    for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = getSecureRandomInt(i + 1);
        const temp = chars[i];
        chars[i] = chars[j];
        chars[j] = temp;
    }

    return chars.join('');
}

/**
 * Extracts a safe, user-facing error message without leaking SQL, stack traces, or secrets.
 *
 * @param {unknown} err
 * @param {string} [fallback='Something went wrong. Please try again.']
 * @returns {string}
 */
export function getSafeErrorMessage(
    err,
    fallback = 'Something went wrong. Please try again.'
) {
    let rawMessage = '';
    if (typeof err === 'string') {
        rawMessage = err;
    } else if (err && typeof err === 'object') {
        if (typeof err.message === 'string') {
            rawMessage = err.message;
        } else if (typeof err.error_description === 'string') {
            rawMessage = err.error_description;
        } else if (typeof err.error === 'string') {
            rawMessage = err.error;
        }
    }

    const trimmed = rawMessage.trim();
    if (!trimmed || trimmed.length > 180 || /[\r\n]/.test(trimmed)) {
        return fallback;
    }

    for (const pattern of UNSAFE_ERROR_PATTERNS) {
        if (pattern.test(trimmed)) {
            return fallback;
        }
    }

    return trimmed;
}

/**
 * Checks whether the current Supabase Auth session + volunteer context
 * is authorized for admin portal routes.
 *
 * @param {import('@supabase/supabase-js').Session | { user?: any } | null | undefined} session
 * @param {Record<string, any> | null | undefined} user
 * @param {{ allowProjectManager?: boolean }} [options]
 * @returns {boolean}
 */
export function isAuthorizedAdmin(session, user, { allowProjectManager = false } = {}) {
    if (!session || !session.user) {
        return false;
    }

    const email = (session.user.email || '').trim().toLowerCase();
    const isAdminEmail = email === 'admin@ilovejinshasan.org';
    const hasAdminMetadata = session.user.app_metadata?.role === 'admin';
    const isPrivilegedVolunteer = Boolean(user?.isCPOrVCP || user?.isITAdmin);
    const isManagerAllowed = allowProjectManager && Boolean(user?.isManager);

    return isAdminEmail || hasAdminMetadata || isPrivilegedVolunteer || isManagerAllowed;
}

/**
 * Verifies admin portal authorization asynchronously, falling back to a
 * database lookup on `volunteers` (and `projects` if `allowProjectManager` is true)
 * when an IT Admin or CP/VCP signs in directly at `/admin` without AuthContext `user`.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabaseClient
 * @param {import('@supabase/supabase-js').Session | { user?: any } | null | undefined} session
 * @param {Record<string, any> | null | undefined} user
 * @param {{ allowProjectManager?: boolean }} [options]
 * @returns {Promise<boolean>}
 */
export async function verifyAdminAccess(
    supabaseClient,
    session,
    user,
    { allowProjectManager = false } = {}
) {
    if (isAuthorizedAdmin(session, user, { allowProjectManager })) {
        return true;
    }

    if (!session?.user?.id || user) {
        return false;
    }

    const email = (session.user.email || '').trim().toLowerCase();
    if (email === 'admin@ilovejinshasan.org') {
        return true;
    }

    try {
        const { data: volunteer, error } = await supabaseClient
            .from('volunteers')
            .select('ilj_id, is_it_admin')
            .eq('id', session.user.id)
            .maybeSingle();

        if (error) {
            return false;
        }

        const upperIljId = (volunteer?.ilj_id || '').trim().toUpperCase();
        const isSuperAdmin = Boolean(
            volunteer?.is_it_admin || SUPER_ADMIN_ILJ_IDS.includes(upperIljId)
        );
        if (isSuperAdmin) {
            return true;
        }

        if (allowProjectManager) {
            const safeUserId = sanitizePostgrestToken(String(session.user.id));
            if (!safeUserId) {
                return false;
            }
            const { data: managedProjects, error: projError } = await supabaseClient
                .from('projects')
                .select('id')
                .or(`manager_id.eq.${safeUserId},sub_head_ids.cs.{${safeUserId}}`)
                .limit(1);

            if (!projError && Array.isArray(managedProjects) && managedProjects.length > 0) {
                return true;
            }
        }
    } catch {
        return false;
    }

    return false;
}
