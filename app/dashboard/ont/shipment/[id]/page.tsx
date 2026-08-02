"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";

interface ONTRecord {
  _id: string;
  serialNumber: string;
  activationDate?: string | null;
  warrantyExpiry?: string | null;
  createdAt: string;
}

interface ShipmentData {
  _id: string;
  deliveryDate: string;
  model: string;
  make: string;
  totalCount: number;
  createdAt: string;
}

export default function ShipmentDetails() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;
  
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [shipment, setShipment] = useState<ShipmentData | null>(null);
  const [data, setData] = useState<ONTRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Table State
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [search, setSearch] = useState("");
  const [createdDateFrom, setCreatedDateFrom] = useState("");
  const [createdDateTo, setCreatedDateTo] = useState("");
  const [warrantyExpiryFrom, setWarrantyExpiryFrom] = useState("");
  const [warrantyExpiryTo, setWarrantyExpiryTo] = useState("");
  const [warrantyStatus, setWarrantyStatus] = useState("all");

  // Warranty Count State (read-only, scoped to this shipment)
  const [wcMode, setWcMode] = useState<"exact" | "month" | "year">("exact");
  const [wcDate, setWcDate] = useState("");
  const [wcMonth, setWcMonth] = useState("1");
  const [wcYear, setWcYear] = useState(String(new Date().getFullYear()));
  const [wcResult, setWcResult] = useState<{ count: number; label: string } | null>(null);
  const [wcLoading, setWcLoading] = useState(false);
  const [wcError, setWcError] = useState<string | null>(null);

  // Debugging
  useEffect(() => {
    console.log("ShipmentDetails Page Mounted");
    console.log("URL Params ID:", id);
    if (!id) console.warn("ID is missing from URL params!");
  }, [id]);

  // --- Auth Check ---
  useEffect(() => {
    const username = localStorage.getItem("username");
    if (!username) {
      router.push("/");
      return;
    }
    
    // Strict Role Access Control
    if (username === "meter") {
      router.push("/dashboard/meter");
      return;
    }

    if (username !== "admin" && username !== "ont") {
      router.push("/");
      return;
    }
    setIsAuthorized(true);
  }, [router]);

  // --- Data Fetching ---
  const fetchShipment = useCallback(async () => {
    if (!isAuthorized || !id) return;
    try {
      console.log("Fetching shipment metadata for:", id);
      const res = await fetch(`/api/ont/shipment/${id}`, {
        headers: { "x-user-username": localStorage.getItem("username") || "" },
      });
      const result = await res.json();
      if (result.success) {
        setShipment(result.data);
      } else {
        console.error("Shipment API error:", result.error);
        setError(result.error || "Failed to load shipment details");
      }
    } catch (err) {
      console.error("Shipment fetch error:", err);
      setError("An unexpected error occurred while fetching shipment");
    }
  }, [isAuthorized, id]);

  const fetchONTs = useCallback(async () => {
    if (!isAuthorized || !id) return;
    setLoading(true);
    try {
      console.log("Fetching ONTs for shipment:", id, "page:", page);
      const queryParams = new URLSearchParams({
        shipmentId: id,
        page: page.toString(),
        limit: limit.toString(),
        ...(search && { search }),
        ...(createdDateFrom && { createdDateFrom }),
        ...(createdDateTo && { createdDateTo }),
        ...(warrantyExpiryFrom && { warrantyExpiryFrom }),
        ...(warrantyExpiryTo && { warrantyExpiryTo }),
        ...(warrantyStatus && warrantyStatus !== "all" ? { warrantyStatus } : {}),
      });

      const res = await fetch(`/api/ont?${queryParams}`, {
        headers: { "x-user-username": localStorage.getItem("username") || "" },
      });
      const result = await res.json();

      if (result.success) {
        setData(result.data);
        setTotalCount(result.totalCount);
        setTotalPages(result.totalPages);
      } else {
        console.error("ONT API error:", result.error);
        setError(result.error || "Failed to load ONT records");
      }
    } catch (err) {
      console.error("ONT fetch error:", err);
      setError("An unexpected error occurred while fetching ONT records");
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, id, page, limit, search, createdDateFrom, createdDateTo, warrantyExpiryFrom, warrantyExpiryTo, warrantyStatus]);

  useEffect(() => {
    fetchShipment();
  }, [fetchShipment]);

  useEffect(() => {
    fetchONTs();
  }, [fetchONTs]);

  const isExpired = (expiryStr: string | null | undefined) => {
    if (!expiryStr) return false;
    return new Date(expiryStr) < new Date();
  };

  const formatONTDate = (date: string | Date | null | undefined) => {
    if (!date) return "-";
    const d = new Date(date);
    if (isNaN(d.getTime())) return "-";
    
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    
    return `${day}/${month}/${year}`;
  };

  if (!isAuthorized) return null;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
        <div className="bg-red-50 text-red-600 p-8 rounded-3xl border border-red-100 text-center max-w-md shadow-lg">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <h2 className="text-xl font-black mb-2">Error Occurred</h2>
          <p className="font-medium text-sm mb-6">{error}</p>
          <div className="flex gap-4 justify-center">
            <Link href="/dashboard/ont" className="px-6 py-2.5 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition-all">
              Go Back
            </Link>
            <button onClick={() => { setError(null); fetchONTs(); }} className="px-6 py-2.5 bg-white border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50 transition-all">
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      {/* Visual Debug Confirmation */}
      <div className="bg-indigo-600 text-white text-[10px] font-black py-1 px-4 text-center uppercase tracking-[0.3em]">
        ONT Management Interface Active
      </div>

      {/* Header / Breadcrumbs */}
      <div className="bg-white border-b border-gray-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 text-sm font-bold text-gray-400 mb-4">
            <Link href="/dashboard/ont" className="hover:text-blue-600 transition-colors">ONT Dashboard</Link>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" />
            </svg>
            <span className="text-gray-900">Shipment Details</span>
          </div>

          {!shipment ? (
            <div className="h-24 animate-pulse bg-gray-50 rounded-2xl"></div>
          ) : (
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <span className="bg-blue-600 text-white text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-widest">
                    Shipment Batch
                  </span>
                  <span className="text-gray-400 font-bold text-sm">
                    Ref: {shipment._id.slice(-8).toUpperCase()}
                  </span>
                </div>
                <h1 className="text-4xl font-black text-gray-900 tracking-tight">
                  Shipment - {formatONTDate(shipment.deliveryDate)}
                </h1>
                <div className="flex items-center gap-6 mt-4">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-sm shadow-blue-100"></div>
                    <p className="text-sm font-bold text-gray-600 tracking-tight">{shipment.make} {shipment.model}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-sm shadow-green-100"></div>
                    <p className="text-sm font-bold text-gray-600 tracking-tight">{shipment.totalCount.toLocaleString()} Total Units</p>
                  </div>
                </div>
              </div>
              
              <Link
                href="/dashboard/ont"
                className="px-6 py-3 bg-gray-900 hover:bg-black text-white text-sm font-bold rounded-xl transition-all active:scale-95 shadow-xl shadow-gray-200 text-center"
              >
                Back to Dashboard
              </Link>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">


        {/* ── Warranty Expiry Count Widget (Shipment-scoped) ────────────── */}
        <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm mb-8">
          {/* Header */}
          <div className="flex items-center gap-3 mb-5">
            <div className="w-9 h-9 bg-amber-50 text-amber-500 rounded-xl flex items-center justify-center flex-shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Warranty Expiry Count</h3>
              <p className="text-[10px] text-gray-400 font-medium mt-0.5">Count ONTs in this shipment by warranty expiry date</p>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="flex gap-2 mb-5">
            {(["exact", "month", "year"] as const).map((m) => (
              <button
                key={m}
                id={`sw-wc-mode-${m}`}
                onClick={() => { setWcMode(m); setWcResult(null); setWcError(null); }}
                className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                  wcMode === m
                    ? "bg-amber-500 text-white shadow-sm shadow-amber-100"
                    : "bg-gray-50 text-gray-400 hover:bg-gray-100"
                }`}
              >
                {m === "exact" ? "Exact Date" : m === "month" ? "Month + Year" : "Full Year"}
              </button>
            ))}
          </div>

          {/* Inputs + Button */}
          <div className="flex flex-col md:flex-row items-end gap-4">
            {wcMode === "exact" && (
              <div className="flex-1 w-full space-y-1.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Date</label>
                <input
                  id="sw-wc-input-date"
                  type="date"
                  value={wcDate}
                  onChange={(e) => { setWcDate(e.target.value); setWcResult(null); setWcError(null); }}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:bg-white outline-none font-bold text-gray-900 transition-all"
                />
              </div>
            )}

            {wcMode === "month" && (
              <>
                <div className="flex-1 w-full space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Month</label>
                  <select
                    id="sw-wc-input-month"
                    value={wcMonth}
                    onChange={(e) => { setWcMonth(e.target.value); setWcResult(null); setWcError(null); }}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:bg-white outline-none font-bold text-gray-900 transition-all appearance-none"
                  >
                    {["January","February","March","April","May","June","July","August","September","October","November","December"].map((name, i) => (
                      <option key={i + 1} value={String(i + 1)}>{name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex-1 w-full space-y-1.5">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Year</label>
                  <input
                    id="sw-wc-input-year-month"
                    type="number"
                    min={1900}
                    max={2100}
                    value={wcYear}
                    onChange={(e) => { setWcYear(e.target.value); setWcResult(null); setWcError(null); }}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:bg-white outline-none font-bold text-gray-900 transition-all"
                  />
                </div>
              </>
            )}

            {wcMode === "year" && (
              <div className="flex-1 w-full space-y-1.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Year</label>
                <input
                  id="sw-wc-input-year"
                  type="number"
                  min={1900}
                  max={2100}
                  value={wcYear}
                  onChange={(e) => { setWcYear(e.target.value); setWcResult(null); setWcError(null); }}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:bg-white outline-none font-bold text-gray-900 transition-all"
                />
              </div>
            )}

            <button
              id="sw-wc-count-button"
              disabled={wcLoading || (wcMode === "exact" && !wcDate)}
              onClick={async () => {
                setWcLoading(true);
                setWcError(null);
                setWcResult(null);
                try {
                  let url = `/api/ont/warranty-count?shipmentId=${encodeURIComponent(id)}&`;
                  if (wcMode === "exact") {
                    url += `date=${encodeURIComponent(wcDate)}`;
                  } else if (wcMode === "month") {
                    url += `month=${encodeURIComponent(wcMonth)}&year=${encodeURIComponent(wcYear)}`;
                  } else {
                    url += `year=${encodeURIComponent(wcYear)}`;
                  }
                  const res = await fetch(url, {
                    headers: { "x-user-username": localStorage.getItem("username") || "" },
                  });
                  const json = await res.json();
                  if (json.success) {
                    setWcResult({ count: json.count, label: json.label });
                  } else {
                    setWcError(json.error || "Unknown error");
                  }
                } catch {
                  setWcError("Network error. Please try again.");
                } finally {
                  setWcLoading(false);
                }
              }}
              className="px-8 py-3 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-2xl transition-all active:scale-95 shadow-lg shadow-amber-100 disabled:opacity-50 min-w-[140px] whitespace-nowrap"
            >
              {wcLoading ? "Counting..." : "Count ONTs"}
            </button>
          </div>

          {/* Result / Error */}
          {(wcResult || wcError) && (
            <div className="mt-5 pt-5 border-t border-gray-50 animate-in fade-in slide-in-from-top-2 duration-300">
              {wcError ? (
                <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-100 rounded-2xl">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-red-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <p className="text-sm font-bold text-red-600">{wcError}</p>
                  <button onClick={() => setWcError(null)} className="ml-auto text-red-400 hover:text-red-600 font-bold text-xs">Clear</button>
                </div>
              ) : wcResult && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 bg-amber-50/60 border border-amber-100 rounded-2xl">
                  <div>
                    <p className="text-[10px] font-black text-amber-500 uppercase tracking-[0.2em] mb-1">Warranty Expiry: {wcResult.label}</p>
                    <div className="flex items-baseline gap-3">
                      <span className="text-4xl font-black text-gray-900">{wcResult.count.toLocaleString()}</span>
                      <span className="text-sm font-bold text-gray-400">matching ONTs in this shipment</span>
                    </div>
                    {wcResult.count === 0 && (
                      <p className="text-xs font-medium text-gray-400 mt-1">No ONTs in this shipment found for this period.</p>
                    )}
                  </div>
                  <button
                    onClick={() => { setWcResult(null); setWcError(null); }}
                    className="text-amber-400 hover:text-amber-600 font-bold text-xs uppercase tracking-widest transition-colors"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        {/* ── End Warranty Expiry Count Widget ────────────────────────────── */}

        {/* Table Section */}
        <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-50">
                  <th className="px-8 py-6 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Serial Number</th>
                  <th className="px-8 py-6 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Make</th>
                  <th className="px-8 py-6 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Model</th>
                  <th className="px-8 py-6 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Delivery Date</th>
                  <th className="px-8 py-6 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Warranty Start Date</th>
                  <th className="px-8 py-6 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Warranty Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading ? (
                  Array(10).fill(0).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td colSpan={6} className="px-8 py-6">
                        <div className="h-6 bg-gray-50 rounded-lg w-full"></div>
                      </td>
                    </tr>
                  ))
                ) : data.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-8 py-24 text-center">
                      <div className="flex flex-col items-center">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-gray-200 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 17.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="text-gray-400 font-bold">No serial numbers found matching your search.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  data.map((item) => {
                    const expired = isExpired(item.warrantyExpiry);
                    return (
                      <tr key={item._id} className="hover:bg-blue-50/20 transition-all group">
                        <td className="px-8 py-5">
                          <span className="font-mono text-sm font-black text-gray-900 group-hover:text-blue-600 transition-colors">
                            {item.serialNumber}
                          </span>
                        </td>
                        <td className="px-8 py-5 text-sm font-bold text-gray-600">
                          {shipment?.make || "-"}
                        </td>
                        <td className="px-8 py-5 text-sm font-bold text-gray-600">
                          {shipment?.model || "-"}
                        </td>
                        <td className="px-8 py-5 text-sm font-bold text-gray-600">
                          {formatONTDate(shipment?.deliveryDate)}
                        </td>
                        <td className="px-8 py-5">
                          {item.activationDate ? (
                            <span className="text-sm font-bold text-gray-900">
                              {formatONTDate(item.activationDate)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 bg-gray-50 text-gray-400 text-[10px] font-black rounded-lg uppercase tracking-widest border border-gray-100">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="px-8 py-5">
                          {item.warrantyExpiry ? (
                            <div className="flex items-center gap-2">
                              <span className={`text-sm ${expired ? 'text-red-600 font-black' : 'text-gray-600 font-bold'}`}>
                                {formatONTDate(item.warrantyExpiry)}
                              </span>
                              {expired && (
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs font-bold text-gray-300 italic">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="bg-gray-50/50 px-10 py-8 border-t border-gray-50 flex items-center justify-between">
              <p className="text-sm font-bold text-gray-400">
                Page <span className="text-gray-900 font-black">{page}</span> of {totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  disabled={page === 1}
                  onClick={() => setPage(p => p - 1)}
                  className="px-5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-900 hover:bg-gray-100 disabled:opacity-30 transition-all active:scale-95 shadow-sm"
                >
                  Previous
                </button>
                <button
                  disabled={page === totalPages}
                  onClick={() => setPage(p => p + 1)}
                  className="px-5 py-2.5 bg-white border border-gray-100 rounded-xl text-sm font-bold text-gray-900 hover:bg-gray-100 disabled:opacity-30 transition-all active:scale-95 shadow-sm"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
