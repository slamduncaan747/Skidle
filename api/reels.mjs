// GET /api/reels: finished daily video packages, newest first (studio page).
import { route } from '../server/http.mjs'
import { reelIndex } from '../server/reels.mjs'

export default route('GET', () => reelIndex(), { cache: 'public, s-maxage=60', needsStore: false })
