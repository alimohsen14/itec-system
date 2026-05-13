# Meter Management System API Documentation

## Overview
This is a complete meter management system built with Next.js App Router, MongoDB, and Mongoose. All dropdown options (Status, Model, Disco) are stored in the database and can be dynamically added through the API.

## Project Structure

```
lib/
  ├── mongodb.ts          # Database connection
  └── models/
      ├── Status.ts       # Status schema
      ├── Model.ts        # Meter Model schema
      ├── Disco.ts        # Disco schema
      ├── Batch.ts        # Batch schema
      ├── Meter.ts        # Meter schema
      └── index.ts        # Export all models

app/
  └── api/
      ├── status/route.ts # Status CRUD endpoints
      ├── model/route.ts  # Model CRUD endpoints
      ├── disco/route.ts  # Disco CRUD endpoints
      ├── batch/route.ts  # Batch CRUD endpoints
      └── meter/route.ts  # Meter CRUD endpoints
```

## API Endpoints

### Status Management
**Get all statuses:**
```bash
curl http://localhost:3000/api/status
```

Response:
```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439011",
      "name": "active",
      "label": "Active",
      "createdAt": "2024-01-15T10:30:00Z",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ]
}
```

**Create new status:**
```bash
curl -X POST http://localhost:3000/api/status \
  -H "Content-Type: application/json" \
  -d '{
    "name": "active",
    "label": "Active"
  }'
```

---

### Model Management
**Get all models:**
```bash
curl http://localhost:3000/api/model
```

**Create new model:**
```bash
curl -X POST http://localhost:3000/api/model \
  -H "Content-Type: application/json" \
  -d '{
    "name": "sm300",
    "label": "Smart Meter 300"
  }'
```

---

### Disco Management
**Get all discos:**
```bash
curl http://localhost:3000/api/disco
```

**Create new disco:**
```bash
curl -X POST http://localhost:3000/api/disco \
  -H "Content-Type: application/json" \
  -d '{
    "name": "nepa"
  }'
```

---

### Batch Management
**Get all batches:**
```bash
curl http://localhost:3000/api/batch
```

**Create new batch:**
```bash
curl -X POST http://localhost:3000/api/batch \
  -H "Content-Type: application/json" \
  -d '{
    "batchCode": "BATCH_001",
    "discoId": "507f1f77bcf86cd799439011",
    "mfgYear": 2024
  }'
```

---

### Meter Management
**Get all meters:**
```bash
curl http://localhost:3000/api/meter
```

**Create new meter:**
```bash
curl -X POST http://localhost:3000/api/meter \
  -H "Content-Type: application/json" \
  -d '{
    "serialNumber": "SM300-001",
    "modelId": "507f1f77bcf86cd799439011",
    "statusId": "507f1f77bcf86cd799439012",
    "discoId": "507f1f77bcf86cd799439013",
    "batchId": "507f1f77bcf86cd799439014",
    "warehouseReceipt": "WR-2024-001",
    "reason": "Initial supply",
    "warrantyStart": "2024-01-15T00:00:00Z",
    "warrantyEnd": "2026-01-15T00:00:00Z",
    "remark": "Complete meter set"
  }'
```

Response:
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
      "_id": "507f1f77bcf86cd799439012",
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
    "createdAt": "2024-01-15T10:30:00Z",
    "updatedAt": "2024-01-15T10:30:00Z"
  },
  "message": "Meter created successfully"
}
```

---

## Features

✅ **Dynamic Dropdowns:** All options (Status, Model, Disco) are stored in database  
✅ **Full Validation:** Required fields, unique constraints, data type checks  
✅ **Error Handling:** Try/catch blocks with meaningful error messages  
✅ **Timestamps:** Automatic `createdAt` and `updatedAt` for all collections  
✅ **References:** Proper MongoDB ObjectId references with populate  
✅ **TypeScript:** Full type safety with interfaces  
✅ **Duplicate Prevention:** Unique constraints and existence checks  
✅ **Safe Model Export:** Handles Next.js hot reloading correctly  
✅ **HTTP Status Codes:** Proper use of 200, 201, 400, 409, 500  
✅ **Database Indexes:** Added for frequently queried fields  

## Error Handling

All endpoints return consistent JSON responses:

**Success (201 or 200):**
```json
{
  "success": true,
  "data": {...},
  "message": "Operation successful"
}
```

**Error (400, 409, 500):**
```json
{
  "success": false,
  "error": "Error description"
}
```

## Status Codes

| Code | Meaning |
|------|---------|
| 200  | OK - Request successful |
| 201  | Created - Resource created |
| 400  | Bad Request - Invalid input |
| 409  | Conflict - Resource already exists |
| 500  | Server Error - Database or connection issue |

## Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Add `.env.local` with MongoDB URI:**
   ```
   MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/database
   ```

3. **Run development server:**
   ```bash
   npm run dev
   ```

4. **API available at:**
   ```
   http://localhost:3000/api/*
   ```

## Production Checklist

- [ ] MongoDB Atlas cluster created
- [ ] Database user created with strong password
- [ ] IP whitelist configured (or 0.0.0.0/0 for development)
- [ ] `.env.local` added (never commit this file)
- [ ] All API routes tested
- [ ] Error responses verified
- [ ] Database indexes created
- [ ] Connection pooling optimized
- [ ] Build tested: `npm run build`
