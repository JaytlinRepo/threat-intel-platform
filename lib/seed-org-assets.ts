// Demo tenant asset inventory — digital-twin slice for Acme Financial.
// Production ingests from CMDB / Entra / cloud asset APIs.

import type { TenantAsset } from "./types";

export const seedTenantAssets: TenantAsset[] = [
  {
    id: "asset_entra_finance",
    name: "Microsoft Entra ID · Finance SSO",
    kind: "identity",
    exposure: "internet",
    criticality: "critical",
    businessService: "Identity & access — finance organization",
    matchKeys: [
      "login.microsoftonline.com",
      "microsoftonline.com",
      "oauth-phish",
      "microsoft-identity",
      "oauth",
    ],
  },
  {
    id: "asset_grants_portal",
    name: "Grant processing portal",
    kind: "application",
    exposure: "internet",
    criticality: "critical",
    businessService: "Public health grants disbursement",
    matchKeys: ["grants.acmefinancial.com", "phishing", "credential_harvesting", "okta-lookalike"],
  },
  {
    id: "asset_finance_vlan",
    name: "Finance VLAN workstations",
    kind: "server",
    exposure: "internal",
    criticality: "elevated",
    businessService: "Treasury operations",
    matchKeys: ["finance", "beacon", "lateral", "workstation"],
  },
  {
    id: "asset_perimeter",
    name: "Internet perimeter (NGFW)",
    kind: "network",
    exposure: "internet",
    criticality: "routine",
    businessService: "Edge security controls",
    matchKeys: ["scanner", "scanning", "greynoise", "mass-scanner"],
  },
  {
    id: "asset_pan_globalprotect",
    name: "GlobalProtect VPN gateways (PAN-OS)",
    kind: "network",
    exposure: "internet",
    criticality: "critical",
    businessService: "Remote access — finance & ops",
    matchKeys: ["globalprotect", "pan-os", "vpn", "edge-appliance", "kev"],
  },
];
