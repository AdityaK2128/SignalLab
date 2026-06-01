import katex from "katex";
import { useMemo } from "react";

/** Inline math: <M>{"e^{j\\omega t}"}</M> */
export function M({ children }: { children: string }) {
  const html = useMemo(
    () =>
      katex.renderToString(children, {
        throwOnError: false,
        displayMode: false,
      }),
    [children]
  );
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Display (block) math, centered on its own line. */
export function Eq({ children }: { children: string }) {
  const html = useMemo(
    () =>
      katex.renderToString(children, {
        throwOnError: false,
        displayMode: true,
      }),
    [children]
  );
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
