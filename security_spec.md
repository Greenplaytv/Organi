# Security Specification — RIFA FÁCIL

## 1. Data Invariants
1. All Firestore collections (`admins`, `campaigns`, `tickets`, `history`) are strictly private to the verified administrator (`isAdmin()`). There is zero public read or write access.
2. Every `Campaign`, `Ticket`, and `HistoryEntry` document must bind `ownerId == request.auth.uid` on creation and preserve `ownerId` and `createdAt` immutably on updates.
3. Timestamps (`createdAt`, `updatedAt`) must strictly equal `request.time` on creation/update.
4. Subcollection writes (`tickets`, `history`) verify parent campaign existence and ownership (`get()`).
5. `HistoryEntry` documents are append-only (updates and deletes are denied).
6. Image URLs (`prizeImageUrl`) reject `javascript:` and `data:text/html` or `data:image/svg+xml` payloads, allowing only empty string, `/src/assets/...`, `https://...`, or bounded raster `data:image/(jpeg|png|webp);base64,...`.

## 2. Dirty Dozen Malicious Payloads
1. Unauthenticated read/list on `/campaigns` -> `PERMISSION_DENIED`
2. Unverified email (`email_verified: false`) attempting admin read/write -> `PERMISSION_DENIED`
3. Non-admin authenticated user creating `/admins/{uid}` -> `PERMISSION_DENIED`
4. Shadow field injection (`{ ...validCampaign, isVerified: true }`) -> `PERMISSION_DENIED`
5. Identity spoofing (`ownerId: "other-uid"`) -> `PERMISSION_DENIED`
6. Client-forged timestamp (`createdAt: Timestamp.fromDate(new Date('2020-01-01'))`) -> `PERMISSION_DENIED`
7. Oversized ID poisoning (`ticketId` with 200 chars or invalid characters) -> `PERMISSION_DENIED`
8. Value poisoning (`ticketPrice: -50` or `totalNumbers: 999999`) -> `PERMISSION_DENIED`
9. XSS URL injection (`prizeImageUrl: "javascript:alert(1)"`) -> `PERMISSION_DENIED`
10. Orphaned subcollection write (`/campaigns/nonexistent/tickets/01`) -> `PERMISSION_DENIED`
11. History tampering (`update` or `delete` on `/campaigns/{id}/history/{entryId}`) -> `PERMISSION_DENIED`
12. Unscoped list query without `ownerId == request.auth.uid` -> `PERMISSION_DENIED`
