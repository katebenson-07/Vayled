"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { StudioDocument } from "@/lib/documents";
import {
  StudioSite,
  SiteService,
  SiteTestimonial,
  THEMES,
  ThemeKey,
  cleanSlug,
  siteImageUrl,
} from "@/lib/studioSite";

const BUCKET = "site-images";
const MAX_GALLERY = 12;
const inputCls =
  "w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30 text-sm";

const EMPTY: StudioSite = {
  slug: "",
  enabled: false,
  theme: "classic",
  hero_heading: "",
  hero_sub: "",
  hero_image: null,
  about_text: "",
  about_image: null,
  services: [],
  gallery: [],
  testimonials: [],
  instagram: "",
  email: "",
  phone: "",
  location: "",
  show_availability: true,
  show_guides: true,
};

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-charcoal/10 rounded-xl p-6 space-y-4">
      <div>
        <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">{title}</h2>
        {hint && <p className="text-sm text-charcoal/60 mt-1">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export default function SiteBuilder() {
  const [site, setSite] = useState<StudioSite>(EMPTY);
  const [studioId, setStudioId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [docs, setDocs] = useState<StudioDocument[]>([]);
  const [reviews, setReviews] = useState<
    {
      id: string;
      reviewer_name: string | null;
      review_text: string | null;
      rating: number | null;
      ok_to_share: boolean;
      show_on_site: boolean;
    }[]
  >([]);

  async function toggleReview(id: string, on: boolean) {
    setReviews((rs) => rs.map((r) => (r.id === id ? { ...r, show_on_site: on } : r)));
    const { error } = await supabase.from("client_reviews").update({ show_on_site: on }).eq("id", id);
    if (error) {
      setReviews((rs) => rs.map((r) => (r.id === id ? { ...r, show_on_site: !on } : r)));
      setMsg({ kind: "error", text: "Couldn't update that review. Please try again." });
    }
  }

  async function toggleDoc(id: string, on: boolean) {
    setDocs((ds) => ds.map((d) => (d.id === id ? { ...d, show_on_site: on } : d)));
    const { error } = await supabase.from("studio_documents").update({ show_on_site: on }).eq("id", id);
    if (error) {
      setDocs((ds) => ds.map((d) => (d.id === id ? { ...d, show_on_site: !on } : d)));
      setMsg({ kind: "error", text: "Couldn't update that PDF. Run website-update-guides.sql in Supabase, then try again." });
    }
  }
  const heroRef = useRef<HTMLInputElement>(null);
  const aboutRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function load() {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      setStudioId(uid);
      if (!uid) return;
      const { data: docRows } = await supabase.from("studio_documents").select("*").order("created_at");
      setDocs((docRows as StudioDocument[]) ?? []);
      const { data: reviewRows } = await supabase
        .from("client_reviews")
        .select("id, reviewer_name, review_text, rating, ok_to_share, show_on_site")
        .eq("status", "submitted")
        .order("submitted_at", { ascending: false });
      setReviews((reviewRows as typeof reviews) ?? []);
      const { data } = await supabase.from("studio_sites").select("*").eq("studio_id", uid).maybeSingle();
      if (data) {
        setSite({ ...EMPTY, ...(data as StudioSite) });
      } else {
        const { data: ss } = await supabase.from("studio_settings").select("studio_name").eq("studio_id", uid).maybeSingle();
        setSite({ ...EMPTY, slug: cleanSlug(ss?.studio_name ?? ""), hero_heading: ss?.studio_name ?? "" });
      }
      setLoading(false);
    }
    load();
  }, []);

  const set = <K extends keyof StudioSite>(k: K, v: StudioSite[K]) => setSite((s) => ({ ...s, [k]: v }));
  const link = typeof window !== "undefined" ? `${window.location.origin}/s/${site.slug}` : `/s/${site.slug}`;

  async function uploadImage(file: File, tag: string): Promise<string | null> {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setMsg({ kind: "error", text: "Please use a PNG, JPG, or WebP photo." });
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ kind: "error", text: "Photos need to be under 5 MB." });
      return null;
    }
    if (!studioId) return null;
    setUploading(tag);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${studioId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    setUploading(null);
    if (error) {
      setMsg({ kind: "error", text: `Upload failed: ${error.message}` });
      return null;
    }
    return path;
  }

  async function pickSingle(e: React.ChangeEvent<HTMLInputElement>, key: "hero_image" | "about_image") {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setMsg(null);
    const path = await uploadImage(f, key);
    if (path) set(key, path);
  }

  async function pickGallery(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    setMsg(null);
    const room = MAX_GALLERY - site.gallery.length;
    const added: string[] = [];
    for (const f of files.slice(0, room)) {
      const p = await uploadImage(f, "gallery");
      if (p) added.push(p);
    }
    if (added.length) setSite((s) => ({ ...s, gallery: [...s.gallery, ...added] }));
    if (files.length > room) setMsg({ kind: "error", text: `Gallery is limited to ${MAX_GALLERY} photos.` });
  }

  async function save() {
    if (!studioId) return;
    setMsg(null);
    const slug = cleanSlug(site.slug);
    if (slug.length < 3) {
      setMsg({ kind: "error", text: "Your web address needs at least 3 letters or numbers." });
      return;
    }
    setSaving(true);
    const row = {
      studio_id: studioId,
      slug,
      enabled: site.enabled,
      theme: site.theme,
      hero_heading: site.hero_heading || null,
      hero_sub: site.hero_sub || null,
      hero_image: site.hero_image,
      about_text: site.about_text || null,
      about_image: site.about_image,
      services: site.services.filter((s) => s.name.trim()),
      gallery: site.gallery,
      testimonials: site.testimonials.filter((t) => t.quote.trim()),
      instagram: site.instagram || null,
      email: site.email || null,
      phone: site.phone || null,
      location: site.location || null,
      show_availability: site.show_availability,
      show_guides: site.show_guides,
      updated_at: new Date().toISOString(),
    };
    const { data: saved, error } = await supabase
      .from("studio_sites")
      .upsert(row, { onConflict: "studio_id" })
      .select("*")
      .maybeSingle();
    setSaving(false);
    if (error) {
      const taken = /duplicate|unique/i.test(error.message);
      setMsg({
        kind: "error",
        text: taken
          ? "That web address is taken. Try another."
          : /studio_sites/.test(error.message)
          ? "Website isn't set up yet. Run website-setup.sql in Supabase."
          : `Couldn't save: ${error.message}`,
      });
      return;
    }
    if (!saved) {
      setMsg({
        kind: "error",
        text: "The save didn't go through (nothing came back from the database). Please send Kate a screenshot of this.",
      });
      return;
    }
    // Show exactly what the database now holds, so the page can't drift from what's live.
    setSite({ ...EMPTY, ...(saved as StudioSite) });
    setSavedAt(new Date());
    setMsg({ kind: "ok", text: saved.enabled ? "Saved. Your site is live." : "Saved. Turn on Published to make it live." });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  const updService = (i: number, patch: Partial<SiteService>) =>
    set("services", site.services.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const updTesti = (i: number, patch: Partial<SiteTestimonial>) =>
    set("testimonials", site.testimonials.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  if (loading) return <p className="text-charcoal/60">Loading...</p>;

  const photoBox = (path: string | null, onChoose: () => void, onClear: () => void, tag: string, label: string) => (
    <div className="flex items-center gap-4">
      {path ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={siteImageUrl(path)} alt="" className="h-20 w-20 object-cover rounded-md border border-charcoal/10" />
      ) : (
        <div className="h-20 w-20 rounded-md border border-dashed border-charcoal/25 flex items-center justify-center text-xs text-charcoal/40">
          No photo
        </div>
      )}
      <div className="flex gap-3 text-sm">
        <button type="button" onClick={onChoose} disabled={uploading === tag} className="underline underline-offset-4 disabled:opacity-50">
          {uploading === tag ? "Uploading..." : path ? "Replace" : label}
        </button>
        {path && (
          <button type="button" onClick={onClear} className="text-red-700 hover:underline">
            Remove
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <input ref={heroRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pickSingle(e, "hero_image")} />
      <input ref={aboutRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => pickSingle(e, "about_image")} />
      <input ref={galleryRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={pickGallery} />

      <Card title="Publish" hint="A simple one-page site with your story, services, photos, your inquiry form, and your open dates.">
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={site.enabled} onChange={(e) => set("enabled", e.target.checked)} />
          Published (anyone with the link can see it)
        </label>
        <div>
          <label className="block text-sm text-charcoal/60 mb-1">Your web address</label>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-charcoal/50 whitespace-nowrap">vayled.com/s/</span>
            <input className={inputCls} value={site.slug} onChange={(e) => set("slug", cleanSlug(e.target.value))} placeholder="your-studio-name" />
          </div>
        </div>
        {site.enabled && site.slug && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <a
              href={`/s/${site.slug}?v=${savedAt ? savedAt.getTime() : Date.now()}`}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              View your site
            </a>
            <button type="button" onClick={copy} className="text-charcoal/60 hover:text-charcoal">
              {copied ? "Copied!" : "Copy link"}
            </button>
            <span className="text-xs text-charcoal/50">(Save first if you just changed something.)</span>
          </div>
        )}
      </Card>

      <Card title="Look">
        <div className="flex flex-wrap gap-3">
          {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => set("theme", k)}
              aria-pressed={site.theme === k}
              className={`rounded-lg border px-4 py-3 text-left text-sm min-w-[120px] ${
                site.theme === k ? "border-charcoal ring-1 ring-charcoal" : "border-charcoal/20"
              }`}
            >
              <span className="flex gap-1 mb-2">
                {[THEMES[k].bg, THEMES[k].alt, THEMES[k].accent].map((c) => (
                  <span key={c} className="h-4 w-4 rounded-full border border-charcoal/10" style={{ backgroundColor: c }} />
                ))}
              </span>
              {THEMES[k].label}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Top of your page">
        <div>
          <label className="block text-sm text-charcoal/60 mb-1">Headline</label>
          <input className={inputCls} value={site.hero_heading ?? ""} onChange={(e) => set("hero_heading", e.target.value)} />
        </div>
        <div>
          <label className="block text-sm text-charcoal/60 mb-1">Short line under it</label>
          <input className={inputCls} placeholder="Effortless bridal hair and makeup for your wedding day" value={site.hero_sub ?? ""} onChange={(e) => set("hero_sub", e.target.value)} />
        </div>
        <div>
          <label className="block text-sm text-charcoal/60 mb-1">Where you work (optional)</label>
          <input className={inputCls} placeholder="Boston, MA and destination weddings" value={site.location ?? ""} onChange={(e) => set("location", e.target.value)} />
        </div>
        {photoBox(site.hero_image, () => heroRef.current?.click(), () => set("hero_image", null), "hero_image", "Add background photo")}
      </Card>

      <Card title="About you">
        <textarea rows={5} className={inputCls} placeholder="Tell brides who you are and what working with you is like." value={site.about_text ?? ""} onChange={(e) => set("about_text", e.target.value)} />
        {photoBox(site.about_image, () => aboutRef.current?.click(), () => set("about_image", null), "about_image", "Add your photo")}
      </Card>

      <Card title="Services" hint="Up to 8. Price is free text, like “Starting at $250”.">
        {site.services.map((s, i) => (
          <div key={i} className="border border-charcoal/10 rounded-md p-3 space-y-2">
            <div className="grid sm:grid-cols-2 gap-2">
              <input className={inputCls} placeholder="Service name" value={s.name} onChange={(e) => updService(i, { name: e.target.value })} />
              <input className={inputCls} placeholder="Price" value={s.price} onChange={(e) => updService(i, { price: e.target.value })} />
            </div>
            <textarea rows={2} className={inputCls} placeholder="Short description" value={s.description} onChange={(e) => updService(i, { description: e.target.value })} />
            <button type="button" onClick={() => set("services", site.services.filter((_, j) => j !== i))} className="text-xs text-red-700 hover:underline">
              Remove
            </button>
          </div>
        ))}
        {site.services.length < 8 && (
          <button type="button" onClick={() => set("services", [...site.services, { name: "", price: "", description: "" }])} className="text-sm underline underline-offset-4">
            + Add a service
          </button>
        )}
      </Card>

      <Card title="Photo gallery" hint={`Up to ${MAX_GALLERY} photos (PNG, JPG or WebP, under 5 MB each).`}>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {site.gallery.map((p) => (
            <div key={p} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={siteImageUrl(p)} alt="" className="aspect-square w-full object-cover rounded-md border border-charcoal/10" />
              <button
                type="button"
                onClick={() => set("gallery", site.gallery.filter((x) => x !== p))}
                className="absolute top-1 right-1 bg-white/90 rounded-full h-6 w-6 text-xs text-red-700"
                aria-label="Remove photo"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        {site.gallery.length < MAX_GALLERY && (
          <button type="button" onClick={() => galleryRef.current?.click()} disabled={uploading === "gallery"} className="text-sm underline underline-offset-4 disabled:opacity-50">
            {uploading === "gallery" ? "Uploading..." : "+ Add photos"}
          </button>
        )}
      </Card>

      <Card title="Kind words" hint="Up to 4 testimonials from past brides (with their permission).">
        {site.testimonials.map((q, i) => (
          <div key={i} className="border border-charcoal/10 rounded-md p-3 space-y-2">
            <textarea rows={2} className={inputCls} placeholder="What she said" value={q.quote} onChange={(e) => updTesti(i, { quote: e.target.value })} />
            <input className={inputCls} placeholder="Her name, e.g. Sarah M." value={q.name} onChange={(e) => updTesti(i, { name: e.target.value })} />
            <button type="button" onClick={() => set("testimonials", site.testimonials.filter((_, j) => j !== i))} className="text-xs text-red-700 hover:underline">
              Remove
            </button>
          </div>
        ))}
        {site.testimonials.length < 4 && (
          <button type="button" onClick={() => set("testimonials", [...site.testimonials, { quote: "", name: "" }])} className="text-sm underline underline-offset-4">
            + Add a testimonial
          </button>
        )}
      </Card>

      <Card
        title="Bride reviews"
        hint="After a wedding, tap Request review on her booking page. Her review lands here, and you choose which ones go on your site. Reviews save right away."
      >
        {reviews.length === 0 ? (
          <p className="text-sm text-charcoal/60">No reviews yet.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r.id} className="border border-charcoal/10 rounded-md p-3 text-sm space-y-2">
                <p>
                  <span>{"★".repeat(r.rating ?? 0)}</span>
                  <span className="text-charcoal/20">{"★".repeat(5 - (r.rating ?? 0))}</span>
                  <span className="text-charcoal/60 ml-2">{r.reviewer_name}</span>
                </p>
                <p className="text-charcoal/80 whitespace-pre-line">{r.review_text}</p>
                {r.ok_to_share ? (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={r.show_on_site} onChange={(e) => toggleReview(r.id, e.target.checked)} />
                    Show on my website
                  </label>
                ) : (
                  <p className="text-xs text-charcoal/50">She asked that this review not be shared publicly.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Contact and extras">
        <div className="grid sm:grid-cols-3 gap-3">
          <input className={inputCls} placeholder="Email" value={site.email ?? ""} onChange={(e) => set("email", e.target.value)} />
          <input className={inputCls} placeholder="Phone" value={site.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
          <input className={inputCls} placeholder="Instagram @handle" value={site.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} />
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={site.show_availability} onChange={(e) => set("show_availability", e.target.checked)} />
          Show a &ldquo;See open dates&rdquo; button (needs your public availability turned on)
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={site.show_guides} onChange={(e) => set("show_guides", e.target.checked)} />
          Show PDF guides on my website
        </label>
        {site.show_guides && (
          <div className="ml-7 space-y-1.5">
            {docs.length === 0 ? (
              <p className="text-sm text-charcoal/60">
                You haven&apos;t uploaded any PDFs yet.{" "}
                <a href="/inquiry-settings?tab=inquiry" className="underline underline-offset-4">
                  Upload one in Settings
                </a>
                .
              </p>
            ) : (
              <>
                <p className="text-xs text-charcoal/50">Pick which PDFs appear on your site:</p>
                {docs.map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={!!d.show_on_site}
                      onChange={(e) => toggleDoc(d.id, e.target.checked)}
                    />
                    {d.name}
                  </label>
                ))}
                <p className="text-xs text-charcoal/50">These choices save right away.</p>
              </>
            )}
          </div>
        )}
      </Card>

      <div className="flex items-center gap-3 sticky bottom-4">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="bg-charcoal text-ivory rounded-md px-6 py-2.5 text-xs uppercase tracking-widest-lg disabled:opacity-50 hover:opacity-90 shadow"
        >
          {saving ? "Saving..." : "Save website"}
        </button>
        {msg && <span className={`text-sm ${msg.kind === "ok" ? "text-gold" : "text-red-700"}`}>{msg.text}</span>}
        {!msg && savedAt && (
          <span className="text-xs text-charcoal/50">Last saved {savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
        )}
      </div>
    </div>
  );
}
