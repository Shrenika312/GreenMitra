# GreenMitra Backend API Documentation

Base URL: `http://localhost:5000`

All updated endpoints return:

```json
{ "success": true, "message": "Operation successful", "data": {} }
```

Errors return:

```json
{ "success": false, "message": "Error message" }
```

Protected endpoints require:

```http
Authorization: Bearer <jwt>
```

## Setup

1. Copy `backend/.env.example` to `backend/.env`.
2. Set `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `JWT_SECRET` in `backend/.env`. Use your local MySQL credentials; do not commit this file.
3. Install dependencies:

```bash
npm install
```

4. Start the backend:

```bash
npm start
```

The server initializes missing tables and columns automatically. For manual migration, run:

```sql
SOURCE sql/2026-07-30_backend_ai_marketplace_migration.sql;
```

## Auth

### Register

`POST /api/auth/register`

```json
{
  "name": "Vendor One",
  "email": "vendor@example.com",
  "password": "secret123",
  "role": "vendor"
}
```

### Login

`POST /api/auth/login`

```json
{
  "email": "vendor@example.com",
  "password": "secret123"
}
```

## Plants

### Create Plant

`POST /api/plants`

Roles: `admin`, `vendor`

```json
{
  "plant_name": "Neem",
  "scientific_name": "Azadirachta indica",
  "medicinal_uses": "Skin care and antimicrobial support",
  "description": "Hardy medicinal tree",
  "price": 120,
  "category": "Ayurveda",
  "stock_quantity": 25,
  "seed_available": true,
  "image_url": "uploads/images/neem.jpg",
  "model_url": "uploads/models/neem.glb"
}
```

Legacy alias still works: `POST /api/plants/add`.

### List Plants

`GET /api/plants?page=1&limit=12&status=approved&category=Ayurveda&minPrice=50&maxPrice=200&seed_available=true&sort=price`

Sorting: `price`, `newest`, `popularity`, `alphabetical`.

### Search

`GET /api/plants/search?name=Neem`

### Vendor Plants

`GET /api/plants/vendor/:vendorId`

### Plant Details

`GET /api/plants/:id`

### Update Plant

`PUT /api/plants/:id`

Vendors can update only their own plants. Legacy alias: `PUT /api/plants/update/:id`.

### Delete Plant

`DELETE /api/plants/:id`

Legacy alias: `DELETE /api/plants/delete/:id`.

### Approve or Reject

`PUT /api/plants/:id/status`

Role: `admin`

```json
{ "status": "approved" }
```

## Uploads

### Image

`POST /api/upload/image`

Field: `file`

Allowed: `jpg`, `jpeg`, `png`, `webp`.

### 3D Model

`POST /api/upload/model`

Field: `file`

Allowed: `glb`, `gltf`.

## Orders

### Create Order

`POST /api/orders`

```json
{
  "plant_id": 1,
  "quantity": 2,
  "batch_id": 1
}
```

### List Orders

`GET /api/orders`

Admins see all, vendors see their plant orders, customers see their orders.

### Update Status

`PUT /api/orders/:id`

Roles: `admin`, `vendor`

```json
{ "status": "processing" }
```

Allowed: `pending`, `processing`, `completed`, `cancelled`.

## Batches

`POST /api/batches`, `GET /api/batches`, `GET /api/batches/:id`, `PUT /api/batches/:id`, `DELETE /api/batches/:id`

Create example:

```json
{
  "plant_id": 1,
  "batch_code": "NEEM-2026-001",
  "harvest_date": "2026-07-10",
  "packaging_date": "2026-07-11",
  "quantity_available": 100,
  "quality_grade": "A",
  "status": "verified"
}
```

Legacy aliases `/add`, `/update/:id`, and `/delete/:id` still work.

## Traceability

`POST /api/traceability`

```json
{
  "batch_id": 1,
  "stage": "Harvested",
  "location": "Pune",
  "timestamp": "2026-07-10 10:00:00"
}
```

Timeline:

`GET /api/traceability/:batchId`

Update/delete:

`PUT /api/traceability/:id`

`DELETE /api/traceability/:id`

History:

`GET /api/traceability/history/:batchId`

## Wishlist

`GET /api/wishlist`

`POST /api/wishlist`

```json
{ "plant_id": 1 }
```

`DELETE /api/wishlist/:plantId`

## Reviews

`GET /api/reviews/plants/:plantId`

`POST /api/reviews/plants/:plantId`

```json
{
  "rating": 5,
  "review": "Healthy plant and clear traceability."
}
```

## Dashboards

Vendor analytics:

`GET /api/dashboard/vendor`

Admin analytics:

`GET /api/dashboard/admin`

## Notifications

`GET /api/notifications`

`PUT /api/notifications/:id/read`

## AI

Set `PLANT_ID_API_KEY` in `backend/.env` to enable Plant.id image recognition. Without a configured provider, `/api/ai/verify` and `/api/ai/identify` return `503 Service Unavailable`; the API does not guess a plant from the filename or image size.

Plant.id verification:

`POST /api/ai/verify`

Multipart field: `images` (array — accepts up to 4 JPG, PNG, or WebP images, up to 10 MB each; using 2–3 clear photos of leaves, flowers, and the whole plant can improve identification quality. Accuracy is not guaranteed.)

Optional fields: `plant_hint` (up to 80 characters; used only to return matching reference information, not to influence or confirm the AI result), `latitude`, `longitude`

Returns the suggested `plant_name`, `scientific_name`, `confidence`, `identification_status`, `confidence_message`, `provider`, and top matches from Plant.id when configured. Matches for GreenMitra reference plants include educational traditional-use and care information. A supplied known `plant_hint` also returns a reference profile and its score among the provider's top matches, if present. Low-confidence results are unconfirmed suggestions; traditional-use information is not medical advice.

New endpoints:

`POST /api/ai/disease`

`POST /api/ai/identify`

`POST /api/ai/recommend`

`POST /api/ai/chat`

`POST /api/ai/description`

`POST /api/ai/traceability-summary`

`GET /api/ai/vendor-assistant`

`GET /api/ai/customer-recommendation`

`GET /api/ai/qr-assistant/:batchId`

`POST /api/ai/image-quality`

Image endpoints (`verify`, `disease`, `identify`, `image-quality`) use multipart field `images` (array of files).

## QR

`GET /api/qr/batch/:batchId`

Returns batch details, plant details, vendor details, delivery status, and ordered traceability timeline.
