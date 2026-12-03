// BE:STATS の配信：読む正本のシートと、置き先（R2）の設定。
// シートの ID は「BE:STATS 実装指示書」2-3。シート名・列名を変えたときは、ここと transform.mjs を直す。
export const SOURCES = {
  metrics: {id: '1a-ueC2ucNf_kUBd8flv0gVc__oIo4KuKDDgXSg5x4mw', label: 'BE:FIRST｜指標データDB', sheets: ['指標_日次']},
  youtube: {id: '1xrhycLduVLkyNE7RbmP0iJfua4a6c7ygfctUWD6hWiU', label: 'BE:FIRST｜YouTube', sheets: ['動画', 'short']},
  tv: {id: '1yqWMx4VEMHrWtEfgph0-h13bxZ7tMKUbJIQtpLNGtGY', label: 'BE:FIRST｜TV番組', sheets: ['出演明細', '披露曲明細', '番組マスター', 'マトリクス']},
  live: {id: '1ocBRkLtCKURaeXfwwa9AhXajH88ZTmt9pt6GTGkvzVM', label: 'BE:FIRST｜ライブ', sheets: ['ツアー一覧', '公演一覧', '公演別セトリ', 'リリース一覧']},
  songs: {id: '1-1AY6-BACOaGW3HIgYS0UjFMPSh-cjvYMMnJ_UYoRFY', label: 'BMSG _Universe_DB（Universe Core）', sheets: ['06_Songs', '02_Members', '07_SongCredits', '08_LyricsParts', '10_PerformanceMetrics']},
};

export const BUCKET = 'bmsg-bestats-json';
export const PUBLIC_URL = 'https://pub-8a6efe7a6b2148ea98d189fb30dce283.r2.dev';
export const FILES = ['metrics.json', 'youtube.json', 'tv.json', 'live.json', 'songs.json', 'events.json', 'anniversaries.json', 'parts.json'];
export const BEFIRST_ARTIST_ID = 'G1';
// 画面にも集計にも出さない名前（どんな場合も、メンバー一覧から外す）
export const HIDDEN_MEMBER_NAMES = ['RYOKI'];
// 題名にこれが入っている動画は、データから丸ごと外す（表記ゆれも）
export const HIDDEN_TITLE_WORDS = ['RYOKI', 'リョウキ', 'りょうき', 'ﾘｮｳｷ'];

// 歌割り（parts.json）で、歌った行の回数を数える言葉（テーマごと）。歌詞の本文は配信しない（数だけ）。
// 言葉の頭で探す（「輝」は輝く・輝き、「変わ」は変わる・変われ）。英語は大文字・小文字を区別しない。
export const PHRASE_THEMES = [
  {name: '夢・未来', words: ['夢', '未来', '明日', '希望']},
  {name: '光と夜', words: ['光', '輝', '夜', '星', '空']},
  {name: '仲間', words: ['君', '僕ら', '仲間', '一緒']},
  {name: '気持ち', words: ['心', '愛', '涙', '信じ']},
  {name: '意志', words: ['変わ', '進', '自由', '証明']},
  {name: '上を目指す', words: ['世界', '時代', '頂点', '一番']},
  {name: '英語', words: ['Dream', 'Love', 'Shine', 'Fly', 'Dance', 'First']},
];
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

// 出来事（年末・夏）の期間（固定）
export const SEASONS = {
  year_end: {start: '11-10', end: '01-05', label: '年末'},
  summer: {start: '07-20', end: '08-31', label: '夏'},
};
