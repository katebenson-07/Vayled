function Field({ label, value, placeholder }: { label: string; value?: string; placeholder: string }) {
  const filled = Boolean(value && value !== "TBD");
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-charcoal/40 mb-1">{label}</p>
      <p
        className={`text-sm pb-1.5 border-b ${
          filled ? "border-gold/50 text-charcoal" : "border-charcoal/20 text-charcoal/30 italic"
        }`}
      >
        {filled ? value : placeholder}
      </p>
    </div>
  );
}

export default function ContractLetterhead({
  studioName,
  brideName,
  weddingDate,
  venue,
}: {
  studioName: string;
  brideName?: string;
  weddingDate?: string;
  venue?: string;
}) {
  return (
    <div className="mb-8 print:mb-6">
      <div className="bg-wine text-center px-6 pt-10 pb-20">
        <p className="font-script text-5xl text-[#F3E9DF] leading-none">{studioName}</p>
        <p className="text-[10px] uppercase tracking-[0.35em] text-gold mt-4">Bridal Hair &amp; Makeup</p>
        <p className="inline-block mt-6 border border-gold text-gold px-6 py-2 text-[11px] uppercase tracking-[0.3em]">
          Service Agreement
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 -mt-12 mx-4 relative">
        {[
          ["Client", brideName || "Bride's full name"],
          ["Wedding date", weddingDate || "Month DD, YYYY"],
          ["Venue", venue || "Venue name & city"],
          ["Hair & makeup artist", studioName],
        ].map(([label, value]) => (
          <div key={label} className="bg-white border border-charcoal/10 border-t-2 border-t-gold px-4 py-3 shadow-[0_4px_14px_rgba(0,0,0,0.08)]">
            <p className="text-[9px] uppercase tracking-[0.25em] text-gold mb-1">{label}</p>
            <p className="font-serif text-[15px]">{value}</p>
          </div>
        ))}
      </div>
      <p className="font-serif text-[15px] text-charcoal/70 text-center max-w-xl mx-auto mt-8 leading-7">
        This agreement is entered into between {studioName} (the &quot;Hair Stylist&quot;) and the Client named above,
        and constitutes the entire agreement between both parties regarding the services described herein.
      </p>
    </div>
  );
}
