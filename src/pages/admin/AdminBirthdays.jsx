import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatWhatsAppPhone } from '@/lib/questionUtils';
import NotifyModal from '@/components/NotifyModal';
import {
    Cake,
    Calendar,
    Download,
    Mail,
    MessageCircle,
    Phone,
    RefreshCw,
    Search,
    Sparkles,
    Users,
} from 'lucide-react';

const BIRTHDAY_PROJECT_SOURCES = [
    {
        code: 'PRJ-008-02',
        fallbackId: 'e65d8362-e612-4217-b769-cf74719c8d5a',
        label: 'Reflect',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    },
    {
        code: 'PRJ-008-01',
        fallbackId: '644691e8-6498-4d89-a46b-3f0184c94dc1',
        label: 'Reconnect',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    },
    {
        code: 'PRJ-002',
        fallbackId: 'c3d175f3-dd6e-4000-bd32-ebe20b589705',
        label: 'Veer-Vanshaj',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
];

const SOURCE_BADGE_MAP = {
    'ILJ Volunteers': 'bg-[#ae2b2b]/10 text-[#ae2b2b] border-[#ae2b2b]/20',
    Reflect: 'bg-purple-50 text-purple-700 border-purple-200',
    Reconnect: 'bg-blue-50 text-blue-700 border-blue-200',
    'Veer-Vanshaj': 'bg-amber-50 text-amber-800 border-amber-200',
};

const MONTH_NAMES = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function getLocalTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function parseDobParts(rawDob) {
    if (!rawDob) return null;
    const str = String(rawDob).trim();

    // YYYY-MM-DD or ISO timestamp
    const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
        const year = Number(isoMatch[1]);
        const month = Number(isoMatch[2]);
        const day = Number(isoMatch[3]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return {
                year,
                month,
                day,
                mm: String(month).padStart(2, '0'),
                dd: String(day).padStart(2, '0'),
                mmdd: `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
                iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
            };
        }
    }

    // DD/MM/YYYY fallback
    const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmyMatch) {
        const day = Number(dmyMatch[1]);
        const month = Number(dmyMatch[2]);
        const year = Number(dmyMatch[3]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            return {
                year,
                month,
                day,
                mm: String(month).padStart(2, '0'),
                dd: String(day).padStart(2, '0'),
                mmdd: `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
                iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
            };
        }
    }

    return null;
}

function normalizePhoneKey(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

function sanitizeCell(val) {
    const s = String(val ?? '');
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

// Official birthday wish (also used in the birthday email). "{name}" is replaced per person.
const BIRTHDAY_MESSAGE = `Happy Birthday! 🎂

Dear {full_name},

On behalf of the entire team I ❤️ Jinshasan (ILJ Foundation), we wish you a very Happy Birthday. Your spirit and dedication as a Shasan Sevak helps us to make a real impact.

May this year bring you good health, joy, and countless moments of fulfillment. We are truly grateful to have you as part of our journey of service.

With warm wishes,
Team I ❤️ Jinshasan`;

const toBirthdayRecipient = (person) => ({
    id: person.key,
    name: person.fullName,
    phone: person.phone,
    subtitle: (person.sources || []).join(', '),
});

export default function AdminBirthdays() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [records, setRecords] = useState([]);
    const [selectedDate, setSelectedDate] = useState(getLocalTodayIso);
    const [viewMode, setViewMode] = useState('date'); // 'date' | 'month' | 'all'
    const [sourceFilter, setSourceFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [notifyRecipients, setNotifyRecipients] = useState(null);

    useEffect(() => {
        loadBirthdayData();
    }, []);

    const loadBirthdayData = async () => {
        setLoading(true);
        setError('');
        try {
            const { data: projectsData, error: projErr } = await supabase
                .from('projects')
                .select('id, project_code, title')
                .in(
                    'project_code',
                    BIRTHDAY_PROJECT_SOURCES.map((s) => s.code)
                );

            if (projErr) throw projErr;

            const projectIdToLabel = {};
            BIRTHDAY_PROJECT_SOURCES.forEach((src) => {
                const matched = (projectsData || []).find(
                    (p) => p.project_code === src.code
                );
                const resolvedId = matched?.id || src.fallbackId;
                if (resolvedId) {
                    projectIdToLabel[resolvedId] = src.label;
                }
            });

            const targetProjectIds = Object.keys(projectIdToLabel);

            const [volRes, evRes] = await Promise.all([
                supabase
                    .from('volunteers')
                    .select(
                        'id, ilj_id, first_name, middle_name, last_name, dob, mobile_number, email'
                    )
                    .not('dob', 'is', null)
                    .order('first_name', { ascending: true }),
                targetProjectIds.length > 0
                    ? supabase
                          .from('event_registrations')
                          .select(
                              'id, project_id, full_name, dob, whatsapp_number, mobile_number, email, sangh_name'
                          )
                          .in('project_id', targetProjectIds)
                          .not('dob', 'is', null)
                          .order('full_name', { ascending: true })
                    : Promise.resolve({ data: [], error: null }),
            ]);

            if (volRes.error) throw volRes.error;
            if (evRes.error) throw evRes.error;

            const mergedMap = new Map();
            const keyIndex = new Map();

            const upsertPerson = ({
                source,
                iljId,
                fullName,
                dob,
                phone,
                email,
                sangh,
            }) => {
                const dobParts = parseDobParts(dob);
                if (!dobParts) return;

                const cleanName = String(fullName || '')
                    .replace(/\s+/g, ' ')
                    .trim();
                if (!cleanName || /^test\b/i.test(cleanName)) return;

                const phoneKey = normalizePhoneKey(phone);
                const emailKey = String(email || '').trim().toLowerCase();
                const nameDobKey = `${cleanName.toLowerCase()}::${dobParts.mmdd}`;

                const candidates = [];
                if (phoneKey) candidates.push(`p:${phoneKey}:${dobParts.mmdd}`);
                if (emailKey) candidates.push(`e:${emailKey}:${dobParts.mmdd}`);
                candidates.push(`n:${nameDobKey}`);

                let existingKey = null;
                for (const k of candidates) {
                    if (keyIndex.has(k)) {
                        existingKey = keyIndex.get(k);
                        break;
                    }
                }

                if (!existingKey) {
                    existingKey = candidates[0];
                    mergedMap.set(existingKey, {
                        key: existingKey,
                        iljId: iljId || '',
                        fullName: cleanName,
                        dobIso: dobParts.iso,
                        mmdd: dobParts.mmdd,
                        month: dobParts.month,
                        day: dobParts.day,
                        birthYear: dobParts.year,
                        phone: String(phone || '').trim(),
                        email: emailKey,
                        sangh: String(sangh || '').trim(),
                        sources: [source],
                    });
                } else {
                    const entry = mergedMap.get(existingKey);
                    if (!entry.sources.includes(source)) {
                        entry.sources.push(source);
                    }
                    if (!entry.iljId && iljId) entry.iljId = iljId;
                    if (!entry.phone && phone) entry.phone = String(phone).trim();
                    if (!entry.email && emailKey) entry.email = emailKey;
                    if (!entry.sangh && sangh) entry.sangh = String(sangh).trim();
                }

                candidates.forEach((k) => keyIndex.set(k, existingKey));
            };

            (volRes.data || []).forEach((v) => {
                const name = [v.first_name, v.middle_name, v.last_name]
                    .filter(Boolean)
                    .join(' ');
                upsertPerson({
                    source: 'ILJ Volunteers',
                    iljId: v.ilj_id,
                    fullName: name,
                    dob: v.dob,
                    phone: v.mobile_number,
                    email: v.email,
                    sangh: '',
                });
            });

            (evRes.data || []).forEach((er) => {
                const label = projectIdToLabel[er.project_id];
                if (!label) return;
                upsertPerson({
                    source: label,
                    iljId: '',
                    fullName: er.full_name,
                    dob: er.dob,
                    phone: er.whatsapp_number || er.mobile_number,
                    email: er.email,
                    sangh: er.sangh_name,
                });
            });

            const list = Array.from(mergedMap.values()).sort((a, b) => {
                if (a.month !== b.month) return a.month - b.month;
                if (a.day !== b.day) return a.day - b.day;
                return a.fullName.localeCompare(b.fullName);
            });

            setRecords(list);
        } catch (err) {
            console.error('Error loading birthdays:', err);
            setError(err?.message || 'Failed to load birthdays.');
        } finally {
            setLoading(false);
        }
    };

    const todayIso = getLocalTodayIso();
    const todayParts = useMemo(() => parseDobParts(todayIso), [todayIso]);
    const selectedParts = useMemo(
        () => parseDobParts(selectedDate) || todayParts,
        [selectedDate, todayParts]
    );

    const todayCount = useMemo(
        () =>
            todayParts
                ? records.filter((r) => r.mmdd === todayParts.mmdd).length
                : 0,
        [records, todayParts]
    );

    const selectedMonthCount = useMemo(
        () =>
            selectedParts
                ? records.filter((r) => r.month === selectedParts.month).length
                : 0,
        [records, selectedParts]
    );

    const filteredBirthdays = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return records.filter((person) => {
            if (viewMode === 'date' && selectedParts) {
                if (person.mmdd !== selectedParts.mmdd) return false;
            } else if (viewMode === 'month' && selectedParts) {
                if (person.month !== selectedParts.month) return false;
            }

            if (sourceFilter !== 'all' && !person.sources.includes(sourceFilter)) {
                return false;
            }

            if (q) {
                const hay = [
                    person.fullName,
                    person.iljId,
                    person.phone,
                    person.email,
                    person.sangh,
                    ...person.sources,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }

            return true;
        });
    }, [records, viewMode, selectedParts, sourceFilter, searchQuery]);

    const formatReadableDob = (person) => {
        const mon = MONTH_NAMES[person.month - 1] || '';
        return `${String(person.day).padStart(2, '0')} ${mon} ${person.birthYear}`;
    };

    const getTurningAge = (person) => {
        const refYear = selectedParts?.year || new Date().getFullYear();
        const age = refYear - person.birthYear;
        return age > 0 && age < 120 ? age : null;
    };

    const handleExportExcel = async () => {
        if (filteredBirthdays.length === 0) {
            alert('No birthdays in the current view to export.');
            return;
        }
        try {
            const XLSX = await import('xlsx');
            const rows = filteredBirthdays.map((p) => ({
                Name: sanitizeCell(p.fullName),
                ILJ_ID: sanitizeCell(p.iljId || '—'),
                Birthday: sanitizeCell(p.dobIso),
                Birthday_Display: sanitizeCell(formatReadableDob(p)),
                Turning_Age: getTurningAge(p) ?? '',
                Sources: sanitizeCell(p.sources.join(', ')),
                Phone_WhatsApp: sanitizeCell(p.phone || ''),
                Email: sanitizeCell(p.email || ''),
                Sangh: sanitizeCell(p.sangh || ''),
            }));

            const ws = XLSX.utils.json_to_sheet(rows);
            ws['!cols'] = [
                { wch: 26 },
                { wch: 12 },
                { wch: 14 },
                { wch: 16 },
                { wch: 12 },
                { wch: 32 },
                { wch: 16 },
                { wch: 28 },
                { wch: 24 },
            ];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Birthdays');
            const suffix =
                viewMode === 'date'
                    ? selectedDate
                    : viewMode === 'month'
                      ? `${selectedDate.slice(0, 7)}_Month`
                      : 'All';
            XLSX.writeFile(wb, `ILJ_Birthdays_${suffix}.xlsx`);
        } catch (err) {
            console.error('Birthday Excel export error:', err);
            alert('Failed to export birthdays.');
        }
    };

    const selectedDateLabel = selectedParts
        ? `${selectedParts.day} ${MONTH_NAMES[selectedParts.month - 1]}`
        : selectedDate;

    return (
        <div className="space-y-6">
            {/* Header & Stats */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 sm:p-6">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <span className="p-2 rounded-lg bg-[#ae2b2b]/10 text-[#ae2b2b]">
                                <Cake className="h-5 w-5" />
                            </span>
                            <h2 className="text-xl font-bold text-gray-900">
                                Birthdays Directory
                            </h2>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">
                            Combined birthdays from ILJ Volunteers, Reflect, Reconnect, and Veer-Vanshaj forms.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={loadBirthdayData}
                            disabled={loading}
                            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <RefreshCw
                                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                            />
                            Refresh
                        </button>
                        <button
                            type="button"
                            onClick={() => setNotifyRecipients(filteredBirthdays.map(toBirthdayRecipient))}
                            disabled={filteredBirthdays.length === 0}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm"
                        >
                            <MessageCircle className="h-4 w-4" />
                            Wish all shown ({filteredBirthdays.length})
                        </button>
                        <button
                            type="button"
                            onClick={handleExportExcel}
                            disabled={filteredBirthdays.length === 0}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50 transition-colors shadow-sm"
                        >
                            <Download className="h-4 w-4" />
                            Export Excel
                        </button>
                    </div>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
                    <div className="rounded-lg border border-[#ae2b2b]/20 bg-[#ae2b2b]/5 p-3.5">
                        <p className="text-xs font-medium text-[#ae2b2b] uppercase tracking-wider">
                            Today&apos;s Birthdays
                        </p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                            {todayCount}
                        </p>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3.5">
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Showing ({viewMode === 'date' ? selectedDateLabel : viewMode === 'month' ? MONTH_NAMES[(selectedParts?.month || 1) - 1] : 'All'})
                        </p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                            {filteredBirthdays.length}
                        </p>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3.5">
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                            This Month ({MONTH_NAMES[(selectedParts?.month || 1) - 1]})
                        </p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                            {selectedMonthCount}
                        </p>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3.5">
                        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Total People Indexed
                        </p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                            {records.length}
                        </p>
                    </div>
                </div>
            </div>

            {/* Filters Bar */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    {/* Date selector + quick view toggles */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5">
                            <Calendar className="h-4 w-4 text-[#ae2b2b]" />
                            <input
                                type="date"
                                value={selectedDate}
                                onChange={(e) => {
                                    if (e.target.value) {
                                        setSelectedDate(e.target.value);
                                        if (viewMode === 'all') {
                                            setViewMode('date');
                                        }
                                    }
                                }}
                                aria-label="Select birthday date"
                                className="bg-transparent text-sm font-medium text-gray-800 focus:outline-none"
                            />
                        </div>

                        {selectedDate !== todayIso && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedDate(todayIso);
                                    setViewMode('date');
                                }}
                                className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#ae2b2b]/10 text-[#ae2b2b] hover:bg-[#ae2b2b]/20 transition-colors"
                            >
                                Back to Today
                            </button>
                        )}

                        <div className="inline-flex bg-gray-100 p-1 rounded-lg">
                            {[
                                { id: 'date', label: selectedDate === todayIso ? "Today's Date" : selectedDateLabel },
                                { id: 'month', label: 'Whole Month' },
                                { id: 'all', label: 'All Birthdays' },
                            ].map((mode) => (
                                <button
                                    key={mode.id}
                                    type="button"
                                    onClick={() => setViewMode(mode.id)}
                                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                                        viewMode === mode.id
                                            ? 'bg-white text-[#ae2b2b] shadow-sm'
                                            : 'text-gray-600 hover:text-gray-900'
                                    }`}
                                >
                                    {mode.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Search */}
                    <div className="relative w-full lg:w-72">
                        <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search name, phone, ILJ ID..."
                            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#ae2b2b] focus:border-transparent outline-none"
                        />
                    </div>
                </div>

                {/* Source Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-100">
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider mr-1">
                        Source:
                    </span>
                    {[
                        'all',
                        'ILJ Volunteers',
                        'Reflect',
                        'Reconnect',
                        'Veer-Vanshaj',
                    ].map((src) => (
                        <button
                            key={src}
                            type="button"
                            onClick={() => setSourceFilter(src)}
                            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                                sourceFilter === src
                                    ? 'bg-[#ae2b2b] text-white border-[#ae2b2b]'
                                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                            }`}
                        >
                            {src === 'all' ? 'All Sources' : src}
                        </button>
                    ))}
                </div>
            </div>

            {/* Results */}
            {error ? (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
                    {error}
                </div>
            ) : loading ? (
                <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-500">
                    <div className="h-8 w-8 rounded-full border-2 border-[#ae2b2b] border-t-transparent animate-spin mx-auto mb-3" />
                    Loading birthday records...
                </div>
            ) : filteredBirthdays.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
                    <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3 text-gray-400">
                        <Cake className="h-6 w-6" />
                    </div>
                    <h3 className="text-base font-semibold text-gray-900">
                        No birthdays found for{' '}
                        {viewMode === 'date'
                            ? selectedDateLabel
                            : viewMode === 'month'
                              ? MONTH_NAMES[(selectedParts?.month || 1) - 1]
                              : 'current filters'}
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">
                        Try picking another date or switching to &quot;Whole Month&quot; to browse upcoming birthdays.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredBirthdays.map((person) => {
                        const hasPhone = !!formatWhatsAppPhone(person.phone);
                        const turningAge = getTurningAge(person);
                        const isTodayMatch =
                            todayParts && person.mmdd === todayParts.mmdd;

                        return (
                            <div
                                key={person.key}
                                className={`bg-white rounded-xl border p-4 shadow-sm flex flex-col justify-between gap-4 transition-shadow hover:shadow-md ${
                                    isTodayMatch
                                        ? 'border-[#ae2b2b]/40 ring-1 ring-[#ae2b2b]/10'
                                        : 'border-gray-200'
                                }`}
                            >
                                <div className="space-y-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="h-11 w-11 rounded-full bg-[#ae2b2b]/10 text-[#ae2b2b] font-bold flex items-center justify-center shrink-0 text-base">
                                                {(person.fullName || '?')
                                                    .charAt(0)
                                                    .toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="font-semibold text-gray-900 truncate">
                                                    {person.fullName}
                                                </h3>
                                                <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                                                    {person.iljId && (
                                                        <span className="font-mono font-medium text-[#ae2b2b]">
                                                            {person.iljId}
                                                        </span>
                                                    )}
                                                    <span className="inline-flex items-center gap-1">
                                                        <Cake className="h-3.5 w-3.5 text-[#ae2b2b]" />
                                                        {formatReadableDob(person)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {turningAge && (
                                            <span
                                                className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                                                    isTodayMatch
                                                        ? 'bg-[#ae2b2b] text-white'
                                                        : 'bg-gray-100 text-gray-700'
                                                }`}
                                            >
                                                {isTodayMatch && (
                                                    <Sparkles className="h-3 w-3" />
                                                )}
                                                Turns {turningAge}
                                            </span>
                                        )}
                                    </div>

                                    {/* Source Badges */}
                                    <div className="flex flex-wrap gap-1.5">
                                        {person.sources.map((src) => (
                                            <span
                                                key={src}
                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                                    SOURCE_BADGE_MAP[src] ||
                                                    'bg-gray-100 text-gray-700 border-gray-200'
                                                }`}
                                            >
                                                <Users className="h-3 w-3" />
                                                {src}
                                            </span>
                                        ))}
                                    </div>

                                    {/* Contact info */}
                                    <div className="space-y-1 text-xs text-gray-600 pt-1">
                                        {person.phone && (
                                            <div className="flex items-center gap-2">
                                                <Phone className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                                <span>{person.phone}</span>
                                            </div>
                                        )}
                                        {person.email && (
                                            <div className="flex items-center gap-2 truncate">
                                                <Mail className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                                <span className="truncate">
                                                    {person.email}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                                    {hasPhone ? (
                                        <button
                                            type="button"
                                            onClick={() => setNotifyRecipients([toBirthdayRecipient(person)])}
                                            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors shadow-sm cursor-pointer"
                                        >
                                            <MessageCircle className="h-4 w-4" />
                                            Notify via WhatsApp
                                        </button>
                                    ) : (
                                        <span className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-gray-100 text-gray-400 text-xs font-medium cursor-not-allowed">
                                            <MessageCircle className="h-4 w-4" />
                                            No Phone Available
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            <NotifyModal
                open={!!notifyRecipients}
                onClose={() => setNotifyRecipients(null)}
                recipients={notifyRecipients || []}
                title={
                    notifyRecipients?.length === 1
                        ? `Birthday wish for ${notifyRecipients[0].name}`
                        : `Birthday wishes (${notifyRecipients?.length || 0})`
                }
                defaultMessage={BIRTHDAY_MESSAGE}
                storageKey="ilj_birthday_notify_template_v2"
            />
        </div>
    );
}
