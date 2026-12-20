// POST /api/runs: verify a finished run by replaying it, store it and return
// the player's standing for the day.
import { route } from '../server/http.mjs'
import { submitRun } from '../server/handlers.mjs'

export default route('POST', submitRun)
