import { ReactNode } from "react";
import "./content.css";

/** A highlighted "intuition / first-principles" aside. */
export function Callout({
  kind = "intuition",
  title,
  children,
}: {
  kind?: "intuition" | "note" | "warning" | "key";
  title?: string;
  children: ReactNode;
}) {
  const icon = {
    intuition: "◎",
    note: "▹",
    warning: "△",
    key: "✦",
  }[kind];
  const defaultTitle = {
    intuition: "Intuition",
    note: "Note",
    warning: "Watch out",
    key: "Key idea",
  }[kind];
  return (
    <aside className={`callout callout-${kind}`}>
      <div className="callout-head">
        <span className="callout-icon">{icon}</span>
        <span className="callout-title">{title ?? defaultTitle}</span>
      </div>
      <div className="callout-body">{children}</div>
    </aside>
  );
}

/** Section heading inside a lesson. */
export function Section({
  n,
  title,
  children,
}: {
  n?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="lesson-section">
      <h2 className="lesson-h2">
        {n && <span className="lesson-h2-n mono">{n}</span>}
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Two-column layout: prose on one side, a sim/figure on the other. */
export function Split({
  children,
  reverse = false,
}: {
  children: ReactNode;
  reverse?: boolean;
}) {
  return <div className={"split" + (reverse ? " reverse" : "")}>{children}</div>;
}

/** A figure card wrapping a simulation, with a caption. */
export function Figure({
  children,
  caption,
}: {
  children: ReactNode;
  caption?: ReactNode;
}) {
  return (
    <figure className="figure">
      <div className="figure-body">{children}</div>
      {caption && <figcaption className="figure-cap">{caption}</figcaption>}
    </figure>
  );
}

export function TryThis({ children }: { children: ReactNode }) {
  return (
    <div className="try-this">
      <span className="try-this-tag">Try this</span>
      <div>{children}</div>
    </div>
  );
}
