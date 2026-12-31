# Cherry API

Base URL: `http://localhost:4000` or your deployed server.

- Every `/api` request needs `Authorization: Bearer <Firebase ID token>`.
- Bodies are JSON. Errors always look like `{ "error": "Readable message" }`, plus `details` when a field is invalid.
- Requests are rate limited for each address.

| Status | Meaning |
|---|---|
| 400 | The request data is not valid |
| 401 | Not signed in, or the token has expired |
| 403 | Signed in, but not allowed |
| 404 | Not found |
| 409 | Conflict with the current state, for example a slot that is already taken |
| 503 | An outside service (Paddle, Cloudinary, Google) is not configured |

## Endpoints
"Verified" means that the email address must be verified.

| Method and path | Who | Purpose |
|---|---|---|
| `GET /health` | anyone | Is the server running? |
| `GET /api/search` | signed in | Hybrid search |
| `POST /api/books` | verified | List a book |
| `PATCH /api/books/:id` | owner | Change a book |
| `DELETE /api/books/:id` | owner | Delete a book that is not on loan |
| `POST /api/loans` | verified | Ask to borrow |
| `POST /api/loans/:id/approve`, `decline`, `handover`, `return` | owner | Move the loan forward |
| `POST /api/loans/:id/cancel` | owner or borrower | Cancel before the handover |
| `POST /api/loans/:id/checkout` | borrower | Start a Paddle sandbox payment, or reopen the one already started |
| `POST /api/loans/:id/verify-payment` | borrower | The server asks Paddle whether it is paid |
| `POST /api/loans/:id/review` | owner or borrower | Review after the return |
| `GET /api/meetups/slots?loanId=&date=` | owner or borrower | Free half hours on a day |
| `POST /api/meetups` | owner or borrower | Book or move a meetup |
| `DELETE /api/meetups/:id` | owner or borrower | Cancel a meetup |
| `POST /api/conversations` | verified | Open the chat with a person |
| `POST /api/uploads/sign` | verified | Check a file and sign its upload |
| `POST /api/uploads/:id/complete` | uploader | Check what really arrived |
| `GET /api/files/:id/link` | chat members | Private link, valid for 10 minutes |
| `GET /api/places/search?q=` | signed in | Google Places search |
| `GET /api/places/reverse?lat=&lng=` | signed in | Google Geocoding |
| `DELETE /api/me` | recent sign-in | Delete the account |
| `GET /api/admin/stats` | librarian, admin | Dashboard numbers |
| `POST /api/admin/books/:id/hide`, `restore` | librarian, admin | Moderate a listing |
| `POST /api/admin/reports/:id/resolve` | librarian, admin | Close a report |
| `PATCH /api/admin/users/:id` | admin | Change a role, suspend or reactivate |
| `POST /api/admin/announcements`, `DELETE .../:id` | admin | Publish or delete an announcement |
| `POST /api/admin/payments/:id/retry-refund` | admin | Send a waiting refund again |
| `GET /pay?_ptxn=ID` | anyone with the link | Page that opens the Paddle checkout |
| `POST /webhooks/paddle` | Paddle | Signed payment and refund events |

## Examples

### Search
`GET /api/search?q=algoritms cormn&mode=hybrid&maxDeposit=5000&available=true&sort=relevance&page=1`

`mode`: `hybrid`, `keyword`, `fuzzy`, `semantic`. `sort`: `relevance`, `newest`, `deposit_asc`, `deposit_desc`. Other filters: `categories` (IDs separated by commas), `minDeposit`, `city`, `pageSize`.
```json
{
  "total": 1, "page": 1, "pageSize": 12, "warnings": [],
  "results": [{
    "id": "x7Kf…", "score": 0.01311,
    "matches": { "fuzzy": { "rank": 1, "score": 0.86 } },
    "book": { "title": "Introduction to Algorithms", "author": "Thomas H. Cormen", "deposit": 3000, "status": "available" }
  }]
}
```

### List a book
`POST /api/books`
```json
{
  "title": "Clean Code", "author": "Robert C. Martin", "categoryId": "computer-science", "condition": "good",
  "descriptionHtml": "<p>Readable code explained.</p>", "deposit": 1500, "feePerWeek": 100, "maxDays": 21, "city": "Lahore"
}
```
`201` → `{ "id": "x7Kf…" }`

### Ask to borrow
`POST /api/loans` with `{ "bookId": "x7Kf…", "days": 10, "note": "For my exam" }`

`201` → `{ "id": "Oy2Z…" }`   `409` → the same request already exists

### Book a meetup
`POST /api/meetups`
```json
{ "loanId": "Oy2Z…", "purpose": "pickup", "startsAt": "2027-01-04T06:30:00.000Z", "place": { "name": "University Library", "lat": 31.52, "lng": 74.35 } }
```
`201` → booked   `409` → someone has just taken this time

### Suspend a user
`PATCH /api/admin/users/UID` with `{ "status": "suspended" }` → `200 { "ok": true }`, or `403` for a librarian.
