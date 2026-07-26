import { legalEntity } from "./entity";
import type { LegalDocumentId } from "./catalog";

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
}

function p(...parts: string[]): string[] {
  return parts;
}

export function legalDocumentSections(id: LegalDocumentId): LegalSection[] {
  const e = legalEntity();

  switch (id) {
    case "privacy":
      return privacySections(e);
    case "terms":
      return termsSections(e);
    case "dpa":
      return dpaSections(e);
    case "subprocessors":
      return subprocessorsSections(e);
    case "cookies":
      return cookiesSections(e);
    default:
      return [];
  }
}

type Entity = ReturnType<typeof legalEntity>;

function privacySections(e: Entity): LegalSection[] {
  return [
    {
      id: "intro",
      title: "Introduction",
      paragraphs: p(
        `This Privacy Policy describes how ${e.name} ("${e.name}", "we", "us") processes personal data when you use ${e.productName}, our threat intelligence platform (the "Service").`,
        `Effective date: ${e.effectiveDate}. This policy is designed for business customers whose organizations are typically the data controller for workforce user accounts. Where your employer engages us, your organization controls account provisioning and we act as a processor for organizational data subject to our Data Processing Agreement.`
      ),
    },
    {
      id: "controller",
      title: "Who is responsible for your data",
      paragraphs: p(
        `For workforce accounts created by your employer, your organization is generally the data controller and ${e.name} is the processor. Contact your organization's administrator for access, correction, or deletion requests.`,
        `For website visitors and sales inquiries not yet under contract, ${e.name} may act as controller for contact details you provide. Contact ${e.privacyEmail} for questions.`
      ),
    },
    {
      id: "collect",
      title: "Data we process",
      paragraphs: p(
        "Account data: name, work email, job title, team, role, and authentication identifiers from your identity provider (e.g., Microsoft Entra ID).",
        "Security operations data: indicators of compromise, cases, audit entries, integration metadata, and analyst actions submitted in the Service.",
        "Technical data: IP addresses for API key usage and audit accountability, session cookies, and rate-limit counters.",
        "We do not intentionally collect special categories of personal data (e.g., health, biometric) through the Service."
      ),
    },
    {
      id: "purposes",
      title: "Purposes and lawful bases",
      paragraphs: p(
        "Provide and secure the Service (contract; legitimate interests in cybersecurity).",
        "Authenticate users and enforce tenant isolation (contract; legitimate interests).",
        "Maintain audit trails and comply with legal obligations (legal obligation; legitimate interests).",
        "Improve reliability and abuse prevention (legitimate interests)."
      ),
    },
    {
      id: "sharing",
      title: "Sharing and subprocessors",
      paragraphs: p(
        `We use infrastructure and enrichment subprocessors listed at /legal/subprocessors. We do not sell personal data.`,
        "We may disclose data when required by law or to protect rights, safety, and security."
      ),
    },
    {
      id: "transfers",
      title: "International transfers",
      paragraphs: p(
        "Data may be processed in the United States and other regions where we or subprocessors operate. Where required, we implement appropriate safeguards such as Standard Contractual Clauses via our DPA."
      ),
    },
    {
      id: "retention",
      title: "Retention",
      paragraphs: p(
        "Account data is retained while your organization maintains your user and as required by contract or law.",
        "Audit and security logs follow your organization's configured retention (see audit destination settings).",
        "Cached vendor enrichment and brief data expire per platform TTL defaults (typically seven days)."
      ),
    },
    {
      id: "rights",
      title: "Your rights",
      paragraphs: p(
        "Depending on jurisdiction, you may have rights to access, rectify, erase, restrict, object, or port personal data.",
        `Workforce users should contact their employer (controller) first. You may also contact ${e.privacyEmail}.`,
        "EU/UK users may lodge a complaint with a supervisory authority.",
        "California residents: we do not sell personal information. See your organization's notice for CCPA/CPRA rights exercised through your employer."
      ),
    },
    {
      id: "security",
      title: "Security",
      paragraphs: p(
        "We implement administrative, technical, and organizational measures including encryption in transit, tenant isolation, access controls, and audit logging. See docs/data-security.md in our security documentation pack."
      ),
    },
    {
      id: "children",
      title: "Children",
      paragraphs: p("The Service is not directed to individuals under 16 and we do not knowingly collect children's data."),
    },
    {
      id: "changes",
      title: "Changes",
      paragraphs: p(
        "We may update this policy. Material changes will be communicated to customer administrators and may require re-acceptance in the Service.",
        `Questions: ${e.privacyEmail}.`
      ),
    },
  ];
}

function termsSections(e: Entity): LegalSection[] {
  return [
    {
      id: "agreement",
      title: "Agreement",
      paragraphs: p(
        `These Terms of Service ("Terms") govern access to ${e.productName} provided by ${e.name}. By accessing the Service, you agree to these Terms and our Privacy Policy.`,
        `If you use the Service on behalf of an organization, you represent that you have authority to bind that organization.`
      ),
    },
    {
      id: "service",
      title: "The Service",
      paragraphs: p(
        `${e.productName} is a multi-tenant threat intelligence platform for authorized security personnel. Features, integrations, and availability may change with notice where practicable.`,
        "Demo and preview environments may contain sample data and relaxed controls — do not use them for production classified information."
      ),
    },
    {
      id: "accounts",
      title: "Accounts and access",
      paragraphs: p(
        "Access is provisioned by your organization via identity provider or administrator invitation.",
        "You must safeguard credentials, use MFA when required by your organization, and notify your administrator of suspected compromise.",
        "You may not share accounts or circumvent access controls."
      ),
    },
    {
      id: "customer-data",
      title: "Customer data",
      paragraphs: p(
        "Your organization retains ownership of data submitted to the Service. You grant us a limited license to host, process, and display data solely to provide the Service.",
        "You are responsible for lawful collection of indicators and compliance with applicable export, privacy, and sector regulations."
      ),
    },
    {
      id: "acceptable-use",
      title: "Acceptable use",
      paragraphs: p(
        "You may not: (a) attack or probe the Service without authorization; (b) upload malware or unlawful content; (c) reverse engineer except as permitted by law; (d) resell the Service without agreement; (e) use the Service to violate third-party rights.",
        "Redistribution and white-labeling: Embedding or redistributing Intellescope verdicts, scores, dossiers, or STIX Opinion/Note objects into client-facing reports, products, or managed-service deliverables is prohibited on Developer, Build, and Volume API tiers unless your order form expressly grants redistribution rights (OEM tier). Free and Build tiers that permit embedding must retain the attribution “Powered by Intellescope” (or successor brand mark) on every displayed verdict. Silent omission of attribution or redistribution without an OEM grant is a material breach."
      ),
    },
    {
      id: "oem-api",
      title: "Developer platform and OEM API",
      paragraphs: p(
        "API access is versioned under /api/v1 with a published OpenAPI document and deprecation policy at /docs/api/deprecation. Soft usage meters unique observables per month; overage is invoiced and does not hard-block serving.",
        "Outcome write-back (POST /api/v1/verdicts/{id}/outcome) is free and unmetered. We encourage integrators to report resolutions so calibration improves for all customers.",
        "Sandbox keys (pk_test_) return synthetic verdicts and do not consume unique-observable quota."
      ),
    },
    {
      id: "ai",
      title: "AI-assisted features",
      paragraphs: p(
        "Optional AI features (e.g., narrative coaching, brief synthesis) produce suggestions only — analysts remain accountable for decisions. Do not submit classified data to AI features unless your contract explicitly permits it."
      ),
    },
    {
      id: "confidentiality",
      title: "Confidentiality",
      paragraphs: p(
        "Each party may receive confidential information. The receiving party will protect it with reasonable care and use it only for the Service relationship, subject to the DPA where applicable."
      ),
    },
    {
      id: "warranty",
      title: "Disclaimers",
      paragraphs: p(
        `THE SERVICE IS PROVIDED "AS IS" TO THE MAXIMUM EXTENT PERMITTED BY LAW. WE DISCLAIM WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. THREAT INTELLIGENCE IS PROBABILISTIC — YOU ARE RESPONSIBLE FOR OPERATIONAL DECISIONS.`
      ),
    },
    {
      id: "liability",
      title: "Limitation of liability",
      paragraphs: p(
        "TO THE MAXIMUM EXTENT PERMITTED BY LAW, NEITHER PARTY IS LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES. AGGREGATE LIABILITY IS LIMITED TO FEES PAID IN THE TWELVE MONTHS PRECEDING THE CLAIM (OR ONE HUNDRED US DOLLARS FOR FREE/DEMO USE), EXCEPT FOR BREACHES OF CONFIDENTIALITY, DATA PROTECTION OBLIGATIONS, OR LIABILITY THAT CANNOT BE LIMITED BY LAW."
      ),
    },
    {
      id: "term",
      title: "Term and termination",
      paragraphs: p(
        "Your organization may terminate per its subscription agreement. We may suspend access for material breach or security risk. Upon termination, export rights survive as stated in the DPA or order form."
      ),
    },
    {
      id: "law",
      title: "Governing law",
      paragraphs: p(
        `These Terms are governed by ${e.governingLaw}, excluding conflict-of-law rules. Disputes will be resolved in courts of competent jurisdiction unless the parties agree to arbitration in an order form.`,
        `Contact: ${e.legalEmail}.`
      ),
    },
  ];
}

function dpaSections(e: Entity): LegalSection[] {
  return [
    {
      id: "parties",
      title: "Parties and scope",
      paragraphs: p(
        `This Data Processing Agreement ("DPA") forms part of the agreement between the customer entity ("Controller") and ${e.name} ("Processor") for ${e.productName}.`,
        "It applies when Processor processes Personal Data on behalf of Controller under GDPR, UK GDPR, or similar laws."
      ),
    },
    {
      id: "definitions",
      title: "Definitions",
      paragraphs: p(
        '"Personal Data", "Processing", "Controller", "Processor", and "Data Subject" have meanings under applicable Data Protection Laws.',
        '"Customer Data" means data submitted to the Service by or for Controller, including workforce account data and security operations content containing Personal Data.'
      ),
    },
    {
      id: "instructions",
      title: "Processing instructions",
      paragraphs: p(
        "Processor will process Customer Data only on documented instructions from Controller, including these Terms, this DPA, and configuration within the Service.",
        "Processor will inform Controller if an instruction infringes Data Protection Laws."
      ),
    },
    {
      id: "confidentiality",
      title: "Confidentiality of personnel",
      paragraphs: p(
        "Processor ensures persons authorized to process Customer Data are bound by confidentiality obligations."
      ),
    },
    {
      id: "security",
      title: "Security measures",
      paragraphs: p(
        "Processor implements appropriate technical and organizational measures including: encryption in transit; tenant isolation; access controls; audit logging; secrets encryption; vulnerability management; and incident response procedures described in our security documentation.",
        "Controller is responsible for identity provider configuration, MFA policy, and user provisioning."
      ),
    },
    {
      id: "subprocessors",
      title: "Subprocessors",
      paragraphs: p(
        "Controller authorizes Processor to engage subprocessors listed at /legal/subprocessors. Processor will provide notice of material subprocessor changes and an objection mechanism via customer success or legal contact.",
        "Processor imposes data protection terms on subprocessors substantially similar to this DPA."
      ),
    },
    {
      id: "dsr",
      title: "Data subject requests",
      paragraphs: p(
        "Processor will assist Controller in responding to Data Subject requests using available tools (e.g., user data export API) and reasonable commercial efforts.",
        "Controller is responsible for validating requests and communicating with Data Subjects."
      ),
    },
    {
      id: "breach",
      title: "Personal data breach",
      paragraphs: p(
        "Processor will notify Controller without undue delay after becoming aware of a Personal Data breach affecting Customer Data, and provide information reasonably available to assist Controller's obligations."
      ),
    },
    {
      id: "deletion",
      title: "Deletion and return",
      paragraphs: p(
        "Upon termination, Processor will delete or return Customer Data per Controller's written instructions within a commercially reasonable period, subject to backup retention cycles and legal holds."
      ),
    },
    {
      id: "audit",
      title: "Audits",
      paragraphs: p(
        "Processor will make available information necessary to demonstrate compliance and allow audits upon reasonable notice, subject to confidentiality and frequency limits, or provide third-party audit reports (e.g., SOC 2) when available."
      ),
    },
    {
      id: "transfers",
      title: "International transfers",
      paragraphs: p(
        "Where transfers require safeguards, the parties will execute Standard Contractual Clauses (Module Two: Controller to Processor) incorporated by reference, including applicable annexes describing processing details available upon request."
      ),
    },
    {
      id: "contact",
      title: "Contact",
      paragraphs: p(
        `Processor contact for data protection: ${e.dpoEmail}.`,
        `Controller acceptance is recorded in the Service by an authorized tenant administrator.`
      ),
    },
  ];
}

function subprocessorsSections(e: Entity): LegalSection[] {
  return [
    {
      id: "overview",
      title: "Overview",
      paragraphs: p(
        `${e.name} uses the following subprocessors to provide ${e.productName}. This list may change; material updates will be communicated to customers.`,
        "Purpose describes why data may be processed. Location is primary processing region."
      ),
    },
    {
      id: "list",
      title: "Authorized subprocessors",
      paragraphs: p(
        "Microsoft Azure — cloud hosting, PostgreSQL database, optional Azure Key Vault and Azure OpenAI — United States / customer-selected region — infrastructure and optional AI features.",
        "Cloudflare — CDN and Workers edge compute — global — application delivery and security.",
        "VirusTotal (Google) — malware intelligence API — United States — optional IP/hash/domain enrichment (query values only).",
        "GreyNoise — internet noise intelligence API — United States — optional IP enrichment.",
        "AbuseIPDB — IP abuse intelligence API — United States — optional IP enrichment.",
        "Customer-configured destinations — audit/SIEM endpoints you configure — your region — mirrored audit and webhook delivery under your control."
      ),
    },
    {
      id: "notes",
      title: "Notes",
      paragraphs: p(
        "Enrichment vendors receive only indicator values required for lookup, not full tenant databases.",
        "Controller identity providers (e.g., Microsoft Entra ID) are separate controllers/processors under Controller's agreement with Microsoft.",
        `Objections or questions: ${e.legalEmail}.`
      ),
    },
  ];
}

function cookiesSections(e: Entity): LegalSection[] {
  return [
    {
      id: "overview",
      title: "Cookie notice",
      paragraphs: p(
        `${e.productName} uses a minimal set of cookies and similar technologies. We do not use advertising or analytics cookies in the core product.`,
        `Effective date: ${e.effectiveDate}.`
      ),
    },
    {
      id: "essential",
      title: "Strictly necessary cookies",
      paragraphs: p(
        "Session cookie (NextAuth): maintains authenticated session after sign-in — duration: session or JWT max age — provider: first party.",
        "Security cookies: CSRF and OAuth state during login flows — duration: transient — provider: first party."
      ),
    },
    {
      id: "local",
      title: "Local storage (demo only)",
      paragraphs: p(
        "In local demo mode without database persistence, non-secret UI preferences may be stored in browser localStorage. Production deployments store integration secrets server-side; localStorage credential storage is disabled.",
        "Notification preferences may use localStorage until synced to your tenant profile."
      ),
    },
    {
      id: "manage",
      title: "Managing cookies",
      paragraphs: p(
        "Strictly necessary cookies cannot be disabled while using authenticated features. You may clear cookies via browser settings; you will need to sign in again.",
        `Questions: ${e.privacyEmail}.`
      ),
    },
  ];
}
