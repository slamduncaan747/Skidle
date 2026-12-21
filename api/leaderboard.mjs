// GET /api/leaderboard?day=12&mode=daily&limit=10&player=<uuid>
import { route } from '../server/http.mjs'
import { leaderboard } from '../server/handlers.mjs'

export default route('GET', leaderboard, {
  cache: (query) => (query.player ? 'no-store' : 'public, s-maxage=30'),
})
