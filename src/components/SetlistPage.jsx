import { useState } from 'react'
import SongTitle from './SongTitle'
import { SETLISTS, APPEARANCES, TOURS } from '../data/setlists'
import { SONGS, SONG_MAP } from '../data/songs'
import Badges, { Legend } from './Badges'
import AlbumChip from './AlbumChip'
import { ALBUM_COLORS } from '../data/albums'
import { tr, trData } from '../lib/i18n'
import { CHANT_ORDER, JP_VERSIONS } from '../data/cheers'
import { FEATURES } from '../config'

// 응원법이 있으면 응원법 화면, 없으면 연습 화면 (연습 모드를 숨겼으면 누를 수 없음)
const songLink = (id) => (CHANT_ORDER.includes(id) ? `#/chant/${id}` : FEATURES.practice ? `#/practice/${id}` : null)

const FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'title', label: '👑 타이틀' },
  { id: 'new', label: '✨ 신곡' },
  { id: 'perfect-storm', label: '🌪️ PERFECT STORM' },
  { id: 'past', label: '🔁 지난 투어' },
  { id: 'jp', label: '🇯🇵 일본곡' },
  { id: 'solo', label: '🎤 솔로' },
  { id: 'cheer', label: '📣 준비됨' },
]


export default function SetlistPage({ go, hasCheer }) {
  // tab: 투어 key | 'all'(곡 모아보기)
  const [tab, setTab] = useState(TOURS[0].key)
  const [showId, setShowId] = useState(null)
  const [filter, setFilter] = useState('all')
  const [zoom, setZoom] = useState(null)

  // 진행 중인 투어(STEAL THE WIND)는 최근 공연부터, 지난 투어는 날짜순 (보통 서울 → 일본)
  const latestFirst = tab === 'steal-the-wind'
  const shows = SETLISTS.filter((s) => s.tourKey === tab).sort((a, b) => (latestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)))
  const current = shows.find((s) => s.id === showId) || shows[0]
  const tour = TOURS.find((t) => t.key === tab)

  function pickTour(key) {
    setTab(key)
    setShowId(null)
  }

  return (
    <div className="page">
      <p className="kicker">Setlist</p>
      <h1 className="page-title">{tr('세트리스트')}</h1>
      <p className="hint">
        {tr('STEAL THE WIND 서울 공연과 지난 콘서트들의 서울·일본 공연을 모아뒀어요. ')}
        {tr(FEATURES.practice ? '곡을 누르면 응원법(없으면 연습 화면)으로 가요.' : '응원법이 있는 곡(📣)을 누르면 응원법 화면으로 가요.')}
      </p>
      <details className="legend-toggle">
        <summary>{tr('ℹ️ 아이콘 설명')}</summary>
        <Legend />
      </details>

      <div className="tabs" role="tablist" aria-label={tr('투어 선택')}>
        {TOURS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            className={'tab' + (tab === t.key ? ' on' : '')}
            style={tab === t.key && t.theme ? { background: t.theme.accent, borderColor: t.theme.accent, color: t.theme.tabInk } : undefined}
            onClick={() => pickTour(t.key)}
          >
            <span className="tab-year">{t.years}</span> {t.name}
          </button>
        ))}
        <button
          role="tab"
          aria-selected={tab === 'all'}
          className={'tab' + (tab === 'all' ? ' on' : '')}
          onClick={() => pickTour('all')}
        >
          {tr('📚 곡 모아보기')}
        </button>
      </div>

      {tour && <TourBanner tour={tour} onPoster={setZoom} />}
      {zoom && (
        <button className="lightbox" onClick={() => setZoom(null)} aria-label={tr('닫기')}>
          <img src={zoom} alt={tr('{name} 포스터', { name: tour?.name })} />
        </button>
      )}

      {current && (
        <div className="setlist">
          <div className="filters" aria-label={tr('공연 선택')}>
            {shows.map((s) => (
              <button
                key={s.id}
                className={'chip' + (current.id === s.id ? ' on' : '')}
                onClick={() => setShowId(s.id)}
              >
                {s.region === 'KR' ? '🇰🇷' : '🇯🇵'} {trData(s.label)}
              </button>
            ))}
          </div>
          <p className="setlist-meta">
            {current.tour || tour?.full} · {trData(current.venue)} · {current.date.replaceAll('-', '.')}
          </p>
          {current.notes && (
            <ul className="setlist-notes">
              {current.notes.map((n) => (
                <li key={n}>{tr(n)}</li>
              ))}
            </ul>
          )}
          {(() => {
            let n = 0
            return current.groups.map((g) => (
              <section key={g.name} className="set-group">
                <h3>{trData(g.name)}</h3>
                <ol>
                  {g.items.map((it, i) => {
                    const song = SONG_MAP[it.song]
                    const encore = g.name.startsWith('앙코르') || g.name.startsWith('앵콜')
                    if (!encore) n += 1
                    return (
                      <li key={g.name + i}>
                        <SongRow song={song} go={go} num={encore ? `E${i + 1}` : n} jpVer={it.jpVer} by={it.by} day={it.day} hasCheer={hasCheer} />
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))
          })()}
          <p className="hint small">
            {tr('출처: {src} · 앙코르는 공연 날마다 달라요. 틀린 부분이 있으면 알려주세요.', { src: tr(current.source || 'setlist.fm·공연 후기 기사') })}
          </p>
        </div>
      )}

      {tab === 'all' && (
        <div className="setlist">
          <div className="filters">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                className={'chip' + (filter === f.id ? ' on' : '')}
                onClick={() => setFilter(f.id)}
              >
                {tr(f.label)}
              </button>
            ))}
          </div>
          <ul className="song-list">
            {SONGS.filter((s) => !s.jpOf).filter((s) => {
              if (filter === 'title') return s.title_
              if (filter === 'new') return s.isNew
              if (filter === 'perfect-storm') return s.album === 'PERFECT STORM'
              if (filter === 'past') return APPEARANCES[s.id]
              if (filter === 'jp') return s.jp
              if (filter === 'solo') return s.solo
              if (filter === 'cheer') return hasCheer(s.id)
              return true
            }).map((song) => (
              <li key={song.id}>
                <SongRow song={song} go={go} hasCheer={hasCheer} full />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function SongRow({ song, go, num, jpVer, by, day, hasCheer, full = false }) {
  // 일본어 버전으로 부른 곡은 일본어 응원법이 있으면 그쪽으로 연결
  const link = (jpVer && JP_VERSIONS[song.id] && `#/chant/${JP_VERSIONS[song.id]}`) || songLink(song.id)
  const Row = link ? 'button' : 'div'
  return (
    <Row
      className={'song-row' + (link ? '' : ' no-link')}
      style={{ '--album': ALBUM_COLORS[song.album] }}
      onClick={link ? () => go(link) : undefined}
    >
      {num != null && <span className="num">{num}</span>}
      <span className="song-main">
        <span className="song-title">
          <SongTitle song={song} full={full} sub={full} />
          {jpVer && <span className="ver"> (Japanese ver.)</span>}
          {by && <span className="by"> ({trData(by)})</span>}
          {day && <span className="day-tag">{day}</span>}
        </span>
        <span className="row-meta">
          <AlbumChip album={song.album} small />
          <Badges song={song} jpVer={jpVer} hasCheer={hasCheer(song.id)} compact={!full} />
        </span>
      </span>
      {link && <span className="go">›</span>}
    </Row>
  )
}

// 투어 배너: 공식 포스터의 로고·색. 포스터가 없는 투어는 글자 로고로 보여준다.
function TourBanner({ tour, onPoster }) {
  const th = tour.theme
  const style = th
    ? { '--tour-bg': th.bg, '--tour-accent': th.accent, '--tour-ink': th.ink, '--tour-glow': th.glow }
    : undefined
  return (
    <section className={'tour-banner' + (th ? ' themed' : '')} style={style}>
      <div className="tour-banner-text">
        <p className="tour-banner-years">{tour.years}</p>
        {th?.logo ? (
          <img className="tour-banner-logo" src={th.logo} alt={tour.full} />
        ) : (
          <p className="tour-banner-name">{tour.name}</p>
        )}
        {!th?.logo && <p className="tour-banner-full">{tour.full}</p>}
      </div>
      {th?.poster && (
        <button className="tour-banner-poster" onClick={() => onPoster(th.poster)} aria-label={tr('포스터 크게 보기')}>
          <img src={th.poster} alt={tr('{name} 포스터', { name: tour.name })} loading="lazy" />
        </button>
      )}
    </section>
  )
}
