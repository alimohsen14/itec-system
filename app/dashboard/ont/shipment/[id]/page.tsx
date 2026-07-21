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
        {/* Search & Pagination Settings Bar */}
        <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm mb-8 flex flex-col gap-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="relative w-full lg:max-w-md">
              <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-gray-400">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                placeholder="Search serial number..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full pl-12 pr-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none font-bold text-gray-900 transition-all shadow-inner"
              />
            </div>

            <div className="flex items-center gap-4 text-xs font-black text-gray-400 bg-gray-50 px-6 py-3 rounded-2xl uppercase tracking-widest">
              <span>Show</span>
              <select
                value={limit}
                onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                className="bg-transparent text-gray-900 outline-none font-black cursor-pointer"
              >
                <option value={10}>10</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={200}>200</option>
              </select>
              <div className="w-px h-4 bg-gray-200 mx-2"></div>
              <span>Units: {totalCount.toLocaleString()}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-black uppercase tracking-widest text-gray-400">Created From</label>
              <input
                type="date"
                value={createdDateFrom}
                onChange={(e) => { setCreatedDateFrom(e.target.value); setPage(1); }}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none font-bold text-gray-900 transition-all"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-black uppercase tracking-widest text-gray-400">Created To</label>
              <input
                type="date"
                value={createdDateTo}
                onChange={(e) => { setCreatedDateTo(e.target.value); setPage(1); }}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none font-bold text-gray-900 transition-all"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-black uppercase tracking-widest text-gray-400">Warranty Expiry From</label>
              <input
                type="date"
                value={warrantyExpiryFrom}
                onChange={(e) => { setWarrantyExpiryFrom(e.target.value); setPage(1); }}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none font-bold text-gray-900 transition-all"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-black uppercase tracking-widest text-gray-400">Warranty Expiry To</label>
              <input
                type="date"
                value={warrantyExpiryTo}
                onChange={(e) => { setWarrantyExpiryTo(e.target.value); setPage(1); }}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none font-bold text-gray-900 transition-all"
              />
            </div>
            <div className="flex flex-col gap-2 md:col-span-2 xl:col-span-1">
              <label className="text-xs font-black uppercase tracking-widest text-gray-400">Warranty Status</label>
              <select
                value={warrantyStatus}
                onChange={(e) => { setWarrantyStatus(e.target.value); setPage(1); }}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none font-bold text-gray-900 transition-all"
              >
                <option value="all">All</option>
                <option value="active">Warranty Active</option>
                <option value="expired">Warranty Expired</option>
              </select>
            </div>
          </div>
        </div>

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
