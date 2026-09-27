# Master User is read-only, no act-on-behalf

"Monitor all my customers' data" could mean strict viewing, or could extend to the anchorage owner acting on a Customer's behalf (approving a booking, uploading a document for them). We chose read-only only for v1.

Acting on behalf of a Customer is a materially different, riskier capability — it needs impersonation semantics and an audit trail (who really made this change, the owner or the customer?) that a pure monitoring view doesn't. Bundling it in now would have coupled a well-scoped "see everything" feature to an open-ended "act as anyone" one. Master's drill-down reuses the existing Customer-facing render functions with all edit/submit controls disabled, rather than building parallel read-only views — the data shape is identical to what a Customer already sees, only the actor and permissions differ.

If write-on-behalf is needed later, it should be its own decision with its own audit design, not an extension of this one.
