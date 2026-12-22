import { PROVIDER_LABELS, type RechargeProvider } from "@repo/shared/recharge-config";
import { appendA1TopupAuth } from "./a1topup";
import {
  getAvailableProviders,
  type LiveProvider,
  validateProviderCredentials,
} from "./env-validation";
import { getMRoboticsBalance } from "./mrobotics";
import { getRealRoboBalance } from "./realrobo";
import { getRoboticExchangeBalance } from "./roboticexchange";
import { getJioPosLiteBalance } from "./jioposlite";

export type ProviderBalanceStatus = "ok" | "unconfigured" | "error";

export type ProviderBalanceResult = {
  id: RechargeProvider;
  label: string;
  status: ProviderBalanceStatus;
  balance: number | null;
  detail?: string;
};

const DISPLAY_ORDER: RechargeProvider[] = [
  "REALROBO",
  "JIOPOSLITE",
  "MROBOTICS",
  "ROBOTICEXCHANGE",
  "A1TOPUP",
  "TEST",
];

async function fetchA1TopUpBalance(): Promise<number> {
  validateProviderCredentials("A1TOPUP");

  const balanceUrl = new URL("https://business.a1topup.com/recharge/balance");
  appendA1TopupAuth(balanceUrl);
  balanceUrl.searchParams.append("format", "json");

  const response = await fetch(balanceUrl.toString(), {
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  const textResponse = await response.text();

  let data: unknown;
  try {
    data = JSON.parse(textResponse);
  } catch {
    data = textResponse;
  }

  if (typeof data === "number" && !Number.isNaN(data)) return data;

  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (typeof record.balance !== "undefined") {
      const balance = parseFloat(String(record.balance));
      if (!Number.isNaN(balance)) return balance;
    }
    if (typeof record.msg !== "undefined") {
      const fromMsg = parseFloat(String(record.msg));
      if (!Number.isNaN(fromMsg)) return fromMsg;
    }
  }

  const plain = parseFloat(textResponse);
  if (!Number.isNaN(plain)) return plain;

  throw new Error("Could not parse A1TopUp balance response");
}

async function fetchRealRoboBalance(): Promise<number> {
  const response = await getRealRoboBalance();
  if (!response.status) {
    throw new Error(response.msg || "RealRobo balance request failed");
  }
  return response.data.balance;
}

async function fetchJioPosLiteBalance(): Promise<number> {
  const response = await getJioPosLiteBalance();
  if (!response.status) {
    throw new Error(response.msg || "Jio Pos Lite balance request failed");
  }
  return response.data.balance;
}

async function fetchRoboticExchangeBalance(): Promise<number> {
  const response = await getRoboticExchangeBalance();
  if (String(response.Errorcode ?? "") !== "0") {
    throw new Error(
      response.Message || "Robotic Exchange balance request failed",
    );
  }
  return Number(response.BuyerWalletBalance ?? 0);
}

async function fetchMRoboticsBalance(): Promise<number> {
  const response = await getMRoboticsBalance();
  if (response.error) {
    throw new Error("MRobotics balance request failed");
  }
  return Object.values(response.data).reduce(
    (sum, value) => sum + (typeof value === "number" ? value : 0),
    0
  );
}

/** Longest a dashboard waits for one provider. Recharges have their own timeouts. */
const BALANCE_TIMEOUT_MS = 5000;

async function withBalanceTimeout(request: Promise<number>): Promise<number> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Provider took too long to respond")),
          BALANCE_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function getProviderBalance(
  provider: RechargeProvider
): Promise<ProviderBalanceResult> {
  const label = PROVIDER_LABELS[provider];
  const liveProviders = getAvailableProviders();

  if (provider === "TEST") {
    return {
      id: provider,
      label,
      status: "unconfigured",
      balance: null,
      detail: "Simulated provider",
    };
  }

  if (!liveProviders.includes(provider as LiveProvider)) {
    return {
      id: provider,
      label,
      status: "unconfigured",
      balance: null,
      detail: "Credentials not configured",
    };
  }

  try {
    let balance: number;
    if (provider === "REALROBO") {
      balance = await withBalanceTimeout(fetchRealRoboBalance());
    } else if (provider === "JIOPOSLITE") {
      balance = await withBalanceTimeout(fetchJioPosLiteBalance());
    } else if (provider === "ROBOTICEXCHANGE") {
      balance = await withBalanceTimeout(fetchRoboticExchangeBalance());
    } else if (provider === "MROBOTICS") {
      balance = await withBalanceTimeout(fetchMRoboticsBalance());
    } else {
      balance = await withBalanceTimeout(fetchA1TopUpBalance());
    }

    return { id: provider, label, status: "ok", balance };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch balance";
    return {
      id: provider,
      label,
      status: "error",
      balance: null,
      detail: message,
    };
  }
}

export async function getAllProviderBalances(): Promise<ProviderBalanceResult[]> {
  return Promise.all(
    DISPLAY_ORDER.map((provider) => getProviderBalance(provider))
  );
}

export function formatProviderBalance(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
