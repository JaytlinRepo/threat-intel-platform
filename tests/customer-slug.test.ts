import { describe, expect, it } from "vitest";
import {
  adminUserIdFromSlug,
  slugifyCustomerName,
  tenantIdFromSlug,
} from "@/lib/ops/customer-slug";

describe("customer slug", () => {
  it("slugifies company names", () => {
    expect(slugifyCustomerName("Contoso Financial")).toBe("contoso_financial");
    expect(slugifyCustomerName("  Globex Corp.  ")).toBe("globex_corp");
  });

  it("builds stable tenant and admin ids", () => {
    expect(tenantIdFromSlug("contoso")).toBe("tenant_contoso_prod");
    expect(adminUserIdFromSlug("contoso")).toBe("u_contoso_admin");
  });
});
