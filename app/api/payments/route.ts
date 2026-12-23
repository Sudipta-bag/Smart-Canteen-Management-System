import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { coalesceIdempotentRequest } from "@/lib/idempotency";
import {
  cancelPaymentTransaction,
  initiateUpiPayment,
  submitUpiUtrReference,
  verifyRazorpayPaymentSignature,
} from "@/services/orderService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const gatewayOrderId = searchParams.get("gatewayOrderId");

    if (gatewayOrderId) {
      const tx = await prisma.paymentTransaction.findFirst({
        where: { gatewayOrderId, customerId: session.customerId },
      });
      if (!tx) {
        return NextResponse.json(
          { error: "Payment transaction not found." },
          { status: 404 }
        );
      }
      return NextResponse.json({
        transaction: tx,
        expiresAt: new Date(tx.createdAt.getTime() + 5 * 60 * 1000).toISOString(),
        serverTime: new Date().toISOString(),
      });
    }

    const transactions = await prisma.paymentTransaction.findMany({
      where: { customerId: session.customerId },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return NextResponse.json({ transactions });
  } catch (error) {
    console.error("GET /api/payments error:", error);
    return NextResponse.json(
      { error: "Failed to load payment status." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to make a payment." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const action = String(body?.action || "initiate");

    if (action === "cancel") {
      if (!body?.gatewayOrderId) {
        return NextResponse.json(
          { error: "gatewayOrderId is required." },
          { status: 400 }
        );
      }
      await cancelPaymentTransaction(
        String(body.gatewayOrderId),
        session.customerId
      );
      return NextResponse.json({ ok: true, status: "CANCELLED" });
    }

    if (action === "initiate") {
      const rawIdem =
        (typeof body?.idempotencyKey === "string" && body.idempotencyKey.trim()) ||
        req.headers.get("x-idempotency-key")?.trim() ||
        undefined;

      const paymentSession = await coalesceIdempotentRequest(
        rawIdem ? `payinit:${session.customerId}:${rawIdem}` : null,
        () =>
          initiateUpiPayment({
            branchId: body?.branchId || undefined,
            customerId: session.customerId,
            tableId: body?.tableId || undefined,
            orderType: body?.orderType || "TAKEAWAY",
            upiApp:
              typeof body?.upiApp === "string" && body.upiApp.trim()
                ? body.upiApp.trim()
                : "UPI",
            upiId: typeof body?.upiId === "string" ? body.upiId : undefined,
            items: body?.items,
          }),
        10_000
      );

      return NextResponse.json({ payment: paymentSession }, { status: 201 });
    }

    if (action === "verify_razorpay") {
      if (
        !body?.gatewayOrderId ||
        !body?.razorpayOrderId ||
        !body?.razorpayPaymentId ||
        !body?.razorpaySignature
      ) {
        return NextResponse.json(
          { error: "Incomplete Razorpay verification payload." },
          { status: 400 }
        );
      }
      const verified = await verifyRazorpayPaymentSignature({
        gatewayOrderId: String(body.gatewayOrderId),
        razorpayOrderId: String(body.razorpayOrderId),
        razorpayPaymentId: String(body.razorpayPaymentId),
        razorpaySignature: String(body.razorpaySignature),
        customerId: session.customerId,
      });
      return NextResponse.json({ ok: true, transaction: verified });
    }

    if (action === "submit_utr") {
      if (!body?.gatewayOrderId || !body?.utr) {
        return NextResponse.json(
          { error: "Payment session and 12-digit UTR number are required." },
          { status: 400 }
        );
      }
      const updated = await submitUpiUtrReference({
        gatewayOrderId: String(body.gatewayOrderId),
        utr: String(body.utr),
        customerId: session.customerId,
      });
      return NextResponse.json({ ok: true, transaction: updated });
    }

    return NextResponse.json({ error: "Unsupported payment action." }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to initiate payment.";
    console.error("POST /api/payments error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
