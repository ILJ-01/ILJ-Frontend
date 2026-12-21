import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaPray, FaBriefcase, FaLandmark } from "react-icons/fa";
import Projects from "../components/Projects";
import { fetchHomeContent, getCachedHomeContent } from "@/lib/homePageContent";
import { sanitizeExternalUrl } from "@/lib/security";

const CARD_ICONS = [FaPray, FaBriefcase, FaLandmark];

// Internal paths render as router links, external URLs open in a new tab
function SmartLink({ href, className, children }) {
  const safe = sanitizeExternalUrl(href, { allowRelative: true });
  if (!safe) return <span className={className}>{children}</span>;
  if (safe.startsWith("/")) {
    return <Link to={safe} className={className}>{children}</Link>;
  }
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

export default function Home() {
  // Content is editable from Admin → Pods → Home Page Changes (defaults = original homepage)
  const [content, setContent] = useState(getCachedHomeContent);

  useEffect(() => {
    let cancelled = false;
    fetchHomeContent()
      .then((c) => {
        if (!cancelled) setContent(c);
      })
      .catch(() => {
        /* keep cached/default content */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const desktopBanner = sanitizeExternalUrl(content.banner_desktop_url, { allowRelative: true });
  const mobileBanner = sanitizeExternalUrl(content.banner_mobile_url, { allowRelative: true }) || desktopBanner;

  const banner = (
    <>
      {/* Mobile Banner */}
      {mobileBanner && (
        <img
          src={mobileBanner}
          alt={content.banner_alt}
          className="w-full h-auto object-cover block md:hidden"
        />
      )}
      {/* Desktop Banner */}
      {desktopBanner && (
        <img
          src={desktopBanner}
          alt={content.banner_alt}
          className="w-full h-auto object-cover hidden md:block"
        />
      )}
    </>
  );

  return (
    <div className="bg-white min-h-screen font-serif text-[#ae2b2b]">

      {/* 0. Announcement strip (optional) */}
      {content.announcement?.enabled && content.announcement?.text && (
        <div className="w-full bg-[#ae2b2b] text-white text-center text-sm md:text-base px-4 py-2.5 font-sans">
          <span>{content.announcement.text}</span>
          {content.announcement.link && (
            <SmartLink href={content.announcement.link} className="ml-2 underline font-semibold">
              {content.announcement.link_label || "Know more"}
            </SmartLink>
          )}
        </div>
      )}

      {/* 1. Banner Section */}
      <div className="w-full relative">
        {content.banner_link ? (
          <SmartLink href={content.banner_link} className="block">{banner}</SmartLink>
        ) : (
          banner
        )}
      </div>

      {/* 2. What is ILJ Section */}
      <section className="py-20 px-5 max-w-7xl mx-auto text-center">
        <h2 className="text-3xl md:text-5xl font-bold mb-12 text-[#ae2b2b] font-serif">
          {content.intro_title}
        </h2>

        <p className="max-w-3xl mx-auto text-lg md:text-xl text-gray-700 leading-relaxed mb-16 whitespace-pre-line">
          {content.intro_text}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          {content.cards.map((card, i) => {
            const Icon = CARD_ICONS[i] || FaPray;
            return (
              <div
                key={i}
                className="bg-white p-8 rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.08)] hover:shadow-[0_15px_40px_rgba(174,43,43,0.15)] transition-all duration-300 transform hover:-translate-y-2 border border-gray-100 flex flex-col items-center"
              >
                <div className="w-20 h-20 bg-[#ae2b2b]/10 rounded-full flex items-center justify-center mb-6 text-[#ae2b2b]">
                  <Icon className="text-3xl" />
                </div>
                <h3 className="text-2xl font-bold text-gray-900 mb-4 font-serif">{card.title}</h3>
                <p className="text-gray-600 leading-relaxed">{card.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Project Grid Section */}
      {content.show_projects && (
        <section className="py-10 bg-gray-50">
          <Projects />
        </section>
      )}

      {/* 4. Why Join Us Section */}
      <section className="py-16 px-5 bg-[#fff5f5]">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center gap-10">
          <div className="flex-1">
            <h2 className="text-3xl font-bold mb-6 text-[#ae2b2b]">
              {content.why_join_title}
            </h2>
            <p className="text-lg text-gray-700 leading-relaxed mb-6 whitespace-pre-line">
              {content.why_join_text}
            </p>
            {content.cta_label && (
              <SmartLink
                href={content.cta_link || "/volunteer-registration"}
                className="inline-block bg-[#ae2b2b] text-white font-bold py-3 px-8 rounded-full shadow-lg hover:bg-[#801b1b] transform hover:-translate-y-1 transition duration-300"
              >
                {content.cta_label}
              </SmartLink>
            )}
          </div>
        </div>
      </section>

    </div>
  );
}
