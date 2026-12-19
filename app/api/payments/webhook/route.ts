import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { authorizePaymentTransaction } from "@/services/orderService";

export const dynamic = "force-dynamic";

function verifyHmacHex(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature.trim(), "utf8");
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

/**
 * Real server-to-server Payment Gateway Webhook endpoint.
 * Supports:
 * 1. Razorpay webhooks (`x-razorpay-signature` signed with `RAZORPAY_WEBHOOK_SECRET`)
 * 2. CanteenX PSP webhooks (`x-canteenx-signature` signed with `PAYMENT_WEBHOOK_SECRET`)
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const rzpSignature = req.headers.get("x-razorpay-signature");
    const cxSignature = req.headers.get("x-canteenx-signature");

    if (rzpSignature) {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
      if (!secret || !verifyHmacHex(rawBody, rzpSignature, secret)) {
        return NextResponse.json(
          { error: "Invalid Razorpay webhook signature." },
          { status: 401 }
        );
      }

      const payload = JSON.parse(rawBody);
      const event = String(payload?.event || "");
      if (event === "payment.captured" || event === "order.paid" || event === "qr_code.credited") {
        const entity =
          payload?.payload?.payment?.entity ||
          payload?.payload?.order?.entity ||
          {};
        const gatewayOrderId =
          entity?.notes?.gatewayOrderId || entity?.receipt || "";
        const transactionRef = entity?.acquirer_data?.upi_transaction_id || entity?.id;

        if (!gatewayOrderId) {
          return NextResponse.json(
            { error: "Missing gatewayOrderId in webhook payload." },
            { status: 400 }
          );
        }

        const updated = await authorizePaymentTransaction({
          gatewayOrderId: String(gatewayOrderId),
          transactionRef: transactionRef ? String(transactionRef) : undefined,
          upiId: entity?.vpa ? String(entity.vpa) : undefined,
        });
        return NextResponse.json({ ok: true, transaction: updated });
      }

      return NextResponse.json({ ok: true, ignored: event });
    }

    if (cxSignature) {
      const secret =
        process.env.PAYMENT_WEBHOOK_SECRET?.trim() ||
        process.env.AUTH_SECRET?.trim();
      if (!secret || !verifyHmacHex(rawBody, cxSignature, secret)) {
        return NextResponse.json(
          { error: "Invalid webhook signature." },
          { status: 401 }
        );
      }

      const payload = JSON.parse(rawBody);
      if (!payload?.gatewayOrderId) {
        return NextResponse.json(
          { error: "gatewayOrderId is required." },
          { status: 400 }
        );
      }

      const updated = await authorizePaymentTransaction({
        gatewayOrderId: String(payload.gatewayOrderId),
        transactionRef: payload?.transactionRef
          ? String(payload.transactionRef)
          : undefined,
        upiApp: payload?.upiApp ? String(payload.upiApp) : undefined,
        upiId: payload?.upiId ? String(payload.upiId) : undefined,
      });
      return NextResponse.json({ ok: true, transaction: updated });
    }

    return NextResponse.json(
      { error: "Missing webhook signature header." },
      { status: 401 }
    );
  } catch (error) {
    console.error("POST /api/payments/webhook error:", error);
    const message =
      error instanceof Error ? error.message : "Webhook processing failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
