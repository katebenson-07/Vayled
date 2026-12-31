import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { THEMES, StudioSite, cleanInstagram, guideUrl, siteImageUrl } from "@/lib/studioSite";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type PublicSite = {
  studio_id: string;
  studio_name: string | null;
  availability_public: boolean;
  site: StudioSite;
  guides: { name: string; file_path: string }[];
  reviews?: { name: string | null; text: string; rating: number }[];
};

async function getSite(slug: string): Promise<PublicSite | null> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string
  );
  const { data } = await supabase.rpc("get_public_site", { p_slug: slug });
  return (data as PublicSite | null) ?? null;
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const data = await getSite(params.slug);
  if (!data) return { title: "Not found" };
  const name = data.studio_name || "Bridal hair & makeup";
  const description = data.site.hero_sub || `${name}: bridal hair and makeup. Check availability and send an inquiry.`;
  return {
    title: `${name} | Bridal hair & makeup`,
    description,
    openGraph: {
      title: name,
      description,
      images: data.site.hero_image ? [siteImageUrl(data.site.hero_image)] : undefined,
    },
  };
}

export default async function StudioSitePage({ params }: { params: { slug: string } }) {
  const data = await getSite(params.slug);
  if (!data) notFound();

  const { site, studio_id: studioId, guides } = data;
  const t = THEMES[site.theme] ?? THEMES.classic;
  const name = data.studio_name || "Bridal hair & makeup";
  const insta = cleanInstagram(site.instagram);
  const showAvail = data.availability_public && site.show_availability;
  const inquire = `/inquire/${studioId}`;
  // Approved bride reviews first, then any testimonials typed in by hand.
  const quotes: { quote: string; name: string; rating?: number }[] = [
    ...(data.reviews ?? []).map((r) => ({ quote: r.text, name: r.name ?? "", rating: r.rating })),
    ...site.testimonials.map((q) => ({ quote: q.quote, name: q.name })),
  ];

  const btn = {
    backgroundColor: t.accent,
    color: t.onAccent,
    letterSpacing: "0.2em",
  } as const;
  const ghost = {
    border: `1px solid ${t.accent}`,
    color: t.accent,
    letterSpacing: "0.2em",
  } as const;
  const heading = { fontFamily: t.font } as const;
  const eyebrow = { color: t.muted, letterSpacing: "0.3em" } as const;

  return (
    <div style={{ backgroundColor: t.bg, color: t.text, fontFamily: t.font }} className="min-h-screen">
      <header
        className="sticky top-0 z-20 flex items-center justify-between px-5 md:px-10 h-14"
        style={{ backgroundColor: t.bg, borderBottom: `1px solid ${t.alt}` }}
      >
        <span className="text-xs uppercase" style={{ letterSpacing: "0.25em", color: t.accent }}>
          {name}
        </span>
        <a href={inquire} className="px-4 py-2 text-[11px] uppercase" style={btn}>
          Inquire
        </a>
      </header>

      <section
        className="relative px-6 py-24 md:py-36 text-center"
        style={
          site.hero_image
            ? {
                backgroundImage: `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.45)), url(${siteImageUrl(site.hero_image)})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                color: "#fff",
              }
            : { backgroundColor: t.alt }
        }
      >
        <p className="text-[11px] uppercase mb-4" style={{ letterSpacing: "0.35em", opacity: 0.8 }}>
          Bridal hair &amp; makeup{site.location ? ` · ${site.location}` : ""}
        </p>
        <h1 className="text-4xl md:text-6xl mb-5" style={heading}>
          {site.hero_heading || name}
        </h1>
        {site.hero_sub && <p className="max-w-xl mx-auto text-base md:text-lg" style={{ opacity: 0.9 }}>{site.hero_sub}</p>}
        <div className="flex flex-wrap justify-center gap-3 mt-8">
          <a href={inquire} className="px-6 py-3 text-xs uppercase" style={site.hero_image ? { backgroundColor: "#fff", color: "#111", letterSpacing: "0.2em" } : btn}>
            Inquire now
          </a>
          {showAvail && (
            <a
              href={`/availability/${studioId}`}
              className="px-6 py-3 text-xs uppercase"
              style={site.hero_image ? { border: "1px solid #fff", color: "#fff", letterSpacing: "0.2em" } : ghost}
            >
              See open dates
            </a>
          )}
        </div>
      </section>

      {(site.about_text || site.about_image) && (
        <section className="px-6 md:px-10 py-16 md:py-24 max-w-5xl mx-auto grid md:grid-cols-2 gap-10 items-center">
          {site.about_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={siteImageUrl(site.about_image)} alt="" className="w-full aspect-[4/5] object-cover" />
          )}
          <div className={site.about_image ? "" : "md:col-span-2 max-w-2xl mx-auto text-center"}>
            <p className="text-[11px] uppercase mb-3" style={eyebrow}>
              About
            </p>
            <h2 className="text-3xl mb-5" style={heading}>
              Hi, I&apos;m {name}
            </h2>
            <p className="leading-relaxed whitespace-pre-line" style={{ color: t.muted }}>
              {site.about_text}
            </p>
          </div>
        </section>
      )}

      {site.services.length > 0 && (
        <section className="px-6 md:px-10 py-16 md:py-20" style={{ backgroundColor: t.alt }}>
          <div className="max-w-5xl mx-auto">
            <p className="text-[11px] uppercase mb-3 text-center" style={eyebrow}>
              Services
            </p>
            <h2 className="text-3xl mb-10 text-center" style={heading}>
              What I offer
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {site.services.map((s, i) => (
                <div key={i} className="p-6" style={{ backgroundColor: t.bg }}>
                  <h3 className="text-xl mb-1" style={heading}>
                    {s.name}
                  </h3>
                  {s.price && (
                    <p className="text-sm mb-3" style={{ color: t.accent }}>
                      {s.price}
                    </p>
                  )}
                  {s.description && (
                    <p className="text-sm leading-relaxed" style={{ color: t.muted }}>
                      {s.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {site.gallery.length > 0 && (
        <section className="px-6 md:px-10 py-16 md:py-20 max-w-6xl mx-auto">
          <p className="text-[11px] uppercase mb-3 text-center" style={eyebrow}>
            Portfolio
          </p>
          <h2 className="text-3xl mb-10 text-center" style={heading}>
            Recent work
          </h2>
          <div className="columns-2 md:columns-3 gap-3 [&>img]:mb-3">
            {site.gallery.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p} src={siteImageUrl(p)} alt="" className="w-full break-inside-avoid" loading="lazy" />
            ))}
          </div>
        </section>
      )}

      {quotes.length > 0 && (
        <section className="px-6 md:px-10 py-16 md:py-20" style={{ backgroundColor: t.alt }}>
          <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8">
            {quotes.map((q, i) => (
              <figure key={i} className="text-center px-2">
                {q.rating ? (
                  <p className="mb-2 text-lg" style={{ color: t.accent }} aria-label={`${q.rating} out of 5 stars`}>
                    {"★".repeat(q.rating)}
                  </p>
                ) : null}
                <blockquote className="text-lg leading-relaxed italic mb-3">&ldquo;{q.quote}&rdquo;</blockquote>
                <figcaption className="text-[11px] uppercase" style={eyebrow}>
                  {q.name}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="px-6 md:px-10 py-16 md:py-24 text-center max-w-2xl mx-auto">
        <h2 className="text-3xl mb-4" style={heading}>
          Let&apos;s talk about your day
        </h2>
        <p className="mb-8" style={{ color: t.muted }}>
          Tell me about your wedding and I&apos;ll get back to you soon to check availability.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <a href={inquire} className="px-6 py-3 text-xs uppercase" style={btn}>
            Send an inquiry
          </a>
          {showAvail && (
            <a href={`/availability/${studioId}`} className="px-6 py-3 text-xs uppercase" style={ghost}>
              See open dates
            </a>
          )}
        </div>
        {guides.length > 0 && (
          <div className="mt-10">
            <p className="text-[11px] uppercase mb-3" style={eyebrow}>
              Download our guides
            </p>
            <ul className="space-y-1.5">
              {guides.map((g) => (
                <li key={g.file_path}>
                  <a href={guideUrl(g.file_path)} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4" style={{ color: t.accent }}>
                    {g.name} (PDF)
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <footer className="px-6 py-10 text-center text-sm" style={{ backgroundColor: t.alt, color: t.muted }}>
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-1 mb-4">
          {site.email && <a href={`mailto:${site.email}`}>{site.email}</a>}
          {site.phone && <a href={`tel:${site.phone.replace(/[^\d+]/g, "")}`}>{site.phone}</a>}
          {insta && (
            <a href={`https://instagram.com/${insta}`} target="_blank" rel="noreferrer">
              @{insta}
            </a>
          )}
        </div>
        <p className="text-xs">
          &copy; {new Date().getFullYear()} {name} ·{" "}
          <a href="https://www.vayled.com" className="underline underline-offset-2">
            Made with Vayled
          </a>
        </p>
      </footer>
    </div>
  );
}
