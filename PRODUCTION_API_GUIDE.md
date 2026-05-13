# 🚀 Complete Meter Management System - Production Ready API

## Overview

This is a **production-level** meter management backend with:
- ✅ Pagination & Search
- ✅ Excel import with bulk operations
- ✅ Duplicate handling (skip instead of fail)
- ✅ Database indexes for performance
- ✅ Service layer for clean code
- ✅ Comprehensive error handling
- ✅ Full CRUD operations

---

## API Endpoints Reference

### METER ENDPOINTS

#### 1. Get All Meters with Pagination
```bash
GET /api/meter?page=1&limit=50
```

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Results per page (default: 50, max: 1000)
- `search` (optional): Search by serial number (case-insensitive)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "_id": "...",
      "serialNumber": "SM300-001",
      "modelId": { "_id": "...", "name": "sm300", "label": "Smart Meter 300" },
      "statusId": { "_id": "...", "name": "active", "label": "Active" },
      "discoId": { "_id": "...", "name": "nepa" },
      "batchId": { "_id": "...", "batchCode": "BATCH_001" },
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ],
  "pagination": {
    "total": 150,
    "page": 1,
    "limit": 50,
    "pages": 3
  }
}
```

---

#### 2. Search Meters by Serial Number
```bash
GET /api/meter?search=SM300&page=1&limit=50
```

**Features:**
- Case-insensitive regex search
- Works with pagination
- Returns all populated fields

**Example:**
```bash
GET /api/meter?search=nepa001
```

---

#### 3. Get Single Meter by ID
```bash
GET /api/meter/507f1f77bcf86cd799439015
```

**Response:**
```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439015",
    "serialNumber": "SM300-001",
    "modelId": { ... fully populated ... },
    "statusId": { ... fully populated ... },
    "discoId": { ... fully populated ... },
    "batchId": { ... fully populated ... }
  }
}
```

**Error Responses:**
- `404` - Meter not found
- `400` - Invalid meter ID

---

#### 4. Create Single Meter
```bash
POST /api/meter
Content-Type: application/json

{
  "serialNumber": "SM300-002",
  "modelId": "507f1f77bcf86cd799439011",
  "statusId": "507f1f77bcf86cd799439010",
  "discoId": "507f1f77bcf86cd799439013",
  "batchId": "507f1f77bcf86cd799439014",
  "warehouseReceipt": "WR-2024-002",
  "reason": "Initial supply",
  "warrantyStart": "2024-01-15T00:00:00Z",
  "warrantyEnd": "2026-01-15T00:00:00Z",
  "remark": "Additional meter"
}
```

**Required Fields:**
- serialNumber
- modelId
- statusId
- discoId
- batchId

**Optional Fields:**
- warehouseReceipt
- reason
- warrantyStart
- warrantyEnd
- remark

**Response:** `201 Created` with populated meter

**Error Responses:**
- `400` - Missing required fields
- `409` - Duplicate serial number

---

#### 5. Delete Meter by ID
```bash
DELETE /api/meter/507f1f77bcf86cd799439015
```

**Response:**
```json
{
  "success": true,
  "data": { ... deleted meter ... },
  "message": "Meter deleted successfully"
}
```

**Error Responses:**
- `404` - Meter not found
- `400` - Invalid meter ID

---

#### 6. Import Meters from Excel ⭐ (CRITICAL FEATURE)
```bash
POST /api/meter/import
Content-Type: multipart/form-data

file: [Excel file]
modelId: "507f1f77bcf86cd799439011"
statusId: "507f1f77bcf86cd799439010"
discoId: "507f1f77bcf86cd799439013"
batchId: "507f1f77bcf86cd799439014"
```

**File Format Requirements:**
- Excel (.xlsx, .xls) or CSV (.csv)
- Serial numbers in **first column**
- One serial number per row
- Can have header row (will be skipped if not a valid serial number)

**Example Excel File:**
```
Serial Number
SM300-001
SM300-002
SM300-003
SM300-004
```

**Response:**
```json
{
  "success": true,
  "data": {
    "totalProcessed": 4,
    "inserted": 4,
    "skipped": 0,
    "duplicateSerialNumbers": []
  },
  "message": "Import completed: 4 inserted, 0 skipped"
}
```

**Example with Duplicates:**
```json
{
  "success": true,
  "data": {
    "totalProcessed": 5,
    "inserted": 3,
    "skipped": 2,
    "duplicateSerialNumbers": ["SM300-001", "SM300-002"]
  },
  "message": "Import completed: 3 inserted, 2 skipped"
}
```

**Key Features:**
- ✅ Bulk insert optimization
- ✅ Skips duplicates instead of failing
- ✅ `ordered: false` - processes all valid records
- ✅ Returns detailed counts
- ✅ Supports .xlsx, .xls, .csv formats
- ✅ All meters get same modelId, statusId, discoId, batchId

**Error Responses:**
- `400` - Missing file or IDs
- `400` - Invalid file type
- `400` - No valid serial numbers

---

### BATCH ENDPOINTS

#### Get All Batches (with optional Disco filter)
```bash
# Get all batches
GET /api/batch

# Get batches for specific disco
GET /api/batch?discoId=507f1f77bcf86cd799439013&page=1&limit=50
```

**Query Parameters:**
- `discoId` (optional): Filter by disco
- `page` (optional): Page number (default: 1)
- `limit` (optional): Results per page (default: 50)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439014",
      "batchCode": "BATCH_001",
      "discoId": {
        "_id": "507f1f77bcf86cd799439013",
        "name": "nepa"
      },
      "mfgYear": 2024
    }
  ],
  "pagination": {
    "total": 10,
    "page": 1,
    "limit": 50,
    "pages": 1
  }
}
```

---

#### Create Batch
```bash
POST /api/batch

{
  "batchCode": "BATCH_002",
  "discoId": "507f1f77bcf86cd799439013",
  "mfgYear": 2024
}
```

---

### STATUS, MODEL, DISCO ENDPOINTS

#### Get All Options
```bash
GET /api/status
GET /api/model
GET /api/disco
```

#### Create New Option
```bash
POST /api/status
{
  "name": "inactive",
  "label": "Inactive"
}

POST /api/model
{
  "name": "sm200",
  "label": "Smart Meter 200"
}

POST /api/disco
{
  "name": "ekedc"
}
```

---

## HTTP Status Codes Reference

| Code | Meaning | When Used |
|------|---------|-----------|
| 200 | OK | Successful GET/DELETE |
| 201 | Created | Successful POST |
| 400 | Bad Request | Invalid input, missing fields |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate serial number or batch code |
| 500 | Server Error | Database or processing error |

---

## Complete Example: End-to-End Workflow

### Step 1: Create Base Data
```bash
# Create Status
curl -X POST http://localhost:3000/api/status \
  -H "Content-Type: application/json" \
  -d '{"name":"active","label":"Active"}'
# Response: statusId = 111

# Create Model
curl -X POST http://localhost:3000/api/model \
  -H "Content-Type: application/json" \
  -d '{"name":"sm300","label":"Smart Meter 300"}'
# Response: modelId = 222

# Create Disco
curl -X POST http://localhost:3000/api/disco \
  -H "Content-Type: application/json" \
  -d '{"name":"nepa"}'
# Response: discoId = 333
```

### Step 2: Create Batch
```bash
curl -X POST http://localhost:3000/api/batch \
  -H "Content-Type: application/json" \
  -d '{
    "batchCode":"BATCH_2024_Q1",
    "discoId":"333",
    "mfgYear":2024
  }'
# Response: batchId = 444
```

### Step 3: Import 1000 Meters from Excel
```bash
curl -X POST http://localhost:3000/api/meter/import \
  -F "file=@meters.xlsx" \
  -F "modelId=222" \
  -F "statusId=111" \
  -F "discoId=333" \
  -F "batchId=444"
# Response: 1000 inserted, 0 skipped ✅
```

### Step 4: View All Imported Meters
```bash
curl http://localhost:3000/api/meter?page=1&limit=50
# Returns page 1 of meters with all populated fields
```

### Step 5: Search for Specific Meters
```bash
curl "http://localhost:3000/api/meter?search=SM300-001&page=1"
# Returns all meters matching "SM300-001"
```

### Step 6: Get Single Meter Details
```bash
curl http://localhost:3000/api/meter/507f1f77bcf86cd799439015
# Returns fully populated meter with all references
```

### Step 7: Delete if Needed
```bash
curl -X DELETE http://localhost:3000/api/meter/507f1f77bcf86cd799439015
# Returns deleted meter
```

---

## Frontend Usage Example

### React Hook for Fetching Meters with Pagination
```typescript
import { useState, useEffect } from "react";

export function MetersList() {
  const [meters, setMeters] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const fetchMeters = async () => {
      const query = new URLSearchParams({
        page: page.toString(),
        limit: "50",
        ...(search && { search }),
      });

      const response = await fetch(`/api/meter?${query}`);
      const result = await response.json();

      if (result.success) {
        setMeters(result.data);
        setTotalPages(result.pagination.pages);
      }
    };

    fetchMeters();
  }, [page, search]);

  return (
    <div>
      <input
        type="text"
        placeholder="Search serial number..."
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />

      <table>
        <thead>
          <tr>
            <th>Serial Number</th>
            <th>Model</th>
            <th>Status</th>
            <th>Disco</th>
          </tr>
        </thead>
        <tbody>
          {meters.map((meter) => (
            <tr key={meter._id}>
              <td>{meter.serialNumber}</td>
              <td>{meter.modelId?.label}</td>
              <td>{meter.statusId?.label}</td>
              <td>{meter.discoId?.name}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div>
        {Array.from({ length: totalPages }, (_, i) => (
          <button
            key={i + 1}
            onClick={() => setPage(i + 1)}
            disabled={page === i + 1}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
```

### React Component for Excel Import
```typescript
import { useState } from "react";

export function MeterImport({ modelId, statusId, discoId, batchId }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const handleImport = async (e) => {
    e.preventDefault();
    if (!file) return;

    setLoading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("modelId", modelId);
    formData.append("statusId", statusId);
    formData.append("discoId", discoId);
    formData.append("batchId", batchId);

    try {
      const response = await fetch("/api/meter/import", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();
      setResult(result);
    } catch (error) {
      setResult({ success: false, error: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleImport}>
      <input
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => setFile(e.target.files?.[0] || null)}
        required
      />
      <button type="submit" disabled={!file || loading}>
        {loading ? "Importing..." : "Import"}
      </button>

      {result && (
        <div>
          {result.success ? (
            <p style={{ color: "green" }}>
              ✅ {result.data.inserted} meters imported, {result.data.skipped}{" "}
              skipped
            </p>
          ) : (
            <p style={{ color: "red" }}>❌ {result.error}</p>
          )}
        </div>
      )}
    </form>
  );
}
```

---

## Performance Optimization

### Database Indexes
All the following indexes are created automatically:
- `serialNumber` (unique) - Fast lookup and prevents duplicates
- `statusId` - Filter by status
- `modelId` - Filter by model
- `discoId` - Filter by disco
- `batchId` - Filter by batch
- `createdAt` (desc) - Sort by creation date

### Pagination Limits
- **Default:** 50 results per page
- **Maximum:** 1000 results per page
- Prevents memory overflow on large imports

### Bulk Insert Optimization
- Uses `insertMany` with `ordered: false`
- Processes all valid records even if some fail
- Skips duplicates automatically

---

## Error Handling Guide

### Common Errors and Solutions

**404 - Meter not found**
```json
{
  "success": false,
  "error": "Meter not found"
}
```
Solution: Check the meter ID exists in database

**409 - Duplicate serial number**
```json
{
  "success": false,
  "error": "Meter with serial number \"SM300-001\" already exists"
}
```
Solution: Use different serial number or import with skip duplicates feature

**400 - Invalid ObjectId**
```json
{
  "success": false,
  "error": "Invalid modelId"
}
```
Solution: Ensure modelId, statusId, discoId, batchId are valid MongoDB ObjectIds

**400 - No valid serial numbers**
```json
{
  "success": false,
  "error": "No valid serial numbers found in the file"
}
```
Solution: Check Excel file has data in first column

---

## Testing the APIs

### Using curl

```bash
# Test 1: Get all meters (first 50)
curl http://localhost:3000/api/meter

# Test 2: Get meters with pagination
curl "http://localhost:3000/api/meter?page=2&limit=25"

# Test 3: Search meters
curl "http://localhost:3000/api/meter?search=SM300&page=1"

# Test 4: Create single meter
curl -X POST http://localhost:3000/api/meter \
  -H "Content-Type: application/json" \
  -d @meter-payload.json

# Test 5: Get single meter
curl http://localhost:3000/api/meter/[ID]

# Test 6: Delete meter
curl -X DELETE http://localhost:3000/api/meter/[ID]

# Test 7: Get batches for disco
curl "http://localhost:3000/api/batch?discoId=[DISCO_ID]"

# Test 8: Import from Excel
curl -X POST http://localhost:3000/api/meter/import \
  -F "file=@meters.xlsx" \
  -F "modelId=[ID]" \
  -F "statusId=[ID]" \
  -F "discoId=[ID]" \
  -F "batchId=[ID]"
```

---

## Architecture

### Service Layer (`lib/services/`)
- `meterService.ts` - All meter business logic
- `batchService.ts` - Batch operations

### API Routes (`app/api/`)
- Clean, thin routes that call services
- Consistent error handling
- Input validation

### Models (`lib/models/`)
- Mongoose schemas with indexes
- Type definitions
- Safe model exports

---

## Production Checklist

- [x] Database indexes created
- [x] Pagination implemented
- [x] Search functionality
- [x] Excel import with bulk insert
- [x] Duplicate handling
- [x] Error responses
- [x] Service layer structure
- [x] Input validation
- [x] Type safety (TypeScript)
- [x] Clean code structure

**Ready for production! 🚀**
