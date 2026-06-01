import { ReactNode } from "react";
import { useCanvas, DrawFn } from "../hooks/useCanvas";
import "./screen.css";

/**
 * An instrument "screen": a framed canvas with optional corner labels and a
 * status light. Pass a DrawFn; set `animate={false}` for static plots that
 * only redraw when their inputs change.
 */
export function Screen({
  draw,
  animate = true,
  height = 260,
  label,
  corner,
  live = false,
  className = "",
}: {
  draw: DrawFn;
  animate?: boolean;
  height?: number;
  label?: string;
  corner?: ReactNode;
  live?: boolean;
  className?: string;
}) {
  const ref = useCanvas(draw, animate);
  return (
    <div className={"screen " + className} style={{ height }}>
      <canvas ref={ref} className="screen-canvas" />
      {(label || live) && (
        <div className="screen-tl">
          {live && <span className="screen-live" />}
          {label && <span className="screen-label">{label}</span>}
        </div>
      )}
      {corner && <div className="screen-tr">{corner}</div>}
      <div className="screen-scan" aria-hidden="true" />
      <div className="screen-bezel" />
    </div>
  );
}
