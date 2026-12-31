"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabaseClient";
import { applyTheme, isThemeKey } from "@/lib/appThemes";

/**
 * Keeps the chosen color scheme in sync across devices: the choice is saved on
 * the user's account, and applied here when they sign in on a new device.
 * (The first paint on a device is handled by the tiny script in layout.tsx.)
 */
export default function ThemeBoot() {
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const t = (data.session?.user.user_metadata as { app_theme?: string } | undefined)?.app_theme;
      if (isThemeKey(t) && document.documentElement.getAttribute("data-theme") !== t) applyTheme(t);
    });
  }, []);
  return null;
}
