// BE:STATS の配信：読む正本のシートと、置き先（R2）の設定。
// シートの ID は「BE:STATS 実装指示書」2-3。シート名・列名を変えたときは、ここと transform.mjs を直す。
export const SOURCES = {
  metrics: {id: '1a-ueC2ucNf_kUBd8flv0gVc__oIo4KuKDDgXSg5x4mw', label: 'BE:FIRST｜指標データDB', sheets: ['指標_日次']},
  youtube: {id: '1xrhycLduVLkyNE7RbmP0iJfua4a6c7ygfctUWD6hWiU', label: 'BE:FIRST｜YouTube', sheets: ['動画', 'short', 'TikTok']},
  tv: {id: '1yqWMx4VEMHrWtEfgph0-h13bxZ7tMKUbJIQtpLNGtGY', label: 'BE:FIRST｜TV番組', sheets: ['出演明細', '披露曲明細', '番組マスター', 'マトリクス']},
  // ライブは BF_記録（しーちゃんが書き込むファイル）へ移した（2026-12-19）。単独・フェスは「公演一覧」1つにまとめ、列名・値は日本語
  live: {id: '1COEhyVsl34l8y1i5xf-DqoOk7i10FldKNGnOizvLckI', label: 'BF_記録（ライブ）', sheets: ['ツアー一覧', '公演一覧', '公演別セトリ']},
  songs: {id: '1-1AY6-BACOaGW3HIgYS0UjFMPSh-cjvYMMnJ_UYoRFY', label: 'BMSG _Universe_DB（Universe Core）', sheets: ['06_Songs', '02_Members', '07_SongCredits', '08_LyricsParts', '10_PerformanceMetrics', '12_Releases']},
};

export const BUCKET = 'bmsg-bestats-json';
export const PUBLIC_URL = 'https://pub-8a6efe7a6b2148ea98d189fb30dce283.r2.dev';
export const FILES = ['metrics.json', 'youtube.json', 'tv.json', 'live.json', 'songs.json', 'events.json', 'anniversaries.json', 'parts.json'];
export const BEFIRST_ARTIST_ID = 'G1';
// 画面にも集計にも出さない名前（どんな場合も、メンバー一覧から外す）
export const HIDDEN_MEMBER_NAMES = ['RYOKI'];
// 題名にこれが入っている動画は、数には入れるが、配信の題名から名前を消して hidden: true を付ける（画面の一覧には出さない。表記ゆれも）
export const HIDDEN_TITLE_WORDS = ['RYOKI', 'リョウキ', 'りょうき', 'ﾘｮｳｷ'];

// 歌割り（parts.json）で、歌った行の回数を数える言葉（テーマごと）。歌詞の本文は配信しない（数だけ）。
// 日本語は言葉の頭で探す（「輝」は輝く・輝き、「変わ」は変わる・変われ）。英語は単語の頭から探し、大文字・小文字を区別しない（Fly は butterfly に当たらない）。
// 5曲未満にしか出ない言葉は入れない（2026-12-03 に本物の歌詞で数えて決めた）。
export const PHRASE_THEMES = [
  {name: '夢・未来', words: ['夢', '未来', '明日']},
  {name: '光と夜', words: ['光', '輝', '夜', '星', '空']},
  {name: '仲間', words: ['君', '僕ら', '仲間']},
  {name: '気持ち', words: ['心', '愛', '涙']},
  {name: '意志', words: ['変わ', '進', '証明', '自分', '生き', '走']},
  {name: '歌と踊り', words: ['声', '踊', 'Dance']},
  {name: '上を目指す', words: ['世界', '時代']},
  {name: '英語', words: ['Love', 'First', 'Fly']},
];
// 試しに数えるだけの言葉（配信には入れない。試し実行のログに回数が出る）。入れるか決めたら PHRASE_THEMES に移す
export const PHRASE_TRIAL = [];
// 06_Songs の PartAnalysis（歌割りの分析の区分）。歌割りの分析に入れるのは「6人」だけ（ユニット・コラボは表示だけ）。空欄は「6人」として扱い、注意を出す
export const PART_ANALYSIS_TYPES = ['6人', 'ユニット', 'コラボ'];
export const PART_ANALYSIS_DEFAULT = '6人';
// 歌詞の Singer 欄で「全員」を表す ID
export const ALL_SINGER_ID = '99';

// 指標（この7つだけ使う。ほかが出てきたら無視して、ログに出す）
export const METRICS = [
  {id: 'spotify_monthly_listeners', name: 'Spotify 月間リスナー', media: 'spotify', unit: '人'},
  {id: 'youtube_total_views', name: 'YouTube 総再生', media: 'youtube', unit: '回'},
  {id: 'spotify_followers', name: 'Spotify フォロワー', media: 'spotify', unit: '人'},
  {id: 'youtube_subscribers', name: 'YouTube 登録者', media: 'youtube', unit: '人'},
  {id: 'instagram_followers_official', name: 'Instagram フォロワー', media: 'instagram', unit: '人'},
  {id: 'x_followers_official', name: 'X フォロワー', media: 'x', unit: '人'},
  {id: 'tiktok_followers_official', name: 'TikTok フォロワー', media: 'tiktok', unit: '人'},
];

// SNS の総フォロワー（作る数字）：この4つの合計。どれかがその日に無いときは、その前の日の値を使う。4つそろうまでは null
export const SNS_TOTAL = {id: 'sns_followers_total', name: 'SNS 総フォロワー', media: 'sns', unit: '人',
  parts: ['youtube_subscribers', 'instagram_followers_official', 'x_followers_official', 'tiktok_followers_official']};

// 出来事（年末・夏）の期間（固定）
export const SEASONS = {
  year_end: {start: '11-10', end: '01-05', label: '年末'},
  summer: {start: '07-20', end: '08-31', label: '夏'},
};
