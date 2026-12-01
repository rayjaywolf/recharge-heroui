import { afterEach, describe, expect, it, vi } from "vitest";

import { appendA1TopupAuth, mapA1OperatorCode } from "@repo/server/a1topup";

describe("appendA1TopupAuth", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends only the API token when it is configured", () => {
    vi.stubEnv("A1TOPUP_API_TOKEN", "a1t_test");
    vi.stubEnv("A1TOPUP_USERNAME", "user");
    vi.stubEnv("A1TOPUP_PASSWORD", "secret");

    const url = appendA1TopupAuth(new URL("https://business.a1topup.com/recharge/api"));

    expect(url.searchParams.get("token")).toBe("a1t_test");
    expect(url.searchParams.has("username")).toBe(false);
    expect(url.searchParams.has("pwd")).toBe(false);
  });

  it("falls back to username and password without a token", () => {
    vi.stubEnv("A1TOPUP_API_TOKEN", "");
    vi.stubEnv("A1TOPUP_USERNAME", "user");
    vi.stubEnv("A1TOPUP_PASSWORD", "secret");

    const url = appendA1TopupAuth(new URL("https://business.a1topup.com/recharge/api"));

    expect(url.searchParams.has("token")).toBe(false);
    expect(url.searchParams.get("username")).toBe("user");
    expect(url.searchParams.get("pwd")).toBe("secret");
  });
});

describe("mapA1OperatorCode", () => {
  it("maps mobile operators used in commission rules", () => {
    expect(mapA1OperatorCode("Airtel")).toBe("A");
    expect(mapA1OperatorCode("Jio")).toBe("RC");
    expect(mapA1OperatorCode("Vi")).toBe("V");
    expect(mapA1OperatorCode("Idea")).toBe("I");
  });

  it("maps BSNL prepaid recharge to BT (topup), not STV", () => {
    expect(mapA1OperatorCode("BSNL Recharge")).toBe("BT");
    expect(mapA1OperatorCode("BSNL Topup")).toBe("BT");
  });

  it("maps BSNL STV variants to BR", () => {
    expect(mapA1OperatorCode("BSNL STV")).toBe("BR");
    expect(mapA1OperatorCode("BSNL - STV")).toBe("BR");
  });
});
