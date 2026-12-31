"use client";

import TimeSelect from "@/components/TimeSelect";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import ReviewRequest from "@/components/ReviewRequest";
import { supabase } from "@/lib/supabaseClient";
import {
  Booking,
  Client,
  PartyMember,
  Payment,
  Stylist,
  StylistTimeOff,
  BookingStylist,
  ClientNote,
  Vendor,
  TrialSession,
  ClientPhoto,
  QuestionnaireResponse,
} from "@/lib/types";
import { computeTimeline, computeTimelineFromStart } from "@/lib/timeline";
import { isNativeApp, pickPhoto, shareLink } from "@/lib/native";
import { format, differenceInCalendarDays, parseISO, subDays, subMonths } from "date-fns";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const NOTE_TAGS = ["General", "Hair texture", "Allergy", "Day-of note", "Preview"];
const VENDOR_ROLES = ["Photographer", "Florist", "Planner", "Venue coordinator", "Videographer", "Other"];

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "notes", label: "Preview notes" },
  { id: "timeline", label: "Timeline" },
  { id: "vendors", label: "Vendors" },
  { id: "payments", label: "Payments" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [members, setMembers] = useState<PartyMember[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [allStylists, setAllStylists] = useState<Stylist[]>([]);
  const [timeOff, setTimeOff] = useState<StylistTimeOff[]>([]);
  const [assignedStylists, setAssignedStylists] = useState<BookingStylist[]>([]);
  const [conflicts, setConflicts] = useState<{ stylist_id: string; bride_name: string }[]>([]);
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [trial, setTrial] = useState<TrialSession | null>(null);
  const [photos, setPhotos] = useState<(ClientPhoto & { url: string | null })[]>([]);
  const [uploadingTag, setUploadingTag] = useState<"inspo" | "trial_result" | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [linkCopied, setLinkCopied] = useState(false);
  // True only inside the iPhone/Android app, where we use the phone's own photo sheet.
  const [native, setNative] = useState(false);
  useEffect(() => setNative(isNativeApp()), []);

  const [newNoteTag, setNewNoteTag] = useState(NOTE_TAGS[0]);
  const [newNoteBody, setNewNoteBody] = useState("");
  const [newVendorRole, setNewVendorRole] = useState(VENDOR_ROLES[0]);
  const [newVendorName, setNewVendorName] = useState("");
  const [newVendorContact, setNewVendorContact] = useState("");
  const [quickAssignCounts, setQuickAssignCounts] = useState<Record<string, string>>({});
  const [draggedMemberId, setDraggedMemberId] = useState<string | null>(null);
  const [timelineMode, setTimelineMode] = useState<"view" | "edit">("view");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [editingHeader, setEditingHeader] = useState(false);
  const [partySizeInput, setPartySizeInput] = useState("");
  const [quote, setQuote] = useState<{ status: string; signed_name: string | null } | null>(null);
  const [invoiceSent, setInvoiceSent] = useState(false);
  const [qr, setQr] = useState<QuestionnaireResponse | null>(null);

  async function loadAll() {
    const { data: bookingData } = await supabase.from("bookings").select("*").eq("id", id).single();
    setBooking(bookingData as Booking);

    let weddingDate: string | null = null;
    let clientId: string | null = null;
    if (bookingData) {
      const { data: clientData } = await supabase
        .from("clients")
        .select("*")
        .eq("id", (bookingData as Booking).client_id)
        .single();
      setClient(clientData as Client);
      weddingDate = (clientData as Client | null)?.wedding_date ?? null;
      clientId = (clientData as Client | null)?.id ?? null;
    }

    const { data: memberData } = await supabase
      .from("party_members")
      .select("*")
      .eq("booking_id", id)
      .order("order_index");
    setMembers((memberData as PartyMember[]) ?? []);

    const { data: paymentData } = await supabase
      .from("payments")
      .select("*")
      .eq("booking_id", id)
      .order("paid_at");
    setPayments((paymentData as Payment[]) ?? []);

    const { data: stylistData } = await supabase.from("stylists").select("*").eq("active", true).order("name");
    setAllStylists((stylistData as Stylist[]) ?? []);

    const { data: timeOffData } = await supabase.from("stylist_time_off").select("*");
    setTimeOff((timeOffData as StylistTimeOff[]) ?? []);

    const { data: assignedData } = await supabase.from("booking_stylists").select("*").eq("booking_id", id);
    setAssignedStylists((assignedData as BookingStylist[]) ?? []);

    if (clientId) {
      const { data: noteData } = await supabase
        .from("client_notes")
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false });
      setNotes((noteData as ClientNote[]) ?? []);

      const { data: vendorData } = await supabase.from("vendors").select("*").eq("client_id", clientId);
      setVendors((vendorData as Vendor[]) ?? []);

      const { data: photoData } = await supabase
        .from("client_photos")
        .select("*")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false });
      const photoRows = (photoData as ClientPhoto[]) ?? [];
      const signedUrls = await Promise.all(
        photoRows.map((p) => supabase.storage.from("client-photos").createSignedUrl(p.storage_path, 3600))
      );
      setPhotos(photoRows.map((p, i) => ({ ...p, url: signedUrls[i].data?.signedUrl ?? null })));
    }

    const { data: trialData } = await supabase.from("trial_sessions").select("*").eq("booking_id", id).maybeSingle();
    setTrial((trialData as TrialSession) ?? null);

    const { data: allAssignments } = await supabase
      .from("booking_stylists")
      .select("stylist_id, booking_id, bookings(id, client_id, clients(bride_name, wedding_date))");
    const assignmentRows = (allAssignments as any[]) ?? [];
    if (weddingDate) {
      // Only flag a real conflict when the other booking belongs to a
      // *different* bride on the same date — another booking row for this
      // same client (e.g. a leftover inquiry/duplicate) isn't a scheduling
      // conflict and shouldn't show "Booked" on the bride's own page.
      const conflictRows = assignmentRows.filter(
        (r) =>
          r.booking_id !== id &&
          r.bookings?.clients?.wedding_date === weddingDate &&
          r.bookings?.client_id !== clientId
      );
      setConflicts(
        conflictRows.map((r) => ({
          stylist_id: r.stylist_id,
          bride_name: r.bookings?.clients?.bride_name ?? "another job",
        }))
      );
    } else {
      setConflicts([]);
    }

    // For the "To do" checklist: latest quote status and whether an invoice was emailed.
    const { data: quoteData } = await supabase
      .from("quotes")
      .select("status, signed_name")
      .eq("booking_id", id)
      .neq("status", "withdrawn")
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setQuote(quoteData ?? null);
    const { data: sentData } = await supabase
      .from("sent_emails")
      .select("id")
      .eq("booking_id", id)
      .eq("template_name", "Invoice")
      .limit(1);
    setInvoiceSent((sentData ?? []).length > 0);

    const { data: qrData } = await supabase
      .from("questionnaire_responses")
      .select("*")
      .eq("booking_id", id)
      .order("sent_at", { ascending: false })
      .limit(1);
    setQr(((qrData as QuestionnaireResponse[]) ?? [])[0] ?? null);

    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // The bride is always on the timeline: add her automatically, and put her on
  // the lead stylist's list. If she's already been moved to someone, leave her be.
  const brideSyncing = useRef(false);
  useEffect(() => {
    if (loading || !client || !booking || brideSyncing.current) return;
    if (booking.status === "cancelled" || booking.status === "ghosted") return;
    const lead = assignedStylists.find((a) => a.role === "lead") ?? assignedStylists[0];
    const bride = members.find((m) => m.role === "bride");
    if (!bride) {
      brideSyncing.current = true;
      supabase
        .from("party_members")
        .insert({
          booking_id: id,
          stylist_id: booking.stylist_id,
          name: client.bride_name || "Bride",
          role: "bride",
          hair: true,
          makeup: true,
          prep_minutes: 60,
          price: 0,
          order_index: -1,
          assigned_stylist_id: lead?.stylist_id ?? null,
        })
        .select()
        .single()
        .then(({ data, error }) => {
          if (!error && data) {
            setMembers((prev) => (prev.some((m) => m.role === "bride") ? prev : [data as PartyMember, ...prev]));
            brideSyncing.current = false;
          }
          // On error the flag stays set so we don't retry in a loop; "+ Add bride" still works.
        });
    } else if (!bride.assigned_stylist_id && lead) {
      brideSyncing.current = true;
      supabase
        .from("party_members")
        .update({ assigned_stylist_id: lead.stylist_id })
        .eq("id", bride.id)
        .then(({ error }) => {
          if (!error) {
            setMembers((prev) => prev.map((m) => (m.id === bride.id ? { ...m, assigned_stylist_id: lead.stylist_id } : m)));
            brideSyncing.current = false;
          }
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, client, booking, members, assignedStylists]);

  async function updateBooking(fields: Partial<Booking>) {
    if (!booking) return;
    const { error } = await supabase.from("bookings").update(fields).eq("id", booking.id);
    if (!error) {
      setBooking({ ...booking, ...fields });
      setSavedAt(new Date());
      setSaveError(false);
    } else {
      setSaveError(true);
    }
  }

  async function updateClient(fields: Partial<Client>) {
    if (!client) return;
    const { error } = await supabase.from("clients").update(fields).eq("id", client.id);
    if (!error) {
      setClient({ ...client, ...fields });
      setSavedAt(new Date());
      setSaveError(false);
    } else {
      setSaveError(true);
    }
  }

  /** Grows or shrinks the wedding party from the header's quick-edit. Growing
   *  adds unassigned placeholder rows (same "Bridesmaid N" naming as Quick
   *  assign). Shrinking only ever removes unassigned members — if there
   *  aren't enough of those to reach the target, it stops and says so rather
   *  than silently deleting someone already on a stylist's timeline. */
  async function updatePartySize(newSize: number) {
    const current = members.length;
    if (!Number.isFinite(newSize) || newSize < 0 || newSize === current) return;

    if (newSize > current) {
      const toAdd = newSize - current;
      const { data: userData } = await supabase.auth.getUser();
      const stylist_id = userData.user?.id;
      let placeholderNum = members.filter((m) => /^Bridesmaid \d+$/.test(m.name)).length;
      const newRows = Array.from({ length: toAdd }).map((_, i) => {
        placeholderNum++;
        return {
          booking_id: id,
          stylist_id,
          name: `Bridesmaid ${placeholderNum}`,
          role: "bridesmaid",
          hair: true,
          makeup: true,
          prep_minutes: 45,
          price: 0,
          order_index: members.length + i,
        };
      });
      const { data, error } = await supabase.from("party_members").insert(newRows).select();
      if (!error && data) setMembers([...members, ...(data as PartyMember[])]);
    } else {
      const toRemove = current - newSize;
      const removable = [...members]
        .filter((m) => !m.assigned_stylist_id)
        .sort((a, b) => b.order_index - a.order_index);
      if (removable.length < toRemove) {
        alert(
          `Can only shrink the party by ${removable.length} right now — the rest are already assigned to a stylist. Unassign them first from the Wedding party or Timeline tab, then try again.`
        );
        setPartySizeInput(String(current));
        return;
      }
      const idsToRemove = removable.slice(0, toRemove).map((m) => m.id);
      await Promise.all(idsToRemove.map((mid) => supabase.from("party_members").delete().eq("id", mid)));
      setMembers(members.filter((m) => !idsToRemove.includes(m.id)));
    }
  }

  async function addMember() {
    const { data: userData } = await supabase.auth.getUser();
    const stylist_id = userData.user?.id;
    const { data, error } = await supabase
      .from("party_members")
      .insert({
        booking_id: id,
        stylist_id,
        name: "New member",
        role: "bridesmaid",
        hair: true,
        makeup: true,
        prep_minutes: 45,
        price: 0,
        order_index: members.length,
      })
      .select()
      .single();
    if (!error && data) setMembers([...members, data as PartyMember]);
  }

  /** Adds the bride herself onto the timeline — separate from "+ Add person"
   *  (which always makes another bridesmaid) since she isn't one of the
   *  wedding party members tracked elsewhere and needs her own slot. Ordered
   *  first in whichever stylist's queue she's dropped into. */
  async function addBride() {
    const { data: userData } = await supabase.auth.getUser();
    const stylist_id = userData.user?.id;
    const { data, error } = await supabase
      .from("party_members")
      .insert({
        booking_id: id,
        stylist_id,
        name: client?.bride_name || "Bride",
        role: "bride",
        hair: true,
        makeup: true,
        prep_minutes: 60,
        price: 0,
        order_index: -1,
      })
      .select()
      .single();
    if (!error && data) setMembers([...members, data as PartyMember]);
  }

  async function updateMember(memberId: string, fields: Partial<PartyMember>) {
    const { error } = await supabase.from("party_members").update(fields).eq("id", memberId);
    if (!error) {
      setMembers(members.map((m) => (m.id === memberId ? { ...m, ...fields } : m)));
      setSavedAt(new Date());
      setSaveError(false);
    } else {
      setSaveError(true);
    }
  }

  async function removeMember(memberId: string) {
    const { error } = await supabase.from("party_members").delete().eq("id", memberId);
    if (!error) setMembers(members.filter((m) => m.id !== memberId));
  }

  /** Instead of assigning each wedding party member one at a time, enter how many
   *  people each stylist on the job is doing. Fills from anyone not yet assigned
   *  first, then adds placeholder bridesmaids for any shortfall, and jumps to the
   *  timeline once done. */
  async function quickAssignByCount() {
    const plan = jobStylists
      .map((s) => ({ stylistId: s.id, count: parseInt(quickAssignCounts[s.id] || "0", 10) || 0 }))
      .filter((p) => p.count > 0);
    if (plan.length === 0) return;

    const { data: userData } = await supabase.auth.getUser();
    const stylist_id = userData.user?.id;

    const unassigned = members.filter((m) => !m.assigned_stylist_id);
    let poolIndex = 0;
    const updates: { id: string; assigned_stylist_id: string }[] = [];
    const newRows: Record<string, unknown>[] = [];
    let placeholderNum = members.filter((m) => /^Bridesmaid \d+$/.test(m.name)).length;

    for (const { stylistId, count } of plan) {
      for (let i = 0; i < count; i++) {
        if (poolIndex < unassigned.length) {
          updates.push({ id: unassigned[poolIndex].id, assigned_stylist_id: stylistId });
          poolIndex++;
        } else {
          placeholderNum++;
          newRows.push({
            booking_id: id,
            stylist_id,
            name: `Bridesmaid ${placeholderNum}`,
            role: "bridesmaid",
            hair: true,
            makeup: true,
            prep_minutes: 45,
            price: 0,
            order_index: members.length + newRows.length,
            assigned_stylist_id: stylistId,
          });
        }
      }
    }

    await Promise.all(
      updates.map((u) => supabase.from("party_members").update({ assigned_stylist_id: u.assigned_stylist_id }).eq("id", u.id))
    );
    let insertedRows: PartyMember[] = [];
    if (newRows.length > 0) {
      const { data } = await supabase.from("party_members").insert(newRows).select();
      insertedRows = (data as PartyMember[]) ?? [];
    }

    setMembers((prev) => {
      const updated = prev.map((m) => {
        const u = updates.find((x) => x.id === m.id);
        return u ? { ...m, assigned_stylist_id: u.assigned_stylist_id } : m;
      });
      return [...updated, ...insertedRows];
    });
    setQuickAssignCounts({});
    setActiveTab("timeline");
  }

  /** Drag-and-drop on the Timeline tab: move a person onto another stylist's
   *  schedule (or back to Unassigned), optionally dropping them right before
   *  a specific person to reorder within that schedule. Renumbers order_index
   *  across the whole party so relative order within each stylist's group
   *  stays correct. */
  async function reorderAndAssign(
    draggedId: string | null,
    targetStylistId: string | null,
    beforeMemberId: string | null
  ) {
    if (!draggedId || draggedId === beforeMemberId) {
      setDraggedMemberId(null);
      return;
    }
    const current = [...members].sort((a, b) => a.order_index - b.order_index);
    const draggedIdx = current.findIndex((m) => m.id === draggedId);
    if (draggedIdx === -1) {
      setDraggedMemberId(null);
      return;
    }
    const [dragged] = current.splice(draggedIdx, 1);
    let insertAt = current.length;
    if (beforeMemberId) {
      const targetIdx = current.findIndex((m) => m.id === beforeMemberId);
      if (targetIdx !== -1) insertAt = targetIdx;
    }
    const reassigned = dragged.assigned_stylist_id !== targetStylistId;
    dragged.assigned_stylist_id = targetStylistId;
    current.splice(insertAt, 0, dragged);

    const next = current.map((m, i) => ({ ...m, order_index: i }));
    setMembers(next);
    setDraggedMemberId(null);

    await Promise.all(
      next
        .filter((m, i) => m.order_index !== members.find((orig) => orig.id === m.id)?.order_index || (m.id === draggedId && reassigned))
        .map((m) =>
          supabase
            .from("party_members")
            .update({ order_index: m.order_index, ...(m.id === draggedId ? { assigned_stylist_id: targetStylistId } : {}) })
            .eq("id", m.id)
        )
    );
  }

  async function addPayment() {
    const { data: userData } = await supabase.auth.getUser();
    const stylist_id = userData.user?.id;
    const amountStr = prompt("Payment amount ($)");
    if (!amountStr) return;
    const amount = parseFloat(amountStr);
    if (isNaN(amount)) return;
    const { data, error } = await supabase
      .from("payments")
      .insert({ booking_id: id, stylist_id, amount, type: "other", paid_at: new Date().toISOString() })
      .select()
      .single();
    if (!error && data) setPayments([...payments, data as Payment]);
  }

  async function assignStylist(stylistId: string) {
    const { data: userData } = await supabase.auth.getUser();
    const studio_id = userData.user?.id;
    // First person assigned to a job defaults to lead; anyone added after
    // that defaults to assist (easy to flip either way afterward).
    const role = assignedStylists.length === 0 ? "lead" : "assist";
    const { data, error } = await supabase
      .from("booking_stylists")
      .insert({ booking_id: id, stylist_id: stylistId, studio_id, role })
      .select()
      .single();
    if (!error && data) setAssignedStylists([...assignedStylists, data as BookingStylist]);
  }

  async function unassignStylist(stylistId: string) {
    const row = assignedStylists.find((a) => a.stylist_id === stylistId);
    if (!row) return;
    const { error } = await supabase.from("booking_stylists").delete().eq("id", row.id);
    if (!error) setAssignedStylists(assignedStylists.filter((a) => a.id !== row.id));
  }

  async function setStylistRole(stylistId: string, role: "lead" | "assist") {
    const row = assignedStylists.find((a) => a.stylist_id === stylistId);
    if (!row) return;
    const { error } = await supabase.from("booking_stylists").update({ role }).eq("id", row.id);
    if (!error) {
      setAssignedStylists(assignedStylists.map((a) => (a.id === row.id ? { ...a, role } : a)));
    }
  }

  function roleForStylist(stylistId: string): "lead" | "assist" {
    return assignedStylists.find((a) => a.stylist_id === stylistId)?.role ?? "lead";
  }

  function isOff(stylistId: string): boolean {
    if (!client?.wedding_date) return false;
    return timeOff.some(
      (t) => t.stylist_id === stylistId && client.wedding_date! >= t.start_date && client.wedding_date! <= t.end_date
    );
  }

  async function addNote() {
    if (!newNoteBody.trim() || !client) return;
    const { data: userData } = await supabase.auth.getUser();
    const studio_id = userData.user?.id;
    const { data, error } = await supabase
      .from("client_notes")
      .insert({ studio_id, client_id: client.id, tag: newNoteTag, body: newNoteBody })
      .select()
      .single();
    if (!error && data) {
      setNotes([data as ClientNote, ...notes]);
      setNewNoteBody("");
    }
  }

  async function removeNote(noteId: string) {
    const { error } = await supabase.from("client_notes").delete().eq("id", noteId);
    if (!error) setNotes(notes.filter((n) => n.id !== noteId));
  }

  async function addVendor() {
    if (!newVendorName.trim() || !client) return;
    const { data: userData } = await supabase.auth.getUser();
    const studio_id = userData.user?.id;
    const { data, error } = await supabase
      .from("vendors")
      .insert({ studio_id, client_id: client.id, role: newVendorRole, name: newVendorName, contact: newVendorContact || null })
      .select()
      .single();
    if (!error && data) {
      setVendors([...vendors, data as Vendor]);
      setNewVendorName("");
      setNewVendorContact("");
    }
  }

  async function removeVendor(vendorId: string) {
    const { error } = await supabase.from("vendors").delete().eq("id", vendorId);
    if (!error) setVendors(vendors.filter((v) => v.id !== vendorId));
  }

  async function uploadPhoto(file: File, tag: "inspo" | "trial_result") {
    if (!client) return;
    setUploadingTag(tag);
    const { data: userData } = await supabase.auth.getUser();
    const studio_id = userData.user?.id;
    if (!studio_id) {
      setUploadingTag(null);
      return;
    }
    const ext = file.name.split(".").pop();
    const path = `${studio_id}/${client.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("client-photos").upload(path, file);
    if (uploadError) {
      alert(`Upload failed: ${uploadError.message}`);
      setUploadingTag(null);
      return;
    }
    const { data, error } = await supabase
      .from("client_photos")
      .insert({ studio_id, client_id: client.id, booking_id: id, storage_path: path, tag })
      .select()
      .single();
    if (!error && data) {
      const { data: signed } = await supabase.storage.from("client-photos").createSignedUrl(path, 3600);
      setPhotos([{ ...(data as ClientPhoto), url: signed?.signedUrl ?? null }, ...photos]);
    }
    setUploadingTag(null);
  }

  async function removePhoto(photo: ClientPhoto) {
    await supabase.storage.from("client-photos").remove([photo.storage_path]);
    const { error } = await supabase.from("client_photos").delete().eq("id", photo.id);
    if (!error) setPhotos(photos.filter((p) => p.id !== photo.id));
  }

  if (loading) return <p className="text-charcoal/60">Loading...</p>;
  if (!booking) return <p className="text-charcoal/60">Booking not found.</p>;

  const assignedIds = new Set(assignedStylists.map((a) => a.stylist_id));
  const jobStylists = allStylists.filter((s) => assignedIds.has(s.id));
  const conflictMap = new Map(conflicts.map((c) => [c.stylist_id, c.bride_name]));

  const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const balanceDue = Number(booking.contract_total) - totalPaid;

  const chairMinutes = members.reduce((sum, m) => sum + Number(m.prep_minutes || 0), 0);

  type StylistTimeline = {
    stylistId: string | null;
    stylistName: string;
    entries: ReturnType<typeof computeTimeline>;
  };

  let stylistTimelines: StylistTimeline[] = [];
  const hasTimeAnchor = booking.ready_by_time || booking.start_time;
  if (hasTimeAnchor && client?.wedding_date && members.length > 0) {
    // A start time takes priority when set — it means every stylist should
    // begin at the same moment, rather than each independently working
    // backward to finish by the same ready-by time (which lines up finish
    // times, not start times).
    const anchor = booking.start_time
      ? new Date(`${client.wedding_date}T${booking.start_time}`)
      : new Date(`${client.wedding_date}T${booking.ready_by_time}`);
    if (!isNaN(anchor.getTime())) {
      const buffer = 0; // no buffer between people
      const groups = new Map<string, PartyMember[]>();
      for (const m of members) {
        const key = m.assigned_stylist_id ?? "unassigned";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(m);
      }
      stylistTimelines = Array.from(groups.entries())
        .map(([key, groupMembers]) => {
          const stylist = key === "unassigned" ? null : allStylists.find((s) => s.id === key) ?? null;
          return {
            stylistId: stylist?.id ?? null,
            stylistName: stylist ? stylist.name : "Unassigned",
            entries: booking.start_time
              ? computeTimelineFromStart(anchor, groupMembers, buffer)
              : computeTimeline(anchor, groupMembers, buffer),
          };
        })
        .sort((a, b) => {
          if (a.stylistId === null) return 1;
          if (b.stylistId === null) return -1;
          const roleA = roleForStylist(a.stylistId);
          const roleB = roleForStylist(b.stylistId);
          if (roleA !== roleB) return roleA === "lead" ? -1 : 1;
          return a.stylistName.localeCompare(b.stylistName);
        });
    }
  }

  const daysToWedding = client?.wedding_date
    ? differenceInCalendarDays(parseISO(client.wedding_date), new Date())
    : null;

  // A deposit counts as paid once there's a real payment recorded for it (from
  // the invoice's "Mark paid" or a manual payment), falling back to the legacy
  // booking.deposit_paid flag for older bookings set before that existed.
  const depositPayment = payments.find((p) => p.type === "deposit");
  const depositPaid = !!depositPayment || booking.deposit_paid;

  // "To do for this bride" checklist, worked out from what's already recorded.
  const quoteNote =
    quote?.status === "accepted"
      ? `Accepted${quote.signed_name ? ` by ${quote.signed_name}` : ""}`
      : quote?.status === "declined"
      ? "Declined by bride"
      : quote?.status === "sent"
      ? "Sent, waiting for her answer"
      : undefined;
  const todoSteps: {
    label: string;
    done: boolean;
    note?: string;
    /** Shown beside the action button, e.g. the date to act by. */
    hint?: string;
    action?: { label: string; href?: string; onClick?: () => void };
  }[] = [
    {
      label: "Send quote & contract",
      done: !!quote || booking.contract_sent,
      note: quoteNote,
      action: { label: quote ? "View" : "Send quote", href: `/contracts/${id}` },
    },
    {
      label: "Contract signed",
      done: booking.contract_signed,
      note: quote?.status === "declined" ? "She declined, follow up or send a new quote" : undefined,
    },
    {
      label: "Send invoice",
      done: invoiceSent,
      action: { label: invoiceSent ? "Resend" : "Send invoice", href: `/invoices/${id}` },
    },
    {
      label: "Deposit received",
      done: depositPaid,
      action: depositPaid ? undefined : { label: "Record payment", href: `/invoices/${id}` },
    },
    {
      label: "Preview session",
      done: !!trial?.completed,
      note: trial?.session_date ? `Scheduled ${format(parseISO(trial.session_date), "MMM d")}` : undefined,
      // Six months before the wedding: the date to send the scheduling link.
      hint:
        !trial?.completed && !trial?.session_date && client?.wedding_date
          ? `Send by ${format(subMonths(parseISO(client.wedding_date), 6), "MMM d, yyyy")}`
          : undefined,
      action: trial?.completed ? undefined : { label: trial?.session_date ? "Open" : "Schedule", href: `/trials/${id}` },
    },
    {
      label: "Preview questionnaire",
      done: !!qr?.submitted_at,
      note: qr?.submitted_at
        ? "She answered it"
        : qr
        ? "Sent, waiting for her answers"
        : trial?.session_date
        ? `Goes out ${format(subDays(parseISO(trial.session_date), 7), "MMM d")}`
        : "Sent automatically 1 week before her preview",
      action: qr ? { label: qr.submitted_at ? "View answers" : "View", onClick: () => setActiveTab("notes") } : undefined,
    },
    ...(booking.status === "booked" || booking.status === "completed"
      ? [
          {
            label: "Share wedding-day timeline",
            done: false,
            action: { label: linkCopied ? "Link copied ✓" : "Copy link", onClick: copyPortalLink },
          },
        ]
      : []),
    {
      label: "Balance paid",
      done: Number(booking.contract_total) > 0 && balanceDue <= 0,
      action: balanceDue > 0 ? { label: "Invoice", href: `/invoices/${id}` } : undefined,
    },
  ];

  const weddingMilestones = [
    {
      label: "Contract signed",
      done: booking.contract_signed,
      date: booking.contract_signed_at ? format(parseISO(booking.contract_signed_at), "MMM d") : null,
    },
    {
      label: "Deposit received",
      done: depositPaid,
      date: depositPayment ? format(parseISO(depositPayment.paid_at), "MMM d") : null,
    },
    {
      label: "Preview done",
      done: !!trial?.completed,
      date: trial?.session_date ? format(parseISO(trial.session_date), "MMM d") : null,
    },
    {
      label: "Balance due",
      done: balanceDue <= 0,
      date: client?.wedding_date ? format(subDays(parseISO(client.wedding_date), 14), "MMM d") : null,
    },
    {
      label: "Wedding day",
      done: daysToWedding !== null && daysToWedding <= 0,
      date: client?.wedding_date ? format(parseISO(client.wedding_date), "MMM d") : null,
    },
  ];
  const milestonesDone = weddingMilestones.filter((m) => m.done).length;

  const portalUrl = typeof window !== "undefined" ? `${window.location.origin}/portal/${id}` : "";
  const portalAvailable = booking.status === "booked" || booking.status === "completed";

  async function addPhotoNative(tag: "inspo" | "trial_result") {
    const file = await pickPhoto();
    if (file) await uploadPhoto(file, tag);
  }

  async function copyPortalLink() {
    if (!portalUrl) return;
    // In the phone app, open the native share sheet instead of copying.
    const shared = await shareLink({
      title: "Wedding-day timeline",
      text: "Here's the wedding-day timeline:",
      url: portalUrl,
    });
    if (shared) return;
    navigator.clipboard.writeText(portalUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  }

  async function deleteBooking() {
    if (!booking || !client) return;
    const confirmed = window.confirm(
      `Delete ${client.bride_name}'s booking? This permanently deletes the contract, invoice, payments, wedding party, and timeline for this booking — there's no undo.`
    );
    if (!confirmed) return;
    const { error } = await supabase.from("bookings").delete().eq("id", booking.id);
    if (error) {
      alert("Couldn't delete this booking — try again.");
      return;
    }
    router.push(booking.status === "inquiry" ? "/inquiries" : "/bookings");
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 text-xs text-charcoal/50">
        <div className="flex items-center gap-1.5">
          <button onClick={() => router.back()} className="hover:text-charcoal flex items-center gap-1">
            ← Back
          </button>
          <span>›</span>
          <Link href="/clients" className="hover:text-charcoal">
            Clients
          </Link>
          <span>›</span>
          <span className="text-charcoal font-medium">{client?.bride_name ?? "Booking"}</span>
        </div>
        {saveError ? (
          <span className="text-red-600">Couldn&apos;t save last change — try again</span>
        ) : (
          savedAt && <span className="text-green-700">Saved {format(savedAt, "h:mm a")} ✓</span>
        )}
      </div>

      <div className="flex items-start justify-between flex-wrap gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-lg bg-charcoal text-ivory flex items-center justify-center text-sm font-medium shrink-0">
            {initials(client?.bride_name ?? "?")}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-script text-3xl leading-tight mb-1">{client?.bride_name ?? "Booking"}</h1>
              <button
                onClick={() => {
                  setPartySizeInput(String(members.length));
                  setEditingHeader(!editingHeader);
                }}
                className="text-xs text-gold hover:underline mb-1"
              >
                {editingHeader ? "Close" : "Edit"}
              </button>
            </div>
            <p className="text-charcoal/60 text-sm">
              Wedding date · <span className="text-charcoal font-medium">{client?.wedding_date ?? "No date set"}</span>
              {client?.venue ? ` · ${client.venue}` : ""} · Party of {members.length}
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="text-[10px] uppercase tracking-wide bg-charcoal text-ivory px-2 py-0.5 rounded">
                Bride
              </span>
              {client?.referral_source && (
                <span className="text-xs text-charcoal/50">Referred by {client.referral_source}</span>
              )}
            </div>

            {editingHeader && (
              <div className="flex flex-wrap items-end gap-4 bg-ivory border border-charcoal/10 rounded-lg p-4 mt-3 text-sm">
                <div>
                  <label className="block text-charcoal/60 mb-1 text-xs uppercase tracking-wide">Bride name</label>
                  <input
                    className="border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
                    value={client?.bride_name ?? ""}
                    onChange={(e) => updateClient({ bride_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-charcoal/60 mb-1 text-xs uppercase tracking-wide">Wedding date</label>
                  <input
                    type="date"
                    className="border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
                    value={client?.wedding_date ?? ""}
                    onChange={(e) => updateClient({ wedding_date: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-charcoal/60 mb-1 text-xs uppercase tracking-wide">Party size</label>
                  <input
                    type="number"
                    min={0}
                    className="border border-charcoal/20 rounded-md px-3 py-2 w-20 focus:outline-none focus:border-charcoal/30"
                    value={partySizeInput}
                    onChange={(e) => setPartySizeInput(e.target.value)}
                    onBlur={() => updatePartySize(parseInt(partySizeInput, 10))}
                  />
                </div>
                <button
                  onClick={() => setEditingHeader(false)}
                  className="bg-charcoal text-ivory rounded-md px-4 py-2 text-xs uppercase tracking-wide hover:bg-charcoal/90"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
        {client && <ReviewRequest bookingId={booking?.id ?? id} brideName={client.bride_name} brideEmail={client.email} />}
      </div>

      <nav className="flex items-center gap-8 overflow-x-auto whitespace-nowrap border-b border-charcoal/10 text-[11px] uppercase tracking-[0.2em]">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`py-4 border-b -mb-px transition-colors ${
              activeTab === tab.id
                ? "border-wine text-wine"
                : "border-transparent text-charcoal/55 hover:text-charcoal"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div className="flex items-center gap-3">
            <label className="text-charcoal/50 text-[11px] uppercase tracking-[0.2em]">Status</label>
            <select
              className="border border-charcoal/20 rounded-md px-2 py-1.5 text-sm bg-white"
              value={booking.status}
              onChange={(e) => updateBooking({ status: e.target.value as Booking["status"] })}
            >
              <option value="inquiry">Inquiry</option>
              <option value="booked">Booked</option>
              <option value="completed">Completed</option>
              <option value="ghosted">Ghosted</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-charcoal/50 text-[11px] uppercase tracking-[0.2em]">Ready by</label>
            <div className="w-36">
              <TimeSelect
                value={booking.ready_by_time}
                onChange={(v) => updateBooking({ ready_by_time: v })}
                placeholder="Select"
                className="py-1.5"
              />
            </div>
          </div>
        </div>
      </div>

      {activeTab === "overview" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-5">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">
              To do for {client?.bride_name?.split(" ")[0] ?? "this bride"}
            </h2>
            <span className="text-xs text-charcoal/50">
              {todoSteps.filter((s) => s.done).length} of {todoSteps.length} done
            </span>
          </div>
          <ul className="divide-y divide-charcoal/10">
            {todoSteps.map((step) => (
              <li key={step.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center text-[10px] shrink-0 ${
                      step.done ? "bg-wine border-wine text-ivory" : "border-charcoal/30 text-transparent"
                    }`}
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <div className="min-w-0">
                    <p className={step.done ? "text-charcoal/50 line-through" : "text-charcoal"}>{step.label}</p>
                    {step.note && <p className="text-xs text-charcoal/50">{step.note}</p>}
                  </div>
                </div>
                {step.hint && (
                  <span className="ml-auto text-xs text-wine whitespace-nowrap shrink-0">{step.hint}</span>
                )}
                {step.action &&
                  (step.action.href ? (
                    <Link
                      href={step.action.href}
                      className={`text-xs whitespace-nowrap rounded-md px-3 py-1.5 shrink-0 ${
                        step.done
                          ? "border border-charcoal/20 text-charcoal/70 hover:bg-ivory"
                          : "bg-charcoal text-ivory hover:bg-charcoal/90"
                      }`}
                    >
                      {step.action.label}
                    </Link>
                  ) : (
                    <button
                      onClick={step.action.onClick}
                      className="text-xs whitespace-nowrap rounded-md px-3 py-1.5 shrink-0 border border-charcoal/20 text-charcoal/70 hover:bg-ivory"
                    >
                      {step.action.label}
                    </button>
                  ))}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 pt-3 border-t border-charcoal/10 text-xs">
            <Link href={`/emails?booking=${id}`} className="text-gold hover:underline">
              Message bride
            </Link>
            <Link href={`/rehearsal/${id}`} className="text-gold hover:underline">
              Rehearsal session
            </Link>
            {portalAvailable && (
              <a href={`/portal/${id}`} target="_blank" rel="noopener noreferrer" className="text-gold hover:underline">
                View bride portal
              </a>
            )}
          </div>
        </section>
      )}

      {activeTab === "overview" && (
        <div className="grid lg:grid-cols-[1fr_340px] gap-5 items-start">
          <div className="space-y-5">
            <section className="bg-white border border-charcoal/10 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">Inspiration &amp; photos</h2>
                <div className="flex items-center gap-3">
                  {native ? (
                    <>
                      <button
                        type="button"
                        disabled={!!uploadingTag}
                        onClick={() => addPhotoNative("inspo")}
                        className="text-gold text-sm hover:underline"
                      >
                        {uploadingTag === "inspo" ? "Uploading..." : "+ Add inspo"}
                      </button>
                      <button
                        type="button"
                        disabled={!!uploadingTag}
                        onClick={() => addPhotoNative("trial_result")}
                        className="text-gold text-sm hover:underline"
                      >
                        {uploadingTag === "trial_result" ? "Uploading..." : "+ Add preview result"}
                      </button>
                    </>
                  ) : (
                    <>
                      <label className="text-gold text-sm hover:underline cursor-pointer">
                        {uploadingTag === "inspo" ? "Uploading..." : "+ Add inspo"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={!!uploadingTag}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) uploadPhoto(file, "inspo");
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <label className="text-gold text-sm hover:underline cursor-pointer">
                        {uploadingTag === "trial_result" ? "Uploading..." : "+ Add preview result"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={!!uploadingTag}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) uploadPhoto(file, "trial_result");
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </>
                  )}
                </div>
              </div>
              {photos.length === 0 ? (
                <p className="text-charcoal/60 text-sm">No photos yet — add inspiration pics or preview results.</p>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  {photos.map((p) => (
                    <div key={p.id} className="relative aspect-square rounded-md overflow-hidden border border-charcoal/10 group">
                      {p.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.url} alt={p.caption ?? p.tag} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-ivory" />
                      )}
                      <span className="absolute bottom-2 left-2 text-[10px] uppercase tracking-wide bg-white/80 text-charcoal/50 rounded px-1.5 py-0.5">
                        {p.tag === "inspo" ? "Inspo" : "Preview result"}
                      </span>
                      <button
                        onClick={() => removePhoto(p)}
                        className="absolute top-2 right-2 text-[10px] uppercase tracking-wide bg-charcoal/70 text-ivory rounded px-1.5 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-charcoal/10 rounded-xl p-5">
              <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
                <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">Wedding party</h2>
                {members.length > 0 && (
                  <span className="text-xs text-charcoal/50">
                    {members.length} added
                    {members.some((m) => !m.assigned_stylist_id) ? " · some unassigned" : ""}
                  </span>
                )}
              </div>
              {jobStylists.length === 0 ? (
                <p className="text-charcoal/60 text-sm mt-3">
                  Assign stylists to this job below, then come back here to quick-assign how many people each is doing.
                </p>
              ) : (
                <div className="bg-ivory rounded-lg p-3 mt-3">
                  <div className="flex flex-wrap items-end gap-3 text-xs">
                    <span className="text-charcoal/50 uppercase tracking-wide">Quick assign</span>
                    {jobStylists.map((s) => (
                      <div key={s.id} className="flex items-center gap-1.5">
                        <span className="text-charcoal/70">{s.name}</span>
                        <input
                          type="number"
                          min="0"
                          className="border border-charcoal/20 rounded-md px-1.5 py-0.5 w-12 text-xs focus:outline-none focus:border-charcoal/30"
                          placeholder="0"
                          value={quickAssignCounts[s.id] ?? ""}
                          onChange={(e) => setQuickAssignCounts({ ...quickAssignCounts, [s.id]: e.target.value })}
                        />
                      </div>
                    ))}
                    <button
                      onClick={quickAssignByCount}
                      className="bg-charcoal text-ivory rounded-md px-3 py-1 text-xs uppercase tracking-wide ml-auto hover:bg-charcoal/90"
                    >
                      Generate
                    </button>
                  </div>
                  <p className="text-xs text-charcoal/50 mt-2">
                    Enter how many people each stylist is doing. Fills anyone not yet assigned first, adds placeholder
                    bridesmaids for the rest, then jumps to the timeline — where you can rename, adjust, or drag anyone
                    to a different stylist.
                  </p>
                </div>
              )}
            </section>

            <section className="bg-white border border-charcoal/10 rounded-xl p-5">
              <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50 mb-4">Stylists on this job</h2>
              {!client?.wedding_date ? (
                <p className="text-charcoal/60 text-sm">Set a wedding date on this client to see stylist availability.</p>
              ) : allStylists.length === 0 ? (
                <p className="text-charcoal/60 text-sm">
                  No stylists on your team yet. Add your team on the{" "}
                  <Link href="/stylists" className="text-gold hover:underline">
                    Stylists
                  </Link>{" "}
                  page.
                </p>
              ) : (
                <div className="space-y-2 text-sm">
                  {allStylists.map((s) => {
                    const assigned = assignedIds.has(s.id);
                    const off = isOff(s.id);
                    const busyWith = conflictMap.get(s.id);
                    const statusLabel = assigned
                      ? "Assigned"
                      : off
                      ? "Off"
                      : busyWith
                      ? `Booked — ${busyWith}`
                      : "Available";
                    const statusClass = assigned
                      ? "text-green-700"
                      : off
                      ? "text-red-600"
                      : busyWith
                      ? "text-amber-600"
                      : "text-charcoal/60";
                    const cut = (Number(booking.contract_total) || 0) * (Number(s.pay_percentage) || 0) / 100;
                    const role = roleForStylist(s.id);
                    return (
                      <div key={s.id} className="flex items-center justify-between border-b border-charcoal/10 pb-2">
                        <span>
                          {s.name}
                          {s.is_1099 && s.pay_percentage > 0 && (
                            <span className="text-charcoal/50 text-xs ml-2">
                              {s.pay_percentage}% · ${cut.toFixed(2)} on this job
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-3">
                          {assigned ? (
                            <div className="flex gap-1 bg-beige/40 rounded-md p-0.5">
                              {(["lead", "assist"] as const).map((r) => (
                                <button
                                  key={r}
                                  onClick={() => setStylistRole(s.id, r)}
                                  className={`px-2 py-0.5 rounded text-xs capitalize ${
                                    role === r ? "bg-charcoal text-ivory hover:bg-charcoal/90" : "text-charcoal/60 hover:text-charcoal"
                                  }`}
                                >
                                  {r}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className={statusClass}>{statusLabel}</span>
                          )}
                          <button
                            onClick={() => (assigned ? unassignStylist(s.id) : assignStylist(s.id))}
                            disabled={!assigned && (off || !!busyWith)}
                            className="border border-charcoal/20 rounded-md px-3 py-1 text-xs disabled:opacity-50"
                          >
                            {assigned ? "Remove" : "Assign"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-5 lg:sticky lg:top-6">
            <section className="bg-white border border-charcoal/10 rounded-xl p-5">
              <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50 mb-1">Timeline to wedding</h2>
              <p className="font-serif text-2xl mb-3">
                {daysToWedding !== null ? (daysToWedding >= 0 ? `${daysToWedding} days away` : "Wedding passed") : "No date set"}
              </p>
              <div className="h-1 bg-charcoal/10 rounded-full mb-4 overflow-hidden">
                <div
                  className="h-full bg-charcoal rounded-full"
                  style={{ width: `${(milestonesDone / weddingMilestones.length) * 100}%` }}
                />
              </div>
              <div className="space-y-2 text-sm">
                {weddingMilestones.map((m) => (
                  <div key={m.label} className="flex items-center justify-between">
                    <span className={`flex items-center gap-2 ${m.done ? "line-through text-charcoal/40" : "text-charcoal"}`}>
                      <input type="checkbox" checked={m.done} readOnly />
                      {m.label}
                    </span>
                    <span className="text-charcoal/50 text-xs">{m.date ?? ""}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === "notes" && (
        <>
          {qr && (
            <section className="bg-white border border-charcoal/10 rounded-xl p-5">
              <h2 className="font-serif text-lg mb-1">Preview questionnaire</h2>
              <p className="text-xs text-charcoal/50 mb-3">
                {qr.submitted_at
                  ? `Answered ${format(parseISO(qr.submitted_at), "MMM d")}`
                  : `Sent ${format(parseISO(qr.sent_at), "MMM d")}. Waiting for her answers.`}
              </p>
              {qr.submitted_at && qr.answers && (
                <div className="space-y-3 text-sm">
                  {qr.questions.map((q) => {
                    const a = qr.answers?.[q.id];
                    const text = Array.isArray(a) ? a.join(", ") : a;
                    if (!text) return null;
                    return (
                      <div key={q.id}>
                        <p className="text-charcoal/60 text-xs">{q.label}</p>
                        <p className="whitespace-pre-wrap">{text}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          <div className="flex flex-wrap gap-2 text-sm">
            <Link href={`/trials/${id}`} className="border border-charcoal/20 rounded-md px-3 py-2 hover:bg-white">
              Open full preview session (fee, ratings, quote) →
            </Link>
            <Link href={`/rehearsal/${id}`} className="border border-charcoal/20 rounded-md px-3 py-2 hover:bg-white">
              Open rehearsal hair &amp; makeup (fee, notes) →
            </Link>
          </div>
          <section className="bg-white border border-charcoal/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">Stylist notes</h2>
            </div>
            <div className="flex flex-wrap gap-2 mb-5">
              <select
                className="border border-charcoal/20 rounded-md px-2 py-1 text-sm focus:outline-none focus:border-charcoal/30"
                value={newNoteTag}
                onChange={(e) => setNewNoteTag(e.target.value)}
              >
                {NOTE_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                className="border border-charcoal/20 rounded-md px-2 py-1 text-sm flex-1 min-w-[200px] focus:outline-none focus:border-charcoal/30"
                placeholder="Add a note..."
                value={newNoteBody}
                onChange={(e) => setNewNoteBody(e.target.value)}
              />
              <button onClick={addNote} className="bg-charcoal text-ivory rounded-md px-4 py-1 text-sm hover:bg-charcoal/90">
                Add
              </button>
            </div>
            {notes.length === 0 ? (
              <p className="text-charcoal/60 text-sm">No notes yet.</p>
            ) : (
              <div className="space-y-3">
                {notes.map((n) => (
                  <div key={n.id} className="bg-ivory/50 border border-charcoal/10 rounded-md p-4">
                    <p className="text-sm text-charcoal leading-relaxed mb-3">{n.body}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wide bg-charcoal/5 text-charcoal/60 rounded px-2 py-1">
                        {n.tag}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-charcoal/40">{format(parseISO(n.created_at), "MMM d, yyyy")}</span>
                        <button onClick={() => removeNote(n.id)} className="text-red-600 text-xs">
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {activeTab === "vendors" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-5">
          <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50 mb-4">Vendor team</h2>
          <div className="flex flex-wrap gap-2 mb-4">
            <select
              className="border border-charcoal/20 rounded-md px-2 py-1 text-sm focus:outline-none focus:border-charcoal/30"
              value={newVendorRole}
              onChange={(e) => setNewVendorRole(e.target.value)}
            >
              {VENDOR_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              className="border border-charcoal/20 rounded-md px-2 py-1 text-sm flex-1 min-w-[140px] focus:outline-none focus:border-charcoal/30"
              placeholder="Name"
              value={newVendorName}
              onChange={(e) => setNewVendorName(e.target.value)}
            />
            <input
              className="border border-charcoal/20 rounded-md px-2 py-1 text-sm flex-1 min-w-[140px] focus:outline-none focus:border-charcoal/30"
              placeholder="Contact info"
              value={newVendorContact}
              onChange={(e) => setNewVendorContact(e.target.value)}
            />
            <button onClick={addVendor} className="bg-charcoal text-ivory rounded-md px-4 py-1 text-sm hover:bg-charcoal/90">
              Add
            </button>
          </div>
          {vendors.length === 0 ? (
            <p className="text-charcoal/60 text-sm">No vendors added yet.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {vendors.map((v) => (
                <div key={v.id} className="flex items-center justify-between border-b border-charcoal/10 pb-2">
                  <span>
                    <span className="text-charcoal/60">{v.role}:</span> {v.name}
                    {v.contact ? ` · ${v.contact}` : ""}
                  </span>
                  <button onClick={() => removeVendor(v.id)} className="text-red-600 text-xs">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "timeline" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-5">
          <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
            <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">Wedding-day timeline</h2>
            <div className="flex items-center gap-3">
              {timelineMode === "edit" && jobStylists.length > 1 && (
                <span className="text-xs text-charcoal/50">
                  Split across {jobStylists.length} stylists — drag anyone to move them.
                </span>
              )}
              {timelineMode === "edit" && !members.some((m) => m.role === "bride") && (
                <button onClick={addBride} className="text-gold text-xs hover:underline">
                  + Add bride
                </button>
              )}
              {timelineMode === "edit" && (
                <button onClick={addMember} className="text-gold text-xs hover:underline">
                  + Add person
                </button>
              )}
              <button onClick={() => window.print()} className="text-xs text-charcoal/60 hover:underline">
                Print
              </button>
              {portalAvailable && (
                <button onClick={copyPortalLink} className="text-xs text-charcoal/60 hover:underline">
                  {linkCopied ? "Link copied ✓" : "Share"}
                </button>
              )}
              <div className="flex gap-1 bg-beige/40 rounded-lg p-1">
                {(["view", "edit"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setTimelineMode(m)}
                    className={`px-3 py-1 rounded-md text-xs capitalize ${
                      timelineMode === m ? "bg-charcoal text-ivory hover:bg-charcoal/90" : "text-charcoal/60 hover:text-charcoal"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {!booking.ready_by_time && !booking.start_time ? (
            <p className="text-charcoal/60 text-sm">Set a ready-by or start time above to generate the timeline.</p>
          ) : stylistTimelines.length === 0 ? (
            <p className="text-charcoal/60 text-sm">
              No one added yet — use Quick assign on the Wedding party section, or switch to{" "}
              <button onClick={() => setTimelineMode("edit")} className="text-gold hover:underline">
                Edit
              </button>{" "}
              to add a person here.
            </p>
          ) : (
            <div className="space-y-6 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center mb-2">
                <div className="bg-ivory rounded-lg p-3">
                  <p className="text-xs text-charcoal/60 mb-1">Start time</p>
                  <input
                    type="time"
                    className="border border-charcoal/20 rounded-md px-1.5 py-0.5 text-sm w-full focus:outline-none focus:border-charcoal/30"
                    value={booking.start_time ?? ""}
                    onChange={(e) => updateBooking({ start_time: e.target.value || null })}
                  />
                  <p className="text-[10px] text-charcoal/40 mt-1">
                    {booking.start_time ? "Both stylists start here" : "Optional — leave blank to work backward from ready-by"}
                  </p>
                </div>
                <div className="bg-gold/10 border border-gold/30 rounded-lg p-3">
                  <p className="text-xs uppercase tracking-wide text-gold">Ready-by target</p>
                  {booking.ready_by_time ? (
                    <p className="font-sans font-semibold text-lg tabular-nums">
                      {format(new Date(`${client?.wedding_date}T${booking.ready_by_time}`), "h:mm a")}
                    </p>
                  ) : (
                    <p className="text-charcoal/40 text-xs">Not set</p>
                  )}
                </div>
                <div className="bg-ivory rounded-lg p-3">
                  <p className="text-xs text-charcoal/60 mb-1">Ceremony time</p>
                  <input
                    type="time"
                    className="border border-charcoal/20 rounded-md px-1.5 py-0.5 text-sm w-full focus:outline-none focus:border-charcoal/30"
                    value={booking.ceremony_time ?? ""}
                    onChange={(e) => updateBooking({ ceremony_time: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {stylistTimelines.map((st) => (
                  <div
                    key={st.stylistId ?? "unassigned"}
                    className={`rounded-lg border overflow-hidden ${
                      st.stylistId === null ? "border-red-200" : "border-charcoal/10"
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between px-4 py-2.5 ${
                        st.stylistId === null ? "bg-red-50" : "bg-charcoal"
                      }`}
                    >
                      <p className={`font-serif text-base ${st.stylistId === null ? "text-red-700" : "text-ivory"}`}>
                        {st.stylistName}
                        {st.stylistId !== null && (
                          <span className="text-xs font-sans font-normal text-ivory/60 ml-2">
                            {roleForStylist(st.stylistId) === "lead" ? "Lead" : "Assist"}
                          </span>
                        )}
                      </p>
                      {st.entries.length > 0 && (
                        <span className={`text-xs ${st.stylistId === null ? "text-red-700" : "text-ivory/70"}`}>
                          Starts {format(st.entries[0].start, "h:mm a")}
                        </span>
                      )}
                    </div>
                    {st.stylistId === null && timelineMode === "edit" && (
                      <p className="text-xs text-red-700/80 px-4 pt-2">
                        Drag these onto a stylist above to split them onto that stylist&apos;s own timeline.
                      </p>
                    )}
                    {timelineMode === "view" ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-[10px] uppercase tracking-wide text-charcoal/40 border-b border-charcoal/10">
                              <th className="py-2 pl-4 pr-3 font-normal">Time</th>
                              <th className="py-2 pr-3 font-normal">Appointment &amp; Guest</th>
                              <th className="py-2 pr-3 font-normal">Styling Focus &amp; Prep Notes</th>
                              <th className="py-2 pr-4 font-normal text-right">Duration</th>
                            </tr>
                          </thead>
                          <tbody>
                            {st.entries.map((entry) => {
                              const isBride = entry.member.role === "bride";
                              const service =
                                entry.member.hair && entry.member.makeup
                                  ? "Hair + Makeup"
                                  : entry.member.hair
                                    ? "Hair"
                                    : entry.member.makeup
                                      ? "Makeup"
                                      : "—";
                              return (
                                <tr
                                  key={entry.member.id}
                                  className={`border-b border-charcoal/10 last:border-b-0 ${isBride ? "bg-gold/10" : ""}`}
                                >
                                  <td className="py-3 pl-4 pr-3 align-top whitespace-nowrap">
                                    <p className="font-sans font-semibold tabular-nums">{format(entry.start, "h:mm a")}</p>
                                    <p className="text-[10px] text-charcoal/40">{format(entry.end, "h:mm a")} done</p>
                                  </td>
                                  <td className="py-3 pr-3 align-top">
                                    <span
                                      className={`inline-block text-[10px] uppercase tracking-wide rounded px-2 py-0.5 mb-1 ${
                                        isBride ? "bg-charcoal text-ivory" : "bg-beige text-charcoal/70"
                                      }`}
                                    >
                                      {isBride ? "Bride highlight" : entry.member.role}
                                    </span>
                                    <p className="font-serif text-base leading-tight">{entry.member.name}</p>
                                    <p className="text-xs text-charcoal/50">{service}</p>
                                  </td>
                                  <td className="py-3 pr-3 align-top text-charcoal/60 max-w-xs">
                                    {entry.member.styling_notes || <span className="text-charcoal/30">No notes yet</span>}
                                  </td>
                                  <td className="py-3 pr-4 align-top text-right whitespace-nowrap text-charcoal/60">
                                    {entry.member.prep_minutes} min
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div
                        className="p-4 space-y-2 min-h-[3rem]"
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          reorderAndAssign(draggedMemberId, st.stylistId, null);
                        }}
                      >
                        {st.entries.length === 0 && (
                          <p className="text-xs text-charcoal/40 text-center py-2">Drop someone here</p>
                        )}
                        {st.entries.map((entry) => (
                          <div
                            key={entry.member.id}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              reorderAndAssign(draggedMemberId, st.stylistId, entry.member.id);
                            }}
                            className="border-b border-charcoal/10 pb-2 last:border-b-0 last:pb-0"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                draggable
                                onDragStart={() => setDraggedMemberId(entry.member.id)}
                                onDragEnd={() => setDraggedMemberId(null)}
                                className="text-charcoal/30 select-none cursor-grab active:cursor-grabbing"
                                title="Drag to move"
                              >
                                ⠿
                              </span>
                              <input
                                className="border border-charcoal/20 rounded-md px-2 py-1 text-sm flex-1 min-w-0 focus:outline-none focus:border-charcoal/30"
                                value={entry.member.name}
                                onChange={(e) => updateMember(entry.member.id, { name: e.target.value })}
                              />
                              <span className="text-charcoal/60 text-xs whitespace-nowrap">
                                {format(entry.start, "h:mm a")}–{format(entry.end, "h:mm a")}
                              </span>
                              <button
                                onClick={() => removeMember(entry.member.id)}
                                className="text-red-600 text-xs shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 mt-1.5 pl-5 text-xs text-charcoal/60">
                              <label className="flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={entry.member.hair}
                                  onChange={(e) => updateMember(entry.member.id, { hair: e.target.checked })}
                                />
                                Hair
                              </label>
                              <label className="flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={entry.member.makeup}
                                  onChange={(e) => updateMember(entry.member.id, { makeup: e.target.checked })}
                                />
                                Makeup
                              </label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  className="border border-charcoal/20 rounded-md px-1.5 py-0.5 text-xs w-12 focus:outline-none focus:border-charcoal/30"
                                  value={entry.member.prep_minutes}
                                  onChange={(e) =>
                                    updateMember(entry.member.id, { prep_minutes: parseInt(e.target.value) || 0 })
                                  }
                                />
                                <span>min</span>
                              </div>
                            </div>
                            <input
                              className="border border-charcoal/20 rounded-md px-2 py-1 text-xs w-full mt-1.5 ml-5 focus:outline-none focus:border-charcoal/30"
                              style={{ width: "calc(100% - 1.25rem)" }}
                              placeholder="Styling focus & prep notes (e.g. classic romantic waves, hair must be dry before start)"
                              value={entry.member.styling_notes ?? ""}
                              onChange={(e) => updateMember(entry.member.id, { styling_notes: e.target.value || null })}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center pt-2 border-t border-charcoal/10">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-charcoal/40">Start</p>
                  <p className="font-sans font-semibold text-sm tabular-nums">
                    {booking.start_time
                      ? format(new Date(`${client?.wedding_date}T${booking.start_time}`), "h:mm a")
                      : booking.ready_by_time
                        ? format(new Date(`${client?.wedding_date}T${booking.ready_by_time}`), "h:mm a")
                        : "Not set"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-charcoal/40">Total chair time</p>
                  <p className="font-sans font-semibold text-sm tabular-nums">{chairMinutes} min</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-charcoal/40">Appointments</p>
                  <p className="font-sans font-semibold text-sm tabular-nums">{members.length}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-charcoal/40">Ceremony</p>
                  <p className="font-sans font-semibold text-sm tabular-nums">
                    {booking.ceremony_time
                      ? format(new Date(`${client?.wedding_date}T${booking.ceremony_time}`), "h:mm a")
                      : "Not set"}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === "payments" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">Payments</h2>
            <button onClick={addPayment} className="bg-charcoal text-ivory rounded-md px-3 py-1.5 text-xs uppercase tracking-wide hover:bg-charcoal/90">
              Record payment
            </button>
          </div>
          <div className="flex justify-between text-sm mb-4">
            <span className="text-charcoal/60">Total paid: ${totalPaid.toFixed(2)}</span>
            <span className={balanceDue > 0 ? "text-red-600" : "text-green-700"}>
              Balance due: ${balanceDue.toFixed(2)}
            </span>
          </div>
          {payments.length === 0 ? (
            <p className="text-charcoal/60 text-sm">No payments recorded yet.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between border-b border-charcoal/10 pb-2">
                  <span>{format(new Date(p.paid_at), "MMM d, yyyy")}</span>
                  <span>${Number(p.amount).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="border border-red-200 rounded-xl p-5 flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xs uppercase tracking-widest-lg text-red-600 mb-1">Danger zone</h2>
          <p className="text-sm text-charcoal/60">
            Permanently deletes this booking, including its contract, invoice, payments, wedding party, and
            timeline. There&apos;s no undo.
          </p>
        </div>
        <button
          onClick={deleteBooking}
          className="border border-red-200 text-red-600 rounded-md px-4 py-2 hover:bg-red-50 uppercase text-xs tracking-wide whitespace-nowrap"
        >
          Delete booking
        </button>
      </section>
    </div>
  );
}

export default function BookingDetailPage() {
  return (
    <AuthGuard>
      <BookingDetail />
    </AuthGuard>
  );
}
