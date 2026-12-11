"use client";

import React, { useMemo } from "react";
import QRCode from "qrcode";

interface QrMatrixProps {
  seedText: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Generates a real, scannable ISO/IEC 18004 QR code SVG (no center logo or overlay)
 * with a clean white quiet zone for UPI payment apps and digital pickup coupons.
 */
export function QrMatrix({
  seedText,
  className = "h-40 w-40 rounded-xl border border-slate-100 bg-white p-2 shadow-xs",
  ariaLabel,
}: QrMatrixProps) {
  const { viewSize, pathData } = useMemo(() => {
    const content = seedText || "canteenx";
    const qr = QRCode.create(content, { errorCorrectionLevel: "M" });
    const moduleCount = qr.modules.size;
    const quietZone = 2;
    const total = moduleCount + quietZone * 2;

    const commands: string[] = [];
    for (let r = 0; r < moduleCount; r++) {
      for (let c = 0; c < moduleCount; c++) {
        if (qr.modules.get(r, c)) {
          const x = c + quietZone;
          const y = r + quietZone;
          commands.push(`M${x},${y}h1v1h-1z`);
        }
      }
    }

    return {
      viewSize: total,
      pathData: commands.join(""),
    };
  }, [seedText]);

  return (
    <svg
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      className={className}
      role="img"
      aria-label={ariaLabel || `QR code for ${seedText}`}
    >
      <rect x={0} y={0} width={viewSize} height={viewSize} fill="#ffffff" />
      <path d={pathData} fill="#000000" />
    </svg>
  );
}
