import { ReactNode, useId } from "react";
import "./controls.css";

/* ---------------- Slider ---------------- */
export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  unit = "",
  format,
  color = "var(--amber)",
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  unit?: string;
  format?: (v: number) => string;
  color?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  const shown = format ? format(value) : `${round(value)}${unit ? " " + unit : ""}`;
  return (
    <div className={"ctl-slider" + (disabled ? " is-disabled" : "")}>
      <label htmlFor={id} className="ctl-row">
        <span className="ctl-label">{label}</span>
        <span className="ctl-value mono">{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={
          {
            "--pct": pct + "%",
            "--accent": color,
          } as React.CSSProperties
        }
      />
    </div>
  );
}

function round(v: number) {
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

/* ---------------- Segmented control ---------------- */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="ctl-segmented-wrap">
      {label && <span className="ctl-label">{label}</span>}
      <div className="ctl-segmented" role="tablist">
        {options.map((o) => (
          <button
            key={o.value}
            role="tab"
            aria-selected={o.value === value}
            className={"seg" + (o.value === value ? " is-active" : "")}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Toggle ---------------- */
export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      className={"ctl-toggle" + (checked ? " is-on" : "")}
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
    >
      <span className="ctl-toggle-track">
        <span className="ctl-toggle-thumb" />
      </span>
      <span className="ctl-label">{label}</span>
    </button>
  );
}

/* ---------------- Readout (big mono value) ---------------- */
export function Readout({
  label,
  value,
  unit,
  color = "var(--amber)",
}: {
  label: string;
  value: string;
  unit?: string;
  color?: string;
}) {
  return (
    <div className="ctl-readout">
      <div className="ctl-readout-label">{label}</div>
      <div className="ctl-readout-value mono" style={{ color }}>
        {value}
        {unit && <span className="ctl-readout-unit">{unit}</span>}
      </div>
    </div>
  );
}

/* ---------------- Push button ---------------- */
export function Button({
  children,
  onClick,
  active = false,
  variant = "ghost",
}: {
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  variant?: "ghost" | "solid";
}) {
  return (
    <button
      className={`ctl-btn ctl-btn-${variant}` + (active ? " is-active" : "")}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/* ---------------- Control panel container ---------------- */
export function Panel({
  title,
  children,
  right,
}: {
  title?: string;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="ctl-panel">
      {(title || right) && (
        <div className="ctl-panel-head">
          {title && <span className="ctl-panel-title">{title}</span>}
          {right}
        </div>
      )}
      <div className="ctl-panel-body">{children}</div>
    </div>
  );
}
