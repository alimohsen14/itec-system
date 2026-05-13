"use client";

import { useState, useEffect, useRef } from "react";
import MultiSelectDropdown from "@/app/components/MultiSelectDropdown";

// Types
interface DropdownOption {
  _id: string;
  name?: string; // status, model, disco
  label?: string; // status, model
  batchCode?: string; // batch
}

// Inline Dropdown Component
function InlineDropdown({
  value,
  options,
  onSave,
  isEditable,
  type
}: {
  value: string;
  options: DropdownOption[];
  onSave: (val: string) => Promise<void>;
  isEditable: boolean;
  type: "status" | "model" | "disco" | "batch";
}) {
  const [isSaving, setIsSaving] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newValue = e.target.value;
    if (newValue === value) return;
    setIsSaving(true);
    await onSave(newValue);
    setIsSaving(false);
  };

  const getLabel = (opt: DropdownOption) => {
    if (type === "batch") return opt.batchCode || "-";
    const label = opt.label || opt.name || "-";
    return type === "disco" ? label.toUpperCase() : label;
  };

  if (!isEditable) {
    const currentOpt = options.find(o => o._id === value);
    return (
      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
        type === 'status' ? 'bg-blue-50 text-blue-700 border border-blue-100' : 'text-gray-600'
      }`}>
        {currentOpt ? getLabel(currentOpt) : "-"}
      </span>
    );
  }

  return (
    <div className="relative">
      <select
        value={value}
        onChange={handleChange}
        disabled={isSaving}
        className={`appearance-none bg-gray-50 border border-gray-200 hover:border-blue-400 text-gray-700 text-xs rounded-lg px-2 py-1 pr-6 outline-none transition-all cursor-pointer min-w-[100px] ${isSaving ? "opacity-50" : ""}`}
      >
        {options.map(opt => (
          <option key={opt._id} value={opt._id}>
            {getLabel(opt)}
          </option>
        ))}
      </select>
      <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
        {isSaving ? (
          <div className="w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
        ) : (
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </div>
    </div>
  );
}

// Inline Remark Component
function InlineRemark({ 
  initialRemark, 
  meterId, 
  onSave, 
  isEditable 
}: { 
  initialRemark: string; 
  meterId: string; 
  onSave: (id: string, remark: string) => Promise<void>;
  isEditable: boolean;
}) {
  const [remark, setRemark] = useState(initialRemark);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setRemark(initialRemark);
  }, [initialRemark]);

  const handleBlur = async () => {
    if (remark === initialRemark) return;
    setIsSaving(true);
    await onSave(meterId, remark);
    setIsSaving(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      (e.target as HTMLInputElement).blur();
    }
  };

  if (!isEditable) {
    return (
      <div className="max-w-[300px] break-words whitespace-normal">
        <span className="text-gray-600 italic text-xs leading-relaxed">
          {remark || "-"}
        </span>
      </div>
    );
  }

  return (
    <div className="relative group w-full min-w-[250px] max-w-[350px]">
      <input
        type="text"
        value={remark}
        onChange={(e) => setRemark(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder="Add remark..."
        disabled={isSaving}
        className={`w-full bg-gray-50/50 border border-transparent group-hover:border-gray-200 focus:border-blue-500 focus:bg-white px-3 py-2 text-xs outline-none transition-all rounded-lg ${isSaving ? "opacity-50" : ""}`}
      />
      {isSaving && (
        <div className="absolute right-3 top-2.5">
          <div className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      )}
    </div>
  );
}

export default function MeterDashboard() {
  const [meters, setMeters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"manual" | "import">("manual");
  const [userRole, setUserRole] = useState<string | null>(null);
  
  // Analytics & Pagination states
  const [totalCount, setTotalCount] = useState(0);
  const [filteredCount, setFilteredCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [limit, setLimit] = useState(50);

  // Filter states
  const [filters, setFilters] = useState({
    statusId: "",
    modelId: "",
    discoId: "",
    batchId: "",
  });

  // Dropdown states
  const [statuses, setStatuses] = useState<DropdownOption[]>([]);
  const [models, setModels] = useState<DropdownOption[]>([]);
  const [discos, setDiscos] = useState<DropdownOption[]>([]);
  const [batches, setBatches] = useState<DropdownOption[]>([]);

  // Add and Import Form States
  const [addForm, setAddForm] = useState({
    serialNumber: "",
    modelId: "",
    statusId: "",
    discoId: "",
    batchId: "",
    warrantyStart: "",
    warrantyExpiry: "",
  });

  const [importForm, setImportForm] = useState({
    file: null as File | null,
    modelIds: [] as string[],
    statusIds: [] as string[],
    discoIds: [] as string[],
    batchIds: [] as string[],
    warrantyStart: "",
    warrantyExpiry: "",
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Headers for API calls
  const getHeaders = () => {
    const username = typeof window !== 'undefined' ? localStorage.getItem("username") || "" : "";
    return {
      "Content-Type": "application/json",
      "x-user-username": username,
    };
  };

  const getFormDataHeaders = () => {
    const username = typeof window !== 'undefined' ? localStorage.getItem("username") || "" : "";
    return {
      "x-user-username": username,
    };
  };

  // Run ONCE on mount: set user role + fetch dropdown options
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setUserRole(localStorage.getItem("username"));
    }
    fetchDropdownData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch meters whenever filters, page, or limit change
  useEffect(() => {
    fetchMeters();
  }, [filters, currentPage, limit]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchMeters = async (queryStr = "") => {
    setLoading(true);
    try {
      // Build query string from filters and search
      const params = new URLSearchParams();
      params.append("page", currentPage.toString());
      params.append("limit", limit.toString());
      if (search) params.append("search", search);
      if (filters.statusId) params.append("statusId", filters.statusId);
      if (filters.modelId) params.append("modelId", filters.modelId);
      if (filters.discoId) params.append("discoId", filters.discoId);
      if (filters.batchId) params.append("batchId", filters.batchId);
      
      const res = await fetch(`/api/meter?${params.toString()}`, { headers: getHeaders() });
      const data = await res.json();
      if (data.success) {
        console.log("[Debug] Fetched meters data:", data.data);
        setMeters(data.data);
        setTotalCount(data.totalCount || 0);
        setFilteredCount(data.filteredCount || 0);
        setTotalPages(data.totalPages || 1);
      }
    } catch (err) {
      console.error("Failed to fetch meters", err);
    }
    setLoading(false);
  };

  const fetchDropdownData = async () => {
    try {
      const [statusRes, modelRes, discoRes, batchRes] = await Promise.all([
        fetch("/api/status", { headers: getHeaders() }),
        fetch("/api/model", { headers: getHeaders() }),
        fetch("/api/disco", { headers: getHeaders() }),
        fetch("/api/batch", { headers: getHeaders() }),
      ]);
      
      const [statusData, modelData, discoData, batchData] = await Promise.all([
        statusRes.json(), modelRes.json(), discoRes.json(), batchRes.json()
      ]);

      if (statusData.success) setStatuses(statusData.data);
      if (modelData.success) setModels(modelData.data);
      if (discoData.success) setDiscos(discoData.data);
      if (batchData.success) setBatches(batchData.data);
    } catch (err) {
      console.error("Failed to fetch dropdowns", err);
    }
  };

  // Search handler
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchMeters();
  };
  const handleLimitChange = (newLimit: number) => {
    setCurrentPage(1);
    setLimit(newLimit);
  };

  const handleUpdateMeter = async (id: string, updateData: any) => {
    const stringId = id.toString();
    if (!stringId || stringId === "[object Object]") {
      console.error("[Debug] Invalid ID passed to handleUpdateMeter:", stringId);
      return;
    }

    // Optimistic Update
    setMeters(prev => prev.map(m => {
      if (m._id === stringId) {
        // Find the populated objects to keep UI consistent if IDs changed
        const newMeter = { ...m, ...updateData };
        
        // Handle ID to Object mapping for UI display
        if (updateData.statusId) newMeter.statusId = statuses.find(s => s._id === updateData.statusId);
        if (updateData.modelId) newMeter.modelId = models.find(m => m._id === updateData.modelId);
        if (updateData.discoId) newMeter.discoId = discos.find(d => d._id === updateData.discoId);
        if (updateData.batchId) newMeter.batchId = batches.find(b => b._id === updateData.batchId);
        
        return newMeter;
      }
      return m;
    }));

    try {
      const res = await fetch(`/api/meter/${stringId}`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify(updateData),
      });
      const data = await res.json();
      if (!data.success) {
        console.error("[Debug] Update failed:", data.error);
        alert("Failed to update: " + data.error);
        fetchMeters(); // Revert to server state
      } else {
        console.log("[Debug] Meter updated successfully");
      }
    } catch (err) {
      console.error("[Debug] Network error:", err);
      alert("Failed to update meter");
      fetchMeters();
    }
  };

  const clearFilters = () => {
    setFilters({
      statusId: "",
      modelId: "",
      discoId: "",
      batchId: "",
    });
    setSearch("");
    setCurrentPage(1);
  };

  // Add Meter
  const handleAddMeter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.serialNumber || !addForm.modelId || !addForm.statusId || !addForm.discoId || !addForm.batchId) {
      return alert("Please fill all required fields");
    }
    
    try {
      const res = await fetch("/api/meter", {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(addForm),
      });
      const data = await res.json();
      if (data.success) {
        setAddForm({ serialNumber: "", modelId: "", statusId: "", discoId: "", batchId: "", warrantyStart: "", warrantyExpiry: "" });
        fetchMeters();
        setIsModalOpen(false);
        alert("Meter added successfully");
      } else {
        alert("Error: " + data.error);
      }
    } catch (err) {
      alert("Failed to add meter");
    }
  };

  // Import Excel
  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const { file, modelIds, statusIds, discoIds, batchIds, warrantyStart, warrantyExpiry } = importForm;
    
    if (!file || !modelIds.length || !statusIds.length || !discoIds.length || !batchIds.length) {
      return alert("Please select a file and all attributes");
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("modelId", modelIds[0]);
    formData.append("statusId", statusIds[0]);
    formData.append("discoId", discoIds[0]);
    formData.append("batchId", batchIds[0]);
    if (warrantyStart) formData.append("warrantyStart", warrantyStart);
    if (warrantyExpiry) formData.append("warrantyExpiry", warrantyExpiry);

    try {
      const res = await fetch("/api/meter/import", {
        method: "POST",
        headers: getFormDataHeaders(),
        body: formData,
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setImportForm({ ...importForm, file: null });
        fetchMeters();
        setIsModalOpen(false);
      } else {
        alert("Error: " + data.error);
      }
    } catch (err) {
      alert("Failed to import file");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-full mx-auto space-y-6">
        {/* Analytics & Top Bar Header */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {/* Header Card */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
            <div className="bg-blue-600 p-3 rounded-xl">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Meter Dashboard</h1>
              <p className="text-sm text-gray-500 font-medium">Manage and track your meter data</p>
            </div>
          </div>

          {/* Analytics Card 1: Total */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex justify-between items-center group hover:border-blue-200 transition-colors">
            <div>
              <p className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-1">Total Meters</p>
              <h2 className="text-3xl font-black text-gray-900">{totalCount.toLocaleString()}</h2>
            </div>
            <div className="bg-blue-50 p-3 rounded-xl text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
          </div>

          {/* Analytics Card 2: Filtered */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex justify-between items-center group hover:border-green-200 transition-colors">
            <div>
              <p className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-1">Filtered Results</p>
              <h2 className="text-3xl font-black text-gray-900">{filteredCount.toLocaleString()}</h2>
            </div>
            <div className="bg-green-50 p-3 rounded-xl text-green-600 group-hover:bg-green-600 group-hover:text-white transition-all">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
          <div className="flex flex-col xl:flex-row gap-4 items-end">
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full">
              <div className="relative z-40">
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 ml-1">Status</label>
                <MultiSelectDropdown
                  options={statuses}
                  selectedIds={filters.statusId ? [filters.statusId] : []}
                  onChange={(ids) => setFilters({ ...filters, statusId: ids[0] || "" })}
                  placeholder="All Statuses"
                  type="status"
                  singleSelect={true}
                  onRefresh={fetchDropdownData}
                />
              </div>
              <div className="relative z-30">
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 ml-1">Model</label>
                <MultiSelectDropdown
                  options={models}
                  selectedIds={filters.modelId ? [filters.modelId] : []}
                  onChange={(ids) => setFilters({ ...filters, modelId: ids[0] || "" })}
                  placeholder="All Models"
                  type="model"
                  singleSelect={true}
                  onRefresh={fetchDropdownData}
                />
              </div>
              <div className="relative z-20">
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 ml-1">Disco</label>
                <MultiSelectDropdown
                  options={discos}
                  selectedIds={filters.discoId ? [filters.discoId] : []}
                  onChange={(ids) => setFilters({ ...filters, discoId: ids[0] || "" })}
                  placeholder="All Discos"
                  type="disco"
                  singleSelect={true}
                  onRefresh={fetchDropdownData}
                />
              </div>
              <div className="relative z-10">
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 ml-1">Project / Batch No.</label>
                <MultiSelectDropdown
                  options={batches}
                  selectedIds={filters.batchId ? [filters.batchId] : []}
                  onChange={(ids) => setFilters({ ...filters, batchId: ids[0] || "" })}
                  placeholder="All Projects / Batches"
                  type="batch"
                  singleSelect={true}
                  discoIdForBatch={filters.discoId}
                  onRefresh={fetchDropdownData}
                />
              </div>
            </div>

            <div className="flex gap-2 w-full xl:w-auto">
              <form onSubmit={handleSearch} className="relative flex-1 xl:w-64">
                <input
                  type="text"
                  placeholder="Search serial..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all outline-none text-sm"
                />
                <svg className="w-4 h-4 text-gray-400 absolute left-3 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </form>
              <button 
                onClick={clearFilters}
                className="px-4 py-2.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all font-bold text-sm whitespace-nowrap border border-transparent hover:border-red-100"
              >
                Clear Filters
              </button>
              {userRole !== "admin" && (
                <a
                  href="/templates/empty-serial-template.csv"
                  download
                  className="px-4 py-2.5 bg-white text-blue-600 border border-blue-200 rounded-xl font-bold text-sm hover:bg-blue-50 hover:border-blue-300 transition-all flex items-center gap-2 whitespace-nowrap shadow-sm"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Download Template
                </a>
              )}
              {userRole === "meter" && (
                <button 
                  onClick={() => setIsModalOpen(true)}
                  className="bg-blue-600 text-white px-6 py-2.5 rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all flex items-center gap-2 whitespace-nowrap"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                  </svg>
                  Add Meter
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Data Table Container */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50/50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Serial Number</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Disco</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Model</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Project / Batch No.</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Warranty Start</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Warranty Expiry</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider w-[300px] min-w-[250px]">Remark</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-gray-500 font-medium">Loading meters...</span>
                      </div>
                    </td>
                  </tr>
                ) : meters.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center">
                      <div className="flex flex-col items-center gap-2 text-gray-400">
                        <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                        </svg>
                        <span className="font-medium">No meters found.</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  meters.map((meter) => (
                    <tr key={meter._id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">{meter.serialNumber}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <InlineDropdown
                          value={meter.discoId?._id || meter.discoId}
                          options={discos}
                          onSave={(val) => handleUpdateMeter(meter._id, { discoId: val })}
                          isEditable={userRole === "meter"}
                          type="disco"
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <InlineDropdown
                          value={meter.modelId?._id || meter.modelId}
                          options={models}
                          onSave={(val) => handleUpdateMeter(meter._id, { modelId: val })}
                          isEditable={userRole === "meter"}
                          type="model"
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <InlineDropdown
                          value={meter.batchId?._id || meter.batchId}
                          options={batches}
                          onSave={(val) => handleUpdateMeter(meter._id, { batchId: val })}
                          isEditable={userRole === "meter"}
                          type="batch"
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 font-medium">
                        {meter.warrantyStart ? new Date(meter.warrantyStart).toISOString().split('T')[0] : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        {meter.warrantyExpiry ? (
                          <div className={`flex items-center gap-1.5 ${new Date(meter.warrantyExpiry) < new Date() ? "text-red-600 font-bold" : "text-gray-600"}`}>
                            {new Date(meter.warrantyExpiry) < new Date() && (
                              <svg className="w-4 h-4 text-red-500 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                              </svg>
                            )}
                            {new Date(meter.warrantyExpiry).toISOString().split('T')[0]}
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <InlineDropdown
                          value={meter.statusId?._id || meter.statusId}
                          options={statuses}
                          onSave={(val) => handleUpdateMeter(meter._id, { statusId: val })}
                          isEditable={userRole === "meter"}
                          type="status"
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <InlineRemark
                          initialRemark={meter.remark || ""}
                          meterId={meter._id}
                          onSave={(id, remark) => handleUpdateMeter(id, { remark })}
                          isEditable={userRole === "meter"}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="px-6 py-4 bg-gray-50/50 border-t border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">Rows per page:</span>
                <select
                  value={limit}
                  onChange={(e) => handleLimitChange(Number(e.target.value))}
                  className="bg-white border border-gray-200 rounded-lg px-2 py-1.5 text-sm font-medium text-gray-700 outline-none hover:border-gray-300 transition-all cursor-pointer shadow-sm"
                >
                  <option value={10}>10</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={200}>200</option>
                </select>
              </div>
              <div className="text-sm text-gray-500">
                Showing page <span className="font-medium text-gray-900">{currentPage}</span> of <span className="font-medium text-gray-900">{totalPages}</span>
                <span className="mx-2">•</span>
                <span className="font-medium text-gray-900">{filteredCount}</span> results found
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1 || loading}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
              >
                Previous
              </button>
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages || loading}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add Meter Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm transition-opacity" 
            onClick={() => setIsModalOpen(false)}
          ></div>

          {/* Modal Content */}
          <div 
            className="relative bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden transform transition-all border border-gray-100 flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-white shrink-0">
              <h3 className="text-xl font-bold text-gray-900">Add New Meter</h3>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-2 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-100 bg-gray-50/50 p-1 m-4 rounded-xl shrink-0">
              <button 
                type="button"
                onClick={() => setActiveTab("manual")}
                className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all ${activeTab === "manual" ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
              >
                Manual Entry
              </button>
              <button 
                type="button"
                onClick={() => setActiveTab("import")}
                className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all ${activeTab === "import" ? "bg-white text-blue-600 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
              >
                Import CSV
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="px-6 pb-8 overflow-y-auto custom-scrollbar">
              {activeTab === "manual" ? (
                <form onSubmit={handleAddMeter} className="space-y-5">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1.5">Serial Number</label>
                    <input 
                      required 
                      type="text" 
                      value={addForm.serialNumber} 
                      onChange={e => setAddForm({...addForm, serialNumber: e.target.value})} 
                      placeholder="Enter meter serial number"
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="relative z-[60]">
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Status</label>
                      <MultiSelectDropdown
                        options={statuses}
                        selectedIds={addForm.statusId ? [addForm.statusId] : []}
                        onChange={(ids) => setAddForm({ ...addForm, statusId: ids[0] || "" })}
                        placeholder="Select Status"
                        type="status"
                        onRefresh={fetchDropdownData}
                        singleSelect={true}
                      />
                    </div>
                    <div className="relative z-[50]">
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Model</label>
                      <MultiSelectDropdown
                        options={models}
                        selectedIds={addForm.modelId ? [addForm.modelId] : []}
                        onChange={(ids) => setAddForm({ ...addForm, modelId: ids[0] || "" })}
                        placeholder="Select Model"
                        type="model"
                        onRefresh={fetchDropdownData}
                        singleSelect={true}
                      />
                    </div>
                    <div className="relative z-[40]">
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Disco</label>
                      <MultiSelectDropdown
                        options={discos}
                        selectedIds={addForm.discoId ? [addForm.discoId] : []}
                        onChange={(ids) => setAddForm({ ...addForm, discoId: ids[0] || "" })}
                        placeholder="Select Disco"
                        type="disco"
                        onRefresh={fetchDropdownData}
                        singleSelect={true}
                      />
                    </div>
                    <div className="relative z-[30]">
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Project / Batch No.</label>
                      <MultiSelectDropdown
                        options={batches}
                        selectedIds={addForm.batchId ? [addForm.batchId] : []}
                        onChange={(ids) => setAddForm({ ...addForm, batchId: ids[0] || "" })}
                        placeholder="Select Project / Batch"
                        type="batch"
                        onRefresh={fetchDropdownData}
                        discoIdForBatch={addForm.discoId}
                        singleSelect={true}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Warranty Start</label>
                      <input
                        type="date"
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all outline-none"
                        value={addForm.warrantyStart}
                        onChange={(e) => setAddForm({ ...addForm, warrantyStart: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Warranty Expiry</label>
                      <input
                        type="date"
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all outline-none"
                        value={addForm.warrantyExpiry}
                        onChange={(e) => setAddForm({ ...addForm, warrantyExpiry: e.target.value })}
                      />
                    </div>
                  </div>

                  <button 
                    type="submit" 
                    className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all mt-4"
                  >
                    Create Meter
                  </button>
                </form>
              ) : (
                <form onSubmit={handleImport} className="space-y-6">
                  {/* Template Download Section */}
                  <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="bg-blue-100 p-2 rounded-lg text-blue-600">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900">Import Template</p>
                        <p className="text-[11px] text-gray-500">Download the empty CSV to fill serial numbers</p>
                      </div>
                    </div>
                    <a
                      href="/templates/empty-serial-template.csv"
                      download
                      className="bg-white text-blue-600 border border-blue-200 px-4 py-2 rounded-lg text-xs font-bold hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-all shadow-sm flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      Download Template
                    </a>
                  </div>

                  <div 
                    className="border-2 border-dashed border-gray-200 rounded-2xl p-8 text-center bg-gray-50/50 hover:bg-gray-50 transition-colors cursor-pointer group" 
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <input 
                      type="file" 
                      accept=".csv"
                      ref={fileInputRef}
                      onChange={e => setImportForm({...importForm, file: e.target.files ? e.target.files[0] : null})} 
                      className="hidden"
                    />
                    <div className="flex flex-col items-center gap-2">
                      <div className="bg-blue-100 p-3 rounded-full text-blue-600 group-hover:scale-110 transition-transform">
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                        </svg>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-gray-700">
                          {importForm.file ? importForm.file.name : "Click to upload or drag and drop"}
                        </p>
                        <p className="text-xs text-gray-500">CSV files only</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 relative z-10">
                    <div className="flex flex-col gap-1.5 relative z-[60]">
                      <label className="text-sm font-bold text-gray-700">Status</label>
                      <MultiSelectDropdown
                        options={statuses}
                        selectedIds={importForm.statusIds}
                        onChange={(ids) => setImportForm({ ...importForm, statusIds: ids })}
                        placeholder="Select Status"
                        type="status"
                        onRefresh={fetchDropdownData}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 relative z-[50]">
                      <label className="text-sm font-bold text-gray-700">Model</label>
                      <MultiSelectDropdown
                        options={models}
                        selectedIds={importForm.modelIds}
                        onChange={(ids) => setImportForm({ ...importForm, modelIds: ids })}
                        placeholder="Select Model"
                        type="model"
                        onRefresh={fetchDropdownData}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 relative z-[40]">
                      <label className="text-sm font-bold text-gray-700">Disco</label>
                      <MultiSelectDropdown
                        options={discos}
                        selectedIds={importForm.discoIds}
                        onChange={(ids) => setImportForm({ ...importForm, discoIds: ids })}
                        placeholder="Select Disco"
                        type="disco"
                        onRefresh={fetchDropdownData}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 relative z-[30]">
                      <label className="text-sm font-bold text-gray-700">Batch</label>
                      <MultiSelectDropdown
                        options={batches}
                        selectedIds={importForm.batchIds}
                        onChange={(ids) => setImportForm({ ...importForm, batchIds: ids })}
                        placeholder="Select Batch"
                        type="batch"
                        onRefresh={fetchDropdownData}
                        discoIdForBatch={importForm.discoIds[0]}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Warranty Start</label>
                      <input
                        type="date"
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all outline-none"
                        value={importForm.warrantyStart}
                        onChange={(e) => setImportForm({ ...importForm, warrantyStart: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1.5">Warranty Expiry</label>
                      <input
                        type="date"
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all outline-none"
                        value={importForm.warrantyExpiry}
                        onChange={(e) => setImportForm({ ...importForm, warrantyExpiry: e.target.value })}
                      />
                    </div>
                  </div>

                  <button 
                    type="submit" 
                    className="w-full bg-green-600 text-white font-bold py-3 rounded-xl hover:bg-green-700 shadow-lg shadow-green-200 transition-all mt-4"
                  >
                    Upload & Import
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
