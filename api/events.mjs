// POST /api/events: batched play events (session, start, abandon, share).
import { route } from '../server/http.mjs'
import { logEvents } from '../server/handlers.mjs'

export default route('POST', logEvents)
