# Security Specification: Spendy Personal Finance

## 1. Data Invariants
1. **Strict Owner Isolation**: Every `/users/{userId}`, `/transactions/{txId}`, `/categoryBudgets/{budgetId}`, `/investments/{investmentId}`, `/savingsGoals/{goalId}`, and `/recurringItems/{itemId}` document is readable and writable only by its authenticated owner (`request.auth != null && request.auth.uid == resource.data.ownerId`).
2. **Zero Blanket List Queries**: `allow list` on `transactions`, `categoryBudgets`, `investments`, `savingsGoals`, and `recurringItems` evaluates `existing().ownerId == request.auth.uid`; `/users/{userId}` forbids `list` (`allow list: if false`).
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict INR & String Bounds**: Numeric amounts are bounded integers (`1..10000000` INR, portfolio/goals `0..50000000`, `dueDay` `1..31`), enums (`type`, `category`, `rail`, `assetType`, goal `category`) are strictly allowlisted, and strings match `firebase-blueprint.json` lengths and patterns.
5. **Path Variable Hardening**: Single-document operations validate `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated write to `/transactions/tx1` -> `PERMISSION_DENIED`.
2. Unauthenticated list query on `/investments` -> `PERMISSION_DENIED`.
3. Owner spoofing (`ownerId: "other_uid"`) on `/transactions/tx1` -> `PERMISSION_DENIED`.
4. Ghost field injection (`isAdmin: true`) on `/users/{uid}` -> `PERMISSION_DENIED`.
5. Blanket `list` on `/transactions` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
6. Cross-user `get` on `/investments/bob_inv` -> `PERMISSION_DENIED`.
7. Oversized/malformed document ID (`tx/../../bad`) -> `PERMISSION_DENIED`.
8. Client-forged `createdAt` timestamp != `request.time` -> `PERMISSION_DENIED`.
9. Update attempting to transfer `ownerId` on `/categoryBudgets/b1` -> `PERMISSION_DENIED`.
10. Negative or zero transaction `amountInr: -500` -> `PERMISSION_DENIED`.
11. Unlisted payment rail (`rail: "Crypto"`) or category -> `PERMISSION_DENIED`.
12. Malformed `txDate: "yesterday"` failing `^\d{4}-\d{2}-\d{2}$` -> `PERMISSION_DENIED`.
