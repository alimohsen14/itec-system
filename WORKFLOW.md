# 🔄 Meter Management System Workflow

## Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                  METER MANAGEMENT WORKFLOW                   │
└─────────────────────────────────────────────────────────────┘

Step 1: Create Base Options (Dropdowns)
├─ Status            (e.g., Active, Inactive)
├─ Model             (e.g., SM300, SM200)
└─ Disco             (e.g., NEPA, EKEDC)
        ↓
Step 2: Create Batch
├─ Link to Disco (from Step 1)
├─ Add batch code & manufacturing year
└─ Returns: Batch ID
        ↓
Step 3: Create Meter
├─ Link to Model (from Step 1)
├─ Link to Status (from Step 1)
├─ Link to Disco (from Step 1)
├─ Link to Batch (from Step 2)
├─ Add other meter details
└─ Returns: Complete meter with all populated references
```

---

## Step-by-Step Process

### **Phase 1: Setup Dropdown Options** (One-time or as needed)

#### Step 1.1: Create Statuses
```bash
POST /api/status
{
  "name": "active",
  "label": "Active"
}
```
**Response:**
```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "active",
    "label": "Active"
  }
}
```
**Copy the `_id`** → Use for meter creation

---

#### Step 1.2: Create More Statuses (optional)
```bash
POST /api/status
{
  "name": "inactive",
  "label": "Inactive"
}

POST /api/status
{
  "name": "faulty",
  "label": "Faulty"
}
```

---

#### Step 1.3: Create Models
```bash
POST /api/model
{
  "name": "sm300",
  "label": "Smart Meter 300"
}

POST /api/model
{
  "name": "sm200",
  "label": "Smart Meter 200"
}
```
**Copy each `_id`** → Use for meter creation

---

#### Step 1.4: Create Discos
```bash
POST /api/disco
{
  "name": "nepa"
}

POST /api/disco
{
  "name": "ekedc"
}
```
**Copy each `_id`** → Use for batch and meter creation

---

### **Phase 2: Create Batch** (Before creating meters)

#### Step 2.1: Create Batch
```bash
POST /api/batch
{
  "batchCode": "BATCH_001",
  "discoId": "507f1f77bcf86cd799439013",    ← From Step 1.4
  "mfgYear": 2024
}
```
**Response:**
```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439014",
    "batchCode": "BATCH_001",
    "discoId": {
      "_id": "507f1f77bcf86cd799439013",
      "name": "nepa"
    },
    "mfgYear": 2024
  }
}
```
**Copy the `_id`** → Use for meter creation

---

### **Phase 3: Create Meters** (Main workflow)

#### Step 3.1: Create Single Meter
```bash
POST /api/meter
{
  "serialNumber": "SM300-001",
  "modelId": "507f1f77bcf86cd799439011",     ← From Step 1.3
  "statusId": "507f1f77bcf86cd799439010",    ← From Step 1.1
  "discoId": "507f1f77bcf86cd799439013",     ← From Step 1.4
  "batchId": "507f1f77bcf86cd799439014",     ← From Step 2.1
  "warehouseReceipt": "WR-2024-001",
  "reason": "Initial supply",
  "warrantyStart": "2024-01-15T00:00:00Z",
  "warrantyEnd": "2026-01-15T00:00:00Z",
  "remark": "Complete meter set"
}
```

**Response (Fully Populated):**
```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439015",
    "serialNumber": "SM300-001",
    "modelId": {
      "_id": "507f1f77bcf86cd799439011",
      "name": "sm300",
      "label": "Smart Meter 300"
    },
    "statusId": {
      "_id": "507f1f77bcf86cd799439010",
      "name": "active",
      "label": "Active"
    },
    "discoId": {
      "_id": "507f1f77bcf86cd799439013",
      "name": "nepa"
    },
    "batchId": {
      "_id": "507f1f77bcf86cd799439014",
      "batchCode": "BATCH_001",
      "mfgYear": 2024
    },
    "warehouseReceipt": "WR-2024-001",
    "reason": "Initial supply",
    "warrantyStart": "2024-01-15T00:00:00Z",
    "warrantyEnd": "2026-01-15T00:00:00Z",
    "remark": "Complete meter set",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

---

#### Step 3.2: Create Multiple Meters (Bulk)
```bash
# Just repeat Step 3.1 with different serial numbers
POST /api/meter
{
  "serialNumber": "SM300-002",
  "modelId": "507f1f77bcf86cd799439011",
  "statusId": "507f1f77bcf86cd799439010",
  "discoId": "507f1f77bcf86cd799439013",
  "batchId": "507f1f77bcf86cd799439014",
  "warehouseReceipt": "WR-2024-002",
  "reason": "Initial supply"
}
```

---

### **Phase 4: Retrieve Data**

#### Step 4.1: Get All Statuses
```bash
GET /api/status
```
**Response:**
```json
{
  "success": true,
  "data": [
    { "_id": "...", "name": "active", "label": "Active" },
    { "_id": "...", "name": "inactive", "label": "Inactive" }
  ]
}
```

---

#### Step 4.2: Get All Models
```bash
GET /api/model
```

---

#### Step 4.3: Get All Discos
```bash
GET /api/disco
```

---

#### Step 4.4: Get All Meters
```bash
GET /api/meter
```
**Response:** All meters with populated references

---

#### Step 4.5: Get All Batches
```bash
GET /api/batch
```

---

## Frontend Implementation Flow

### Example 1: Form to Create Meter

```typescript
import { statusApi, modelApi, discoApi, batchApi, meterApi } from "@/lib/api";

export default function CreateMeterForm() {
  const [statuses, setStatuses] = useState([]);
  const [models, setModels] = useState([]);
  const [discos, setDiscos] = useState([]);
  const [batches, setBatches] = useState([]);

  // Load dropdown options on component mount
  useEffect(() => {
    async function loadOptions() {
      const [statusesRes, modelsRes, discosRes, batchesRes] = await Promise.all([
        statusApi.getAll(),
        modelApi.getAll(),
        discoApi.getAll(),
        batchApi.getAll(),
      ]);

      if (statusesRes.success) setStatuses(statusesRes.data);
      if (modelsRes.success) setModels(modelsRes.data);
      if (discosRes.success) setDiscos(discosRes.data);
      if (batchesRes.success) setBatches(batchesRes.data);
    }

    loadOptions();
  }, []);

  // Handle form submission
  const handleCreateMeter = async (formData) => {
    const result = await meterApi.create({
      serialNumber: formData.serialNumber,
      modelId: formData.modelId,        // Selected from dropdown
      statusId: formData.statusId,      // Selected from dropdown
      discoId: formData.discoId,        // Selected from dropdown
      batchId: formData.batchId,        // Selected from dropdown
      warehouseReceipt: formData.receipt,
      reason: formData.reason,
      warrantyStart: formData.warrantyStart,
      warrantyEnd: formData.warrantyEnd,
      remark: formData.remark,
    });

    if (result.success) {
      alert("Meter created successfully!");
      // Show result.data with populated references
    }
  };

  return (
    <form onSubmit={handleCreateMeter}>
      <input type="text" placeholder="Serial Number" />

      <select name="modelId">
        <option>Select Model</option>
        {models.map((m) => (
          <option key={m._id} value={m._id}>
            {m.label}
          </option>
        ))}
      </select>

      <select name="statusId">
        <option>Select Status</option>
        {statuses.map((s) => (
          <option key={s._id} value={s._id}>
            {s.label}
          </option>
        ))}
      </select>

      <select name="discoId">
        <option>Select Disco</option>
        {discos.map((d) => (
          <option key={d._id} value={d._id}>
            {d.name}
          </option>
        ))}
      </select>

      <select name="batchId">
        <option>Select Batch</option>
        {batches.map((b) => (
          <option key={b._id} value={b._id}>
            {b.batchCode}
          </option>
        ))}
      </select>

      <button type="submit">Create Meter</button>
    </form>
  );
}
```

---

## Complete End-to-End Example

### Scenario: Add 10 meters for NEPA

```bash
# Step 1: Create Status (if not exists)
POST /api/status
{ "name": "new", "label": "New" }
→ statusId: 111

# Step 2: Create Model (if not exists)
POST /api/model
{ "name": "sm300", "label": "Smart Meter 300" }
→ modelId: 222

# Step 3: Create Disco (if not exists)
POST /api/disco
{ "name": "nepa" }
→ discoId: 333

# Step 4: Create Batch
POST /api/batch
{ "batchCode": "NEPA_2024_Q1", "discoId": 333, "mfgYear": 2024 }
→ batchId: 444

# Step 5-14: Create 10 Meters
POST /api/meter
{
  "serialNumber": "SM300-NEPA-001",
  "modelId": 222,
  "statusId": 111,
  "discoId": 333,
  "batchId": 444,
  "reason": "Stock for NEPA distribution",
  "remark": "Bulk order Q1 2024"
}

# Repeat with SM300-NEPA-002, SM300-NEPA-003, ... SM300-NEPA-010

# Step 15: Verify All Created
GET /api/meter
→ Returns all 10 meters with populated data
```

---

## Workflow Rules & Dependencies

```
┌─────────────────┐
│  Status         │ ← Independent (create anytime)
├─────────────────┤
│  Model          │ ← Independent (create anytime)
├─────────────────┤
│  Disco          │ ← Independent (create anytime)
├─────────────────┤
│  Batch          │ ← REQUIRES: Disco ID
├─────────────────┤
│  Meter          │ ← REQUIRES: Status, Model, Disco, Batch IDs
└─────────────────┘
```

**Key Rules:**
1. ✅ Create Status, Model, Disco in any order
2. ✅ Create Batch AFTER Disco exists
3. ✅ Create Meter AFTER all of the above exist
4. ✅ Serial number must be unique per meter
5. ✅ Batch code must be unique
6. ✅ Status/Model/Disco names must be unique

---

## Error Handling Workflow

```
                    Create Meter
                        ↓
                    ┌─────────────┐
                    │ Validate    │
                    │ Input       │
                    └────┬────────┘
                         ↓
            ┌────────────────────────────┐
            │ All IDs valid ObjectIds?   │
            └────┬───────────────┬───────┘
                 │ NO            │ YES
                 ↓               ↓
            Return 400      Check Duplicate
             "Invalid ID"        ↓
                          ┌──────────────┐
                          │ Serial # exists?
                          └────┬───────┬──┘
                               │ YES   │ NO
                               ↓       ↓
                           Return 409 Create
                         "Duplicate"   ↓
                                   Success 201
```

---

## Summary

**Quick Reference:**
```
1. GET /api/status        → Get dropdowns
2. POST /api/status       → Add new status if needed
3. GET /api/model         → Get dropdowns
4. POST /api/model        → Add new model if needed
5. GET /api/disco         → Get dropdowns
6. POST /api/disco        → Add new disco if needed
7. GET /api/batch         → Get existing batches
8. POST /api/batch        → Create batch for new group
9. GET /api/meter         → Get all meters
10. POST /api/meter       → Create individual meters (repeat as needed)
```

That's the complete workflow! 🚀
