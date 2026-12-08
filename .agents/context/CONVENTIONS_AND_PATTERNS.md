# Coding Conventions & Patterns

## 1. Component Patterns

### File Naming
- **Pages:** PascalCase (`AdminDashboard.jsx`, `Project.jsx`, `Form.jsx`)
- **Components:** PascalCase (`LoginModal.jsx`, `DashboardLayout.jsx`, `RouteGuards.jsx`)
- **UI primitives:** kebab-case (`radio-group.jsx`, `dialog.jsx`) — shadcn/ui convention
- **Utilities:** camelCase (`supabase.js`, `security.js`, `ics.js`, `utils.js`)
- **Data files:** kebab-case / camelCase (`projects-full.json`, `articles.json`, `sourceData.js`)

### Component Structure
```jsx
// 1. Imports (React → Router → Auth → Supabase/Security → UI → Icons)
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage } from "@/lib/security";
import { Button } from "@/components/ui/button";
import { Calendar, CheckSquare } from "lucide-react";

// 2. Constants
const RANKS = [...];

// 3. Component
export default function PageName() {
    const [data, setData] = useState([]);
    const [loading, setLoading] = useState(true);
    const { user } = useAuth();

    useEffect(() => {
        if (user?.id) fetchData();
    }, [user]);

    const fetchData = async () => { ... };
    const handleSubmit = async () => { ... };

    return ( ... );
}
```

### Export Style
- Pages & components: `export default function ComponentName()` (or `const ComponentName = ...; export default ComponentName;`)
- Route guards (`src/components/auth/RouteGuards.jsx`): Named exports (`ProtectedRoute`, `AdminRoute`, `RoleRoute`)
- Context (`src/context/AuthContext.jsx`): Named exports (`AuthProvider`, `useAuth`)
- Lib utilities (`src/lib/supabase.js`, `src/lib/security.js`): Named exports (`isAuthorizedAdmin`, `verifyAdminAccess`, and input/security helpers live in `src/lib/security.js` so `RouteGuards.jsx` exports only React components)

---

## 2. Security Conventions (`src/lib/security.js` & `vercel.json`)

All user-controlled URLs, PostgREST `.or(...)` tokens, file uploads, password generation, and error logs/messages must use `src/lib/security.js`:

### Shared Helpers (`src/lib/security.js`)
| Helper | Purpose | Behavior |
|---|---|---|
| `sanitizeExternalUrl(url, { allowRelative = false })` | Prevents `javascript:` / `data:` / protocol-relative URL injection in links, iframes, and images | Trims string, rejects control chars; allows `/...` only when `allowRelative: true` (rejecting `//` and `/\`); otherwise requires `http:` or `https:` via `new URL()`; returns normalized href or `null` |
| `sanitizePostgrestToken(token)` | Prevents PostgREST filter syntax injection in `.or(...)` strings | Trims and enforces `/^[A-Za-z0-9+/=_-]+$/`; returns clean token or `null` |
| `validateUploadFile(file, options)` | Validates browser `File` objects before storage upload or Excel parsing | Checks non-empty file, `maxBytes` (default 6 MB), extension (`['jpg', 'jpeg', 'png', 'webp']` default), and MIME type (`['image/jpeg', 'image/png', 'image/webp']` default); returns `{ valid: true }` or `{ valid: false, error }` |
| `generateSecurePassword(length = 12)` | Cryptographic password generation (used in `src/lib/supabase.js`) | Uses `crypto.getRandomValues()` with unbiased rejection sampling across uppercase, lowercase, digits, and symbols + Fisher-Yates shuffle |
| `getSafeErrorMessage(err, fallback)` | Prevents SQL, stack trace, Supabase URL, or secret leakage in UI/console | Strips multiline strings, strings > 180 chars, Postgres/PGRST errors, constraint/relation leaks, stack traces, and secret keywords, returning `fallback` |
| `isAuthorizedAdmin` / `verifyAdminAccess` | Synchronous and async Supabase-backed admin authorization helpers | Verifies `admin@ilovejinshasan.org`, `app_metadata.role === 'admin'`, `isCPOrVCP`, `isITAdmin`, or `allowProjectManager`; `verifyAdminAccess` falls back to `volunteers` / `projects` lookup when `AuthContext` `user` is `null` |

### Link & Window Hardening
- Every external `<a target="_blank">` link must include `rel="noopener noreferrer"`.
- Every `window.open(url, "_blank", ...)` call must include `"noopener,noreferrer"`.
- Never use `dangerouslySetInnerHTML`. Render Markdown/rich text via structured React JSX (and sanitize image `src` with `sanitizeExternalUrl(url, { allowRelative: true })`).

### Security Headers & CSP (`vercel.json`)
`vercel.json` applies global headers on `/(.*)` alongside the SPA catch-all rewrite:
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
- `Content-Security-Policy`: restricts `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`, while permitting Supabase (`https://*.supabase.co`, `wss://*.supabase.co`), Google Fonts, `data:`/`blob:`/`via.placeholder.com` images, `'unsafe-inline'` styles, and `frame-src` for Instagram embeds and Google Forms (`docs.google.com`, `forms.gle`).

---

## 3. Supabase Query & Auth Patterns

### Route Guards & Session Verification
- Wrap volunteer dashboard routes with `ProtectedRoute`, role-restricted hubs with `RoleRoute`, and `/admin/*` routes with `AdminRoute` (`src/components/auth/RouteGuards.jsx`).
- Never trust `localStorage('ilj_user')` without a verified Supabase Auth session (`useAuth()` handles session-verified startup).
- Public pages that offer optional management actions (e.g., `LibraryPage.jsx`) must hide mutation controls and re-verify `supabase.auth.getSession()` before executing writes.

### Basic SELECT & JOIN
```javascript
const { data, error } = await supabase
    .from('tasks')
    .select('*, project:projects(title)')
    .eq('assignee_id', user.id)
    .order('created_at', { ascending: false });
```

### Safe `.or(...)` Interpolation
```javascript
const safeToken = sanitizePostgrestToken(token);
if (!safeToken) return;
const { data, error } = await supabase
    .from('questions')
    .select('*')
    .or(`access_token.eq.${safeToken},ticket_no.eq.${safeToken}`);
```

### File Uploads (Storage)
```javascript
const check = validateUploadFile(file);
if (!check.valid) {
    alert(check.error);
    return;
}
const fileExt = (file.name.split('.').pop() || 'png').toLowerCase();
const filePath = `${crypto.randomUUID()}.${fileExt}`;
const { error } = await supabase.storage.from('bucket-name').upload(filePath, file);
```

---

## 4. State Management & Styling

- **Global state:** `AuthContext` only; each page manages its own local state via inline Supabase queries.
- **Route code-splitting:** All non-home pages in `src/App.jsx` use `React.lazy` inside `<Suspense>`.
- **Tailwind CSS v4:** Configured via `@tailwindcss/vite` (`src/styles/global.css` imported once in `src/main.jsx`).
- **Brand colors:** Primary `#ae2b2b`, hover `#8f1f1f`, light tints `#ae2b2b/5` and `#ae2b2b/10`.
- **shadcn/ui:** Components in `src/components/ui/`, using `cn()` from `@/lib/utils`.

---

## 5. Error Handling

```javascript
try {
    const { data, error } = await supabase.from('table').select('*');
    if (error) throw error;
    setData(data || []);
} catch (err) {
    console.error('Error:', getSafeErrorMessage(err));
    setError(getSafeErrorMessage(err, 'Unable to load records.'));
}
```

---

## 6. Key Conventions & Gotchas

1. **No TypeScript** — pure JSX across `src/` (only Supabase Deno Edge Functions use `.ts`).
2. **Route-level pages live in `src/pages/`** — `Project.jsx` and `Form.jsx` were relocated from `src/components/` to `src/pages/`.
3. **Large monolithic pages** — several pages exceed 50 KB (e.g., `PodManagementHub.jsx`, `BlogKnowledgeHub.jsx`, `AdminDashboard.jsx`, `Project.jsx`).
4. **Inline Supabase queries** — no separate repository/API service layer beyond `src/lib/supabase.js`.
5. **Client-side Excel (`xlsx`)** — `xlsx` is used for client-side export/import (`LibraryPage.jsx`, `MasterSheet.jsx`, `AdminInquiries.jsx`, etc.); validate file extensions/sizes on import and note upstream SheetJS security advisories when considering future replacement.
6. **DB hardening migration pending** — `supabase/sql/security_hardening_migration.sql` must be reviewed and deployed in Supabase to enforce matching server-side RLS, trigger guards, and `SECURITY DEFINER` RPC checks.
7. **Legacy files still present** — `src/pages/Blogs.jsx` (and `BlogList`/`BlogDetail`), `src/pages/dashboard/VolunteerDashboard.jsx`, and `src/data/projects-full.json` remain in the repo for reference/legacy fallback.
