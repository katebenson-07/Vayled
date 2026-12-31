export type SiteService = { name: string; price: string; description: string };
export type SiteTestimonial = { quote: string; name: string };

export type StudioSite = {
  studio_id?: string;
  slug: string;
  enabled: boolean;
  theme: ThemeKey;
  hero_heading: string | null;
  hero_sub: string | null;
  hero_image: string | null;
  about_text: string | null;
  about_image: string | null;
  services: SiteService[];
  gallery: string[];
  testimonials: SiteTestimonial[];
  instagram: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  show_availability: boolean;
  show_guides: boolean;
};

export type ThemeKey = "classic" | "modern" | "soft" | "sage" | "navy";

export const THEMES: Record<
  ThemeKey,
  { label: string; bg: string; alt: string; text: string; muted: string; accent: string; onAccent: string; font: string }
> = {
  classic: {
    label: "Classic",
    bg: "#FDFCFA",
    alt: "#EFE8E1",
    text: "#1C1B1B",
    muted: "#6f6760",
    accent: "#4D0E12",
    onAccent: "#FDFCFA",
    font: "Georgia, 'Times New Roman', serif",
  },
  modern: {
    label: "Modern",
    bg: "#FFFFFF",
    alt: "#F3F3F1",
    text: "#111111",
    muted: "#6b6b6b",
    accent: "#111111",
    onAccent: "#FFFFFF",
    font: "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif",
  },
  soft: {
    label: "Soft",
    bg: "#FAF4EF",
    alt: "#F0E3DA",
    text: "#3a2b2b",
    muted: "#85726c",
    accent: "#8b4f52",
    onAccent: "#FFFFFF",
    font: "Georgia, 'Times New Roman', serif",
  },
  sage: {
    label: "Sage",
    bg: "#F7F8F4",
    alt: "#E3E8DF",
    text: "#1F2A24",
    muted: "#66746b",
    accent: "#3F5B4B",
    onAccent: "#FFFFFF",
    font: "Georgia, 'Times New Roman', serif",
  },
  navy: {
    label: "Navy",
    bg: "#F7F9FC",
    alt: "#E2E8F0",
    text: "#14213D",
    muted: "#5c6b85",
    accent: "#1F3A5F",
    onAccent: "#FFFFFF",
    font: "Georgia, 'Times New Roman', serif",
  },
};

export function siteImageUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-images/${path}`;
}

export function guideUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/studio-documents/${path}`;
}

export function cleanSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function cleanInstagram(input: string | null): string | null {
  const h = (input ?? "").trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(h) ? h : null;
}
