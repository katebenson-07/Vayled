"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { APP_THEMES, AppThemeKey, applyTheme, isThemeKey } from "@/lib/appThemes";

/** Settings: pick the color scheme for your Vayled. Applies instantly and follows you to other devices. */
export default function ThemePicker() {
  const [current, setCurrent] = useState<AppThemeKey>("classic");

  useEffect(() => {
    const attr = document.documentElement.getAttribute("data-theme");
    if (isThemeKey(attr)) setCurrent(attr);
  }, []);

  async function choose(key: AppThemeKey) {
    setCurrent(key);
    applyTheme(key);
    // Remember it on the account so it follows you to your phone and other computers.
    await supabase.auth.updateUser({ data: { app_theme: key } });
  }

  return (
    <section className="bg-white border border-charcoal/10 rounded-xl p-6">
      <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50 mb-1">App colors</h2>
      <p className="text-charcoal/60 text-sm mb-4">Pick the color scheme for your Vayled. It changes right away.</p>
      <div className="flex flex-wrap gap-3">
        {APP_THEMES.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => choose(t.key)}
            aria-pressed={current === t.key}
            className={`rounded-lg border px-4 py-3 text-left text-sm min-w-[130px] bg-white text-charcoal normal-case tracking-normal ${
              current === t.key ? "border-charcoal ring-1 ring-charcoal" : "border-charcoal/20"
            }`}
            style={{ textTransform: "none", letterSpacing: "normal", fontSize: "0.875rem", borderRadius: "8px" }}
          >
            <span className="flex gap-1 mb-2">
              {t.swatches.map((c) => (
                <span key={c} className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: c }} />
              ))}
            </span>
            {t.label}
          </button>
        ))}
      </div>
    </section>
  );
}
