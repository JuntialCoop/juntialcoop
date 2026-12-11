import { useEffect, useMemo, useRef, useState } from 'react'
import './TikTokPublisher.css'

// Herramienta interna de Juntial para publicar en su cuenta de TikTok
// (Login Kit + Content Posting API / Direct Post). No enlazada en la web.
// Backend: /api/tiktok (PHP) -> escenario de Make «TikTok · Backend web».

// Client key pública de la app de TikTok (cambiar por la de producción al aprobarla).
const TIKTOK_CLIENT_KEY = 'sbaw30asqtf5z2itq4'
const REDIRECT_URI = 'https://hook.eu1.make.com/8cjbl8mx5wc6059llfqlxvufds36ue6w'
const SCOPES = 'user.info.basic,video.publish'
const ENDPOINT = '/api/tiktok'
const PIN_KEY = 'juntial_tiktok_pin'

const PRIVACY_LABELS = {
  PUBLIC_TO_EVERYONE: 'Everyone',
  MUTUAL_FOLLOW_FRIENDS: 'Friends',
  FOLLOWER_OF_CREATOR: 'Followers',
  SELF_ONLY: 'Only me',
}

const MUSIC_URL = 'https://www.tiktok.com/legal/page/global/music-usage-confirmation/en'
const BRANDED_URL = 'https://www.tiktok.com/legal/page/global/bc-policy/en'

function authorizeUrl() {
  const state = Math.random().toString(36).slice(2)
  const qs = new URLSearchParams({
    client_key: TIKTOK_CLIENT_KEY,
    scope: SCOPES,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    state,
  })
  return `https://www.tiktok.com/v2/auth/authorize/?${qs.toString()}`
}

async function callApi(body) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok || !data) {
    const code = data?.error?.code || data?.error || `http_${res.status}`
    const detail = data?.detail || data?.error?.message || ''
    const msg = typeof code === 'string' ? code : 'request_failed'
    throw new Error(detail ? `${msg}: ${detail}` : msg)
  }
  if (data.error && data.error.code && data.error.code !== 'ok') {
    throw new Error(data.error.message || data.error.code)
  }
  return data
}

function readPin() {
  try {
    return sessionStorage.getItem(PIN_KEY) || ''
  } catch {
    return ''
  }
}
function savePin(pin) {
  try {
    sessionStorage.setItem(PIN_KEY, pin)
  } catch {
    /* sin almacenamiento: el PIN se queda solo en memoria */
  }
}

export default function TikTokPublisher() {
  const connected = useMemo(
    () => new URLSearchParams(window.location.search).get('connected') === '1',
    [],
  )

  const [pin, setPin] = useState(readPin)
  const [creator, setCreator] = useState(null)
  const [loadingCreator, setLoadingCreator] = useState(false)
  const [error, setError] = useState('')

  const [videoUrl, setVideoUrl] = useState('')
  const [duration, setDuration] = useState(null)
  const [title, setTitle] = useState('')
  const [privacy, setPrivacy] = useState('')
  const [allowComment, setAllowComment] = useState(false)
  const [allowDuet, setAllowDuet] = useState(false)
  const [allowStitch, setAllowStitch] = useState(false)
  const [commercial, setCommercial] = useState(false)
  const [yourBrand, setYourBrand] = useState(false)
  const [branded, setBranded] = useState(false)

  const [publishing, setPublishing] = useState(false)
  const [publishId, setPublishId] = useState('')
  const [status, setStatus] = useState('')
  const pollRef = useRef(null)

  // Página interna: que los buscadores no la indexen.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const prevTitle = document.title
    document.title = 'TikTok Publisher · Juntial'
    return () => {
      meta.remove()
      document.title = prevTitle
    }
  }, [])

  useEffect(() => () => clearInterval(pollRef.current), [])

  async function loadCreator(e) {
    e?.preventDefault()
    setError('')
    setLoadingCreator(true)
    try {
      const res = await callApi({ action: 'creator_info', pin })
      savePin(pin)
      setCreator(res.data)
    } catch (err) {
      setCreator(null)
      setError(err.message === 'invalid_pin' ? 'Incorrect PIN.' : `Could not load the TikTok account (${err.message}).`)
    } finally {
      setLoadingCreator(false)
    }
  }

  const maxDuration = creator?.max_video_post_duration_sec
  const tooLong = duration != null && maxDuration && duration > maxDuration
  const commercialInvalid = commercial && !yourBrand && !branded
  const canPublish =
    creator && videoUrl.startsWith('https://') && privacy && !tooLong && !commercialInvalid && !publishing && !publishId

  let commercialNotice = ''
  if (commercial && branded) commercialNotice = "Your video will be labeled as 'Paid partnership'."
  else if (commercial && yourBrand) commercialNotice = "Your video will be labeled as 'Promotional content'."

  async function publish(e) {
    e.preventDefault()
    if (!canPublish) return
    setError('')
    setPublishing(true)
    try {
      const res = await callApi({
        action: 'publish',
        pin,
        video_url: videoUrl,
        title,
        privacy_level: privacy,
        disable_comment: !allowComment,
        disable_duet: !allowDuet,
        disable_stitch: !allowStitch,
        brand_organic_toggle: commercial && yourBrand,
        brand_content_toggle: commercial && branded,
      })
      setPublishId(res.publish_id)
      setStatus('PROCESSING_UPLOAD')
      startPolling(res.publish_id)
    } catch (err) {
      setError(`The video could not be published (${err.message}).`)
    } finally {
      setPublishing(false)
    }
  }

  function startPolling(id) {
    let tries = 0
    clearInterval(pollRef.current)
    pollRef.current = setInterval(async () => {
      tries += 1
      try {
        const res = await callApi({ action: 'status', pin, publish_id: id })
        const st = res.data?.status
        if (st) setStatus(st)
        if (st === 'PUBLISH_COMPLETE' || st === 'FAILED' || tries >= 24) clearInterval(pollRef.current)
      } catch {
        if (tries >= 24) clearInterval(pollRef.current)
      }
    }, 5000)
  }

  function reset() {
    clearInterval(pollRef.current)
    setPublishId('')
    setStatus('')
    setVideoUrl('')
    setDuration(null)
    setTitle('')
    setPrivacy('')
    setAllowComment(false)
    setAllowDuet(false)
    setAllowStitch(false)
    setCommercial(false)
    setYourBrand(false)
    setBranded(false)
  }

  return (
    <div className="ttp container">
      <header className="ttp__head">
        <span className="eyebrow">Juntial · Internal tool</span>
        <h1>TikTok Publisher</h1>
        <p className="ttp__lead">
          Publish Juntial&apos;s own videos to the official Juntial TikTok account.
        </p>
      </header>

      {/* 1. Conexión (Login Kit) */}
      <section className="ttp__card">
        <h2>1. Connect your TikTok account</h2>
        <p className="ttp__dim">
          Log in with TikTok to authorize this tool to read your basic profile and publish videos to your account.
        </p>
        <a className="btn-primary ttp__tiktok-btn" href={authorizeUrl()}>
          Continue with TikTok
        </a>
        {connected && <p className="ttp__ok">✓ TikTok account connected.</p>}
      </section>

      {/* 2. Cuenta (user.info.basic / creator_info) */}
      <section className="ttp__card">
        <h2>2. Posting account</h2>
        <form className="ttp__row" onSubmit={loadCreator}>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Access PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            aria-label="Access PIN"
          />
          <button className="btn-outline" type="submit" disabled={!pin || loadingCreator}>
            {loadingCreator ? 'Loading…' : 'Load account'}
          </button>
        </form>

        {creator && (
          <div className="ttp__creator">
            {creator.creator_avatar_url && <img src={creator.creator_avatar_url} alt="" />}
            <div>
              <strong>{creator.creator_nickname}</strong>
              <span className="ttp__dim">@{creator.creator_username}</span>
            </div>
          </div>
        )}
      </section>

      {/* 3. Publicación (Content Posting API / Direct Post) */}
      {creator && (
        <form className="ttp__card" onSubmit={publish}>
          <h2>3. Post to TikTok</h2>
          <p className="ttp__dim">
            Posting as <strong>{creator.creator_nickname}</strong> (@{creator.creator_username})
          </p>

          <label className="ttp__field">
            <span>Video URL (MP4, direct download link)</span>
            <input
              type="url"
              placeholder="https://…/video.mp4"
              value={videoUrl}
              onChange={(e) => {
                setVideoUrl(e.target.value.trim())
                setDuration(null)
              }}
              disabled={!!publishId}
            />
          </label>

          {videoUrl.startsWith('https://') && (
            <div className="ttp__preview">
              <video
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => setDuration(Math.round(e.currentTarget.duration))}
              />
              {duration != null && (
                <p className={tooLong ? 'ttp__err' : 'ttp__dim'}>
                  Duration: {duration}s{maxDuration ? ` · max allowed for this account: ${maxDuration}s` : ''}
                </p>
              )}
            </div>
          )}

          <label className="ttp__field">
            <span>Caption</span>
            <textarea
              rows={4}
              maxLength={2200}
              placeholder="Add a caption, #hashtags and @mentions"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!!publishId}
            />
            <small className="ttp__dim">{title.length} / 2200</small>
          </label>

          <label className="ttp__field">
            <span>Who can view this video</span>
            <select value={privacy} onChange={(e) => setPrivacy(e.target.value)} disabled={!!publishId} required>
              <option value="" disabled>
                Select privacy
              </option>
              {(creator.privacy_level_options || []).map((opt) => (
                <option key={opt} value={opt} disabled={branded && opt === 'SELF_ONLY'}>
                  {PRIVACY_LABELS[opt] || opt}
                  {branded && opt === 'SELF_ONLY' ? ' (branded content cannot be private)' : ''}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="ttp__field">
            <legend>Allow users to</legend>
            <label className={`ttp__check${creator.comment_disabled ? ' is-disabled' : ''}`}>
              <input
                type="checkbox"
                checked={allowComment}
                disabled={creator.comment_disabled || !!publishId}
                onChange={(e) => setAllowComment(e.target.checked)}
              />
              Comment
            </label>
            <label className={`ttp__check${creator.duet_disabled ? ' is-disabled' : ''}`}>
              <input
                type="checkbox"
                checked={allowDuet}
                disabled={creator.duet_disabled || !!publishId}
                onChange={(e) => setAllowDuet(e.target.checked)}
              />
              Duet
            </label>
            <label className={`ttp__check${creator.stitch_disabled ? ' is-disabled' : ''}`}>
              <input
                type="checkbox"
                checked={allowStitch}
                disabled={creator.stitch_disabled || !!publishId}
                onChange={(e) => setAllowStitch(e.target.checked)}
              />
              Stitch
            </label>
          </fieldset>

          <fieldset className="ttp__field">
            <legend>Disclose video content</legend>
            <label className="ttp__check">
              <input
                type="checkbox"
                checked={commercial}
                disabled={!!publishId}
                onChange={(e) => {
                  setCommercial(e.target.checked)
                  if (!e.target.checked) {
                    setYourBrand(false)
                    setBranded(false)
                  }
                }}
              />
              This video promotes a brand, product or service
            </label>
            {commercial && (
              <div className="ttp__sub">
                <label className="ttp__check">
                  <input
                    type="checkbox"
                    checked={yourBrand}
                    disabled={!!publishId}
                    onChange={(e) => setYourBrand(e.target.checked)}
                  />
                  Your brand — you are promoting yourself or your own business
                </label>
                <label className="ttp__check">
                  <input
                    type="checkbox"
                    checked={branded}
                    disabled={!!publishId}
                    onChange={(e) => {
                      setBranded(e.target.checked)
                      // El contenido de marca no puede ser privado.
                      if (e.target.checked && privacy === 'SELF_ONLY') setPrivacy('')
                    }}
                  />
                  Branded content — you are promoting another brand or a third party
                </label>
                {commercialInvalid && (
                  <p className="ttp__err">You need to indicate if your content promotes yourself, a third party, or both.</p>
                )}
                {commercialNotice && <p className="ttp__notice">{commercialNotice}</p>}
              </div>
            )}
          </fieldset>

          <p className="ttp__legal">
            {branded ? (
              <>
                By posting, you agree to TikTok&apos;s{' '}
                <a href={BRANDED_URL} target="_blank" rel="noreferrer">Branded Content Policy</a> and{' '}
                <a href={MUSIC_URL} target="_blank" rel="noreferrer">Music Usage Confirmation</a>.
              </>
            ) : (
              <>
                By posting, you agree to TikTok&apos;s{' '}
                <a href={MUSIC_URL} target="_blank" rel="noreferrer">Music Usage Confirmation</a>.
              </>
            )}
          </p>

          {!publishId ? (
            <button className="btn-primary" type="submit" disabled={!canPublish}>
              {publishing ? 'Uploading…' : 'Post'}
            </button>
          ) : (
            <div className="ttp__result">
              <p className="ttp__ok">
                {status === 'PUBLISH_COMPLETE'
                  ? '✓ Published. The video is now on your TikTok profile.'
                  : status === 'FAILED'
                    ? 'TikTok could not process the video.'
                    : 'Your video is being processed by TikTok. It may take a few minutes to appear on your profile.'}
              </p>
              <p className="ttp__dim">Status: {status} · ID: {publishId}</p>
              <button className="btn-outline" type="button" onClick={reset}>
                Post another video
              </button>
            </div>
          )}
        </form>
      )}

      {error && <p className="ttp__err ttp__error-box">{error}</p>}
    </div>
  )
}
