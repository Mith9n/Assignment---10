import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "./logo";

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.23.2 2.23.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M4.98 3.5A2.5 2.5 0 1 1 0 3.5a2.5 2.5 0 0 1 4.98 0M.5 8h4V24h-4zM8.5 8h3.83v2.19h.05c.53-1 1.84-2.19 3.79-2.19 4.05 0 4.8 2.67 4.8 6.14V24h-4v-8.55c0-2.04-.04-4.67-2.85-4.67-2.85 0-3.29 2.23-3.29 4.53V24h-4z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Footer() {
  return (
    <footer className="mt-auto bg-[#123326] text-[#dfeee3]">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 sm:px-6 md:grid-cols-4 lg:gap-10 lg:px-8 lg:py-14">
        <div className="col-span-2 space-y-4 md:col-span-1">
          <Logo light />
          <p className="max-w-xs text-sm leading-relaxed text-[#b9cfc0]">
            Binly makes waste collection and recycling simple for homes and businesses. Request a pickup, track it, and help keep our city clean.
          </p>
          <div className="flex items-center gap-2.5">
            {[
              { label: "X", icon: <XIcon /> },
              { label: "Facebook", icon: <FacebookIcon /> },
              { label: "LinkedIn", icon: <LinkedInIcon /> },
              { label: "Instagram", icon: <InstagramIcon /> },
            ].map((s) => (
              <a
                key={s.label}
                href="#"
                aria-label={s.label}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-accent hover:text-accent-foreground"
              >
                {s.icon}
              </a>
            ))}
          </div>
        </div>

        <div>
          <h4 className="mb-3 font-heading text-base font-semibold text-white sm:mb-4 sm:text-lg">Quick Links</h4>
          <ul className="space-y-2.5 text-sm">
            {[
              { href: "/", label: "Home" },
              { href: "/about", label: "About Us" },
              { href: "/services", label: "Services" },
              { href: "/waste-categories", label: "Waste Categories" },
              { href: "/login", label: "Login" },
              { href: "/register", label: "Register" },
            ].map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[#b9cfc0] transition hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="mb-3 font-heading text-base font-semibold text-white sm:mb-4 sm:text-lg">Waste Categories</h4>
          <ul className="space-y-2.5 text-sm">
            {["Plastic", "Paper & Cardboard", "Glass", "Metal", "Organic Waste", "E-Waste"].map((c) => (
              <li key={c}>
                <Link href="/waste-categories" className="text-[#b9cfc0] transition hover:text-white">
                  {c}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="col-span-2 md:col-span-1">
          <h4 className="mb-3 font-heading text-base font-semibold text-white sm:mb-4 sm:text-lg">Contact</h4>
          <ul className="space-y-2.5 text-sm text-[#b9cfc0] sm:space-y-3">
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span className="min-w-0 break-words">24 Green Street, Dhaka 1212, Bangladesh</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-accent" /> <span className="min-w-0 break-words">hello@binly.app</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 shrink-0 text-accent" /> <span className="min-w-0">+880 1700 000000</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-[#9fb9a8] sm:flex-row sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Binly. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="transition hover:text-white">
              Privacy Policy
            </Link>
            <Link href="/terms" className="transition hover:text-white">
              Terms and Conditions
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
