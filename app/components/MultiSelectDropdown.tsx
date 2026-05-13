"use client";

import { useState, useRef, useEffect } from "react";

export interface DropdownOption {
  _id: string;
  name?: string;
  label?: string;
  batchCode?: string;
}

interface MultiSelectDropdownProps {
  options: DropdownOption[];
  selectedIds: string[];
  onChange: (selectedIds: string[]) => void;
  placeholder: string;
  type: "status" | "model" | "disco" | "batch";
  onRefresh: () => void;
  discoIdForBatch?: string; // Need this if creating a batch
  singleSelect?: boolean;
}

export default function MultiSelectDropdown({
  options,
  selectedIds,
  onChange,
  placeholder,
  type,
  onRefresh,
  discoIdForBatch,
  singleSelect = false,
}: MultiSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showAddNew, setShowAddNew] = useState(false);
  const [newValue, setNewValue] = useState("");
  const [newLabel, setNewLabel] = useState(""); // For status/model
  const [newExtra, setNewExtra] = useState(new Date().getFullYear()); // For batch year
  const [isAdding, setIsAdding] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setShowAddNew(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getOptionLabel = (opt: DropdownOption) => {
    let label = "";
    if (type === "batch") label = opt.batchCode || "";
    else if (type === "status" || type === "model") label = opt.label || opt.name || "";
    else label = opt.name || "";

    return type === "disco" ? label.toUpperCase() : label;
  };

  const filteredOptions = options.filter((opt) =>
    getOptionLabel(opt).toLowerCase().includes(search.toLowerCase())
  );

  const isAllSelected =
    filteredOptions.length > 0 &&
    filteredOptions.every((opt) => selectedIds.includes(opt._id));

  const handleSelectAll = () => {
    if (isAllSelected) {
      // Deselect all filtered
      const filteredIds = filteredOptions.map((o) => o._id);
      onChange(selectedIds.filter((id) => !filteredIds.includes(id)));
    } else {
      // Select all filtered
      const newSelections = new Set([...selectedIds, ...filteredOptions.map((o) => o._id)]);
      onChange(Array.from(newSelections));
    }
  };

  const toggleSelection = (id: string) => {
    if (singleSelect) {
      if (selectedIds.includes(id)) {
        onChange([]);
      } else {
        onChange([id]);
        setIsOpen(false); // Close automatically for better UX
      }
    } else {
      if (selectedIds.includes(id)) {
        onChange(selectedIds.filter((selectedId) => selectedId !== id));
      } else {
        onChange([...selectedIds, id]);
      }
    }
  };

  const getHeaders = () => {
    const username = localStorage.getItem("username") || "";
    return {
      "Content-Type": "application/json",
      "x-user-username": username,
    };
  };

  const handleAddNew = async () => {
    if (!newValue.trim()) return;

    setIsAdding(true);
    let payload: any = { name: newValue.trim() };
    if (type === "status" || type === "model") {
      payload.label = newLabel.trim() || newValue.trim();
    }
    if (type === "batch") {
      payload = {
        batchCode: newValue.trim(),
        discoId: discoIdForBatch,
        mfgYear: newExtra,
      };
      if (!discoIdForBatch) {
        alert("Please select a Disco first before creating a batch");
        setIsAdding(false);
        return;
      }
    }

    try {
      const res = await fetch(`/api/${type}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setNewValue("");
        setNewLabel("");
        setShowAddNew(false);
        onRefresh();
        // Auto-select the newly created item
        if (singleSelect) {
          onChange([data.data._id]);
          setIsOpen(false);
        } else {
          onChange([...selectedIds, data.data._id]);
        }
      } else {
        alert("Error: " + data.error);
      }
    } catch (err) {
      alert(`Failed to add new ${type}`);
    } finally {
      setIsAdding(false);
    }
  };

  const selectedLabels = selectedIds
    .map((id) => {
      const opt = options.find((o) => o._id === id);
      return opt ? getOptionLabel(opt) : "";
    })
    .filter(Boolean);

  return (
    <div className="relative w-full" ref={dropdownRef}>
      {/* Trigger */}
      <div
        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 bg-white cursor-pointer min-h-[38px] flex items-center justify-between"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className={selectedLabels.length === 0 ? "text-gray-500" : "text-gray-900 truncate"}>
          {selectedLabels.length === 0
            ? placeholder
            : selectedLabels.length > 2
            ? `${selectedLabels.length} items selected`
            : selectedLabels.join(", ")}
        </span>
        <svg
          className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-lg animate-in fade-in zoom-in-95 duration-100">
          {/* Search Input */}
          <div className="p-2 border-b border-gray-100">
            <input
              type="text"
              className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Options List */}
          <div className="max-h-60 overflow-y-auto p-1">
            {!singleSelect && filteredOptions.length > 0 && (
              <label className="flex items-center px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded cursor-pointer group">
                <input
                  type="checkbox"
                  className="w-4 h-4 mr-3 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  checked={isAllSelected}
                  onChange={handleSelectAll}
                />
                <span className="font-semibold text-gray-900 group-hover:text-blue-600">Select All</span>
              </label>
            )}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-gray-500 text-center">No options found</div>
            ) : (
              filteredOptions.map((opt) => (
                <label
                  key={opt._id}
                  className="flex items-center px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded cursor-pointer"
                >
                  <input
                    type="checkbox"
                    className="w-4 h-4 mr-3 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    checked={selectedIds.includes(opt._id)}
                    onChange={() => toggleSelection(opt._id)}
                  />
                  <span>{getOptionLabel(opt)}</span>
                </label>
              ))
            )}
          </div>

          {/* Add New Button / Form */}
          <div className="border-t border-gray-100 p-2 bg-gray-50 rounded-b-md">
            {!showAddNew ? (
              <button
                type="button"
                className="w-full flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
                onClick={() => setShowAddNew(true)}
              >
                <span>➕</span> Add New
              </button>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-col gap-2">
                  <input
                    type="text"
                    placeholder={type === "batch" ? "Batch Code" : "Name"}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                  />
                  {(type === "status" || type === "model") && (
                    <input
                      type="text"
                      placeholder="Label (optional)"
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                    />
                  )}
                  {type === "batch" && (
                    <input
                      type="number"
                      placeholder="Manufacturing Year"
                      className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                      value={newExtra}
                      onChange={(e) => setNewExtra(parseInt(e.target.value))}
                    />
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleAddNew}
                    disabled={isAdding}
                    className="flex-1 bg-blue-600 text-white px-2 py-1.5 text-sm rounded hover:bg-blue-700 disabled:opacity-50"
                  >
                    {isAdding ? "Adding..." : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddNew(false);
                      setNewValue("");
                      setNewLabel("");
                    }}
                    className="flex-1 bg-gray-200 text-gray-700 px-2 py-1.5 text-sm rounded hover:bg-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
