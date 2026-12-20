// Publish a Reel through the Instagram Graph API (Content Publishing).
// Needs a professional (Business or Creator) Instagram account linked to a
// Meta app with instagram_content_publish permission:
//   IG_USER_ID       the Instagram professional account id
//   IG_ACCESS_TOKEN  a long-lived token for it
//   IG_GRAPH_HOST    graph.facebook.com (Facebook login, default) or
//                    graph.instagram.com (Instagram login)
//   IG_GRAPH_VERSION default v23.0
// The video must be at a public URL (the reels bucket). Posts made through the
// API cannot use Instagram's licensed music; post by hand to add a track.
export async function publishReel({ videoUrl, coverUrl, caption, env = process.env, log = () => {} }) {
  const user = env.IG_USER_ID,
    token = env.IG_ACCESS_TOKEN
  if (!user || !token) throw new Error('Set IG_USER_ID and IG_ACCESS_TOKEN to publish')
  const api = `https://${env.IG_GRAPH_HOST || 'graph.facebook.com'}/${env.IG_GRAPH_VERSION || 'v23.0'}`
  async function call(method, route, params) {
    const body = new URLSearchParams({ ...params, access_token: token })
    const res = await fetch(
      method === 'GET' ? `${api}/${route}?${body}` : `${api}/${route}`,
      method === 'GET' ? {} : { method, body },
    )
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(`Instagram ${route}: ${JSON.stringify(json.error || json)}`)
    return json
  }
  const container = await call('POST', `${user}/media`, {
    media_type: 'REELS',
    video_url: videoUrl,
    caption,
    share_to_feed: 'true',
    ...(coverUrl ? { cover_url: coverUrl } : {}),
  })
  log(`Instagram container ${container.id}, waiting for processing`)
  for (let i = 0; ; i++) {
    const { status_code: status } = await call('GET', container.id, { fields: 'status_code' })
    if (status === 'FINISHED') break
    if (status === 'ERROR' || status === 'EXPIRED' || i > 60)
      throw new Error(`Instagram processing ended with ${status}`)
    await new Promise((r) => setTimeout(r, 10000))
  }
  const media = await call('POST', `${user}/media_publish`, { creation_id: container.id })
  const { permalink } = await call('GET', media.id, { fields: 'permalink' })
  return { id: media.id, permalink }
}
