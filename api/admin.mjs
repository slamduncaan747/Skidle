// GET /api/admin?op=day|overview|ping: player data for admin.html, behind the
// ADMIN_TOKEN key (see server/admin.mjs).
import { route } from '../server/http.mjs'
import { admin, checkAdmin } from '../server/admin.mjs'

// The key is checked before the database opens, so a wrong key never reaches it.
export default route('GET', (store, query, ctx) => admin(store, query, ctx), { before: (ctx) => checkAdmin(ctx) })
