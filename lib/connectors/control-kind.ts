import type { ControlKind, IntegrationKind } from "../types";

/** Map customer connector kind → disposition control category. */
export function controlKindForIntegration(kind: IntegrationKind): ControlKind {
  switch (kind) {
    case "defender_xdr":
    case "crowdstrike_falcon":
    case "sentinelone":
      return "edr";
    case "splunk_es":
    case "microsoft_sentinel":
    case "qradar":
    case "elastic_security":
      return "siem";
    case "panorama":
      return "ngfw";
    case "proofpoint_tap":
      return "email_gateway";
    case "zscaler_zia":
      return "proxy";
    case "cisco_umbrella":
      return "dns_security";
    default:
      return "siem";
  }
}
