# Stock Correction

Current Safar V1 implementation: Safar has confirmed that administrators may record manual stock per item, choose its unit when creating it, and record additions and deductions with history while preventing negative balances. The current implementation stores exact decimal quantities; the historical integer-only requirement below describes the old implementation, and precision rules for individual units have not been separately confirmed. Corrections preserve the original and add reversal and replacement movements in one transaction. For an incoming movement, the replacement is recorded before the reversal so an otherwise valid correction does not create a temporary negative balance; for an outgoing movement, the reversal is recorded first. The final balance, displayed preview, and version are verified before commit. A replacement can be corrected again. No transaction-generated stock movement exists yet.

## Objective

Allow administrators to correct an incorrect manual stock movement without editing or deleting audit history.

## Rules

- Only authenticated administrators can read or mutate stock administration endpoints.
- A manual adjustment and its movement record are committed atomically.
- Stock can never become negative.
- Quantity must be a positive integer.
- Only an active manual movement can be corrected from the Stock menu.
- Order movements must be corrected by editing or cancelling the originating order.
- A correction requires a replacement quantity and a reason.
- Correction preserves the original movement, creates a full reversal and a replacement movement, and records the actor.
- A correction replacement remains eligible for a later correction if another mistake is found.

## User Interface

- Movement history displays source, actor, state, and correction action.
- Corrected movements remain visible and are marked `Dikoreksi`.
- The correction dialog previews current and resulting stock before confirmation.
- Correction is disabled when the replacement quantity is unchanged or would make stock negative.

## Acceptance

- Admin can create and correct a manual movement.
- CS and unauthenticated requests are rejected.
- Movement history is never deleted or overwritten.
- Concurrent mutations serialize on the affected stock row.
