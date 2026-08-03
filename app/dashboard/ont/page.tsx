"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDateDisplay, parseDateValue } from "@/lib/dateUtils";

interface ONTShipment {
  _id: string;
  deliveryDate: string;
  model: string;
  make: string;
  totalCount: number;
  createdAt: string;
}

export default function ONTDashboard() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [shipments, setShipments] = useState<ONTShipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);

  // Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importData, setImportData] = useState({
    model: "",
    make: "",
    deliveryDate: new Date().toISOString().split("T")[0],
    file: null as File | null,
  });
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ shipmentId: string; inserted: number; skipped: number } | null>(null);

  // Activation Modal State
  const [showActivationModal, setShowActivationModal] = useState(false);
  const [activationFile, setActivationFile] = useState<File | null>(null);
  const [isActivating, setIsActivating] = useState(false);
  const [activationResult, setActivationResult] = useState<{ updated: number; skipped: number } | null>(null);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activationProgress, setActivationProgress] = useState<string | null>(null);

  // Deletion State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [shipmentToDelete, setShipmentToDelete] = useState<ONTShipment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Global Search State
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [isSearchingGlobal, setIsSearchingGlobal] = useState(false);
  const [searchResult, setSearchResult] = useState<any>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Warranty Report State (read-only)
  const [wcMode, setWcMode] = useState<"month" | "year" | "before">("month");
  const [wcMonth, setWcMonth] = useState("1");
  const [wcYear, setWcYear] = useState(String(new Date().getFullYear()));
  const [wcSort, setWcSort] = useState<"count" | "model">("count");
  const [wcResult, setWcResult] = useState<{ count: number; label: string; breakdown: Array<{ model: string; count: number }> } | null>(null);
  const [wcLoading, setWcLoading] = useState(false);
  const [wcError, setWcError] = useState<string | null>(null);
  const [wcExporting, setWcExporting] = useState(false);
  const [wcActiveExportModel, setWcActiveExportModel] = useState<string | null>(null);

  // --- Auth Check ---
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    const storedUsername = localStorage.getItem("username");
    if (!storedUsername) {
      router.push("/");
      return;
    }
    
    // Strict Role Access Control
    if (storedUsername === "meter") {
      router.push("/dashboard/meter");
      return;
    }

    if (storedUsername !== "admin" && storedUsername !== "ont") {
      router.push("/");
      return;
    }

    setUsername(storedUsername);
    setIsAuthorized(true);
  }, [router]);

  // --- Data Fetching ---
  const fetchShipments = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/ont/shipment?page=${page}&limit=12`, {
        headers: { "x-user-username": localStorage.getItem("username") || "" },
      });
      const result = await res.json();
      if (result.success) {
        setShipments(result.data);
        setTotalCount(result.totalCount);
        setTotalPages(result.totalPages);
      }
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, page]);

  useEffect(() => {
    fetchShipments();
  }, [fetchShipments]);

  // --- Handlers ---
  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importData.file || !importData.model || !importData.make) return;

    setIsImporting(true);
    
    try {
      const file = importData.file;
      const fileName = file.name.toLowerCase();
      const CHUNK_SIZE = 15000; // 15k rows per chunk to stay under 4.5MB limit
      
      console.log(`[Import Handler] Starting import of file: ${file.name}, size: ${file.size} bytes`);
      
      let chunks: string[][] = [];

      if (fileName.endsWith(".csv")) {
        console.log("[Import Handler] Processing CSV file...");
        // Read CSV text
        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as string || "");
          reader.onerror = () => reject(new Error("Failed to read CSV file."));
          reader.readAsText(file);
        });

        // Split into lines
        const allLines = text.split(/\r?\n/).filter(line => line.trim() !== "");
        if (allLines.length === 0) {
          throw new Error("The uploaded CSV file is empty.");
        }

        // Keep header for column detection
        const headerLine = allLines[0];
        const dataLines = allLines.slice(1);

        if (dataLines.length === 0) {
          chunks.push([headerLine]);
        } else {
          for (let i = 0; i < dataLines.length; i += CHUNK_SIZE) {
            chunks.push([headerLine, ...dataLines.slice(i, i + CHUNK_SIZE)]);
          }
        }
        console.log(`[Import Handler] CSV split into ${chunks.length} chunks`);
      } 
      else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
        console.log("[Import Handler] Processing Excel file...");
        
        // Dynamically import SheetJS
        const XLSX = await import("xlsx");
        
        const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as ArrayBuffer);
          reader.onerror = () => reject(new Error("Failed to read Excel file."));
          reader.readAsArrayBuffer(file);
        });

        const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          throw new Error("Excel workbook contains no sheets.");
        }
        
        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" }) as any[][];
        if (rows.length === 0) {
          throw new Error("Excel worksheet is empty.");
        }

        // Convert to CSV while preserving the original worksheet column positions.
        const csvContent = XLSX.utils.sheet_to_csv(worksheet, {
          FS: ",",
          RS: "\n",
          blankrows: false,
        });

        const allLines = csvContent.split(/\r?\n/).filter(line => line.trim() !== "");

        const headerLine = allLines[0];
        const dataLines = allLines.slice(1);

        if (dataLines.length === 0) {
          chunks.push([headerLine]);
        } else {
          for (let i = 0; i < dataLines.length; i += CHUNK_SIZE) {
            chunks.push([headerLine, ...dataLines.slice(i, i + CHUNK_SIZE)]);
          }
        }
        console.log(`[Import Handler] Excel converted and split into ${chunks.length} chunks`);
      } 
      else {
        throw new Error("Unsupported file format. Please upload CSV or XLSX.");
      }

      let totalInserted = 0;
      let totalSkipped = 0;
      let shipmentId: string | null = null;

      // Upload chunks sequentially
      for (let i = 0; i < chunks.length; i++) {
        console.log(`[Import Handler] Uploading chunk ${i + 1}/${chunks.length}...`);
        
        const chunkLines = chunks[i];
        const csvContent = chunkLines.join("\n");
        const chunkBlob = new Blob([csvContent], { type: "text/csv" });
        const chunkFile = new File([chunkBlob], `chunk_${i + 1}.csv`, { type: "text/csv" });

        const formData = new FormData();
        formData.append("file", chunkFile);
        formData.append("model", importData.model);
        formData.append("make", importData.make);
        formData.append("deliveryDate", importData.deliveryDate);
        if (shipmentId) {
          formData.append("shipmentId", shipmentId); // Add to existing shipment on chunk 2+
        }

        const res = await fetch("/api/ont/import", {
          method: "POST",
          headers: { "x-user-username": localStorage.getItem("username") || "" },
          body: formData,
        });

        const result = await res.json();
        console.log(`[Import Handler] Chunk ${i + 1} response:`, result);
        
        if (!res.ok || !result.success) {
          throw new Error(result.error || `Failed to process chunk ${i + 1} of ${chunks.length}`);
        }

        // On first chunk, capture shipmentId for subsequent chunks
        if (i === 0) {
          shipmentId = result.shipmentId;
          console.log(`[Import Handler] Created shipment: ${shipmentId}`);
        }

        totalInserted += result.inserted || 0;
        totalSkipped += result.skipped || 0;
      }

      setImportResult({
        shipmentId: shipmentId || "imported",
        inserted: totalInserted,
        skipped: totalSkipped
      });
      fetchShipments();
      console.log(`[Import Handler] Import complete: ${totalInserted} inserted, ${totalSkipped} skipped`);

    } catch (error: any) {
      console.error("[Import Handler Error]:", error);
      alert(error.message || "An error occurred during import");
    } finally {
      setIsImporting(false);
    }
  };

  const handleActivationUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activationFile) return;

    setIsActivating(true);
    setActivationError(null);
    setActivationResult(null);
    setActivationProgress("Preparing warranty start file...");

    try {
      const file = activationFile;
      const fileName = file.name.toLowerCase();

      let totalUpdated = 0;
      let totalSkipped = 0;

      if (fileName.endsWith(".csv")) {
        setActivationProgress("Preparing CSV for upload...");

        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as string || "");
          reader.onerror = () => reject(new Error("Failed to read CSV file."));
          reader.readAsText(file);
        });

        const allLines = text.split(/\r?\n/).filter(line => line.trim() !== "");
        if (allLines.length === 0) {
          throw new Error("The uploaded CSV file is empty.");
        }

        const headerLine = allLines[0];
        const headerColumns = headerLine.split(",");
        const headerSerial = headerColumns[0]?.trim().replace(/^"|"$/g, "").toLowerCase();
        const headerDate = headerColumns[1]?.trim().replace(/^"|"$/g, "").toLowerCase();

        if (headerSerial !== "onu physical address" || headerDate !== "onu creation time") {
          throw new Error("CSV upload must use the fixed template: Column A = 'ONU Physical Address' and Column B = 'ONU Creation Time'.");
        }

        const dataLines = allLines.slice(1);
        
        const CHUNK_SIZE = 15000;
        let chunks: string[][] = [];

        if (dataLines.length === 0) {
           chunks.push([headerLine]);
        } else {
           for (let i = 0; i < dataLines.length; i += CHUNK_SIZE) {
             chunks.push([headerLine, ...dataLines.slice(i, i + CHUNK_SIZE)]);
           }
        }

        for (let i = 0; i < chunks.length; i++) {
          setActivationProgress(`Processing batch ${i + 1} of ${chunks.length}...`);

          const csvContent = chunks[i].join("\n");
          const chunkBlob = new Blob([csvContent], { type: "text/csv" });
          const chunkFile = new File([chunkBlob], `chunk_${i + 1}.csv`, { type: "text/csv" });

          const formData = new FormData();
          formData.append("file", chunkFile);

          const res = await fetch("/api/ont/activate", {
            method: "POST",
            headers: { "x-user-username": localStorage.getItem("username") || "" },
            body: formData,
          });

          // Handle HTML response error (e.g. 413 Payload Too Large)
          const contentType = res.headers.get("content-type");
          if (contentType && contentType.indexOf("application/json") === -1) {
             throw new Error(`Server returned a non-JSON error (Status ${res.status}). Payload might be too large.`);
          }

          const result = await res.json();
          if (!res.ok || !result.success) {
            throw new Error(result.error || `Failed to process batch ${i + 1} of ${chunks.length}`);
          }

          totalUpdated += result.updated || 0;
          totalSkipped += result.skipped || 0;
        }

      } else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
        setActivationProgress("Loading Excel parser...");

        // Dynamically import SheetJS (xlsx) in the browser
        const XLSX = await import("xlsx");

        setActivationProgress("Reading Excel workbook...");
        const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as ArrayBuffer);
          reader.onerror = () => reject(new Error("Failed to read Excel file."));
          reader.readAsArrayBuffer(file);
        });

        const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          throw new Error("Excel workbook contains no sheets.");
        }

        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" }) as any[][];
        if (rows.length === 0) {
          throw new Error("Excel worksheet is empty.");
        }

        setActivationProgress("Formatting Excel data...");

        const escapeCSVValue = (val: any): string => {
          if (val === null || val === undefined) return "";
          if (val instanceof Date) return val.toISOString();
          const str = String(val);
          if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        };

        const fixedRows = rows.map(row => [row[0] ?? "", row[1] ?? ""]);
        const headerRow = fixedRows[0];
        if (
          String(headerRow[0] || "").trim().toLowerCase() !== "onu physical address" ||
          String(headerRow[1] || "").trim().toLowerCase() !== "onu creation time"
        ) {
          throw new Error("Excel file does not match the fixed activation template. Column A must be 'ONU Physical Address' and column B must be 'ONU Creation Time'.");
        }

        const allLines = fixedRows
          .map(row => row.map(escapeCSVValue).join(","))
          .filter(line => line.trim() !== "");
        const headerLine = allLines[0];
        const dataLines = allLines.slice(1);

        // Chunk data rows (15,000 rows per chunk stays safely below Vercel's 4.5 MB limit)
        const CHUNK_SIZE = 15000;
        const chunks: string[][] = dataLines.length === 0
          ? [[headerLine]]
          : Array.from({ length: Math.ceil(dataLines.length / CHUNK_SIZE) }, (_, i) =>
              [headerLine, ...dataLines.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)]
            );

        for (let i = 0; i < chunks.length; i++) {
          setActivationProgress(`Processing batch ${i + 1} of ${chunks.length}...`);

          const csvContent = chunks[i].join("\n");
          const chunkBlob = new Blob([csvContent], { type: "text/csv" });
          const chunkFile = new File([chunkBlob], `chunk_${i + 1}.csv`, { type: "text/csv" });

          const formData = new FormData();
          formData.append("file", chunkFile);

          const res = await fetch("/api/ont/activate", {
            method: "POST",
            headers: { "x-user-username": localStorage.getItem("username") || "" },
            body: formData,
          });

          const result = await res.json();
          if (!res.ok || !result.success) {
            throw new Error(result.error || `Failed to process batch ${i + 1} of ${chunks.length}`);
          }

          totalUpdated += result.updated || 0;
          totalSkipped += result.skipped || 0;
        }
      } else {
        throw new Error("Unsupported file format. Please upload a CSV or Excel (.xlsx/.xls) file.");
      }

      setActivationResult({
        updated: totalUpdated,
        skipped: totalSkipped,
      });
      fetchShipments(); // Refresh UI

    } catch (error: any) {
      console.error("[ONT Activation Error]:", error);
      setActivationError(error.message || "An error occurred during activation upload.");
    } finally {
      setIsActivating(false);
      setActivationProgress(null);
    }
  };

  const handleDeleteShipment = async () => {
    if (!shipmentToDelete) return;

    setIsDeleting(true);
    try {
      const res = await fetch(`/api/ont/shipment/${shipmentToDelete._id}`, {
        method: "DELETE",
        headers: { "x-user-username": localStorage.getItem("username") || "" },
      });
      const result = await res.json();
      if (result.success) {
        setShowDeleteModal(false);
        setShipmentToDelete(null);
        fetchShipments();
      } else {
        alert(result.error || "Failed to delete shipment");
      }
    } catch (error) {
      alert("An error occurred during deletion");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleGlobalSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!globalSearchQuery.trim()) return;

    setIsSearchingGlobal(true);
    setSearchError(null);
    setSearchResult(null);

    try {
      const res = await fetch(`/api/ont/search?serial=${encodeURIComponent(globalSearchQuery.trim())}`, {
        headers: { "x-user-username": localStorage.getItem("username") || "" },
      });
      const result = await res.json();
      if (result.success) {
        setSearchResult(result.data);
      } else {
        setSearchError(result.error || "ONT not found");
      }
    } catch (error) {
      setSearchError("An error occurred during search");
    } finally {
      setIsSearchingGlobal(false);
    }
  };

  const isExpired = (expiryStr: string | null | undefined) => {
    if (!expiryStr) return false;
    const expiryDate = parseDateValue(expiryStr);
    if (!expiryDate) return false;
    return expiryDate < new Date();
  };

  const formatONTDate = (date: string | Date | null | undefined) => formatDateDisplay(date);

  const handleWarrantyExport = async (model?: string) => {
    if (!wcResult) return;

    setWcError(null);
    setWcExporting(true);
    setWcActiveExportModel(model || null);

    try {
      const params = new URLSearchParams();
      if (wcMode === "before") {
        params.set("before", "1");
      }
      if (wcMode !== "year") {
        params.set("month", wcMonth);
      }
      params.set("year", wcYear);
      if (model) {
        params.set("model", model);
      }

      const res = await fetch(`/api/ont/warranty-export?${params.toString()}`, {
        headers: { "x-user-username": localStorage.getItem("username") || "" },
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        throw new Error(json.error || "Unable to export warranty rows");
      }

      const rows = Array.isArray(json.rows) ? json.rows : [];
      if (rows.length === 0) {
        setWcError("No matching ONTs found to export.");
        return;
      }

      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.json_to_sheet(rows.map((row: any) => ({
        "Serial Number": row.serialNumber,
        Model: row.model,
        "Delivery Date": row.deliveryDate || "",
        "Activation Date": row.activationDate || "",
        "Warranty Expiry": row.warrantyExpiry || "",
        "Shipment Reference": row.shipmentReference || "",
      })));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, "Warranty Export");
      const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${model ? `${model.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-` : ""}warranty-export-${wcMode === "before" ? "before" : wcMode}-${wcYear}-${wcMonth}.xlsx`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      console.error("Warranty export failed", error);
      setWcError(error instanceof Error ? error.message : "Unable to export warranty rows");
    } finally {
      setWcExporting(false);
      setWcActiveExportModel(null);
    }
  };

  if (!isAuthorized) return null;

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      {/* Header Section */}
      <div className="bg-white border-b border-gray-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-blue-100 transition-transform hover:scale-105 duration-300">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                </svg>
              </div>
              <div>
                <h1 className="text-3xl font-black text-gray-900 tracking-tight">ONT Shipments</h1>
                <p className="text-gray-500 font-medium mt-1">Manage and track Optical Network Terminal batches</p>
              </div>
            </div>
            
            {username === "ont" && (
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setShowImportModal(true)}
                  className="inline-flex items-center px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition-all shadow-lg shadow-blue-100 active:scale-95 group"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2 group-hover:rotate-12 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Import ONT Data
                </button>
                <button
                  onClick={() => setShowActivationModal(true)}
                  className="inline-flex items-center px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-all shadow-lg shadow-indigo-100 active:scale-95 group"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2 group-hover:rotate-12 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Import Warranty Start File
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12">
        {/* Global Search Bar */}
        <div className="bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-xl shadow-blue-500/5 mb-12">
          <div className="flex flex-col md:flex-row items-center gap-6">
            <div className="flex-1 w-full relative">
              <span className="absolute inset-y-0 left-0 pl-5 flex items-center text-gray-400">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <form onSubmit={handleGlobalSearch}>
                <input
                  type="text"
                  placeholder="Enter ONT Serial Number (Global Search)..."
                  value={globalSearchQuery}
                  onChange={(e) => setGlobalSearchQuery(e.target.value)}
                  className="w-full pl-14 pr-6 py-5 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none font-bold text-gray-900 transition-all shadow-inner text-lg"
                />
              </form>
            </div>
            <button
              onClick={() => handleGlobalSearch()}
              disabled={isSearchingGlobal || !globalSearchQuery.trim()}
              className="px-10 py-5 bg-gray-900 hover:bg-black text-white font-black rounded-2xl transition-all active:scale-95 shadow-xl disabled:opacity-50 min-w-[160px]"
            >
              {isSearchingGlobal ? "Searching..." : "Search ONT"}
            </button>
          </div>

          {/* Search Result Display */}
          {(searchResult || searchError) && (
            <div className="mt-8 pt-8 border-t border-gray-50 animate-in fade-in slide-in-from-top-4 duration-300">
              {searchError ? (
                <div className="flex flex-col items-center py-6 text-center">
                  <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <h4 className="text-xl font-black text-gray-900 mb-1">ONT Not Found</h4>
                  <p className="text-gray-500 font-medium">The serial number "{globalSearchQuery}" does not exist in the system.</p>
                  <button onClick={() => { setSearchResult(null); setSearchError(null); setGlobalSearchQuery(""); }} className="mt-4 text-blue-600 font-bold hover:underline">Clear Search</button>
                </div>
              ) : (
                <div className="bg-blue-50/50 rounded-3xl p-8 border border-blue-100">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <span className="bg-blue-600 text-white text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-widest">Found ONT</span>
                        <span className="text-blue-600 font-black text-xs">ID: {searchResult._id.slice(-8).toUpperCase()}</span>
                      </div>
                      <h3 className="text-3xl font-black text-gray-900 tracking-tight">{searchResult.serialNumber}</h3>
                    </div>
                    <button 
                      onClick={() => { setSearchResult(null); setSearchError(null); setGlobalSearchQuery(""); }}
                      className="text-gray-400 hover:text-gray-600 p-2 bg-white rounded-xl shadow-sm border border-gray-100 transition-all"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                    <div className="space-y-1">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Make / Model</p>
                      <p className="text-lg font-black text-gray-900">{searchResult.shipmentId?.make || "-"}</p>
                      <p className="text-sm font-bold text-gray-500">{searchResult.shipmentId?.model || "-"}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Delivery Date</p>
                      <p className="text-lg font-black text-gray-900">
                        {formatONTDate(searchResult.shipmentId?.deliveryDate)}
                      </p>
                      <p className="text-xs font-bold text-blue-500 uppercase tracking-widest">Shipment Ref</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Warranty Start Date</p>
                      {searchResult.activationDate ? (
                        <p className="text-lg font-black text-gray-900">{formatONTDate(searchResult.activationDate)}</p>
                      ) : (
                        <p className="text-sm font-black text-gray-400 italic bg-gray-100/50 inline-block px-3 py-1 rounded-lg">Pending Warranty Start</p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Warranty Expiry</p>
                      {searchResult.warrantyExpiry ? (
                        <div className="flex items-center gap-2">
                          <p className={`text-lg font-black ${isExpired(searchResult.warrantyExpiry) ? 'text-red-600' : 'text-gray-900'}`}>
                            {formatONTDate(searchResult.warrantyExpiry)}
                          </p>
                          {isExpired(searchResult.warrantyExpiry) && (
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                          )}
                        </div>
                      ) : (
                        <p className="text-lg font-black text-gray-300">-</p>
                      )}
                      {isExpired(searchResult.warrantyExpiry) && (
                        <p className="text-[10px] font-black text-red-500 uppercase tracking-widest">Expired</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-8 pt-6 border-t border-blue-100 flex justify-end">
                    <Link 
                      href={`/dashboard/ont/shipment/${searchResult.shipmentId?._id}`}
                      className="text-xs font-black text-blue-600 hover:text-blue-700 flex items-center gap-2 group uppercase tracking-widest"
                    >
                      View Full Shipment 
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Warranty Reporting Widget ─────────────────────────────── */}
        <div className="bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-xl shadow-blue-500/5 mb-12">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-50 text-amber-500 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900 uppercase tracking-widest">Warranty Reporting</h3>
                <p className="text-xs text-gray-400 font-medium mt-0.5">Review warranty expiries by period and model breakdown</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                { key: "month", label: "Month + Year" },
                { key: "year", label: "Full Year" },
                { key: "before", label: "Before Month + Year" },
              ] as const).map((m) => (
                <button
                  key={m.key}
                  onClick={() => { setWcMode(m.key); setWcResult(null); setWcError(null); }}
                  className={`px-5 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                    wcMode === m.key
                      ? "bg-amber-500 text-white shadow-md shadow-amber-100"
                      : "bg-gray-50 text-gray-400 hover:bg-gray-100"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-4 items-end">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Month</label>
              <select
                value={wcMonth}
                onChange={(e) => { setWcMonth(e.target.value); setWcResult(null); setWcError(null); }}
                className="w-full px-5 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:bg-white outline-none font-bold text-gray-900 transition-all appearance-none"
              >
                {["January","February","March","April","May","June","July","August","September","October","November","December"].map((name, i) => (
                  <option key={i + 1} value={String(i + 1)}>{name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Year</label>
              <input
                type="number"
                min={1900}
                max={2100}
                value={wcYear}
                onChange={(e) => { setWcYear(e.target.value); setWcResult(null); setWcError(null); }}
                className="w-full px-5 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-amber-400 focus:bg-white outline-none font-bold text-gray-900 transition-all"
              />
            </div>

            <button
              disabled={wcLoading}
              onClick={async () => {
                setWcLoading(true);
                setWcError(null);
                setWcResult(null);
                try {
                  const params = new URLSearchParams();
                  if (wcMode === "before") {
                    params.set("before", "1");
                  }
                  if (wcMode !== "year") {
                    params.set("month", wcMonth);
                  }
                  params.set("year", wcYear);
                  const res = await fetch(`/api/ont/warranty-count?${params.toString()}`, {
                    headers: { "x-user-username": localStorage.getItem("username") || "" },
                  });
                  const json = await res.json();
                  if (json.success) {
                    setWcResult({ count: json.count, label: json.label, breakdown: json.breakdown || [] });
                  } else {
                    setWcError(json.error || "Unknown error");
                  }
                } catch {
                  setWcError("Network error. Please try again.");
                } finally {
                  setWcLoading(false);
                }
              }}
              className="px-10 py-4 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-2xl transition-all active:scale-95 shadow-lg shadow-amber-100 disabled:opacity-50 min-w-[180px] whitespace-nowrap"
            >
              {wcLoading ? "Running report..." : "Run Report"}
            </button>
          </div>

          {(wcResult || wcError) && (
            <div className="mt-8 pt-6 border-t border-gray-50 animate-in fade-in slide-in-from-top-2 duration-300">
              {wcError ? (
                <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-100 rounded-2xl">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <p className="text-sm font-bold text-red-600">{wcError}</p>
                  <button onClick={() => setWcError(null)} className="ml-auto text-red-400 hover:text-red-600 font-bold text-xs">Clear</button>
                </div>
              ) : wcResult && (
                <div className="space-y-6">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 p-6 bg-amber-50/60 border border-amber-100 rounded-2xl">
                    <div>
                      <p className="text-[10px] font-black text-amber-500 uppercase tracking-[0.2em] mb-1">Warranty Period: {wcResult.label}</p>
                      <div className="flex items-baseline gap-3">
                        <span className="text-5xl font-black text-gray-900">{wcResult.count.toLocaleString()}</span>
                        <span className="text-sm font-bold text-gray-400">matching ONTs</span>
                      </div>
                      {wcResult.count === 0 && (
                        <p className="text-xs font-medium text-gray-400 mt-1">No ONTs found for this period.</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Sort by</span>
                      <button
                        onClick={() => setWcSort("count")}
                        className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                          wcSort === "count" ? "bg-amber-500 text-white" : "bg-white text-gray-500 border border-gray-100"
                        }`}
                      >
                        Count
                      </button>
                      <button
                        onClick={() => setWcSort("model")}
                        className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                          wcSort === "model" ? "bg-amber-500 text-white" : "bg-white text-gray-500 border border-gray-100"
                        }`}
                      >
                        Model
                      </button>
                      <button
                        disabled={wcExporting || wcResult.count === 0}
                        onClick={() => handleWarrantyExport()}
                        className="px-3 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                      >
                        {wcExporting && wcActiveExportModel === null ? "Exporting..." : "Export All"}
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-gray-100 rounded-2xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50/80 border-b border-gray-100">
                          <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Model</th>
                          <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">Count</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {[...wcResult.breakdown]
                          .sort((a, b) => wcSort === "count" ? b.count - a.count || a.model.localeCompare(b.model) : a.model.localeCompare(b.model))
                          .map((item) => (
                            <tr key={item.model} className="hover:bg-amber-50/20 transition-all">
                              <td className="px-6 py-4 font-bold text-gray-900">{item.model}</td>
                              <td className="px-6 py-4 text-sm font-black text-gray-600">
                                <div className="flex items-center justify-between gap-3">
                                  <span>{item.count.toLocaleString()}</span>
                                  <button
                                    disabled={wcExporting || item.count === 0}
                                    onClick={() => handleWarrantyExport(item.model)}
                                    className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-[0.2em] bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                                  >
                                    {wcExporting && wcActiveExportModel === item.model ? "Exporting..." : "Export"}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        {/* ── End Warranty Reporting Widget ─────────────────────────── */}

        <h2 className="text-xl font-black text-gray-900 mb-6 uppercase tracking-widest">Recent Shipments</h2>
        {loading && shipments.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="bg-white rounded-3xl h-64 animate-pulse border border-gray-100 shadow-sm"></div>
            ))}
          </div>
        ) : shipments.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 bg-white rounded-[2.5rem] border-2 border-dashed border-gray-200 shadow-sm">
            <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">No Shipments Found</h3>
            <p className="text-gray-500 mb-8 max-w-sm text-center">Start by importing your first batch of ONT serial numbers.</p>
            <div className="flex gap-4">
              <button
                onClick={() => setShowImportModal(true)}
                className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all active:scale-95 shadow-xl shadow-blue-100"
              >
                Add Your First Shipment
              </button>
              <button
                onClick={() => setShowActivationModal(true)}
                className="px-8 py-3 bg-white border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50 transition-all active:scale-95"
              >
                Upload Warranty Start File
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {/* Add Shipment Shortcut Card */}
            <button
              onClick={() => setShowImportModal(true)}
              className="group bg-white rounded-[2rem] border-2 border-dashed border-gray-200 p-8 flex flex-col items-center justify-center text-center transition-all hover:border-blue-400 hover:bg-blue-50/50 min-h-[16rem]"
            >
              <div className="w-16 h-16 bg-gray-50 text-gray-400 rounded-2xl flex items-center justify-center mb-4 group-hover:bg-blue-100 group-hover:text-blue-600 transition-all group-hover:scale-110 duration-300">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-gray-900">New Shipment</h3>
              <p className="text-gray-500 text-sm mt-1">Import a new batch of ONTs</p>
            </button>

            {shipments.map((shipment) => {
              console.log("Rendering Shipment Card:", shipment._id);
              return (
              <Link 
                key={shipment._id} 
                href={`/dashboard/ont/shipment/${shipment._id}`}
                className="group bg-white rounded-[2rem] border border-gray-100 p-8 shadow-sm hover:shadow-2xl hover:shadow-blue-500/10 hover:-translate-y-2 transition-all duration-300 relative overflow-hidden"
              >
                {/* Visual Accent */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50 rounded-full -mr-16 -mt-16 group-hover:bg-blue-100 transition-colors"></div>
                
                <div className="relative">
                  <div className="flex items-center justify-between mb-6">
                    <div className="bg-blue-50 text-blue-600 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      Shipment
                    </div>
                    <div className="flex items-center gap-3">
                      {username === "ont" && (
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setShipmentToDelete(shipment);
                            setShowDeleteModal(true);
                          }}
                          className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                          title="Delete Shipment"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      )}
                      <div className="text-gray-400">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  <h3 className="text-xl font-black text-gray-900 mb-1">
                    Shipment - {formatONTDate(shipment.deliveryDate)}
                  </h3>
                  <div className="flex items-center gap-2 text-gray-400 text-xs font-bold uppercase tracking-wider mb-6">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    Created {formatONTDate(shipment.createdAt)}
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-8 pt-6 border-t border-gray-50">
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Total ONTs</p>
                      <p className="text-2xl font-black text-blue-600">{shipment.totalCount.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Make / Model</p>
                      <p className="text-sm font-bold text-gray-900 truncate">{shipment.make}</p>
                      <p className="text-[11px] font-medium text-gray-500 truncate">{shipment.model}</p>
                    </div>
                  </div>
                </div>
              </Link>
            )})}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-12 flex justify-center gap-2">
            {Array.from({ length: totalPages }, (_, i) => (
              <button
                key={i + 1}
                onClick={() => setPage(i + 1)}
                className={`w-12 h-12 rounded-2xl text-sm font-bold transition-all ${page === i + 1 ? 'bg-blue-600 text-white shadow-lg shadow-blue-100' : 'bg-white text-gray-400 hover:bg-gray-100'}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Import Shipment Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm" onClick={() => !isImporting && setShowImportModal(false)}></div>
          <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-lg z-10 overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-10">
              <div className="flex items-center justify-between mb-10">
                <div>
                  <h2 className="text-2xl font-black text-gray-900">New ONT Shipment</h2>
                  <p className="text-gray-500 text-sm font-medium mt-1">Upload serial numbers to create a batch</p>
                </div>
                <button onClick={() => setShowImportModal(false)} className="text-gray-400 hover:text-gray-600 bg-gray-50 p-2 rounded-xl transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {!importResult ? (
                <form onSubmit={handleImport} className="space-y-8">
                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Make</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Huawei"
                        value={importData.make}
                        onChange={(e) => setImportData({ ...importData, make: e.target.value })}
                        className="w-full px-5 py-3.5 bg-gray-50 border border-gray-100 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-bold text-gray-900"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Model</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. HG8145V5"
                        value={importData.model}
                        onChange={(e) => setImportData({ ...importData, model: e.target.value })}
                        className="w-full px-5 py-3.5 bg-gray-50 border border-gray-100 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-bold text-gray-900"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-black text-gray-400 uppercase tracking-widest ml-1">Delivery Date</label>
                    <input
                      type="date"
                      required
                      value={importData.deliveryDate}
                      onChange={(e) => setImportData({ ...importData, deliveryDate: e.target.value })}
                      className="w-full px-5 py-3.5 bg-gray-50 border border-gray-100 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-bold text-gray-900"
                    />
                  </div>

                  <div className="relative group">
                    <input
                      type="file"
                      accept=".csv,.xlsx"
                      onChange={(e) => setImportData({ ...importData, file: e.target.files?.[0] || null })}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      required
                    />
                    <div className="border-2 border-dashed border-gray-200 rounded-[2rem] p-10 text-center group-hover:border-blue-400 group-hover:bg-blue-50 transition-all duration-300">
                      <div className="w-16 h-16 bg-gray-50 text-gray-400 rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:bg-blue-100 group-hover:text-blue-600 transition-all group-hover:scale-110">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        </svg>
                      </div>
                      <p className="text-sm font-bold text-gray-700">{importData.file ? importData.file.name : "Choose CSV or Excel file"}</p>
                      <p className="text-xs text-gray-400 mt-2 font-medium">Serial numbers ONLY (Column AH / index 33)</p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isImporting}
                    className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl shadow-xl shadow-blue-100 disabled:opacity-50 transition-all active:scale-95"
                  >
                    {isImporting ? "Processing Batch..." : "Start Import"}
                  </button>
                </form>
              ) : (
                <div className="text-center py-4">
                  <div className="w-24 h-24 bg-green-50 text-green-500 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-black text-gray-900 mb-2">Import Complete</h3>
                  <p className="text-gray-500 font-medium">Shipment has been created successfully</p>
                  
                  <div className="flex justify-center gap-12 mt-10 p-6 bg-gray-50 rounded-3xl">
                    <div>
                      <p className="text-4xl font-black text-gray-900">{importResult.inserted}</p>
                      <p className="text-xs font-black text-gray-400 uppercase tracking-widest mt-1">Inserted</p>
                    </div>
                    <div>
                      <p className="text-4xl font-black text-red-400">{importResult.skipped}</p>
                      <p className="text-xs font-black text-gray-400 uppercase tracking-widest mt-1">Skipped</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 mt-10">
                    <Link
                      href={`/dashboard/ont/shipment/${importResult.shipmentId}`}
                      className="py-4 bg-gray-900 text-white font-black rounded-2xl hover:bg-black transition-all shadow-xl"
                    >
                      View Shipment Data
                    </Link>
                    <button
                      onClick={() => { setShowImportModal(false); setImportResult(null); }}
                      className="py-4 text-gray-400 font-bold hover:text-gray-600 transition-all"
                    >
                      Back to Dashboard
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Warranty Start Modal */}
      {showActivationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm" onClick={() => !isActivating && setShowActivationModal(false)}></div>
          <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-lg z-10 overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-10">
              <div className="flex items-center justify-between mb-10">
                <div>
                  <h2 className="text-2xl font-black text-gray-900">Import Warranty Start File</h2>
                  <p className="text-gray-500 text-sm font-medium mt-1">Update warranty status across ALL ONTs globally</p>
                </div>
                <button onClick={() => setShowActivationModal(false)} className="text-gray-400 hover:text-gray-600 bg-gray-50 p-2 rounded-xl transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {!activationResult ? (
                <form onSubmit={handleActivationUpload} className="space-y-8">
                  <div className="relative group">
                    <input
                      type="file"
                      accept=".csv,.xlsx"
                      onChange={(e) => setActivationFile(e.target.files?.[0] || null)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      required
                    />
                    <div className="border-2 border-dashed border-gray-200 rounded-[2rem] p-10 text-center group-hover:border-indigo-400 group-hover:bg-indigo-50 transition-all duration-300">
                      <div className="w-16 h-16 bg-white shadow-sm border border-gray-100 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <p className="text-sm font-bold text-gray-700">{activationFile ? activationFile.name : "Choose Warranty Start File"}</p>
                      <p className="text-xs text-gray-400 mt-2 font-medium uppercase tracking-widest">Col O: Serial | Col X: Opening Time</p>
                    </div>
                  </div>

                  {activationError && (
                    <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-red-600 text-xs font-bold text-center">
                      {activationError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isActivating || !activationFile}
                    className="w-full py-5 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-2xl shadow-xl shadow-indigo-100 disabled:opacity-50 transition-all active:scale-95 animate-pulse-duration-1000"
                  >
                    {isActivating ? (activationProgress || "Processing Global Warranty Updates...") : "Start Global Warranty Updates"}
                  </button>
                </form>
              ) : (
                <div className="text-center py-4">
                  <div className="w-24 h-24 bg-green-50 text-green-500 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-black text-gray-900 mb-2">Process Complete</h3>
                  <p className="text-gray-500 font-medium">Global warranty start updates finished</p>
                  
                  <div className="flex justify-center gap-12 mt-10 p-6 bg-gray-50 rounded-3xl">
                    <div>
                      <p className="text-4xl font-black text-indigo-600">{activationResult.updated}</p>
                      <p className="text-xs font-black text-gray-400 uppercase tracking-widest mt-1">Updated</p>
                    </div>
                    <div>
                      <p className="text-4xl font-black text-gray-400">{activationResult.skipped}</p>
                      <p className="text-xs font-black text-gray-400 uppercase tracking-widest mt-1">Skipped</p>
                    </div>
                  </div>

                  <button
                    onClick={() => { setShowActivationModal(false); setActivationResult(null); setActivationFile(null); }}
                    className="w-full mt-10 py-4 bg-gray-900 text-white font-black rounded-2xl hover:bg-black transition-all"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && shipmentToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm" onClick={() => !isDeleting && setShowDeleteModal(false)}></div>
          <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-md z-10 overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-10 text-center">
              <div className="w-20 h-20 bg-red-50 text-red-500 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-inner">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              
              <h3 className="text-2xl font-black text-gray-900 mb-2">Delete Shipment?</h3>
              <p className="text-gray-500 font-medium mb-8">
                This will permanently delete the shipment and <span className="text-red-600 font-bold">ALL {shipmentToDelete.totalCount.toLocaleString()} linked ONTs</span> from the database. 
                This action cannot be undone.
              </p>

              <div className="flex flex-col gap-3">
                <button
                  onClick={handleDeleteShipment}
                  disabled={isDeleting}
                  className="w-full py-4 bg-red-600 hover:bg-red-700 text-white font-black rounded-2xl shadow-xl shadow-red-100 disabled:opacity-50 transition-all active:scale-95"
                >
                  {isDeleting ? "Deleting Data..." : "Delete Permanently"}
                </button>
                <button
                  onClick={() => setShowDeleteModal(false)}
                  disabled={isDeleting}
                  className="w-full py-4 text-gray-400 font-bold hover:text-gray-600 transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
