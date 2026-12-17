"use client";

import { Language } from "@/lib/types";
import { COPY } from "@/lib/constants";

interface HeroSectionProps {
  lang: Language;
  onLanguageChange: (lang: Language) => void;
}

export default function HeroSection({ lang, onLanguageChange }: HeroSectionProps) {
  const t = COPY[lang] as typeof COPY[keyof typeof COPY];

  return (
    <section className="hero">
      <div className="hero-header">
        <div className="hero-content">
          <h1 className="hero-title">{t.heroHeadline}</h1>
          <p className="hero-sub">{t.heroSub}</p>
        </div>
        <div className="hero-actions">
          <div className="seg-capsule" data-index={lang === "es" ? "1" : "0"} role="group" aria-label="Language">
            <span className="seg-thumb" aria-hidden="true" />
            <button
              type="button"
              className="seg-btn"
              aria-pressed={lang === "en"}
              onClick={() => onLanguageChange("en")}
            >
              EN
            </button>
            <button
              type="button"
              className="seg-btn"
              aria-pressed={lang === "es"}
              onClick={() => onLanguageChange("es")}
            >
              ES
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
