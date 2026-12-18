import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { inPeriod, loadOffersData } from "../data";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every use in the period as CSV (for invoices and accounts). Platform admins only. */
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (viewer.profile?.role !== "admin") return new NextResponse("Not allowed", { status: 403 });
  const period = request.nextUrl.searchParams.get("m") ?? "all";
  const { vendors, offers, claims } = await loadOffersData(viewer.supabase);
  const offerById = new Map(offers.map((o) => [o.id, o]));
  const vendorById = new Map(vendors.map((v) => [v.id, v]));
  const rows = claims.filter((c) => c.status === "redeemed" && inPeriod(c.redeemed_at, period));
  const lines = [
    ["redeemed_at", "code", "vendor", "offer", "bill_egp", "commission_pct", "commission_egp", "confirmed_by", "collected_at", "member"].join(","),
    ...rows.map((c) => {
      const o = offerById.get(c.offer_id);
      return [c.redeemed_at, c.code, o ? vendorById.get(o.vendor_id)?.name : "", o?.title, c.amount_egp, c.commission_pct, c.commission_egp, c.confirmed_by, c.collected_at, c.member?.full_name]
        .map(cell).join(",");
    }),
  ];
  return new NextResponse("\uFEFF" + lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="lamma-offer-uses-${period}.csv"`,
    },
  });
}
