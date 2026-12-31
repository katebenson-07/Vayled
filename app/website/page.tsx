"use client";

import AuthGuard from "@/components/AuthGuard";
import SiteBuilder from "@/components/SiteBuilder";

export default function WebsiteAdminPage() {
  return (
    <AuthGuard>
      <div className="space-y-6">
        <div>
          <h1 className="font-script text-4xl leading-tight mb-1">Website</h1>
          <p className="text-charcoal/60 text-sm">Build a simple site brides can visit from your Instagram bio.</p>
        </div>
        <SiteBuilder />
      </div>
    </AuthGuard>
  );
}
