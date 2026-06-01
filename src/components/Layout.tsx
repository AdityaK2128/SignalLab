import { ReactNode, useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { PARTS, TOTAL_LESSONS } from "../data/curriculum";
import "./layout.css";

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  // close mobile drawer + scroll to top on navigation
  useEffect(() => {
    setOpen(false);
    const main = document.getElementById("scroll-main");
    if (main) main.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <Sidebar open={open} />
      <div
        className={"scrim" + (open ? " show" : "")}
        onClick={() => setOpen(false)}
      />
      <div className="app-main">
        <MobileBar onMenu={() => setOpen((v) => !v)} />
        <main id="scroll-main" className="scroll-main">
          {children}
        </main>
      </div>
    </div>
  );
}

function Sidebar({ open }: { open: boolean }) {
  return (
    <aside className={"sidebar" + (open ? " open" : "")}>
      <Link to="/" className="brand">
        <BrandMark />
        <div className="brand-text">
          <span className="brand-name">SignalLab</span>
          <span className="brand-sub">signals · dsp · sdr · antennas</span>
        </div>
      </Link>

      <nav className="nav">
        <NavLink to="/" end className="nav-home">
          <span className="nav-home-icon">⌂</span> Overview
        </NavLink>

        {PARTS.map((part, pi) => (
          <div key={part.id} className="nav-group">
            <div className="nav-group-head">
              <span
                className="nav-group-dot"
                style={{ background: part.accent }}
              />
              <span className="nav-group-title">{part.title}</span>
            </div>
            <ul className="nav-list">
              {part.lessons.map((l) => (
                <li key={l.slug}>
                  <NavLink
                    to={`/lesson/${l.slug}`}
                    className={({ isActive }) =>
                      "nav-item" + (isActive ? " active" : "")
                    }
                    style={
                      { "--accent": part.accent } as React.CSSProperties
                    }
                  >
                    <span className="nav-item-rail" />
                    {l.title}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sidebar-foot">
        <span className="mono">{TOTAL_LESSONS} lessons</span>
        <span className="mono muted">built to be tinkered with</span>
      </div>
    </aside>
  );
}

function MobileBar({ onMenu }: { onMenu: () => void }) {
  return (
    <div className="mobilebar">
      <button className="mobilebar-menu" onClick={onMenu} aria-label="Menu">
        <span /> <span /> <span />
      </button>
      <Link to="/" className="mobilebar-brand">
        <BrandMark size={22} />
        SignalLab
      </Link>
    </div>
  );
}

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className="brandmark"
    >
      <rect width="32" height="32" rx="8" fill="#0c111c" />
      <rect width="32" height="32" rx="8" fill="url(#bg)" fillOpacity="0.5" />
      <path
        d="M2 16 C 6 4, 8 4, 12 16 S 18 28, 22 16 S 27 6, 30 16"
        stroke="#f0a830"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <defs>
        <radialGradient id="bg" cx="0.7" cy="0.1" r="1">
          <stop stopColor="#f0a830" stopOpacity="0.25" />
          <stop offset="1" stopColor="#0c111c" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}
