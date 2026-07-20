import { describe, expect, it } from "vitest";
import {
  isExternallyUnobservableForScoring,
  isPrivateOrReservedIp,
} from "@/lib/ip-classification";

describe("isPrivateOrReservedIp", () => {
  it("recognizes RFC 1918 / loopback / link-local / CGNAT", () => {
    for (const ip of [
      "10.10.10.5",
      "10.0.0.1",
      "192.168.1.1",
      "172.16.0.1",
      "172.31.255.255",
      "127.0.0.1",
      "169.254.10.10",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fc00::1",
      "fe80::1",
    ]) {
      expect(isPrivateOrReservedIp(ip), ip).toBe(true);
    }
  });

  it("treats routable public IPs as not private/reserved", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "185.220.101.42", "172.15.0.1", "172.32.0.1", "11.0.0.1"]) {
      expect(isPrivateOrReservedIp(ip), ip).toBe(false);
    }
  });

  it("tolerates surrounding brackets/whitespace", () => {
    expect(isPrivateOrReservedIp(" [::1] ")).toBe(true);
    expect(isPrivateOrReservedIp(" 10.1.2.3 ")).toBe(true);
  });
});

describe("isExternallyUnobservableForScoring", () => {
  it("covers everything isPrivateOrReservedIp does", () => {
    for (const ip of ["10.0.0.1", "192.168.1.1", "127.0.0.1", "::1", "fc00::1", "fe80::1"]) {
      expect(isExternallyUnobservableForScoring(ip), ip).toBe(true);
    }
  });

  it("adds corpus-safe non-routable ranges (multicast, reserved, broadcast, IPv6 mcast, full fe80/10)", () => {
    for (const ip of [
      "224.0.0.1", // multicast
      "239.255.255.250",
      "240.0.0.1", // reserved 240/4
      "255.255.255.255", // limited broadcast
      "ff02::1", // IPv6 multicast
      "fea0::1", // link-local, fuller fe80::/10
    ]) {
      expect(isExternallyUnobservableForScoring(ip), ip).toBe(true);
    }
  });

  it("does NOT treat documentation / benchmarking blocks as unobservable (corpus reuses them as real-IP stand-ins)", () => {
    for (const ip of ["192.0.2.55", "198.51.100.7", "203.0.113.9", "198.18.0.1"]) {
      expect(isExternallyUnobservableForScoring(ip), ip).toBe(false);
    }
  });

  it("keeps routable public IPs (incl. public resolvers) observable", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "185.220.101.42", "9.9.9.9"]) {
      expect(isExternallyUnobservableForScoring(ip), ip).toBe(false);
    }
  });
});
