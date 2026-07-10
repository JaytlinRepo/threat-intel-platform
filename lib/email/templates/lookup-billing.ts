import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { BRAND_NAME } from "@/lib/brand-constants";
import { brandSupportEmail } from "../addresses";
import { escapeHtml } from "../escape-html";
import { emailLayout, primaryButton } from "./layout";

export function lookupPaymentFailedTemplate(input: {
  recipientName: string;
  billingPortalUrl: string;
  accountUsageUrl: string;
  hostedInvoiceUrl?: string | null;
}): { subject: string; html: string } {
  const subject = `Action needed — ${LOOKUP_PRODUCT_NAME} payment failed`;
  const invoiceLink = input.hostedInvoiceUrl
    ? `<p style="margin:12px 0 0;font-size:14px;line-height:1.5;"><a href="${escapeHtml(input.hostedInvoiceUrl)}" style="color:#111827;text-decoration:underline;">View invoice in Stripe</a></p>`
    : "";

  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
        We could not process your latest ${escapeHtml(LOOKUP_PRODUCT_NAME)} subscription payment.
        Your paid plan stays active briefly while Stripe retries, but lookups and agent messages may be
        limited if billing stays unresolved.
      </p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
        Update your payment method to keep your plan and quotas uninterrupted.
      </p>
      ${primaryButton(input.billingPortalUrl, "Update payment method")}
      <p style="margin:16px 0 0;font-size:14px;line-height:1.5;">
        <a href="${escapeHtml(input.accountUsageUrl)}" style="color:#111827;text-decoration:underline;">Open Plan &amp; usage</a>
        in ${escapeHtml(LOOKUP_PRODUCT_NAME)} to review your subscription.
      </p>
      ${invoiceLink}
      <p style="margin:24px 0 0;font-size:12px;color:#6b7280;">
        Manage billing emails in ${escapeHtml(LOOKUP_PRODUCT_NAME)} → Account → Settings → Notifications.
        Questions? ${escapeHtml(brandSupportEmail())}
      </p>
    `,
    footerHtml: `<p style="margin:0;font-size:12px;color:#6b7280;">${escapeHtml(BRAND_NAME)} ${escapeHtml(LOOKUP_PRODUCT_NAME)}</p>`,
  });

  return { subject, html };
}
