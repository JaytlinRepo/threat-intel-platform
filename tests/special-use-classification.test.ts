import { describe, expect, it } from "vitest";
import {
  classifySpecialUse,
  knownInfrastructure,
  sharedHostingApex,
  specialUseIp,
  specialUseName,
} from "@/lib/special-use-classification";

describe("specialUseIp — full semantic set (incl. docs / benchmarking)", () => {
  it("recognizes private/reserved AND documentation/benchmarking/multicast/broadcast", () => {
    for (const ip of [
      "10.0.0.1",
      "127.0.0.1",
      "192.0.2.55", // TEST-NET-1
      "198.51.100.7", // TEST-NET-2
      "203.0.113.9", // TEST-NET-3
      "198.18.0.1", // benchmarking
      "224.0.0.1", // multicast
      "240.0.0.1", // reserved
      "255.255.255.255", // broadcast
      "2001:db8::1", // IPv6 docs
      "ff02::1", // IPv6 multicast
    ]) {
      expect(specialUseIp(ip), ip).toBe(true);
    }
  });

  it("leaves routable public IPs alone", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "185.220.101.42"]) {
      expect(specialUseIp(ip), ip).toBe(false);
    }
  });
});

describe("specialUseName — reserved / infra-only names", () => {
  it("recognizes RFC 2606/6761 names + mDNS/.arpa", () => {
    for (const h of [
      "localhost",
      "foo.test",
      "bar.example",
      "thing.invalid",
      "printer.local",
      "1.0.0.127.in-addr.arpa",
      "example.com",
      "example.org",
    ]) {
      expect(specialUseName(h), h).toBe(true);
    }
  });

  it("does not flag ordinary hostnames", () => {
    for (const h of ["evil.com", "cdn.example-corp.io", "login.microsoft.com"]) {
      expect(specialUseName(h), h).toBe(false);
    }
  });
});

describe("knownInfrastructure — Role 2", () => {
  it("recognizes public resolver IPs", () => {
    expect(knownInfrastructure("ip", "1.1.1.1")?.kind).toBe("resolver");
    expect(knownInfrastructure("ip", "9.9.9.9")?.kind).toBe("resolver");
    expect(knownInfrastructure("ip", "185.220.101.42")).toBeNull();
  });

  it("recognizes resolver / root / NTP / captive-portal hostnames", () => {
    expect(knownInfrastructure("domain", "dns.google")?.kind).toBe("resolver");
    expect(knownInfrastructure("domain", "a.root-servers.net")?.kind).toBe("root_dns");
    expect(knownInfrastructure("domain", "0.pool.ntp.org")?.kind).toBe("ntp");
    expect(knownInfrastructure("domain", "captive.apple.com")?.kind).toBe("captive_portal");
    expect(knownInfrastructure("url", "http://connectivitycheck.gstatic.com/generate_204")?.kind).toBe(
      "captive_portal"
    );
  });
});

describe("sharedHostingApex — Role 3", () => {
  it("flags a CDN subdomain as a specific (non-apex) shared host", () => {
    const r = sharedHostingApex("domain", "d1234.cloudfront.net");
    expect(r?.kind).toBe("cdn_shared");
    expect(r?.apexOnly).toBe(false);
  });

  it("flags the CDN root itself as apex-only", () => {
    const r = sharedHostingApex("domain", "cloudfront.net");
    expect(r?.apexOnly).toBe(true);
  });

  it("recognizes update/CA registered apex under any subdomain", () => {
    const apex = sharedHostingApex("domain", "microsoft.com");
    expect(apex?.kind).toBe("update_ca_root");
    expect(apex?.apexOnly).toBe(true);
    const sub = sharedHostingApex("domain", "download.microsoft.com");
    expect(sub?.kind).toBe("update_ca_root");
    expect(sub?.apexOnly).toBe(false);
  });

  it("does not flag unrelated domains", () => {
    expect(sharedHostingApex("domain", "evil-corp.io")).toBeNull();
  });
});

describe("classifySpecialUse — priority + labels", () => {
  it("special-use IP wins with the Private/reserved pill", () => {
    expect(classifySpecialUse("ip", "10.0.0.1")).toMatchObject({
      role: "special_use",
      label: "Private / reserved",
    });
  });

  it("public resolver IP is known infrastructure, not special-use", () => {
    expect(classifySpecialUse("ip", "1.1.1.1")).toMatchObject({
      role: "known_infrastructure",
      label: "Public DNS resolver",
    });
  });

  it("reserved name classifies as special-use", () => {
    expect(classifySpecialUse("domain", "host.local")?.role).toBe("special_use");
  });

  it("CDN host classifies as shared hosting", () => {
    expect(classifySpecialUse("domain", "assets.d1.cloudfront.net")).toMatchObject({
      role: "shared_hosting_apex",
      label: "Shared CDN host",
    });
  });

  it("returns null for an ordinary malicious-looking domain", () => {
    expect(classifySpecialUse("domain", "malware-drop.io")).toBeNull();
  });
});
