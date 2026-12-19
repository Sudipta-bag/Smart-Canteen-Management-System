import crypto from "crypto";
import { prisma } from "@/lib/db";
import {
  normalizeUpiAppId,
  UPI_APPS_CATALOG,
  UpiAppId,
} from "@/lib/upiCatalog";

export type ExperimentCohort = "BALANCED" | "OFFER_LED" | "HABIT_LED";
export type HealthStatus = "OPTIMAL" | "DEGRADED" | "UNSTABLE";
export type DevicePlatform = "android" | "ios" | "desktop";

export interface UpiScoreBreakdown {
  userAffinityScore: number;
  successRateScore: number;
  offerScore: number;
  deviceScore: number;
  experimentDelta: number;
}

export interface RankedUpiApp {
  id: UpiAppId;
  name: string;
  tagline: string;
  rank: number;
  score: number;
  reasonTag: string;
  badgeText: string | null;
  cashbackAmount: number;
  minOrderAmount: number;
  offerUnlocked: boolean;
  amountToUnlock: number;
  campaignTitle: string | null;
  campaignSubtitle: string | null;
  campaignSource: "DB" | "ROTATION" | "NONE";
  successRatePercent: number;
  healthStatus: HealthStatus;
  userSuccessCount: number;
  lastUsedAt: string | null;
  isLastUsed: boolean;
  installedOnDevice: boolean;
  breakdown: UpiScoreBreakdown;
}

export interface UpiRecommendationResult {
  month: string;
  experimentCohort: ExperimentCohort;
  evaluatedTransactions: number;
  recommendedApp: RankedUpiApp;
  topPicks: RankedUpiApp[];
  allApps: RankedUpiApp[];
}

export interface RecommendUpiInput {
  customerId?: string | null;
  amount: number;
  branchId?: string | null;
  platform?: DevicePlatform;
  installedApps?: string[];
  month?: string | null;
}

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getCurrentIstMonth(): string {
  const istNow = new Date(Date.now() + IST_OFFSET_MS);
  const year = istNow.getUTCFullYear();
  const month = String(istNow.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function resolveTargetMonth(rawMonth?: string | null): string {
  if (rawMonth && MONTH_REGEX.test(rawMonth.trim())) {
    return rawMonth.trim();
  }
  return getCurrentIstMonth();
}

function getCohortForUserMonth(
  customerId: string | null | undefined,
  month: string
): ExperimentCohort {
  if (!customerId) return "BALANCED";
  const digest = crypto
    .createHash("sha256")
    .update(`${customerId}:${month}`)
    .digest();
  const bucket = digest[0] % 3;
  if (bucket === 0) return "BALANCED";
  if (bucket === 1) return "OFFER_LED";
  return "HABIT_LED";
}

interface ResolvedOffer {
  title: string | null;
  subtitle: string | null;
  badgeText: string | null;
  cashbackAmount: number;
  minOrderAmount: number;
  priorityBoost: number;
  source: "DB" | "NONE";
}

function roundScore(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildReasonTag(params: {
  isLastUsed: boolean;
  userSuccessCount: number;
  offerUnlocked: boolean;
  badgeText: string | null;
  amountToUnlock: number;
  healthStatus: HealthStatus;
  successRatePercent: number;
  rank: number;
}): string {
  if (params.healthStatus !== "OPTIMAL") {
    return `${params.successRatePercent}% PSR • Slower right now`;
  }
  if (params.isLastUsed && params.offerUnlocked && params.badgeText) {
    return `Last Used • ${params.badgeText}`;
  }
  if (params.offerUnlocked && params.badgeText) {
    return params.rank === 1
      ? `Best Pick • ${params.badgeText}`
      : params.badgeText;
  }
  if (params.isLastUsed || params.userSuccessCount >= 2) {
    return "Your Frequent App";
  }
  if (params.amountToUnlock > 0) {
    return `Add ₹${Math.ceil(params.amountToUnlock)} for offer`;
  }
  return `${params.successRatePercent}% Instant Success`;
}

export async function getUpiRecommendations(
  input: RecommendUpiInput
): Promise<UpiRecommendationResult> {
  const targetMonth = resolveTargetMonth(input.month);
  const amount = Math.max(0, Number(input.amount) || 0);
  const platform: DevicePlatform = input.platform ?? "desktop";
  const cohort = getCohortForUserMonth(input.customerId, targetMonth);

  const nowMs = Date.now();
  const ninetyDaysAgo = new Date(nowMs - 90 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(nowMs - 30 * 24 * 60 * 60 * 1000);
  const twentyFourHoursAgo = nowMs - 24 * 60 * 60 * 1000;

  const branchId = input.branchId?.trim() || null;

  const [campaigns, recentPlatformTx, customerTx] = await Promise.all([
    prisma.upiAppCampaign.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ activeMonth: targetMonth }, { activeMonth: null }] },
          branchId
            ? { OR: [{ branchId }, { branchId: null }] }
            : { branchId: null },
        ],
      },
      orderBy: [{ priorityBoost: "desc" }, { cashbackAmount: "desc" }],
    }),
    prisma.paymentTransaction.findMany({
      where: {
        method: "UPI",
        createdAt: { gte: thirtyDaysAgo },
        ...(branchId ? { branchId } : {}),
      },
      select: {
        upiApp: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 1500,
    }),
    input.customerId
      ? prisma.paymentTransaction.findMany({
          where: {
            customerId: input.customerId,
            method: "UPI",
            createdAt: { gte: ninetyDaysAgo },
          },
          select: {
            upiApp: true,
            status: true,
            createdAt: true,
            amount: true,
          },
          orderBy: { createdAt: "desc" },
          take: 200,
        })
      : Promise.resolve([]),
  ]);

  const installedSet = new Set<UpiAppId>();
  for (const raw of input.installedApps ?? []) {
    const norm = normalizeUpiAppId(raw);
    if (norm) installedSet.add(norm);
  }

  // Track user's most recently completed UPI app
  let mostRecentCompletedApp: UpiAppId | null = null;
  const customerStats = new Map<
    UpiAppId,
    { rawAffinity: number; successCount: number; lastUsedAt: string | null }
  >();

  for (const tx of customerTx) {
    const appId = normalizeUpiAppId(tx.upiApp);
    if (!appId) continue;

    const ageDays = Math.max(
      0,
      (nowMs - tx.createdAt.getTime()) / (24 * 60 * 60 * 1000)
    );
    const entry = customerStats.get(appId) ?? {
      rawAffinity: 0,
      successCount: 0,
      lastUsedAt: null,
    };

    if (tx.status === "VERIFIED" || tx.status === "AUTHORIZED") {
      entry.successCount += 1;
      entry.rawAffinity += 14 * Math.exp(-ageDays / 21);
      if (!entry.lastUsedAt) {
        entry.lastUsedAt = tx.createdAt.toISOString();
      }
      if (!mostRecentCompletedApp) {
        mostRecentCompletedApp = appId;
      }
    } else if (tx.status === "CANCELLED" || tx.status === "FAILED") {
      entry.rawAffinity -= 4 * Math.exp(-ageDays / 7);
    }

    customerStats.set(appId, entry);
  }

  // Aggregate rolling platform PSP health per UPI app (with higher weight on last 24h)
  const platformHealthMap = new Map<
    UpiAppId,
    { weightedSuccess: number; weightedTotal: number }
  >();

  for (const tx of recentPlatformTx) {
    const appId = normalizeUpiAppId(tx.upiApp);
    if (!appId) continue;

    const isSuccess = tx.status === "VERIFIED" || tx.status === "AUTHORIZED";
    // Only genuine gateway failures indicate PSP instability; user-cancelled app switches do not.
    const isFailure = tx.status === "FAILED";

    if (!isSuccess && !isFailure) continue;

    const weight = tx.createdAt.getTime() >= twentyFourHoursAgo ? 2.5 : 1;
    const agg = platformHealthMap.get(appId) ?? {
      weightedSuccess: 0,
      weightedTotal: 0,
    };
    agg.weightedTotal += weight;
    if (isSuccess) agg.weightedSuccess += weight;
    platformHealthMap.set(appId, agg);
  }

  // Score every app in catalog
  const scoredDrafts = UPI_APPS_CATALOG.map((meta) => {
    // 1. User Affinity & Recency (0 - 35)
    const cust = customerStats.get(meta.id);
    const isLastUsed = mostRecentCompletedApp === meta.id;
    const rawUserScore =
      Math.max(0, cust?.rawAffinity ?? 0) + (isLastUsed ? 8 : 0);
    const userAffinityScore = roundScore(Math.min(35, rawUserScore));

    // 2. Platform Rolling Success Rate / PSP Health (0 - 25)
    const healthAgg = platformHealthMap.get(meta.id);
    const priorTotal = 25;
    const priorSuccess = meta.defaultReliability * priorTotal;
    const psr = healthAgg
      ? (healthAgg.weightedSuccess + priorSuccess) /
        (healthAgg.weightedTotal + priorTotal)
      : meta.defaultReliability;
    const successRatePercent = Math.round(psr * 100);
    const healthStatus: HealthStatus =
      successRatePercent >= 90
        ? "OPTIMAL"
        : successRatePercent >= 78
        ? "DEGRADED"
        : "UNSTABLE";
    const successRateScore = roundScore(psr * 25);

    // 3. Monthly Campaign & Cart Offer Score (0 - 28), prioritizing branch-specific offers
    const matchingCampaigns = campaigns.filter(
      (c) => normalizeUpiAppId(c.upiApp) === meta.id
    );
    const branchMonthCampaign = branchId
      ? matchingCampaigns.find(
          (c) => c.branchId === branchId && c.activeMonth === targetMonth
        )
      : undefined;
    const branchEvergreenCampaign = branchId
      ? matchingCampaigns.find(
          (c) => c.branchId === branchId && c.activeMonth === null
        )
      : undefined;
    const monthCampaign =
      branchMonthCampaign ??
      matchingCampaigns.find(
        (c) => c.branchId === null && c.activeMonth === targetMonth
      );
    const evergreenCampaign =
      branchEvergreenCampaign ??
      matchingCampaigns.find(
        (c) => c.branchId === null && c.activeMonth === null
      );

    let resolvedOffer: ResolvedOffer = {
      title: null,
      subtitle: null,
      badgeText: null,
      cashbackAmount: 0,
      minOrderAmount: 0,
      priorityBoost: 0,
      source: "NONE",
    };

    const chosenDbCampaign = monthCampaign ?? evergreenCampaign;
    if (chosenDbCampaign) {
      resolvedOffer = {
        title: chosenDbCampaign.title,
        subtitle: chosenDbCampaign.subtitle,
        badgeText: chosenDbCampaign.badgeText,
        cashbackAmount: chosenDbCampaign.cashbackAmount,
        minOrderAmount: chosenDbCampaign.minOrderAmount,
        priorityBoost: chosenDbCampaign.priorityBoost,
        source: "DB",
      };
    }

    const hasOffer = resolvedOffer.source !== "NONE";
    const offerUnlocked =
      hasOffer && amount >= Math.max(0, resolvedOffer.minOrderAmount);
    const amountToUnlock =
      hasOffer && !offerUnlocked
        ? Math.max(0, resolvedOffer.minOrderAmount - amount)
        : 0;

    const rawOfferScore = offerUnlocked
      ? resolvedOffer.cashbackAmount * 1.1 + resolvedOffer.priorityBoost * 0.45
      : hasOffer
      ? resolvedOffer.priorityBoost * 0.15
      : 0;
    const offerScore = roundScore(Math.min(28, rawOfferScore));

    // 4. Device / Platform Availability Score (0 - 10)
    const installedOnDevice =
      installedSet.has(meta.id) || (cust?.successCount ?? 0) > 0;
    const platformBase =
      platform === "desktop" ? 5 : meta.supportsIntent ? 6 : 3;
    const deviceScore = roundScore(
      Math.min(10, platformBase + (installedOnDevice ? 4 : 0))
    );

    // 5. Monthly A/B Experiment Adjustment
    let experimentDelta = 0;
    if (cohort === "OFFER_LED") {
      experimentDelta = offerScore * 0.2;
    } else if (cohort === "HABIT_LED") {
      experimentDelta = userAffinityScore * 0.2;
    }
    experimentDelta = roundScore(experimentDelta);

    // Severe PSP outage penalty ensures broken apps drop below healthy ones
    const outagePenalty = healthStatus === "UNSTABLE" ? -18 : 0;

    const totalScore = roundScore(
      userAffinityScore +
        successRateScore +
        offerScore +
        deviceScore +
        experimentDelta +
        outagePenalty
    );

    return {
      id: meta.id,
      name: meta.name,
      tagline: meta.tagline,
      score: totalScore,
      badgeText: resolvedOffer.badgeText,
      cashbackAmount: resolvedOffer.cashbackAmount,
      minOrderAmount: resolvedOffer.minOrderAmount,
      offerUnlocked,
      amountToUnlock,
      campaignTitle: resolvedOffer.title,
      campaignSubtitle: resolvedOffer.subtitle,
      campaignSource: resolvedOffer.source,
      successRatePercent,
      healthStatus,
      userSuccessCount: cust?.successCount ?? 0,
      lastUsedAt: cust?.lastUsedAt ?? null,
      isLastUsed,
      installedOnDevice,
      breakdown: {
        userAffinityScore,
        successRateScore,
        offerScore,
        deviceScore,
        experimentDelta,
      },
    };
  });

  scoredDrafts.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.successRatePercent !== a.successRatePercent) {
      return b.successRatePercent - a.successRatePercent;
    }
    return a.name.localeCompare(b.name);
  });

  const allApps: RankedUpiApp[] = scoredDrafts.map((item, idx) => {
    const rank = idx + 1;
    return {
      ...item,
      rank,
      reasonTag: buildReasonTag({
        isLastUsed: item.isLastUsed,
        userSuccessCount: item.userSuccessCount,
        offerUnlocked: item.offerUnlocked,
        badgeText: item.badgeText,
        amountToUnlock: item.amountToUnlock,
        healthStatus: item.healthStatus,
        successRatePercent: item.successRatePercent,
        rank,
      }),
    };
  });

  return {
    month: targetMonth,
    experimentCohort: cohort,
    evaluatedTransactions: recentPlatformTx.length,
    recommendedApp: allApps[0],
    topPicks: allApps.slice(0, 5),
    allApps,
  };
}

export async function listUpiCampaignsAndTelemetry(
  month?: string | null,
  scopedBranchId?: string | null
) {
  const targetMonth = resolveTargetMonth(month);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [campaigns, txs] = await Promise.all([
    prisma.upiAppCampaign.findMany({
      where: scopedBranchId ? { branchId: scopedBranchId } : undefined,
      orderBy: [{ activeMonth: "desc" }, { priorityBoost: "desc" }, { createdAt: "desc" }],
    }),
    prisma.paymentTransaction.findMany({
      where: {
        method: "UPI",
        createdAt: { gte: thirtyDaysAgo },
        ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
      },
      select: { upiApp: true, status: true, amount: true, createdAt: true },
    }),
  ]);

  let totalPaidOrders = 0;
  for (const tx of txs) {
    if (
      (tx.status === "VERIFIED" || tx.status === "AUTHORIZED") &&
      normalizeUpiAppId(tx.upiApp)
    ) {
      totalPaidOrders += 1;
    }
  }

  const telemetry = UPI_APPS_CATALOG.map((meta) => {
    let successCount = 0;
    let failedCount = 0;
    let volume = 0;

    for (const tx of txs) {
      if (normalizeUpiAppId(tx.upiApp) !== meta.id) continue;
      if (tx.status === "VERIFIED" || tx.status === "AUTHORIZED") {
        successCount += 1;
        volume += tx.amount;
      } else if (tx.status === "FAILED") {
        failedCount += 1;
      }
    }

    const totalAttempts = successCount + failedCount;
    const realSuccessRate =
      totalAttempts > 0
        ? Math.round((successCount / totalAttempts) * 100)
        : null;
    const sharePercent =
      totalPaidOrders > 0
        ? Math.round((successCount / totalPaidOrders) * 100)
        : 0;

    return {
      upiApp: meta.id,
      name: meta.name,
      successCount,
      failedCount,
      totalAttempts,
      sharePercent,
      smoothedSuccessRate: realSuccessRate,
      volume: Math.round(volume),
    };
  });

  return { targetMonth, campaigns, telemetry };
}

export interface UpsertUpiCampaignInput {
  branchId?: string | null;
  upiApp: string;
  title: string;
  subtitle?: string | null;
  badgeText?: string | null;
  cashbackAmount?: number;
  minOrderAmount?: number;
  priorityBoost?: number;
  activeMonth?: string | null;
  isActive?: boolean;
}

export async function createUpiCampaign(input: UpsertUpiCampaignInput) {
  const normalizedApp = normalizeUpiAppId(input.upiApp);
  if (!normalizedApp) {
    throw new Error("Please select a valid UPI app.");
  }
  const title = input.title.trim();
  if (!title || title.length > 60) {
    throw new Error("Campaign title must be 1 to 60 characters.");
  }

  const rawMonth = input.activeMonth?.trim() || null;
  if (rawMonth && !MONTH_REGEX.test(rawMonth)) {
    throw new Error("Active month must be in YYYY-MM format (e.g. 2026-12).");
  }

  const cashbackAmount = Math.max(0, Math.min(500, Number(input.cashbackAmount) || 0));
  const minOrderAmount = Math.max(0, Math.min(5000, Number(input.minOrderAmount) || 0));
  const priorityBoost = Math.max(0, Math.min(100, Math.round(Number(input.priorityBoost) || 0)));

  return prisma.upiAppCampaign.create({
    data: {
      branchId: input.branchId || null,
      upiApp: normalizedApp,
      title,
      subtitle: input.subtitle?.trim() || null,
      badgeText: input.badgeText?.trim() || (cashbackAmount > 0 ? `₹${cashbackAmount} Cashback` : null),
      cashbackAmount,
      minOrderAmount,
      priorityBoost,
      activeMonth: rawMonth,
      isActive: input.isActive ?? true,
    },
  });
}

export async function toggleUpiCampaign(
  id: string,
  isActive: boolean,
  scopedBranchId?: string | null
) {
  if (scopedBranchId) {
    const existing = await prisma.upiAppCampaign.findUnique({ where: { id } });
    if (!existing || existing.branchId !== scopedBranchId) {
      throw new Error("You can only modify UPI offers for your own canteen.");
    }
  }
  return prisma.upiAppCampaign.update({
    where: { id },
    data: { isActive },
  });
}

export async function deleteUpiCampaign(
  id: string,
  scopedBranchId?: string | null
) {
  if (scopedBranchId) {
    const existing = await prisma.upiAppCampaign.findUnique({ where: { id } });
    if (!existing || existing.branchId !== scopedBranchId) {
      throw new Error("You can only delete UPI offers for your own canteen.");
    }
  }
  return prisma.upiAppCampaign.delete({
    where: { id },
  });
}
