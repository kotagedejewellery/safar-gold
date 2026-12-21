# Stock Correction

Current Safar V1 implementation: Safar has confirmed that administrators may record manual stock per item, choose its unit when creating it, and record additions and deductions with history while preventing negative balances. The current implementation stores exact decimal quantities; the historical integer-only requirement below describes the old implementation, and precision rules for individual units have not been separately confirmed. Corrections preserve the original and add reversal and replacement movements in one transaction. For an incoming movement, the replacement is recorded before the reversal so an otherwise valid correction does not create a temporary negative balance; for an outgoing movement, the reversal is recorded first. The final balance, displayed preview, and version are verified before commit. A replacement can be corrected again. No transaction-generated stock movement exists yet.

## Objective

Allow administrators to correct an incorrect manual stock movement without editing or deleting audit history.

## Rules

- Only authenticated administrators can read or mutate stock administration endpoints.
- A manual adjustment and its movement record are committed atomically.
- Stock can never become negative.
- Quantity must be positive and fit its item: logam mulia in whole keping (at most 999.999), fine gold in gram with at most 4 decimals, any other item with at most 7 digits and 6 decimals. Balances and quantities are stored without trailing zeros ("1,0" is kept as 1).
- Two items may not share a name (case and outer spaces ignored).
- Only an active manual movement can be corrected from the Stock menu.
- Order movements must be corrected by editing or cancelling the originating order.
- A correction requires a replacement quantity and a reason.
- Correction preserves the original movement, creates a full reversal and a replacement movement, and records the actor.
- A correction replacement remains eligible for a later correction if another mistake is found.

## User Interface

- Movement history displays source, actor, state, and correction action.
- Corrected movements remain visible and are marked `Dikoreksi`.
- The correction dialog previews current and resulting stock before confirmation.
- Correction is disabled when the replacement quantity is unchanged or would make stock negative; the review says which of the two applies.
- Correcting a count row (Opname, or Timbang ulang for fine gold) explains that it records the difference from the previous balance; a wrong physical count is fixed by counting again.

## Acceptance

- Admin can create and correct a manual movement.
- CS and unauthenticated requests are rejected.
- Movement history is never deleted or overwritten.
- Concurrent mutations serialize on the affected stock row.
