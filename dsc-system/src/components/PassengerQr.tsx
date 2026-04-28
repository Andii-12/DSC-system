"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

type Props = {
  value: string | undefined | null;
  size?: number;
};

export function PassengerQr({ value, size = 86 }: Props) {
  const v = (value ?? "").trim();
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let alive = true;
    if (!/^\d{6}$/.test(v)) {
      Promise.resolve().then(() => {
        if (alive) setDataUrl("");
      });
      return;
    }
    QRCode.toDataURL(v, {
      margin: 1,
      width: size,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((url) => {
        if (alive) setDataUrl(url);
      })
      .catch(() => {
        if (alive) setDataUrl("");
      });
    return () => {
      alive = false;
    };
  }, [v, size]);

  if (!dataUrl) {
    return (
      <div
        className="flex items-center justify-center border border-neutral-300 bg-white text-[10px] text-neutral-400"
        style={{ width: size, height: size }}
      >
        QR
      </div>
    );
  }

  return <img src={dataUrl} width={size} height={size} alt="QR" className="border border-neutral-300 bg-white" />;
}

