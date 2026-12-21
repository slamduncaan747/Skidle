// GET /api/admin?op=day|overview|ping: player data for admin.html, behind the
// ADMIN_TOKEN key (see server/admin.mjs).
import { route } from '../server/http.mjs'
import { admin } from '../server/admin.mjs'

export default route('GET', (store, query, ctx) => admin(store, query, ctx))
