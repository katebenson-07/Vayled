/**
 * Branded HTML email layout shared by invoices and quotes. Inline styles and
 * tables only, because email clients ignore most modern CSS.
 */
export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function emailButton(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px auto"><tr><td align="center" style="background:#4D0E12">
<a href="${esc(href)}" style="display:inline-block;padding:15px 38px;color:#F8F9FA;font-family:Georgia,'Times New Roman',serif;font-size:12px;letter-spacing:3px;text-transform:uppercase;text-decoration:none">${esc(label)}</a>
</td></tr></table>`;
}

/** Rows of label / right-aligned value. Set `strong` for emphasised rows. */
export function emailRows(rows: { label: string; value: string; sub?: string; strong?: boolean }[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:#1C1B1B">${rows
    .map(
      (r) => `<tr>
<td style="padding:11px 0;border-bottom:1px solid #E3D9D0;${r.strong ? "font-weight:bold;" : ""}">${esc(r.label)}${
        r.sub ? `<div style="font-size:12px;color:#8a817a;font-weight:normal;margin-top:2px">${esc(r.sub)}</div>` : ""
      }</td>
<td align="right" style="padding:11px 0;border-bottom:1px solid #E3D9D0;white-space:nowrap;${r.strong ? "font-weight:bold;" : ""}">${esc(r.value)}</td>
</tr>`
    )
    .join("")}</table>`;
}

export function emailSectionTitle(text: string): string {
  return `<p style="font-family:Georgia,'Times New Roman',serif;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#4D0E12;margin:30px 0 8px;padding-bottom:8px;border-bottom:1px solid #4D0E12">${esc(text)}</p>`;
}

export function emailParagraph(text: string): string {
  return `<p style="font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.75;color:#2a2523;margin:0 0 16px">${esc(text).replace(/\n/g, "<br>")}</p>`;
}

export function brandedEmail(opts: { studioName: string; heading: string; bodyHtml: string }): string {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#EFE8E1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFE8E1;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#FDFCFA;border-top:4px solid #4D0E12;border:1px solid #E3D9D0;border-top:4px solid #4D0E12">
<tr><td align="center" style="padding:44px 36px 6px">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:14px;letter-spacing:6px;text-transform:uppercase;color:#4D0E12">${esc(opts.studioName)}</div>
<div style="font-family:Georgia,'Times New Roman',serif;font-size:10px;letter-spacing:4px;text-transform:uppercase;color:#8a817a;margin-top:8px">Bridal Hair &amp; Makeup</div>
</td></tr>
<tr><td align="center" style="padding:22px 36px 6px">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:1.25;color:#1C1B1B">${esc(opts.heading)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px auto 0"><tr>
<td style="width:60px;border-top:1px solid #B79E7A"></td>
<td style="padding:0 12px;color:#B79E7A;font-size:10px;line-height:1">&#9670;</td>
<td style="width:60px;border-top:1px solid #B79E7A"></td>
</tr></table>
</td></tr>
<tr><td style="padding:26px 48px 40px">${opts.bodyHtml}</td></tr>
<tr><td align="center" style="padding:0 36px 34px;border-top:1px solid #E3D9D0">
<div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:14px;color:#6b625b;padding-top:24px">${esc(opts.studioName)}</div>
</td></tr>
</table>
<p style="font-family:Georgia,'Times New Roman',serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9a9089;margin:18px 0 0">Sent with Vayled</p>
</td></tr></table></body></html>`;
}
