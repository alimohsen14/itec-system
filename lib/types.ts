// API Response type
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Collections Types
export interface IStatus {
  _id?: string;
  name: string;
  label: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IMeterModel {
  _id?: string;
  name: string;
  label: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IDisco {
  _id?: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IBatch {
  _id?: string;
  batchCode: string;
  discoId: string | IDisco;
  mfgYear: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface IMeter {
  _id?: string;
  serialNumber: string;
  modelId: string | IMeterModel;
  statusId: string | IStatus;
  discoId: string | IDisco;
  batchId: string | IBatch;
  warehouseReceipt?: string;
  reason?: string;
  warrantyStart?: string;
  warrantyEnd?: string;
  remark?: string;
  createdAt?: string;
  updatedAt?: string;
}
