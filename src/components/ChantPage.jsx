import { useEffect, useMemo, useRef, useState } from 'react'
import SongTitle from './SongTitle'
import { songTitle } from '../lib/titles'
import { SONG_MAP } from '../data/songs'
import { APPEARANCES } from '../data/setlists'
import { CHANT_ORDER, JP_BASE, JP_VERSIONS, CHANT_SOURCE, PUBLISHED_SYNC, TIMING_SOURCE, chantMeta, pickAnchor, videoOffset } from '../data/cheers'
import CHANTS from '../data/chants.json'
import { VIDEOS } from '../data/videos'
import { parseYouTubeId } from '../lib/usePlayer'
import { useSongPlayer } from '../lib/PlayerContext'
import VideoSlot from './VideoSlot'
import { FEATURES } from '../config'
import { activeIndex, formatTime } from '../lib/cues'
import { loadJSON, saveJSON } from '../lib/storage'
import Badges from './Badges'
import AlbumChip from './AlbumChip'
import { ALBUM_COLORS } from '../data/albums'
import CueText, { hasPart } from './CueText'
import { loadSongState } from './PracticePage'
import { stagesOf } from '../data/stages'
import { videoOptions } from '../lib/videoOptions'
import SyncCalibrator, { calibrate } from './SyncCalibrator'
import { isEn, isJa, tr } from '../lib/i18n'
import { fanKana, fanRomaja, kanaReading } from '../lib/romaja'

const FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'past', label: '🔁 지난 투어 곡' },
  { id: 'title', label: '👑 타이틀' },
  { id: 'synced', label: '⏱ 싱크 완료' },
  { id: 'jp', label: '🇯🇵 일본어 곡' },
]

function melonUrl(song) {
  return `https://www.melon.com/search/total/index.htm?q=${encodeURIComponent(`투모로우바이투게더 ${song.short || song.title}`)}`
}

export default function ChantPage({ songId, go }) {
  let id = resolveChantId(songId)
  // 일본어 모드: 일본어 버전이 있는 곡은 일본어 버전이 먼저 (한국어 버튼을 누르면 그 뒤로는 한국어)
  if (id && isJa() && JP_VERSIONS[id] && loadJSON('lyrics-lang', 'ja') !== 'ko') id = JP_VERSIONS[id]
  // 주소가 조금 틀렸으면(예: sugar-rush-ridez, sugar-rush) 맞는 곡 주소로 바꿔 둔다
  useEffect(() => {
    if (id && id !== songId) window.history.replaceState(null, '', `#/chant/${id}`)
  }, [id, songId])
  if (id) return <ChantDetail key={id} song={SONG_MAP[id]} go={go} />
  return <ChantList go={go} />
}

// 공유된 주소에 오타가 있어도 가장 비슷한 응원법 곡을 찾는다
function resolveChantId(raw) {
  if (!raw) return null
  const q = decodeURIComponent(raw).toLowerCase().trim()
  if (CHANT_ORDER.includes(q) || JP_BASE[q]) return q
  // 앞부분이 같은 곡 (sugar-rush → sugar-rush-ride, sugar-rush-ridez → sugar-rush-ride)
  const prefix = CHANT_ORDER.filter((cid) => q.length >= 4 && (cid.startsWith(q) || q.startsWith(cid)))
  if (prefix.length === 1) return prefix[0]
  if (prefix.length > 1) return prefix.sort((a, b) => Math.abs(a.length - q.length) - Math.abs(b.length - q.length))[0]
  // 글자 2개 이내로 다른 곡
  let best = null
  let bestD = 3
  for (const cid of CHANT_ORDER) {
    const d = editDistance(q, cid)
    if (d < bestD) [best, bestD] = [cid, d]
  }
  return best
}

function editDistance(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[b.length]
}

// "싱크 완료" = 직접 맞춰서 공개 싱크 파일(src/data/sync/곡id.json)을 올린 곡
function isSynced(id) {
  return !!PUBLISHED_SYNC[id]
}

function ChantList({ go }) {
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')

  // 앨범별로 묶기 (나무위키 문서 순서 = 발매 순)
  const groups = useMemo(() => {
    const list = CHANT_ORDER.map((id) => SONG_MAP[id]).filter((s) => {
      if (filter === 'past' && !APPEARANCES[s.id]) return false
      if (filter === 'title' && !s.title_) return false
      if (filter === 'synced' && !isSynced(s.id)) return false
      // 일본 오리지널 곡 + 일본어 버전이 있는 곡
      if (filter === 'jp' && !s.jp && !JP_VERSIONS[s.id]) return false
      if (q && !(s.title + (s.short || '') + songTitle(s).main).toLowerCase().includes(q.toLowerCase())) return false
      return true
    })
    const out = []
    for (const s of list) {
      const album = s.album || '기타'
      if (out.at(-1)?.album !== album) out.push({ album, songs: [] })
      out.at(-1).songs.push(s)
    }
    return out
  }, [filter, q])

  return (
    <div className="page">
      <p className="kicker">Fanchant Guide</p>
      <h1 className="page-title">{tr('응원법')}</h1>
      <p className="hint">
        {tr('공식 응원법 {n}곡. 곡을 누르면 공식 영상과 함께 응원법을 보면서 따라 할 수 있습니다.', { n: CHANT_ORDER.filter((id) => (CHANTS.songs[id]?.cues || []).some((c) => c.fan || /\{/.test(c.text))).length })}
      </p>
      <div className="chant-tools">
        <input
          className="search"
          type="search"
          placeholder={tr('곡 이름 검색')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={tr('곡 이름 검색')}
        />
        <div className="filters">
          {FILTERS.map((f) => (
            <button key={f.id} className={'chip' + (filter === f.id ? ' on' : '')} onClick={() => setFilter(f.id)}>
              {tr(f.label)}
            </button>
          ))}
        </div>
      </div>
      {groups.length === 0 && <p className="hint">{tr('조건에 맞는 곡이 없습니다.')}</p>}
      {groups.map((g) => (
        <section key={g.album} className="set-group">
          <h3 className="album-head">
            <AlbumChip album={g.album === '기타' ? null : g.album} />
            {g.album === '기타' && tr('기타')}
          </h3>
          <ul className="song-list">
            {g.songs.map((song) => {
              const st = loadSongState(song.id)
              const fanLines = st.cues.filter((c) => c.fan || hasPart(c.text)).length
              return (
                <li key={song.id}>
                  <button
                    className="song-row"
                    style={{ '--album': ALBUM_COLORS[song.album] }}
                    onClick={() => go(`#/chant/${song.id}`)}
                  >
                    <span className="song-main">
                      <span className="song-title">
                        <SongTitle song={song} />
                        {JP_VERSIONS[song.id] && <span className="day-tag">日本語</span>}
                      </span>
                      <span className="chant-meta">
                        <Badges song={song} compact />
                        <span>{fanLines ? tr('📣 {n}곳', { n: fanLines }) : tr('📝 가사만')}</span>
                        {VIDEOS[song.id] && (VIDEOS[song.id].order || ['main']).includes('main') && <span>▶ {tr(VIDEOS[song.id].kind)}</span>}
                        {stagesOf(song.id).length > 0 && <span>{tr('📺 음방 응원')}</span>}
                        {isSynced(song.id) && <span className="synced">{tr('⏱ 싱크 완료')}</span>}
                      </span>
                    </span>
                    <span className="go">›</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      <p className="hint small source">
        {tr('응원법 출처: {src} · 연준 솔로곡·「그날이 오면」·일본곡은 공식 응원법 공지', { src: tr(CHANT_SOURCE) })}
      </p>
    </div>
  )
}

function ChantDetail({ song, go }) {
  const [state, setState] = useState(() => loadSongState(song.id))
  const video = VIDEOS[song.id]
  const options = videoOptions(song.id, state)
  const [which, setWhich] = useState(null) // 처음엔 맨 앞 영상
  const picked = options.find((o) => o.key === which) || options[0]
  const vid = picked?.id || null
  const source = useMemo(() => (vid ? { type: 'youtube', id: vid } : null), [vid])
  const sp = useSongPlayer(song.id, source)
  const player = sp.player
  const cues = state.cues
  const synced = cues.some((c) => c.t != null)
  const { offset, sure } = videoOffset(song.id, state, vid)
  const [calibrating, setCalibrating] = useState(false)
  const [follow, setFollow] = useState(() => loadJSON('chant-follow', true))
  const [showPron, setShowPron] = useState(() => loadJSON('show-pron', true))
  // 「보는 법」: 처음 한 번은 펼치고, 그 뒤로 휴대폰에서는 접어 둔다 (넓은 화면은 항상 펼침)
  const [legendOpen] = useState(() => !loadJSON('seen-legend', false) || window.matchMedia('(min-width: 900px)').matches)
  useEffect(() => saveJSON('seen-legend', true), [])
  const hasPron = cues.some((c) => c.pron)
  // 영어 모드: 응원 부분 아래에 영어 발음(로마자)
  const [showRom, setShowRom] = useState(() => loadJSON('show-rom', true))
  // 일본곡은 가사가 일본어라 로마자는 붙이지 않는다
  // 일본어 모드: 응원 부분 아래에 가타카나 읽기
  const ja = isJa()
  const roms = useMemo(() => (song.jp ? [] : cues.map(ja ? fanKana : fanRomaja)), [cues, song.jp, ja])
  const hasRom = (isEn() || ja) && roms.some(Boolean)
  const kanaInline = ja && hasRom && showRom
  const listRef = useRef(null)
  const t = player.time + offset
  const active = synced && (sure || !calibrating) ? activeIndex(cues, t) : -1

  // 한 번에 맞추기 기준 줄: 첫 번째 가사 줄
  const meta = chantMeta(song.id)
  const anchor = pickAnchor(song.id, cues)

  function setOffset(n) {
    const next = { ...loadJSON('song:' + song.id, {}), offsets: { ...state.offsets, [vid]: n } }
    // 연습 모드가 같은 영상을 쓰고 있으면 그쪽 보정값도 같이 맞춘다
    if (vid === parseYouTubeId(state.youtube)) next.offset = n
    saveJSON('song:' + song.id, next)
    setState(loadSongState(song.id))
  }

  // 이 기기에 저장된 내 값(보정·줄 시간)이 공개 싱크와 다르면 되돌리기 버튼을 보여준다
  const published = PUBLISHED_SYNC[song.id]
  const mine = loadJSON('song:' + song.id, {})
  const myOffset = mine.offsets?.[vid]
  const canReset =
    !!published &&
    ((myOffset != null && myOffset !== published.offsets?.[vid]) || mine.cues?.some((c) => c.t != null))
  function resetToPublished() {
    const next = { ...mine, offsets: { ...mine.offsets } }
    delete next.offsets[vid]
    delete next.cues
    if (vid === parseYouTubeId(state.youtube)) delete next.offset
    saveJSON('song:' + song.id, next)
    setState(loadSongState(song.id))
    setCalibrating(false)
  }

  // 일본어 버전이 있는 곡: 한국어 / 日本語 전환
  const baseId = JP_BASE[song.id] || song.id
  const jpId = JP_VERSIONS[baseId]
  const idx = CHANT_ORDER.indexOf(baseId)
  const prev = SONG_MAP[CHANT_ORDER[idx - 1]]
  const next = SONG_MAP[CHANT_ORDER[idx + 1]]

  // 직접 스크롤하면 자동 따라가기를 잠시 멈춘다 (영상 보러 위로 올라갔다가 끌려 내려오지 않게)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    const hold = () => setHeld(true)
    const onKey = (e) => ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key) && hold()
    window.addEventListener('wheel', hold, { passive: true })
    window.addEventListener('touchmove', hold, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('wheel', hold)
      window.removeEventListener('touchmove', hold)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
  function scrollToActive(behavior = 'smooth') {
    const el = listRef.current?.querySelector(`[data-idx="${active}"]`)
    if (!el) return
    const r = el.getBoundingClientRect()
    // 화면 가운데 근처에 오도록 부드럽게 스크롤
    window.scrollBy({ top: r.top - window.innerHeight * 0.42, behavior })
  }
  useEffect(() => {
    if (!follow || active < 0 || !player.playing) return
    if (held) {
      // 직접 스크롤해서 지금 가사로 돌아왔으면 다시 따라가기
      const el = listRef.current?.querySelector(`[data-idx="${active}"]`)
      const r = el?.getBoundingClientRect()
      if (r && r.top > window.innerHeight * 0.15 && r.bottom < window.innerHeight * 0.8) setHeld(false)
      return
    }
    scrollToActive()
  }, [active, follow, player.playing])
  function backToNow() {
    setHeld(false)
    scrollToActive()
  }

  function toggleFollow() {
    setFollow(!follow)
    saveJSON('chant-follow', !follow)
  }

  return (
    <div className="page chant-detail">
      <div className="chant-side">
        <button className="text-link" onClick={() => go('#/chant')}>
          {tr('← 응원법 전체')}
        </button>
        <p className="kicker">Fanchant Guide</p>
        <h1 className="page-title"><SongTitle song={song} /></h1>
        <p className="chant-album">
          <AlbumChip album={song.album} />
        </p>
        <Badges song={SONG_MAP[baseId] || song} jpVer={!!JP_BASE[song.id]} />
        {jpId && (
          <div className="seg lang-seg" role="tablist" aria-label={tr('가사 언어')}>
            <button className={baseId === song.id ? 'on' : ''} onClick={() => { saveJSON('lyrics-lang', 'ko'); go(`#/chant/${baseId}`) }}>
              한국어
            </button>
            <button className={jpId === song.id ? 'on' : ''} onClick={() => { saveJSON('lyrics-lang', 'ja'); go(`#/chant/${jpId}`) }}>
              日本語
            </button>
          </div>
        )}

        <div className="chant-player">
          {options.length > 1 && (
            <div
              className={'seg video-seg' + (options.length > 3 ? ' two-rows' : '')}
              style={{ gridTemplateColumns: `repeat(${options.length > 3 ? 2 : options.length}, 1fr)` }}
            >
              {options.map((o) => (
                <button key={o.key} className={picked === o ? 'on' : ''} onClick={() => setWhich(o.key)}>
                  {o.label}
                </button>
              ))}
            </div>
          )}
          {picked?.stage && picked.stage.note !== false && (
            <p className="stage-note">
              {picked.stage.note ? tr(picked.stage.note) : tr('📺 {show} 실제 무대예요. 팬들 응원 소리를 들으며 따라 해보세요!', { show: tr(picked.stage.show) })}
            </p>
          )}
          {picked?.key === 'main' && video?.noSync && (
            <p className="stage-note">{tr('🎬 뮤직비디오는 중간 연출 때문에 응원법 싱크가 맞지 않아요. 영상 감상용이에요.')}</p>
          )}
          {source ? (
            <VideoSlot sp={sp} source={source} />
          ) : (
            <div className="card empty">{tr('이 곡은 아직 영상이 없습니다.')}</div>
          )}
          <div className="chant-links">
            {vid && (
              <a className="btn small" href={`https://www.youtube.com/watch?v=${vid}`} target="_blank" rel="noreferrer">
                {tr('▶ 유튜브 ↗')}
              </a>
            )}
            <a className="btn small" href={melonUrl(song)} target="_blank" rel="noreferrer">
              {tr('🍈 멜론 ↗')}
            </a>
            {FEATURES.practice && (
              <button className="btn small primary" onClick={() => go(`#/practice/${song.id}`)}>
                {tr('📣 연습 모드')}
              </button>
            )}
          </div>
        </div>

        <div className="card legend-card">
          <details className="legend-fold" open={legendOpen}>
          <summary>
            <h3>{tr('보는 법')}</h3>
          </summary>
          <ul>
            <li>
              <span className="lg fan">{tr('파란 굵은 줄')}</span> {tr('다 같이 외쳐요')}
            </li>
            <li>
              <span className="lg">
                {tr('줄 안의')} <mark className="fan-part">{tr('파란 글자')}</mark>
              </span>{' '}
              {tr('그 부분만 외쳐요')}
            </li>
            <li>
              <span className="lg member">{tr('흰 글씨')}</span> {tr('멤버 파트 (듣기)')}
            </li>
            <li>
              <span className="lg">
                <s className="sung-over">{tr('취소선')}</s>
              </span>{' '}
              {tr('멤버 가사 위로 팬이 대신 외쳐요')}
            </li>
          </ul>
          </details>
          {synced && vid && (
            <SyncCalibrator
              anchor={anchor}
              player={player}
              offset={offset}
              sure={sure}
              setOffset={setOffset}
              calibrating={calibrating || !sure}
              setCalibrating={setCalibrating}
              onReset={canReset ? resetToPublished : undefined}
            />
          )}
          {hasPron && !ja && (
            <button
              className={'chip follow' + (showPron ? ' on' : '')}
              onClick={() => {
                setShowPron(!showPron)
                saveJSON('show-pron', !showPron)
              }}
            >
              {tr('🇰🇷 한국어 발음 {v}', { v: tr(showPron ? '켜짐' : '꺼짐') })}
            </button>
          )}{' '}
          {hasRom && (
            <button
              className={'chip follow' + (showRom ? ' on' : '')}
              onClick={() => {
                setShowRom(!showRom)
                saveJSON('show-rom', !showRom)
              }}
            >
              {tr(ja ? '🔤 가타카나 읽기 {v}' : '🔤 영어 발음 {v}', { v: tr(showRom ? '켜짐' : '꺼짐') })}
            </button>
          )}{' '}
          {synced && (
            <button className={'chip follow' + (follow ? ' on' : '')} onClick={toggleFollow}>
              {tr(follow ? '자동 따라가기 켜짐' : '자동 따라가기 꺼짐')}
            </button>
          )}
        </div>
      </div>

      <div className="chant-main">
        <ol className="chant-lines" ref={listRef}>
          {cues.map((c, i) => (
            <li
              key={i}
              data-idx={i}
              className={
                'chant-line' + (c.fan ? ' fan' : '') + (i === active ? ' active' : '') + (active >= 0 && i < active ? ' past' : '')
              }
            >
              <button
                disabled={c.t == null || !player.ready}
                onClick={() => {
                  setHeld(false)
                  player.seek(Math.max(0, c.t - offset - 0.3))
                  player.play()
                }}
              >
                {/* 일본어: 줄바꿈 없이 응원 글자 바로 뒤 괄호로. 줄 전체가 응원이면 줄 끝에 한 번 */}
                <CueText text={c.text} read={kanaInline && !c.fan ? kanaReading : undefined} />
                {kanaInline && c.fan && roms[i] && <span className="rom-inline">({roms[i].replace(/^\(([^()]*)\)$/, '$1')})</span>}
                {showPron && !ja && c.pron && (
                  <span className="pron">
                    <CueText text={c.pron} />
                  </span>
                )}
                {hasRom && showRom && !ja && roms[i] && <span className="rom">{roms[i]}</span>}
              </button>
            </li>
          ))}
        </ol>

        <nav className="prev-next">
          {prev ? (
            <button className="text-link" onClick={() => go(`#/chant/${prev.id}`)}>
              ← {songTitle(prev, false).main}
            </button>
          ) : (
            <span />
          )}
          {next && (
            <button className="text-link" onClick={() => go(`#/chant/${next.id}`)}>
              {songTitle(next, false).main} →
            </button>
          )}
        </nav>
        <p className="hint small source">
          {tr('응원법 출처: {src}', { src: tr(meta?.source || CHANT_SOURCE) })}
          <br />
          {tr(TIMING_SOURCE)}
        </p>
      </div>

      {player.ready && follow && held && player.playing && (
        <button className="back-to-now" onClick={backToNow}>
          {tr('↓ 지금 가사로')}
        </button>
      )}
      {player.ready && (
        <div className="mini-player">
          <button className="icon-btn" onClick={() => player.seek(player.getTime() - 5)} aria-label={tr('5초 뒤로')}>
            ↺5
          </button>
          <button
            className="icon-btn big"
            onClick={() => (player.playing ? player.pause() : player.play())}
            aria-label={tr(player.playing ? '일시정지' : '재생')}
          >
            {player.playing ? '⏸' : '▶'}
          </button>
          <button className="icon-btn" onClick={() => player.seek(player.getTime() + 5)} aria-label={tr('5초 앞으로')}>
            5↻
          </button>
          <span className="mini-time">{formatTime(player.time)}</span>
          {synced && (calibrating || !sure) && (
            <button
              className="btn primary mini-now"
              disabled={!player.playing}
              onClick={() => {
                calibrate(anchor, player, setOffset)
                setCalibrating(false)
              }}
            >
              {tr('지금!')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
