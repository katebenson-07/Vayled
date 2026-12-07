"use client";

import AuthGuard from "@/components/AuthGuard";
import AvailabilitySettings from "@/components/AvailabilitySettings";

export default function AvailabilityAdminPage() {
  return (
    <AuthGuard>
      <div className="space-y-6">
        <h1 className="font-script text-4xl leading-tight">Availability</h1>
        <section className="bg-white border border-charcoal/10 rounded-xl p-6">
          <AvailabilitySettings />
        </section>
      </div>
    </AuthGuard>
  );
}
