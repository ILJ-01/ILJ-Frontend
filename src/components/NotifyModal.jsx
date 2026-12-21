import { useState, useEffect, useMemo } from "react";
import { X, MessageCircle, Paperclip, Check, Image as ImageIcon, Film, Share2, Copy, AlertTriangle } from "lucide-react";
import { formatWhatsAppPhone } from "@/lib/questionUtils";

/**
 * Notify one or many people over WhatsApp with a customisable message and an optional
 * image / video attachment.
 *
 * WhatsApp click-to-chat links (wa.me) can only carry text, so attachments are handled by:
 *  - "Share with media": the device share sheet (navigator.share) — on phones this lets you
 *    pick WhatsApp and send the file together with the message.
 *  - "Open chat": opens the person's WhatsApp chat with the text; for images we also copy
 *    the image to the clipboard so it can be pasted (Ctrl+V) into the chat.
 *
 * Props:
 *  - open, onClose
 *  - recipients: [{ id, name, phone, subtitle? }]
 *  - title: modal heading
 *  - defaultMessage: template; "{name}" is replaced with each recipient's first name
 *  - storageKey: optional localStorage key to remember the last custom template
 */

const MAX_MEDIA_BYTES = 16 * 1024 * 1024; // WhatsApp media limit
const ALLOWED_MEDIA = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/3gpp", "video/webm"];

const firstName = (full) => (String(full || "").trim().split(/\s+/)[0] || "Friend");

const fillTemplate = (template, recipient) =>
    String(template || "")
        .replace(/\{name\}/gi, firstName(recipient?.name))
        .replace(/\{full_name\}/gi, String(recipient?.name || "").trim() || "Friend");

async function copyImageToClipboard(file) {
    if (!file || !file.type.startsWith("image/") || !navigator.clipboard || typeof window.ClipboardItem === "undefined") {
        return false;
    }
    try {
        // Clipboard API reliably accepts PNG only — convert via canvas.
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        if (!blob) return false;
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        return true;
    } catch {
        return false;
    }
}

export default function NotifyModal({ open, onClose, recipients = [], title = "Notify", defaultMessage = "", storageKey }) {
    const [message, setMessage] = useState(defaultMessage);
    const [media, setMedia] = useState(null);
    const [mediaUrl, setMediaUrl] = useState("");
    const [mediaError, setMediaError] = useState("");
    const [sent, setSent] = useState({});
    const [notice, setNotice] = useState("");

    // Reset when opened
    useEffect(() => {
        if (!open) return;
        let initial = defaultMessage;
        if (storageKey) {
            try {
                const saved = localStorage.getItem(storageKey);
                if (saved) initial = saved;
            } catch {
                /* ignore */
            }
        }
        setMessage(initial);
        setSent({});
        setNotice("");
        setMediaError("");
    }, [open, defaultMessage, storageKey]);

    // Preview URL lifecycle
    useEffect(() => {
        if (!media) {
            setMediaUrl("");
            return;
        }
        const url = URL.createObjectURL(media);
        setMediaUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [media]);

    const withPhone = useMemo(
        () => recipients.map((r) => ({ ...r, cleanPhone: formatWhatsAppPhone(r.phone) })),
        [recipients]
    );
    const reachable = withPhone.filter((r) => r.cleanPhone);
    const unreachable = withPhone.length - reachable.length;
    const sentCount = reachable.filter((r) => sent[r.id]).length;

    const canShareFiles = useMemo(() => {
        if (!media || typeof navigator === "undefined" || !navigator.canShare) return false;
        try {
            return navigator.canShare({ files: [media] });
        } catch {
            return false;
        }
    }, [media]);

    if (!open) return null;

    const persistTemplate = (value) => {
        setMessage(value);
        if (!storageKey) return;
        try {
            localStorage.setItem(storageKey, value);
        } catch {
            /* ignore */
        }
    };

    const resetTemplate = () => {
        setMessage(defaultMessage);
        if (storageKey) {
            try {
                localStorage.removeItem(storageKey);
            } catch {
                /* ignore */
            }
        }
    };

    const handleMedia = (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        setMediaError("");
        if (!file) return;
        if (!ALLOWED_MEDIA.includes(file.type)) {
            setMediaError("Please choose an image (JPG, PNG, WEBP, GIF) or video (MP4, MOV, 3GP, WEBM).");
            return;
        }
        if (file.size > MAX_MEDIA_BYTES) {
            setMediaError("File is larger than 16 MB (WhatsApp's media limit).");
            return;
        }
        setMedia(file);
    };

    const markSent = (r) => setSent((prev) => ({ ...prev, [r.id]: true }));

    const openChat = async (r) => {
        const text = fillTemplate(message, r);
        let copied = false;
        if (media && media.type.startsWith("image/")) {
            copied = await copyImageToClipboard(media);
        }
        window.open(`https://wa.me/${r.cleanPhone}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
        markSent(r);
        if (media) {
            setNotice(
                copied
                    ? `Chat opened for ${r.name}. The image is copied — paste it (Ctrl+V) into the chat before sending.`
                    : `Chat opened for ${r.name}. Attach the ${media.type.startsWith("video/") ? "video" : "image"} manually in WhatsApp, or use "Share with media" on a phone.`
            );
        }
    };

    const shareWithMedia = async (r) => {
        const text = fillTemplate(message, r);
        try {
            // Many apps take the text from the share payload; copy it too as a fallback.
            if (navigator.clipboard) await navigator.clipboard.writeText(text).catch(() => {});
            await navigator.share({ files: [media], text });
            markSent(r);
            setNotice(`Shared to ${r.name}. If the caption is missing, paste it — the message text was copied.`);
        } catch (err) {
            if (err?.name !== "AbortError") setNotice("Sharing isn't available here. Use \"Open chat\" instead.");
        }
    };

    const nextUnsent = reachable.find((r) => !sent[r.id]);

    return (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
            <div
                className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <MessageCircle className="h-5 w-5 text-emerald-600" /> {title}
                        </h3>
                        <p className="text-xs text-gray-500">
                            {reachable.length} recipient{reachable.length !== 1 ? "s" : ""} with a phone number
                            {unreachable > 0 && ` · ${unreachable} without a number (skipped)`}
                            {reachable.length > 1 && ` · ${sentCount}/${reachable.length} done`}
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="overflow-y-auto p-5 space-y-4">
                    {/* Message editor */}
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-bold uppercase tracking-wider text-gray-600">Message</label>
                            {message !== defaultMessage && (
                                <button onClick={resetTemplate} className="text-xs text-[#ae2b2b] font-semibold hover:underline">
                                    Reset to default
                                </button>
                            )}
                        </div>
                        <textarea
                            rows={8}
                            value={message}
                            onChange={(e) => persistTemplate(e.target.value)}
                            className="w-full p-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#ae2b2b]/20 focus:border-[#ae2b2b]"
                        />
                        <p className="text-[11px] text-gray-500 mt-1">
                            Use <code className="bg-gray-100 px-1 rounded">{"{name}"}</code> for the first name or{" "}
                            <code className="bg-gray-100 px-1 rounded">{"{full_name}"}</code> for the full name. You can also edit the text again inside WhatsApp before sending.
                        </p>
                    </div>

                    {/* Attachment */}
                    <div className="rounded-xl border border-dashed border-gray-300 p-3">
                        <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
                                <Paperclip className="h-3.5 w-3.5" /> {media ? "Change image / video" : "Attach image / video (optional)"}
                                <input type="file" accept="image/*,video/*" className="hidden" onChange={handleMedia} />
                            </label>
                            {media && (
                                <>
                                    <span className="text-xs text-gray-600 flex items-center gap-1">
                                        {media.type.startsWith("video/") ? <Film className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />}
                                        {media.name} ({(media.size / (1024 * 1024)).toFixed(1)} MB)
                                    </span>
                                    <button onClick={() => setMedia(null)} className="text-xs text-red-600 font-semibold hover:underline">
                                        Remove
                                    </button>
                                </>
                            )}
                        </div>
                        {mediaError && <p className="text-xs text-red-600 mt-2">{mediaError}</p>}
                        {media && mediaUrl && (
                            <div className="mt-3">
                                {media.type.startsWith("video/") ? (
                                    <video src={mediaUrl} controls className="max-h-40 rounded-lg" />
                                ) : (
                                    <img src={mediaUrl} alt="Attachment preview" className="max-h-40 rounded-lg" />
                                )}
                                <p className="text-[11px] text-gray-500 mt-2">
                                    {canShareFiles
                                        ? "Tip: \"Share with media\" sends the file and message together (best on a phone)."
                                        : media.type.startsWith("image/")
                                            ? "On this device the image will be copied to your clipboard when the chat opens — paste it (Ctrl+V) in WhatsApp."
                                            : "On this device please attach the video manually in WhatsApp after the chat opens (or open this page on a phone to share directly)."}
                                </p>
                            </div>
                        )}
                    </div>

                    {notice && (
                        <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /> {notice}
                        </div>
                    )}

                    {/* Recipients */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-gray-600">Recipients</label>
                            {reachable.length > 1 && nextUnsent && (
                                <button
                                    onClick={() => openChat(nextUnsent)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                                >
                                    <MessageCircle className="h-3.5 w-3.5" /> Open next ({nextUnsent.name})
                                </button>
                            )}
                        </div>
                        <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl max-h-72 overflow-y-auto">
                            {withPhone.map((r) => (
                                <div key={r.id} className={`p-3 flex flex-col sm:flex-row sm:items-center gap-2 justify-between ${sent[r.id] ? "bg-emerald-50/50" : ""}`}>
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                                            {sent[r.id] && <Check className="h-4 w-4 text-emerald-600" />} {r.name}
                                        </p>
                                        <p className="text-xs text-gray-500 truncate">
                                            {r.phone || "No phone number"}
                                            {r.subtitle ? ` · ${r.subtitle}` : ""}
                                        </p>
                                    </div>
                                    {r.cleanPhone ? (
                                        <div className="flex flex-wrap gap-1.5 shrink-0">
                                            <button
                                                onClick={() => {
                                                    navigator.clipboard?.writeText(fillTemplate(message, r));
                                                    setNotice(`Message for ${r.name} copied.`);
                                                }}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                                title="Copy personalised message"
                                            >
                                                <Copy className="h-3.5 w-3.5" />
                                            </button>
                                            {media && canShareFiles && (
                                                <button
                                                    onClick={() => shareWithMedia(r)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                                                >
                                                    <Share2 className="h-3.5 w-3.5" /> Share with media
                                                </button>
                                            )}
                                            <button
                                                onClick={() => openChat(r)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                                            >
                                                <MessageCircle className="h-3.5 w-3.5" /> {sent[r.id] ? "Open again" : "Open chat"}
                                            </button>
                                        </div>
                                    ) : (
                                        <span className="text-xs text-gray-400">Skipped</span>
                                    )}
                                </div>
                            ))}
                            {withPhone.length === 0 && <p className="p-4 text-sm text-gray-500">No recipients selected.</p>}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
