import {
  IStatus,
  IMeterModel,
  IDisco,
  IBatch,
  IMeter,
  ApiResponse,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

/**
 * Generic fetch function with error handling
 */
async function apiFetch<T>(
  endpoint: string,
  method: "GET" | "POST" | "PUT" | "DELETE" = "GET",
  data?: unknown
): Promise<ApiResponse<T>> {
  try {
    const options: RequestInit = {
      method,
      headers: {
        "Content-Type": "application/json",
      },
    };

    if (data && (method === "POST" || method === "PUT")) {
      options.body = JSON.stringify(data);
    }

    const response = await fetch(`${API_BASE}${endpoint}`, options);
    const result = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: result.error || `HTTP ${response.status}`,
      };
    }

    return result;
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

// Status API
export const statusApi = {
  getAll: () => apiFetch<IStatus[]>("/api/status"),
  create: (data: Pick<IStatus, "name" | "label">) =>
    apiFetch<IStatus>("/api/status", "POST", data),
};

// Model API
export const modelApi = {
  getAll: () => apiFetch<IMeterModel[]>("/api/model"),
  create: (data: Pick<IMeterModel, "name" | "label">) =>
    apiFetch<IMeterModel>("/api/model", "POST", data),
};

// Disco API
export const discoApi = {
  getAll: () => apiFetch<IDisco[]>("/api/disco"),
  create: (data: Pick<IDisco, "name">) =>
    apiFetch<IDisco>("/api/disco", "POST", data),
};

// Batch API
export const batchApi = {
  getAll: () => apiFetch<IBatch[]>("/api/batch"),
  create: (data: Omit<IBatch, "_id" | "createdAt" | "updatedAt">) =>
    apiFetch<IBatch>("/api/batch", "POST", data),
};

// Meter API
export const meterApi = {
  getAll: () => apiFetch<IMeter[]>("/api/meter"),
  create: (
    data: Omit<IMeter, "_id" | "createdAt" | "updatedAt">
  ) =>
    apiFetch<IMeter>("/api/meter", "POST", data),
};
