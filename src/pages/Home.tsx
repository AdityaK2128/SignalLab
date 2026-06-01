import { Link } from "react-router-dom";
import { useCanvas } from "../hooks/useCanvas";
import { useCountUp } from "../hooks/useCountUp";
import { PARTS, TOTAL_LESSONS, FLAT_LESSONS } from "../data/curriculum";
import { COLORS } from "../lib/plot";
import { TAU, waveAt } from "../lib/dsp";
import "./home.css";

export default function Home() {
  return (
    <div className="home">
      <Hero />
      <div className="container">
        <PathSection />
        <FeatureRow />
        <FooterNote />
      </div>
    </div>
  );
}

/* ---------------- Hero with animated multi-trace scope ---------------- */
function Hero() {
  const canvasRef = useCanvas((ctx, w, h, t) => {
    // layered traveling waves — the "instrument warming up" feel
    const traces = [
      { color: COLORS.amber, f: 1.0, a: 0.55, speed: 0.6, phase: 0 },
      { color: COLORS.teal, f: 2.0, a: 0.32, speed: -0.9, phase: 1.2 },
      { color: COLORS.coral, f: 0.5, a: 0.7, speed: 0.4, phase: 2.4 },
    ];
    for (const tr of traces) {
      ctx.save();
      ctx.strokeStyle = tr.color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.shadowColor = tr.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const xn = x / w;
        const y =
          (waveAt("sine", xn * TAU * tr.f + t * tr.speed * TAU + tr.phase) *
            tr.a *
            h) /
          2.6;
        const py = h / 2 - y;
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  });

  return (
    <header className="hero">
      <canvas ref={canvasRef} className="hero-canvas" />
      <div className="hero-veil" />
      <div className="container hero-inner">
        <span className="eyebrow">A first-principles playground</span>
        <h1 className="hero-title">
          Learn <span className="grad">signals</span> &amp;{" "}
          <span className="grad">antennas</span>
          <br /> the way they actually work.
        </h1>
        <p className="hero-lede">
          From a single sine wave to a full software-defined radio. Every idea is
          built up from scratch, with controls you can grab and simulations that
          run live in your browser — so the intuition sticks before the math does.
        </p>
        <div className="hero-cta">
          <Link to={`/lesson/${FLAT_LESSONS[0].slug}`} className="cta-primary">
            Start from the beginning →
          </Link>
          <Link to="/lesson/spectrum-analyzer" className="cta-secondary">
            Jump to the spectrum analyzer
          </Link>
        </div>
        <div className="hero-stats">
          <Stat n={TOTAL_LESSONS.toString()} label="interactive lessons" />
          <Stat n={PARTS.length.toString()} label="parts, basics → SDR" />
          <Stat n="100%" label="runs in your browser" />
        </div>
      </div>
    </header>
  );
}

function Stat({ n, label }: { n: string; label: string }) {
  const [value, ref] = useCountUp(n);
  return (
    <div className="stat">
      <span className="stat-n mono" ref={ref}>
        {value}
      </span>
      <span className="stat-l">{label}</span>
    </div>
  );
}

/* ---------------- Curriculum path ---------------- */
function PathSection() {
  let counter = 0;
  return (
    <section className="path">
      <div className="section-head">
        <span className="eyebrow">The path</span>
        <h2>{PARTS.length} parts, one continuous thread</h2>
        <p className="muted">
          Each part assumes only the one before it. Read top to bottom, or dive
          into whatever you're chasing right now.
        </p>
      </div>

      {PARTS.map((part) => (
        <div key={part.id} className="part-block">
          <div className="part-rail" style={{ background: part.accent }} />
          <div className="part-head">
            <h3 style={{ color: part.accent }}>{part.title}</h3>
            <p className="muted part-tagline">{part.tagline}</p>
          </div>
          <div className="lesson-grid">
            {part.lessons.map((l) => {
              counter += 1;
              const num = counter;
              return (
                <Link
                  key={l.slug}
                  to={`/lesson/${l.slug}`}
                  className="lesson-card"
                  style={{ "--accent": part.accent } as React.CSSProperties}
                >
                  <div className="lesson-card-top">
                    <span className="lesson-num mono">
                      {num.toString().padStart(2, "0")}
                    </span>
                    <span className="lesson-min mono">{l.minutes} min</span>
                  </div>
                  <h4>{l.title}</h4>
                  <p>{l.blurb}</p>
                  <span className="lesson-go">Open →</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

/* ---------------- Feature row ---------------- */
function FeatureRow() {
  const features = [
    {
      icon: "◎",
      title: "Built for intuition",
      body: "Sliders, not formulas first. Grab amplitude, frequency, phase, modulation index — and watch the consequence immediately.",
    },
    {
      icon: "♪",
      title: "Signals you can hear",
      body: "Audio-range demos play through the Web Audio API, so AM, FM and beats aren't abstractions — they're sounds.",
    },
    {
      icon: "⊞",
      title: "A real FFT inside",
      body: "The spectrum views run an actual Cooley–Tukey transform on your signal (or your mic). The same view you stare at in SDR software.",
    },
    {
      icon: "⟂",
      title: "All the way to antennas",
      body: "Finish on radiated fields, dipole sizing, radiation patterns and polarization — the physics behind the capture.",
    },
  ];
  return (
    <section className="features">
      {features.map((f) => (
        <div key={f.title} className="feature">
          <span className="feature-icon">{f.icon}</span>
          <h4>{f.title}</h4>
          <p className="muted">{f.body}</p>
        </div>
      ))}
    </section>
  );
}

function FooterNote() {
  return (
    <footer className="home-foot">
      <p className="muted">
        Made for tinkering with SDR. Best with headphones and a mouse you don't
        mind dragging. Nothing here leaves your browser.
      </p>
      <Link to={`/lesson/${FLAT_LESSONS[0].slug}`} className="cta-primary">
        Begin → What is a signal?
      </Link>
    </footer>
  );
}
