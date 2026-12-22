// 싱크 맞추기 테스트 페이지 (#/sync/곡id) — 메뉴에는 없고 주소로만 들어온다.
// 여기서 맞춘 값은 이 기기에 "초안"으로만 저장되고, 공개 화면에는 영향을 주지 않는다.
// "내보내기"로 만든 파일을 GitHub의 src/data/sync/곡id.json 에 올리면 모든 방문자의 기본값이 된다.
import { useEffect, useMemo, useRef, useState } from 'react'
import { SONG_MAP } from '../data/songs'
import { CHANT_ORDER, JP_VERSIONS, DEFAULT_CHEERS, PUBLISHED_SYNC, pickAnchor, videoOffset } from '../data/cheers'
import { useSongPlayer } from '../lib/PlayerContext'
import { videoOptions } from '../lib/videoOptions'
import { activeIndex, formatTime } from '../lib/cues'
import { loadJSON, saveJSON } from '../lib/storage'
import VideoSlot from './VideoSlot'
import CueText from './CueText'
import SyncCalibrator, { REACTION } from './SyncCalibrator'

const REPO = 'https://github.com/seung-min-lee-87/txt-steal-concert'
const RATES = [1, 0.75, 0.5]
const r2 = (n) => Math.round(n * 100) / 100

// 일본어 버전도 싱크 페이지에서 고를 수 있게: 원곡 바로 다음에 끼워 넣는다
const ALL_IDS = CHANT_ORDER.flatMap((x) => (JP_VERSIONS[x] ? [x, JP_VERSIONS[x]] : [x]))

export default function SyncStudio({ songId, go }) {
  const id = SONG_MAP[songId] && ALL_IDS.includes(songId) ? songId : CHANT_ORDER[0]
  return <Studio key={id} song={SONG_MAP[id]} go={go} />
}

function Studio({ song, go }) {
  const base = useMemo(() => ({ youtube: '', cues: [], ...DEFAULT_CHEERS[song.id] }), [song.id])
  const [draft, setDraftState] = useState(() => loadJSON('syncdraft:' + song.id, { times: {}, offsets: {} }))
  const setDraft = (next) => {
    setDraftState(next)
    saveJSON('syncdraft:' + song.id, next)
  }

  const options = videoOptions(song.id, base)
  const [which, setWhich] = useState(null) // 처음엔 맨 앞 영상
  const picked = options.find((o) => o.key === which) || options[0]
  const vid = picked?.id || null
  const source = useMemo(() => (vid ? { type: 'youtube', id: vid } : null), [vid])
  const sp = useSongPlayer(song.id, source)
  const player = sp.player

  // 공개 기본값 + 이 기기의 초안
  const cues = base.cues.map((c, i) => (draft.times[i] != null ? { ...c, t: draft.times[i] } : c))
  const guess = videoOffset(song.id, {}, vid)
  const offset = draft.offsets[vid] ?? guess.offset
  const sure = draft.offsets[vid] != null || guess.sure
  const [calibrating, setCalibrating] = useState(false)
  const setOffset = (n) => setDraft({ ...draft, offsets: { ...draft.offsets, [vid]: n } })

  const now = player.time + offset
  const active = activeIndex(cues, now)
  const [cursor, setCursor] = useState(0)
  const [rate, setRateState] = useState(1)
  const listRef = useRef(null)

  // 기준 줄: 이 기기에서 고른 줄 > 공개 싱크 파일의 줄 > 기본
  const anchorIdx = draft.anchor ?? PUBLISHED_SYNC[song.id]?.anchor
  const anchor = pickAnchor(song.id, cues, anchorIdx)

  function setTime(i, t) {
    setDraft({ ...draft, times: { ...draft.times, [i]: r2(Math.max(0, t)) } })
  }

  // 지금 들리는 순간을 커서 줄의 시작 시간으로 찍고 다음 줄로
  // 멈춘 상태에서 누르면 멈춘 그 위치를 그대로 찍는다 (되감기·앞으로로 정확한 위치를 찾은 뒤 찍을 때)
  const [notice, setNotice] = useState('')
  function tapNow() {
    if (!sure) {
      setNotice('먼저 위의 「영상과 한 번만 맞춰주세요」에서 지금!을 눌러 이 영상을 보정해 주세요.')
      return
    }
    setNotice('')
    // 재생 중이면 사람 반응 시간만큼 빼준다. 느리게 재생하면 그만큼 영상 시간으로는 짧아진다
    const reaction = player.playing ? REACTION * rate : 0
    setTime(cursor, player.getTime() + offset - reaction)
    setCursor(Math.min(cursor + 1, cues.length - 1))
  }

  function jumpTo(i) {
    setCursor(i)
    const t = cues[i].t
    if (t != null && player.ready) player.seek(Math.max(0, t - offset - 1.5))
  }

  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    listRef.current?.querySelector(`[data-idx="${cursor}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [cursor])

  function changeRate() {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]
    setRateState(next)
    player.setRate(next)
  }

  // 내보내기: 공개본과 초안을 합친 전체 값
  const exported = useMemo(() => {
    const offsets = { ...(PUBLISHED_SYNC[song.id]?.offsets || {}), ...draft.offsets }
    const times = cues.map((c) => (c.t == null ? null : r2(c.t)))
    const anchorLine = anchorIdx != null ? `,\n  "anchor": ${anchorIdx}` : ''
    return `{\n  "times": ${JSON.stringify(times)},\n  "offsets": ${JSON.stringify(offsets)}${anchorLine}\n}\n`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, song.id, anchorIdx])
  const edited = Object.keys(draft.times).length + Object.keys(draft.offsets).length + (draft.anchor != null ? 1 : 0)
  const published = !!PUBLISHED_SYNC[song.id]
  const githubUrl = published
    ? `${REPO}/edit/main/src/data/sync/${song.id}.json`
    : `${REPO}/new/main/src/data/sync?filename=${song.id}.json&value=${encodeURIComponent(exported)}`
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(exported)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="page studio">
      <p className="kicker">Sync Studio · 테스트 페이지</p>
      <h1 className="page-title">🔧 싱크 맞추기</h1>
      <select className="studio-select" value={song.id} onChange={(e) => go(`#/sync/${e.target.value}`)}>
        {ALL_IDS.map((sid) => (
          <option key={sid} value={sid}>
            {PUBLISHED_SYNC[sid] ? '✅ ' : ''}
            {SONG_MAP[sid]?.title}
          </option>
        ))}
      </select>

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
      <div className="studio-grid">
      <div className="studio-side">
      <div className="studio-video">
        <VideoSlot sp={sp} source={source} />
      </div>

      <div className="card studio-help">
        <b>순서</b>
        <ol>
          <li>
            <b>영상 보정</b>: 영상마다 앞부분 길이가 달라요. 아래에서 「지금!」으로 먼저 맞춰요.
          </li>
          <li>
            <b>줄별 시간</b>: 줄을 눌러 고른 뒤, 그 줄이 시작되는 순간 「⏱ 찍기」. 자동으로 다음 줄로 넘어가요. ±0.1로 미세 조정.
          </li>
          <li>
            <b>내보내기</b>: 맨 아래 버튼으로 GitHub에 올리면 공개 화면에 반영돼요.
          </li>
        </ol>
        <p className="hint small">
          줄별 시간은 음원 기준이라 한 영상에서 맞추면 다른 영상에도 그대로 쓰여요. 안무 연습 영상처럼 음원과 같은 영상에서 맞추는 게
          가장 정확해요.
        </p>
      </div>

      <p className="studio-anchor">
        🎯 영상 맞추기 기준 줄: <b>{anchor ? <CueText text={anchor.text} /> : '없음'}</b>{' '}
        <button
          className="btn small ghost"
          disabled={cues[cursor]?.t == null || cues[cursor] === anchor}
          onClick={() => {
            setDraft({ ...draft, anchor: cursor })
            setCalibrating(true)
          }}
        >
          선택한 줄({cursor + 1}번)로 바꾸기
        </button>
      </p>
      {vid && (
        <SyncCalibrator
          anchor={anchor}
          player={player}
          offset={offset}
          sure={sure}
          setOffset={setOffset}
          calibrating={calibrating || !sure}
          setCalibrating={setCalibrating}
        />
      )}
      <div className="card studio-export">
        <h3>내보내기</h3>
        <p className="hint small">
          이 기기에서 바꾼 곳: {edited}개 {published ? '· ✅ 공개 싱크 파일 있음' : '· 아직 공개 싱크 파일 없음'}
        </p>
        <textarea readOnly value={exported} rows={4} onFocus={(e) => e.target.select()} />
        <div className="studio-export-btns">
          <button className="btn small" onClick={copy}>
            {copied ? '✔ 복사됨' : '📋 복사'}
          </button>
          <a className="btn small primary" href={githubUrl} target="_blank" rel="noreferrer">
            {published ? 'GitHub 파일 열기 ↗' : 'GitHub에 새 파일로 올리기 ↗'}
          </a>
          <button
            className="btn small ghost"
            onClick={() => window.confirm('이 기기의 초안을 지우고 공개본으로 되돌릴까요?') && setDraft({ times: {}, offsets: {} })}
          >
            초안 지우기
          </button>
        </div>
        <p className="hint small">
          {published
            ? 'GitHub 파일을 열고 ✏️ → 내용 전부 지우고 붙여넣기 → Commit changes'
            : '열린 GitHub 화면에서 바로 Commit changes만 누르면 돼요.'}
        </p>
        {!published && (
          // 화면이 예전 버전이라 방금 올린 파일을 모를 때: "같은 이름 파일이 있다" 오류가 나면 이쪽으로
          <p className="hint small">
            「A file with the same name already exists」 오류가 나면 이미 올린 파일이 있는 거예요 →{' '}
            <a href={`${REPO}/edit/main/src/data/sync/${song.id}.json`} target="_blank" rel="noreferrer">
              기존 파일 열기 ↗
            </a>{' '}
            에서 내용 전부 지우고 붙여넣기
          </p>
        )}
      </div>
      </div>

      <ol className="studio-lines" ref={listRef}>
        {cues.map((c, i) => (
          <li
            key={i}
            data-idx={i}
            className={
              'studio-line' +
              (c.fan ? ' fan' : '') +
              (i === active ? ' active' : '') +
              (i === cursor ? ' cursor' : '') +
              (draft.times[i] != null ? ' edited' : '')
            }
          >
            <button className="studio-text" onClick={() => jumpTo(i)}>
              <span className="studio-t">
                {c === anchor && <span title="영상 맞추기 기준 줄">🎯 </span>}
                {c.t == null ? '--:--' : formatTime(c.t)}
              </span>
              <span>
                <CueText text={c.text} />
                {c.pron && (
                  <span className="pron">
                    <CueText text={c.pron} />
                  </span>
                )}
              </span>
            </button>
            <span className="studio-nudge">
              <button onClick={() => c.t != null && setTime(i, c.t - 0.1)} aria-label="0.1초 빠르게">
                −.1
              </button>
              <button onClick={() => c.t != null && setTime(i, c.t + 0.1)} aria-label="0.1초 늦게">
                +.1
              </button>
            </span>
          </li>
        ))}
      </ol>

      </div>

      {player.ready && (
        <div className="mini-player studio-bar">
          <button className="icon-btn" onClick={() => player.seek(player.getTime() - 2)} aria-label="2초 뒤로">
            ↺2
          </button>
          <button
            className="icon-btn big"
            onClick={() => (player.playing ? player.pause() : player.play())}
            aria-label={player.playing ? '일시정지' : '재생'}
          >
            {player.playing ? '⏸' : '▶'}
          </button>
          <button className="icon-btn" onClick={changeRate} aria-label="재생 속도">
            {rate}×
          </button>
          <span className="mini-time">{formatTime(player.time)}</span>
          <button className="btn primary mini-now" onClick={tapNow}>
            ⏱ 찍기 ({cursor + 1}번)
          </button>
          {notice && <p className="studio-notice">{notice}</p>}
        </div>
      )}
    </div>
  )
}
