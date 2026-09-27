// Which Booking Orders count as a thread in each Chat inbox (CONTEXT.md "Chat
// inbox"). Shared by the inbox list endpoints and the sidebar badge count in
// routes/notifications.js so the badge always equals the sum of the list's
// per-thread unread counts. Both expect booking_orders aliased as `bo`.

const HAS_MESSAGES = `JSON_LENGTH(bo.review, '$.chatMessages') > 0`;

// Master Chat: only threads someone has already posted in.
const MASTER_CHAT_THREAD_WHERE = HAS_MESSAGES;

// Shipper Chat: also empty threads on orders awaiting/holding a Master decision,
// so the Shipper can start one from the inbox.
const CUSTOMER_CHAT_THREAD_WHERE = `bo.status IN ('REQUESTED', 'APPROVED', 'PEB_SUBMITTED', 'CLEARED_OUTBOUND', 'REJECTED') OR ${HAS_MESSAGES}`;

module.exports = { MASTER_CHAT_THREAD_WHERE, CUSTOMER_CHAT_THREAD_WHERE };
