import { useCallback, useEffect, useState } from 'react'
import TourPage from './components/TourPage'
import SetlistPage from './components/SetlistPage'
import PracticePage, { loadSongState } from './components/PracticePage'
import SyncStudio from './components/SyncStudio'
import ChantPage from './components/ChantPage'
import { PlayerProvider } from './lib/PlayerContext'
import { FEATURES } from './config'
import { LANGS, initialLang, saveLang, setCurrentLang, tr } from './lib/i18n'
import './App.css'

// 주소 끝(#/tour, #/setlist, #/practice/곡id)으로 화면을 나눈다.
function readRoute() {
  const [, page = 'tour', id] = window.location.hash.split('/')
  return { page, id }
}

const NAV = [
  { page: 'tour', icon: '🌬️', label: '투어' },
  { page: 'setlist', icon: '🎵', label: '세트리스트' },
  { page: 'chant', icon: '📣', label: '응원법' },
  { page: 'practice', icon: '🎧', label: '연습', hidden: !FEATURES.practice },
].filter((n) => !n.hidden)

export default function App() {
  const [route, setRoute] = useState(readRoute)
  const [, setVersion] = useState(0)
  // 한국어/영어: 바꾸면 App이 다시 그려지면서 모든 화면 글자가 바뀐다
  const [lang, setLang] = useState(initialLang)
  setCurrentLang(lang)
  const changeLang = (next) => {
    saveLang(next)
    setLang(next)
  }

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = useCallback((hash) => {
    window.location.hash = hash
  }, [])

  // 응원(팬 파트)이 한 줄이라도 있어야 '응원법 있음' (가사만 있는 곡은 제외)
  const hasCheer = (id) => loadSongState(id).cues.some((c) => c.fan || /\{/.test(c.text))
  const onSaved = useCallback(() => setVersion((v) => v + 1), [])

  return (
    <PlayerProvider go={go}>
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/tour" aria-label={tr('STEAL THE WIND 홈')}>
          <img src="/images/logo-cream.webp" alt="STEAL THE WIND" width="770" height="306" />
        </a>
        <nav className="topnav">
          {NAV.map((n) => (
            <a key={n.page} href={`#/${n.page}`} className={route.page === n.page ? 'on' : ''}>
              {n.icon} {tr(n.label)}
            </a>
          ))}
        </nav>
        <select className="lang-toggle" value={lang} onChange={(e) => changeLang(e.target.value)} aria-label="Language / 언어 / 言語">
          {LANGS.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </select>
      </header>

      <main>
        {route.page === 'setlist' && <SetlistPage go={go} hasCheer={hasCheer} />}
        {route.page === 'practice' && (
          <PracticePage songId={route.id} go={go} hasCheer={hasCheer} onSaved={onSaved} />
        )}
        {route.page === 'chant' && <ChantPage songId={route.id} go={go} />}
        {/* 싱크 맞추기 테스트 페이지: 메뉴에 없고 주소(#/sync)로만 들어온다 */}
        {route.page === 'sync' && <SyncStudio songId={route.id} go={go} />}
        {!['setlist', 'practice', 'chant', 'sync'].includes(route.page) && <TourPage go={go} />}
      </main>

      <footer className="footer">
        {tr(
          '이 사이트는 투바투 늦덕이 콘서트 대비 응원 연습을 위해 임의로 만든 비영리 비공식 팬 페이지입니다. 이미지·영상·가사의 저작권은 BIGHIT MUSIC에 있으며, 응원법은 공식사이트, weverse, 나무위키 문서 등을 참고했습니다.',
        )}
      </footer>

      <nav className="bottomnav">
        {NAV.map((n) => (
          <a key={n.page} href={`#/${n.page}`} className={route.page === n.page ? 'on' : ''}>
            <span className="bn-icon">{n.icon}</span>
            <span>{tr(n.label)}</span>
          </a>
        ))}
      </nav>
    </div>
    </PlayerProvider>
  )
}
