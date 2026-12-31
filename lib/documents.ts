import { supabase } from "./supabaseClient";

export const DOCUMENT_BUCKET = "studio-documents";
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export type StudioDocument = {
  id: string;
  name: string;
  file_path: string;
  size_bytes: number | null;
  show_on_inquiry: boolean;
  show_on_site?: boolean;
  created_at: string;
};

export function documentUrl(path: string): string {
  return supabase.storage.from(DOCUMENT_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Plain-text block listing PDFs as download links, appended to an email body. */
export function documentLinksText(docs: { name: string; file_path: string }[]): string {
  if (docs.length === 0) return "";
  return `\n\nDownloads:\n${docs.map((d) => `• ${d.name}: ${documentUrl(d.file_path)}`).join("\n")}`;
}
