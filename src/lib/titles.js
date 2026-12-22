// 영어·일본어 모드의 곡 제목: 한글 제목은 영어(일본어 모드는 공식 일본어 제목)를 앞에, 한글을 작게 같이 보여준다.
// 예: 어느날 머리에서 뿔이 자랐다 (CROWN) → CROWN / 일본어: ある日、頭からツノが生えた
import { isJa, isKo } from './i18n'
import { romanize } from './romaja'
import { JP_VERSIONS } from '../data/cheers'
import { SONG_MAP } from '../data/songs'

const HANGUL = /[가-힣]/

// "한글 (English) [Japanese Ver.]" → { ko, en, tag }
function split(title) {
  const m = title.match(/^(.*?)\s*\(([^()]*[A-Za-z][^()]*)\)\s*(\[[^\]]*\])?\s*$/)
  if (m && HANGUL.test(m[1]) && !HANGUL.test(m[2])) return { ko: m[1], en: m[2], tag: m[3] || '' }
  return null
}

// 일본어 버전의 공식 일본어 제목 (일본 글자가 있는 것만): ある日、頭からツノが生えた (CROWN) → ある日、頭からツノが生えた
function jpTitle(id) {
  const jp = SONG_MAP[JP_VERSIONS[id]]
  if (!jp) return null
  const t = jp.title.replace(/\s*\[Japanese Ver\.\]\s*$/, '').replace(/\s*\([^()]*\)\s*$/, '').replace(/\s*feat\..*$/, '')
  return /[\u3040-\u30ff\u4e00-\u9fff]/.test(t) && !HANGUL.test(t) ? t : null
}

// { main, sub }: main = 크게 보일 제목, sub = 작게 같이 보일 한글 제목 (없으면 null)
export function songTitle(song, full = true) {
  const base = full ? song.title : song.short || song.title
  if (isKo() || !HANGUL.test(song.title)) return { main: base, sub: null }
  const p = split(song.title)
  const ko = p ? p.ko : song.title
  let main = p ? p.en + (p.tag ? ' ' + p.tag : '') : romanize(song.title)
  if (isJa() && !song.jpOf) main = jpTitle(song.id) || main
  return { main, sub: ko }
}
