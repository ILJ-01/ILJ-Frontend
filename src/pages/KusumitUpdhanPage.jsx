import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { getSafeErrorMessage, sanitizeExternalUrl, validateUploadFile } from "@/lib/security";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  Heart,
  IndianRupee,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  Users,
  X,
  ZoomIn,
} from "lucide-react";

const IMAGE_UPLOAD_RULES = {
  allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
  allowedExtensions: ["jpg", "jpeg", "png", "webp"],
  maxBytes: 6 * 1024 * 1024,
};

const VENUE_MAP_URL = "https://share.google/dLxFu6ljOPePyfNib";
const UPDHAN_WHATSAPP_URL = "https://chat.whatsapp.com/FkKu3GssMlUEo5vr5YCi9V?s=cl&p=a&iam=2";
const COMMUNITY_WHATSAPP_URL = "https://chat.whatsapp.com/Hq32AgfdZ5tBRqFenGzrzj";
const OFFICIAL_QUERY_NUMBER = "70453 55421";
const OFFICIAL_QUERY_TEL = "tel:+917045355421";
const PAYMENT_QR_SRC = "/assets/yogitadand.jpeg";

const UPDHAN_OPTIONS = [
  { value: "1ST", label: "1ST" },
  { value: "2ND", label: "2ND" },
  { value: "3RD", label: "3RD" },
];

const HOW_DID_YOU_KNOW_OPTIONS = [
  "Social Media",
  "Friends",
  "Sahebji",
  "Banner",
  "Others",
];

export default function KusumitUpdhanPage() {
  const [searchParams] = useSearchParams();
  const initialRef = searchParams.get("ref") || "";

  const [form, setForm] = useState({
    full_name: "",
    father_husband_name: "",
    address: "",
    mobile_number: "",
    family_mobile_number: "",
    age: "",
    gender: "",
    email: "",
    native_place: "",
    caste: "",
    education: "",
    religious_education: "",
    done_paushadh_before: "",
    which_updhan: "",
    friends_or_relatives_filled: "",
    application_reference: initialRef,
    application_reference_other: "",
    emergency_contact_number: "",
  });

  const [paymentScreenshot, setPaymentScreenshot] = useState(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const safeVenueUrl = sanitizeExternalUrl(VENUE_MAP_URL);
  const safeUpdhanWaUrl = sanitizeExternalUrl(UPDHAN_WHATSAPP_URL);
  const safeCommunityWaUrl = sanitizeExternalUrl(COMMUNITY_WHATSAPP_URL);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleDownloadQr = () => {
    const link = document.createElement("a");
    link.href = PAYMENT_QR_SRC;
    link.download = "Kusumit_Updhan_Deposit_QR.jpeg";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.gender) {
      setError("Please select your Gender.");
      return;
    }
    if (!form.done_paushadh_before) {
      setError('Please select whether you have done "Paushadh" before.');
      return;
    }
    if (!form.which_updhan) {
      setError("Please select which Updhan this is for you (1ST / 2ND / 3RD).");
      return;
    }
    if (!paymentScreenshot) {
      setError("Please upload the ₹1,000 refundable deposit payment screenshot.");
      return;
    }

    const validation = validateUploadFile(paymentScreenshot, IMAGE_UPLOAD_RULES);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    setIsSubmitting(true);
    try {
      const ext = (paymentScreenshot.name.split(".").pop() || "jpg").toLowerCase();
      const filePath = `event-payments/kusumit-updhan-${Date.now()}-${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("project-gallery")
        .upload(filePath, paymentScreenshot, { contentType: paymentScreenshot.type });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from("project-gallery").getPublicUrl(filePath);

      const finalSource =
        form.application_reference === "Others"
          ? form.application_reference_other.trim()
            ? `Others: ${form.application_reference_other.trim()}`
            : "Others"
          : form.application_reference.trim() || null;

      const payload = {
        full_name: form.full_name.trim(),
        father_husband_name: form.father_husband_name.trim(),
        address: form.address.trim(),
        mobile_number: form.mobile_number.trim(),
        family_mobile_number: form.family_mobile_number.trim() || null,
        age: form.age.trim(),
        gender: form.gender,
        email: form.email.trim() || null,
        native_place: form.native_place.trim(),
        caste: form.caste.trim() || null,
        education: form.education.trim() || null,
        religious_education: form.religious_education.trim(),
        done_paushadh_before: form.done_paushadh_before,
        which_updhan: `Adhaariya (18 Days) - ${form.which_updhan}`,
        friends_or_relatives_filled: form.friends_or_relatives_filled.trim() || null,
        application_reference: finalSource,
        emergency_contact_number: form.emergency_contact_number.trim() || null,
        payment_screenshot_url: publicUrl,
        deposit_amount: 1000,
        status: "submitted",
      };

      const { error: insertError } = await supabase
        .from("kusumit_updhan_registrations")
        .insert(payload);

      if (insertError) throw insertError;

      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Kusumit Updhan submit error:", getSafeErrorMessage(err));
      setError(
        getSafeErrorMessage(
          err,
          "Failed to submit your application. Please verify your details and try again."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setForm({
      full_name: "",
      father_husband_name: "",
      address: "",
      mobile_number: "",
      family_mobile_number: "",
      age: "",
      gender: "",
      email: "",
      native_place: "",
      caste: "",
      education: "",
      religious_education: "",
      done_paushadh_before: "",
      which_updhan: "",
      friends_or_relatives_filled: "",
      application_reference: initialRef,
      application_reference_other: "",
      emergency_contact_number: "",
    });
    setPaymentScreenshot(null);
    setSubmitted(false);
    setError("");
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fbf8f7] via-[#fffdfc] to-[#f8f5f4] py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Responsive Hero Banner (Desktop & Mobile) */}
        <div className="relative rounded-3xl overflow-hidden shadow-xl border border-[#ae2b2b]/20 mb-8 sm:mb-10 bg-[#5c1212]">
          <picture className="block w-full">
            <source
              media="(min-width: 768px)"
              srcSet="/kusumit-updhan-banner-desktop.jpg"
            />
            <img
              src="/kusumit-updhan-banner-mobile.jpg"
              alt="Kusumit Updhan — 18 Days Summer Camp Banner"
              className="w-full h-[410px] sm:h-[370px] md:h-[380px] object-cover object-center"
            />
          </picture>

          {/* Crisp Overlaid Event Typography */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#240404]/75 via-[#380808]/35 to-transparent flex items-start sm:items-center">
            <div className="p-5 pt-7 sm:p-10 md:p-12 max-w-[85%] sm:max-w-2xl text-white">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#240404]/50 backdrop-blur-xs border border-[#f7d98c]/50 text-[#ffe8b3] text-[11px] sm:text-xs font-bold tracking-widest uppercase mb-3 shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
                I Love Jinshasan Presents
              </div>
              <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold font-serif tracking-tight leading-[1.08] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]">
                Kusumit Updhan - Adhaariyu Tap
              </h1>


              <div className="mt-4 flex flex-col sm:flex-row sm:flex-wrap items-start gap-2 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#240404]/55 backdrop-blur-xs border border-white/20 text-white font-semibold shadow-sm w-fit">
                  <CalendarDays className="h-3.5 w-3.5 text-[#f7d98c] shrink-0" />
                  12 May 2027 – 29 May 2027 (18 Days)
                </span>
                {safeVenueUrl && (
                  <a
                    href={safeVenueUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#240404]/55 hover:bg-[#240404]/75 backdrop-blur-xs border border-white/20 text-white font-semibold shadow-sm transition w-fit"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#f7d98c] shrink-0" />
                    Piyushpani Parshvnath Jain Temple
                    <ExternalLink className="h-3 w-3 opacity-85 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Event Information Summary Card */}
        {!submitted && (
          <div className="bg-white rounded-2xl border border-[#ae2b2b]/15 shadow-sm p-5 sm:p-6 mb-8">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#ae2b2b] mb-3">
              Event Information
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-gray-700">
              <div className="flex items-start gap-2.5">
                <CalendarDays className="h-4 w-4 text-[#ae2b2b] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-gray-900 block">Updhan Dates</span>
                  12 May 2027 to 29 May 2027 (18 days)
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-[#ae2b2b] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-gray-900 block">Venue</span>
                  {safeVenueUrl ? (
                    <a
                      href={safeVenueUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#ae2b2b] hover:underline font-medium inline-flex items-center gap-1"
                    >
                      Piyushpani Parshvnath Jain Temple
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    "Piyushpani Parshvnath Jain Temple"
                  )}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="h-4 w-4 text-[#ae2b2b] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-gray-900 block">Contact for Queries</span>
                  <a
                    href={OFFICIAL_QUERY_TEL}
                    className="text-[#ae2b2b] hover:underline font-semibold"
                  >
                    ILJ Official: {OFFICIAL_QUERY_NUMBER}
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {submitted ? (
          /* Confirmation Screen */
          <div className="bg-white rounded-3xl p-8 sm:p-12 border border-[#ae2b2b]/20 shadow-xl text-center animate-in fade-in zoom-in-95 duration-300 max-w-2xl mx-auto">
            <div className="mx-auto mb-6 h-20 w-20 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center ring-8 ring-emerald-50/50">
              <CheckCircle2 className="h-10 w-10" />
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 font-serif">
              Application Submitted for Kusumit Updhan!
            </h2>

            <div className="mt-4 space-y-3 text-gray-600 text-sm sm:text-base leading-relaxed">
              <p className="font-semibold text-gray-900">
                Thank you for registering! You will receive a confirmation call from the ILJ team shortly.
              </p>
              <p>
                Please join the official Kusumit Updhan WhatsApp group and our ILJ Community for camp updates, schedules, and instructions.
              </p>
            </div>

            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              {safeUpdhanWaUrl && (
                <a
                  href={safeUpdhanWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md transition"
                >
                  <MessageCircle className="h-4 w-4" />
                  Join Kusumit Updhan Group
                </a>
              )}
              {safeCommunityWaUrl && (
                <a
                  href={safeCommunityWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-sm font-bold shadow-md transition"
                >
                  <Users className="h-4 w-4" />
                  Join ILJ Community
                </a>
              )}
            </div>

            <div className="mt-6 pt-5 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
              <span>
                Queries? Call ILJ Official:{" "}
                <a href={OFFICIAL_QUERY_TEL} className="font-bold text-[#ae2b2b] hover:underline">
                  {OFFICIAL_QUERY_NUMBER}
                </a>
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="font-semibold text-[#ae2b2b] hover:underline cursor-pointer"
              >
                Submit another application
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-8">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3.5 rounded-2xl flex items-start gap-2.5 text-sm font-medium">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-[#ae2b2b]" />
                <span>{error}</span>
              </div>
            )}

            {/* Section 1: Participant Details */}
            <div className="bg-white p-5 sm:p-8 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1.5 h-full bg-[#ae2b2b]" />
              <div className="flex items-center gap-3 mb-6 border-b border-gray-100 pb-4">
                <div className="bg-red-50 p-2.5 rounded-xl text-[#ae2b2b]">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900 font-serif">
                    Participant Details
                  </h2>
                  <p className="text-xs text-gray-500">
                    Fields marked with <span className="text-[#ae2b2b] font-bold">*</span> are required
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Name */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Name / નામ <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <input
                    type="text"
                    name="full_name"
                    required
                    value={form.full_name}
                    onChange={handleChange}
                    placeholder="Enter full name"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Father / Husband Name */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Father / Husband Name / પિતા/પતિ નું નામ <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <input
                    type="text"
                    name="father_husband_name"
                    required
                    value={form.father_husband_name}
                    onChange={handleChange}
                    placeholder="Enter father's or husband's name"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Address */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Address / સરનામું <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <textarea
                    name="address"
                    required
                    rows={3}
                    value={form.address}
                    onChange={handleChange}
                    placeholder="Enter complete residential address"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition resize-none"
                  />
                </div>

                {/* Mobile Number */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Mob no. / મોબાઈલ નં <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <input
                    type="tel"
                    name="mobile_number"
                    required
                    value={form.mobile_number}
                    onChange={handleChange}
                    placeholder="e.g. 9876543210"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Family Member Mobile Number */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Family Member Mob no. / પરિવારના સભ્ય મો.નં.
                  </label>
                  <input
                    type="tel"
                    name="family_mobile_number"
                    value={form.family_mobile_number}
                    onChange={handleChange}
                    placeholder="e.g. 9876543210"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Age */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Age / ઉંમર <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <input
                    type="number"
                    name="age"
                    required
                    min="5"
                    max="99"
                    value={form.age}
                    onChange={handleChange}
                    placeholder="e.g. 16"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Gender */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Gender <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {["MALE", "FEMALE"].map((option) => {
                      const active = form.gender === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, gender: option }))}
                          className={`py-3 px-4 rounded-xl border text-sm font-bold transition cursor-pointer ${active
                            ? "border-[#ae2b2b] bg-[#ae2b2b]/10 text-[#ae2b2b] ring-2 ring-[#ae2b2b]/20"
                            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                            }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Email Id
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Native Place */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Native Place / વતન <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <input
                    type="text"
                    name="native_place"
                    required
                    value={form.native_place}
                    onChange={handleChange}
                    placeholder="Enter native place"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>



                {/* Emergency Contact Number */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Emergency Contact Number
                  </label>
                  <input
                    type="tel"
                    name="emergency_contact_number"
                    value={form.emergency_contact_number}
                    onChange={handleChange}
                    placeholder="Emergency mobile number"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Education & Updhan Background */}
            <div className="bg-white p-5 sm:p-8 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1.5 h-full bg-[#ae2b2b]" />
              <div className="flex items-center gap-3 mb-6 border-b border-gray-100 pb-4">
                <div className="bg-red-50 p-2.5 rounded-xl text-[#ae2b2b]">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900 font-serif">
                    Education & Updhan Details
                  </h2>
                  <p className="text-xs text-gray-500">
                    Academic, Dharmik background & Updhan experience
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* Education */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Education / શિક્ષણ
                  </label>
                  <input
                    type="text"
                    name="education"
                    value={form.education}
                    onChange={handleChange}
                    placeholder="e.g. 10th Std / B.Com"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Religious Edu */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Religious Edu / ધાર્મિક અભ્યાસ <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <input
                    type="text"
                    name="religious_education"
                    required
                    value={form.religious_education}
                    onChange={handleChange}
                    placeholder="e.g. Pathshala / Pratikraman / Sutra"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* Done Paushadh Before */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Have You Done &ldquo;Paushadh&rdquo; Before? <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <p className="text-xs text-gray-500 mb-2">
                    શું તમે પહેલા &ldquo;પૌષધ&rdquo; કર્યું છે ?
                  </p>
                  <div className="grid grid-cols-2 sm:max-w-xs gap-3">
                    {["YES", "NO"].map((option) => {
                      const active = form.done_paushadh_before === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, done_paushadh_before: option }))
                          }
                          className={`py-3 px-4 rounded-xl border text-sm font-bold transition cursor-pointer ${active
                            ? "border-[#ae2b2b] bg-[#ae2b2b]/10 text-[#ae2b2b] ring-2 ring-[#ae2b2b]/20"
                            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                            }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Which Updhan */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                    This Is Your Which Updhan? (Tick) / મારું કયું ઉપધાન છે ? (ટીક){" "}
                    <span className="text-[#ae2b2b]">*</span>
                  </label>
                  <p className="text-xs font-semibold text-[#ae2b2b] mb-2.5">
                    અઢારિયું (18 દિવસ) Adhaariya (18 Days)
                  </p>
                  <div className="grid grid-cols-3 sm:max-w-md gap-3">
                    {UPDHAN_OPTIONS.map((opt) => {
                      const active = form.which_updhan === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, which_updhan: opt.value }))
                          }
                          className={`py-3 px-4 rounded-xl border text-sm font-bold transition cursor-pointer flex items-center justify-center gap-2 ${active
                            ? "border-[#ae2b2b] bg-[#ae2b2b]/10 text-[#ae2b2b] ring-2 ring-[#ae2b2b]/20"
                            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                            }`}
                        >
                          <span
                            className={`h-4 w-4 rounded border flex items-center justify-center text-[10px] ${active
                              ? "bg-[#ae2b2b] border-[#ae2b2b] text-white"
                              : "border-gray-300 bg-white"
                              }`}
                          >
                            {active ? "✓" : ""}
                          </span>
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Friends or Relatives */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                    Any Of Your Friends Or Relatives Who Have Filled This Form?
                    <span className="block text-[11px] font-medium text-gray-500 normal-case mt-0.5">
                      તમારા કોઈ સ્વજન કે મિત્રોએ ફોર્મ ભર્યું છે ?
                    </span>
                  </label>
                  <input
                    type="text"
                    name="friends_or_relatives_filled"
                    value={form.friends_or_relatives_filled}
                    onChange={handleChange}
                    placeholder="Mention their name(s), if any"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                  />
                </div>

                {/* How did you come to know about this? */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-2">
                    How did you come to know about this?{" "}
                    <span className="text-gray-400 font-normal lowercase">(optional)</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                    {HOW_DID_YOU_KNOW_OPTIONS.map((option) => {
                      const active = form.application_reference === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              application_reference: active ? "" : option,
                              application_reference_other: active ? "" : prev.application_reference_other,
                            }))
                          }
                          className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-bold transition cursor-pointer ${
                            active
                              ? "border-[#ae2b2b] bg-[#ae2b2b]/10 text-[#ae2b2b] ring-2 ring-[#ae2b2b]/20"
                              : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {form.application_reference === "Others" && (
                    <div className="mt-3 animate-in fade-in">
                      <input
                        type="text"
                        name="application_reference_other"
                        value={form.application_reference_other}
                        onChange={handleChange}
                        placeholder="Please specify how you came to know about this"
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[#ae2b2b] focus:ring-2 focus:ring-[#ae2b2b]/15 outline-none text-sm font-medium transition"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Section 3: Refundable Deposit & Payment Screenshot */}
            <div className="bg-white p-5 sm:p-8 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 left-0 w-1.5 h-full bg-[#ae2b2b]" />
              <div className="flex items-center gap-3 mb-6 border-b border-gray-100 pb-4">
                <div className="bg-red-50 p-2.5 rounded-xl text-[#ae2b2b]">
                  <IndianRupee className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900 font-serif">
                    Refundable Deposit (₹1,000)
                  </h2>
                  <p className="text-xs text-gray-500">
                    Scan the QR code below to pay the ₹1,000 refundable deposit and upload the screenshot
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                {/* QR Card */}
                <div className="bg-[#fbf8f7] border border-[#ae2b2b]/15 rounded-2xl p-4 flex flex-col items-center text-center">
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="group relative bg-white p-2.5 rounded-2xl border border-gray-200 shadow-sm cursor-pointer"
                    title="Click to enlarge QR code"
                  >
                    <img
                      src={PAYMENT_QR_SRC}
                      alt="Kusumit Updhan Refundable Deposit Payment QR"
                      className="w-48 h-48 sm:w-52 sm:h-52 object-contain rounded-xl"
                    />
                    <span className="absolute bottom-3 right-3 bg-black/70 text-white p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition">
                      <ZoomIn className="h-4 w-4" />
                    </span>
                  </button>
                  <p className="text-xs font-bold text-gray-800 mt-3">
                    Refundable Deposit: <span className="text-[#ae2b2b]">₹1,000/-</span>
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsQrModalOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" /> Zoom
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadQr}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#ae2b2b]/25 bg-[#ae2b2b]/5 hover:bg-[#ae2b2b]/10 text-xs font-semibold text-[#ae2b2b] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Save QR
                    </button>
                  </div>
                </div>

                {/* Screenshot Upload */}
                <div className="space-y-4">
                  <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl p-4 text-xs sm:text-sm text-amber-900 space-y-1.5">
                    <p className="font-bold flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#ae2b2b]" />
                      Refundable Deposit Instructions
                    </p>
                    <p>
                      Please pay a <strong>refundable deposit of ₹1,000 (Rupees One Thousand)</strong> using any UPI app on the QR code and upload the payment screenshot below.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1.5">
                      Upload Payment Screenshot <span className="text-[#ae2b2b]">*</span>
                    </label>
                    <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 hover:border-[#ae2b2b]/50 rounded-2xl p-5 bg-gray-50/60 hover:bg-[#ae2b2b]/5 transition cursor-pointer text-center">
                      <Upload className="h-6 w-6 text-[#ae2b2b] mb-2" />
                      <span className="text-sm font-semibold text-gray-800">
                        {paymentScreenshot ? paymentScreenshot.name : "Click to upload screenshot"}
                      </span>
                      <span className="text-xs text-gray-500 mt-1">
                        JPG, PNG, or WEBP (max 6 MB)
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        required
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          if (file) {
                            const check = validateUploadFile(file, IMAGE_UPLOAD_RULES);
                            if (!check.valid) {
                              setError(check.error);
                              e.target.value = "";
                              setPaymentScreenshot(null);
                              return;
                            }
                            setError("");
                          }
                          setPaymentScreenshot(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Community & Official Query Card */}
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Heart className="h-4 w-4 text-[#ae2b2b] fill-[#ae2b2b]" />
                  Need help or want to stay connected?
                </p>
                <p className="text-xs text-gray-600">
                  Contact for queries — ILJ Official Number:{" "}
                  <a href={OFFICIAL_QUERY_TEL} className="font-bold text-[#ae2b2b] hover:underline">
                    {OFFICIAL_QUERY_NUMBER}
                  </a>
                </p>
              </div>
              {safeCommunityWaUrl && (
                <a
                  href={safeCommunityWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition shrink-0"
                >
                  <MessageCircle className="h-4 w-4" />
                  Join Our ILJ Community
                </a>
              )}
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-4 px-6 rounded-2xl bg-[#ae2b2b] hover:bg-[#8f1f1f] disabled:opacity-60 text-white font-bold text-base shadow-lg shadow-[#ae2b2b]/25 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Send className="h-5 w-5" />
                {isSubmitting ? "Submitting Application..." : "Submit Kusumit Updhan Application"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Enlarged QR Modal */}
      {isQrModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsQrModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl p-6 max-w-sm w-full relative shadow-2xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsQrModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 cursor-pointer"
              aria-label="Close QR preview"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-serif font-bold text-lg text-gray-900 mb-1">
              Kusumit Updhan Deposit
            </h3>
            <p className="text-xs text-gray-500 mb-4">Refundable Deposit: ₹1,000/-</p>
            <img
              src={PAYMENT_QR_SRC}
              alt="Payment QR Code Enlarged"
              className="w-full rounded-2xl border border-gray-100"
            />
            <button
              type="button"
              onClick={handleDownloadQr}
              className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[#ae2b2b] hover:bg-[#8f1f1f] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="h-4 w-4" /> Download QR Code
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
