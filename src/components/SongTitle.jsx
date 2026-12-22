import { songTitle } from '../lib/titles'

// 곡 제목. 영어·일본어 모드에서 한글 제목이면 영어/일본어 제목 + 작은 한글 제목
export default function SongTitle({ song, full = true, sub = true }) {
  const t = songTitle(song, full)
  return (
    <>
      {t.main}
      {sub && t.sub && <span className="title-ko">{t.sub}</span>}
    </>
  )
}
