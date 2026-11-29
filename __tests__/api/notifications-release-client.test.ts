import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  client: vi.fn(),
  from: vi.fn(),
  eq: vi.fn(),
  range: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  validateAuthOrReject: mocks.auth,
  isAuthError: (value: unknown) => value instanceof Response,
}));
vi.mock("@/lib/runtime/config", () => ({ runtimeConfiguration: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.client }));

const owner = "11111111-1111-4111-8111-111111111111";
const epoch = "22222222-2222-4222-8222-222222222222";
const releaseKey = "a".repeat(64);

afterEach(() => vi.unstubAllEnvs());

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://synthetic.invalid");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service-key");
  vi.stubEnv("DATA_API_RELEASE_EPOCH", epoch);
  vi.stubEnv("DATA_API_RELEASE_KEY", releaseKey);
  mocks.auth.mockResolvedValue(owner);
  const chain = {
    select: vi.fn(),
    eq: mocks.eq,
    order: vi.fn(),
    range: mocks.range,
  };
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.order.mockReturnValue(chain);
  chain.range.mockResolvedValue({ data: [], count: 0, error: null });
  mocks.from.mockReturnValue(chain);
  mocks.client.mockReturnValue({ from: mocks.from });
});

describe("notifications database release admission", () => {
  it("uses server release credentials and retains authenticated owner filtering", async () => {
    const { GET } = await import("@/app/api/notifications/route");
    const response = await GET(new NextRequest("https://estories.app/api/notifications", {
      headers: {
        "x-istory-release-epoch": "untrusted-client-epoch",
        "x-istory-release-key": "untrusted-client-key",
      },
    }));

    expect(response.status).toBe(200);
    expect(mocks.client).toHaveBeenCalledWith(
      "https://synthetic.invalid",
      "synthetic-service-key",
      expect.objectContaining({
        global: { headers: {
          "x-istory-release-epoch": epoch,
          "x-istory-release-key": releaseKey,
        } },
        auth: { autoRefreshToken: false, persistSession: false },
      }),
    );
    expect(mocks.from).toHaveBeenCalledWith("notifications");
    expect(mocks.eq).toHaveBeenCalledWith("user_id", owner);
    expect(mocks.range).toHaveBeenCalledWith(0, 19);
  });

  it("rejects an unauthenticated request before creating the privileged client", async () => {
    mocks.auth.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const { GET } = await import("@/app/api/notifications/route");
    const response = await GET(new NextRequest("https://estories.app/api/notifications"));
    expect(response.status).toBe(401);
    expect(mocks.client).not.toHaveBeenCalled();
  });
});
