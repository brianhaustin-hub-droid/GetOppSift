import { getPublicAppUrl } from '../../env';

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

const APP_NAME = 'OppSift';
const BRAND_COLOR = '#1f3864';
const ACCENT_COLOR = '#c9a227';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(title: string, bodyHtml: string, button?: { label: string; url: string }): string {
  const buttonHtml = button
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 24px;background:${BRAND_COLOR};color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">${escapeHtml(button.label)}</a></p>`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f5f7fa;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fa;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px;background:${BRAND_COLOR};color:#ffffff;">
              <span style="font-size:20px;font-weight:700;letter-spacing:0.5px;">${APP_NAME}</span>
              <span style="font-size:12px;margin-left:8px;opacity:0.85;">Dual-Faceted O/S Clasp</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px;font-size:20px;color:${BRAND_COLOR};">${escapeHtml(title)}</h1>
              ${bodyHtml}
              ${buttonHtml}
              <p style="margin:24px 0 0;font-size:13px;color:#6b7280;">If you did not expect this message, you can ignore it. For support, contact OppSift through the official website.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background:#f5f7fa;font-size:12px;color:#6b7280;">
              © ${new Date().getUTCFullYear()} OppSift by Orvantis Group LLC. All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buttonUrlOrFallback(url: string | undefined, fallbackPath: string): string {
  const base = getPublicAppUrl();
  if (url && /^https?:\/\//i.test(url)) return url;
  if (base) return `${base}${fallbackPath}`;
  return fallbackPath;
}

export function signupConfirmationEmail(params: { confirmUrl: string }): EmailContent {
  const url = buttonUrlOrFallback(params.confirmUrl, '/verify-email');
  const subject = 'Confirm your OppSift account';
  const body = `<p>Welcome to OppSift. Confirm your email address to activate your account and access your workspace.</p><p style="font-size:13px;color:#6b7280;">This link opens the OppSift verification page. Do not share it with anyone.</p>`;
  return {
    subject,
    html: layout(subject, body, { label: 'Confirm email address', url }),
    text: `Welcome to OppSift. Confirm your email address to activate your account: ${url}\n\nIf you did not create this account, you can ignore this message.`,
  };
}

export function passwordResetEmail(params: { resetUrl: string }): EmailContent {
  const url = buttonUrlOrFallback(params.resetUrl, '/forgot-password?mode=reset');
  const subject = 'Reset your OppSift password';
  const body = `<p>We received a request to reset the password for your OppSift account. Use the secure link below to choose a new password.</p><p style="font-size:13px;color:#6b7280;">This link opens the OppSift password reset page. If you did not request this change, no action is needed.</p>`;
  return {
    subject,
    html: layout(subject, body, { label: 'Reset password', url }),
    text: `Reset your OppSift password using this secure link: ${url}\n\nIf you did not request this change, you can ignore this message.`,
  };
}

export function emailVerificationEmail(params: { verifyUrl: string }): EmailContent {
  return signupConfirmationEmail({ confirmUrl: params.verifyUrl });
}

export function companyInvitationEmail(params: {
  companyName: string;
  projectTitle: string;
  message: string;
  acceptUrl?: string;
}): EmailContent {
  const url = buttonUrlOrFallback(params.acceptUrl, '/contributor/projects');
  const subject = `You are invited to contribute to ${params.projectTitle}`;
  const body = `<p>${escapeHtml(params.companyName)} has invited you to contribute to <strong>${escapeHtml(params.projectTitle)}</strong> on OppSift.</p><p>${escapeHtml(params.message)}</p><p>Review the invitation in your contributor workspace.</p>`;
  return {
    subject,
    html: layout(subject, body, { label: 'Review invitation', url }),
    text: `${params.companyName} invited you to contribute to ${params.projectTitle} on OppSift.\n\n${params.message}\n\nReview the invitation: ${url}`,
  };
}

export function teamInvitationEmail(params: {
  organizationName: string;
  role: string;
  acceptUrl?: string;
}): EmailContent {
  const url = buttonUrlOrFallback(params.acceptUrl, '/company/team');
  const subject = `You are invited to join ${params.organizationName} on OppSift`;
  const body = `<p>You have been invited to join <strong>${escapeHtml(params.organizationName)}</strong> on OppSift as <strong>${escapeHtml(params.role.replace(/_/g, ' '))}</strong>.</p><p>Sign in to OppSift to accept or decline the invitation.</p>`;
  return {
    subject,
    html: layout(subject, body, { label: 'Review invitation', url }),
    text: `You are invited to join ${params.organizationName} on OppSift as ${params.role.replace(/_/g, ' ')}.\n\nSign in to review: ${url}`,
  };
}

export function accountLifecycleEmail(params: {
  title: string;
  body: string;
  actionUrl?: string;
  actionLabel?: string;
}): EmailContent {
  const subject = params.title;
  const bodyHtml = `<p>${escapeHtml(params.body)}</p>`;
  const button = params.actionUrl
    ? { label: params.actionLabel || 'Open OppSift', url: params.actionUrl }
    : undefined;
  return {
    subject,
    html: layout(subject, bodyHtml, button),
    text: `${params.title}\n\n${params.body}${params.actionUrl ? `\n\nOpen: ${params.actionUrl}` : ''}`,
  };
}

export function identityDecisionEmail(params: { outcome: 'approved' | 'correction' | 'review' | 'declined'; caseReference: string; secureLink: string }): EmailContent {
  const titles: Record<string, string> = {
    approved: 'Your OppSift identity verification is complete.',
    correction: 'Your identity submission needs an update.',
    review: 'Your identity submission is undergoing additional review.',
    declined: 'Your identity verification was not approved.',
  };
  const bodies: Record<string, string> = {
    approved: 'Your identity verification is complete. No further action is required.',
    correction: 'Open OppSift to see what to correct and resubmit.',
    review: 'We will update you when a decision is available.',
    declined: 'Review the decision details and available next steps in OppSift.',
  };
  const title = titles[params.outcome];
  const body = bodies[params.outcome];
  const html = layout(title, `<p>${escapeHtml(body)}</p><p>Case reference: <strong>${escapeHtml(params.caseReference)}</strong></p>`, { label: 'Open OppSift', url: params.secureLink });
  const text = `${title}\n\n${body}\n\nCase reference: ${params.caseReference}\nOpen OppSift: ${params.secureLink}`;
  return { subject: title, html, text };
}

export function identityOverdueAdminEmail(params: { title: string; summary: string; detail: string; caseReferences: string[] }): EmailContent {
  const subject = `${params.title} · OppSift`;
  const refs = params.caseReferences.slice(0, 20).join(', ');
  const html = layout(params.title, `<p>${escapeHtml(params.summary)}</p><p>${escapeHtml(params.detail)}</p><p>Cases: <strong>${escapeHtml(refs)}</strong></p>`, { label: 'Open identity review queue', url: `${(process.env.APP_URL || 'https://getoppsift.com').replace(/\/$/, '')}/admin/identity` });
  const text = `${params.title}\n\n${params.summary}\n\n${params.detail}\n\nCases: ${refs}`;
  return { subject, html, text };
}

export function supportAcknowledgementEmail(params: { referenceId: string; topic: string }): EmailContent {
  const subject = `We received your OppSift enquiry (${params.referenceId})`;
  const body = `<p>Thank you for contacting OppSift. Your enquiry has been recorded under reference <strong>${escapeHtml(params.referenceId)}</strong>.</p><p>A representative will follow up using the email address you provided.</p>`;
  return {
    subject,
    html: layout(subject, body),
    text: `Thank you for contacting OppSift. Your enquiry has been recorded under reference ${params.referenceId}. A representative will follow up using the email address you provided.`,
  };
}

export function contactAdminNotificationEmail(params: {
  referenceId: string;
  fullName: string;
  email: string;
  organizationName: string;
  topic: string;
  country: string;
  message: string;
}): EmailContent {
  const subject = `New OppSift contact enquiry: ${params.referenceId}`;
  const body = `<p>A new contact enquiry was submitted on OppSift.</p>
<p><strong>Reference:</strong> ${escapeHtml(params.referenceId)}<br>
<strong>Name:</strong> ${escapeHtml(params.fullName)}<br>
<strong>Email:</strong> ${escapeHtml(params.email)}<br>
<strong>Organization:</strong> ${escapeHtml(params.organizationName || '—')}<br>
<strong>Topic:</strong> ${escapeHtml(params.topic)}<br>
<strong>Country/region:</strong> ${escapeHtml(params.country)}</p>
<p><strong>Message:</strong></p>
<p style="white-space:pre-wrap;">${escapeHtml(params.message)}</p>`;
  return {
    subject,
    html: layout(subject, body),
    text: `New OppSift contact enquiry ${params.referenceId}\n\nName: ${params.fullName}\nEmail: ${params.email}\nOrganization: ${params.organizationName || '—'}\nTopic: ${params.topic}\nCountry/region: ${params.country}\n\nMessage:\n${params.message}`,
  };
}

