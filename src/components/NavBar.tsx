"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { hasSpanishVersion, localizePath, type AppLocale } from "@/i18n/routing";
import { ACCOUNTS_ENABLED } from "@/lib/feature-flags";

const CONTENT_LINKS = [
  { href: "/guides", label: "guides" },
  { href: "/about", label: "about" }
] as const;

const TOOL_LINKS = [
  { href: "/target-heart-rate-calculator", label: "targetCalculator" },
  { href: "/heart-rate-recovery-calculator", label: "recoveryCalculator" },
  { href: "/resting-heart-rate-calculator", label: "restingCalculator" },
  { href: "/vo2-max-calculator", label: "vo2Calculator" },
  { href: "/fat-burning-zone-calculator", label: "fatCalculator" },
  { href: "/anaerobic-threshold-calculator", label: "thresholdCalculator" },
  { href: "/cycling-heart-rate-zone-calculator", label: "cyclingCalculator" },
] as const;

export default function NavBar() {
  const pathname = usePathname();
  const locale = useLocale() as AppLocale;
  const t = useTranslations("Nav");
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const { user, logout, isAuthenticated } = useAuth();

  useEffect(() => {
    const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setTheme(current);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setToolsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen && !toolsOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMenuOpen(false); setToolsOpen(false); }
    };

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen, toolsOpen]);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem("hrt-theme", next);
    } catch {}
  };

  return (
    <header className="nav">
      <Link href={localizePath("/", locale)} className="nav-brand" aria-label={t("homeAria")}>
        <span className="logo" aria-hidden="true">♥</span>
        <span>{t("brand")}</span>
      </Link>

      <div className="nav-mobile-actions">
        <button
          type="button"
          className="nav-theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-pressed={theme === "dark"}
        >
          {theme === "dark" ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <line x1="12" y1="2" x2="12" y2="4" />
              <line x1="12" y1="20" x2="12" y2="22" />
              <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
              <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
              <line x1="2" y1="12" x2="4" y2="12" />
              <line x1="20" y1="12" x2="22" y2="12" />
              <line x1="4.93" y1="19.07" x2="6.34" y2="17.66" />
              <line x1="17.66" y1="6.34" x2="19.07" y2="4.93" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>

        <button
          type="button"
          className="nav-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((current) => !current)}
        >
          <span className="nav-menu-icon" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>{menuOpen ? t("close") : t("menu")}</span>
        </button>
      </div>

      <nav
        id="primary-navigation"
        className={`nav-right${menuOpen ? " nav-right-open" : ""}`}
        aria-label={t("primaryAria")}
      >
        {CONTENT_LINKS.map((link) => (
          <Link
            key={link.href}
            href={localizePath(link.href, locale)}
            className="nav-link"
            aria-current={pathname === localizePath(link.href, locale) ? "page" : undefined}
          >
            {t(link.label)}
          </Link>
        ))}
        <div className="nav-tools" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setToolsOpen(false); }}>
          <button type="button" className="nav-link" aria-expanded={toolsOpen} aria-controls="other-tools-links" onClick={() => setToolsOpen(!toolsOpen)}>{t("otherTools")} <span aria-hidden="true"> ▾</span></button>
          <div id="other-tools-links" className="nav-tools-list" hidden={!toolsOpen}>
            {TOOL_LINKS.map((link) => <Link key={link.href} className="nav-link" href={hasSpanishVersion(link.href) ? localizePath(link.href, locale) : link.href} aria-current={pathname === link.href || pathname === localizePath(link.href, locale) ? "page" : undefined} onClick={() => { setToolsOpen(false); setMenuOpen(false); }}>{t(link.label)}</Link>)}
          </div>
        </div>

        {ACCOUNTS_ENABLED && (isAuthenticated && user ? (
          <div className="user-menu">
            <Link href={localizePath("/profile", locale)} className="nav-link">
              {user.name || user.email.split("@")[0]}
            </Link>
            <button type="button" onClick={logout} className="nav-link nav-button">
              {t("signOut")}
            </button>
          </div>
        ) : (
          <Link href={localizePath("/login", locale)} className="nav-link nav-account-link">
            {t("signIn")}
          </Link>
        ))}
        {hasSpanishVersion(pathname) && (
          <Link
            href={localizePath(pathname, locale === "en" ? "es" : "en")}
            className="nav-link nav-language-link"
            hrefLang={locale === "en" ? "es" : "en"}
          >
            {t("language")}
          </Link>
        )}
        <button
          type="button"
          className="nav-theme-toggle nav-theme-toggle-desktop"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-pressed={theme === "dark"}
        >
          {theme === "dark" ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <line x1="12" y1="2" x2="12" y2="4" />
              <line x1="12" y1="20" x2="12" y2="22" />
              <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
              <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
              <line x1="2" y1="12" x2="4" y2="12" />
              <line x1="20" y1="12" x2="22" y2="12" />
              <line x1="4.93" y1="19.07" x2="6.34" y2="17.66" />
              <line x1="17.66" y1="6.34" x2="19.07" y2="4.93" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
      </nav>
    </header>
  );
}
