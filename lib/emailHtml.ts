/**
 * Branded HTML email layout shared by invoices and quotes. Inline styles and
 * tables only, because email clients ignore most modern CSS.
 */
export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function emailButton(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:#4D0E12;border-radius:4px">
<a href="${esc(href)}" style="display:inline-block;padding:14px 28px;color:#F8F9FA;font-family:Arial,Helvetica,sans-serif;font-size:14px;letter-spacing:1px;text-decoration:none">${esc(label)}</a>
</td></tr></table>`;
}

/** Rows of label / right-aligned value. Set `strong` for emphasised rows. */
export function emailRows(rows: { label: string; value: string; sub?: string; strong?: boolean }[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1C1B1B">${rows
    .map(
      (r) => `<tr>
<td style="padding:10px 0;border-bottom:1px solid #E8DFD8;${r.strong ? "font-weight:bold;" : ""}">${esc(r.label)}${
        r.sub ? `<div style="font-size:12px;color:#8a817a;font-weight:normal;margin-top:2px">${esc(r.sub)}</div>` : ""
      }</td>
<td align="right" style="padding:10px 0;border-bottom:1px solid #E8DFD8;white-space:nowrap;${r.strong ? "font-weight:bold;" : ""}">${esc(r.value)}</td>
</tr>`
    )
    .join("")}</table>`;
}

export function emailSectionTitle(text: string): string {
  return `<p style="font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#4D0E12;margin:28px 0 6px">${esc(text)}</p>`;
}

export function emailParagraph(text: string): string {
  return `<p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1C1B1B;margin:0 0 14px">${esc(text).replace(/\n/g, "<br>")}</p>`;
}

export function brandedEmail(opts: { studioName: string; heading: string; bodyHtml: string }): string {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#E8DFD8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E8DFD8;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#F8F9FA;border-radius:6px">
<tr><td align="center" style="padding:32px 32px 8px">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:13px;letter-spacing:4px;text-transform:uppercase;color:#4D0E12">${esc(opts.studioName)}</div>
</td></tr>
<tr><td align="center" style="padding:8px 32px 8px">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;color:#1C1B1B">${esc(opts.heading)}</div>
<div style="width:40px;height:1px;background:#4D0E12;margin:16px auto 0"></div>
</td></tr>
<tr><td style="padding:20px 36px 32px">${opts.bodyHtml}</td></tr>
</table>
<p style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#8a817a;margin:16px 0 0">Sent with Vayled</p>
</td></tr></table></body></html>`;
}
