"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

type Props = {
  value: string | undefined | null;
};

export function BoardingPassBarcode({ value }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const code = (value ?? "").trim();

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    if (!/^\d{6}$/.test(code)) {
      el.replaceChildren();
      return;
    }
    try {
      JsBarcode(el, code, {
        format: "CODE128",
        width: 1.4,
        height: 36,
        displayValue: true,
        fontSize: 10,
        margin: 2,
        background: "#ffffff",
        lineColor: "#000000",
      });
    } catch {
      el.replaceChildren();
    }
  }, [code]);

  if (!/^\d{6}$/.test(code)) {
    return (
      <div className="text-right">
        <div className="font-mono text-sm font-semibold tracking-widest text-neutral-400">------</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end">
      <svg ref={svgRef} className="max-h-[48px] w-[min(180px,100%)]" aria-hidden />
    </div>
  );
}
