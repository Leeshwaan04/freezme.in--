export interface TransactionalEmailPayload {
  to: string;
  subject: string;
  html: string;
}

/**
 * Serverless transactional email sender supporting Resend or Zoho ZeptoMail over HTTPS.
 * Safe no-op (structured log) when credentials are not yet configured.
 */
export async function sendTransactionalEmail(
  payload: TransactionalEmailPayload
): Promise<{ sent: boolean; provider: string }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const zeptoToken = process.env.ZOHO_ZEPTOMAIL_TOKEN?.trim();
  const fromAddress = process.env.FREEZME_FROM_EMAIL?.trim() || "concierge@freezme.in";

  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `Freezme Mumbai <${fromAddress}>`,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
        }),
      });
      return { sent: res.ok, provider: "resend" };
    } catch {
      return { sent: false, provider: "resend" };
    }
  }

  if (zeptoToken) {
    try {
      const res = await fetch("https://api.zeptomail.in/v1.1/email", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: zeptoToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: { address: fromAddress, name: "Freezme Mumbai" },
          to: [{ email_address: { address: payload.to } }],
          subject: payload.subject,
          htmlbody: payload.html,
        }),
      });
      return { sent: res.ok, provider: "zeptomail" };
    } catch {
      return { sent: false, provider: "zeptomail" };
    }
  }

  return { sent: false, provider: "not-configured" };
}
