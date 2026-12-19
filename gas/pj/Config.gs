// Originally imported from kotori118/BMSG-PJ Config.gs (2026-11-21). This repository is now the source: edit this file directly.
/**
 * BMSG Universe shared configuration.
 */
const UNIVERSE_CONFIG = Object.freeze({
  CORE_DB_ID: '1-1AY6-BACOaGW3HIgYS0UjFMPSh-cjvYMMnJ_UYoRFY',
  LOG_DB_ID: '10vDKc_Q431iMDTTqB2A16i-Yp28oXSInoKiJXZtonRQ',
  // 記録（BE:STATS）のもとになる DB。月次バックアップでコピーする（ID は scripts/bestats/config.mjs と同じ）
  STATS_DB_IDS: Object.freeze({
    LIVE: '1ocBRkLtCKURaeXfwwa9AhXajH88ZTmt9pt6GTGkvzVM',
    YOUTUBE: '1xrhycLduVLkyNE7RbmP0iJfua4a6c7ygfctUWD6hWiU',
    TV: '1yqWMx4VEMHrWtEfgph0-h13bxZ7tMKUbJIQtpLNGtGY',
    METRICS: '1a-ueC2ucNf_kUBd8flv0gVc__oIo4KuKDDgXSg5x4mw'
  }),
  CARD_IMAGE_FOLDER_ID: '1ayh-EAbV585JqRofClrTHjBxNTQlfQBK',
  // 手動・作業用のバックアップ置き場（Drive「バックアップ」）。月次の自動バックアップもここへ
  BACKUP_FOLDER_ID: '1YD-Df-gJPyes1fCRFYsOj5kL4YLidTyq',
  // グループの決まりに使う ID。名前は DB で変えられるので、判定は ID で行う
  GROUP_IDS: Object.freeze({ BE_FIRST: 'G1', ALLSTARS: 'U8' }),
  // 書き込み停止：true にしてデプロイすると、サイトからの保存（DB・Log）を全部断る。読むのは今まで通り。
  // シートの形を整理するあいだだけ使う。戻すのは切り替えのデプロイで false にする
  WRITE_FREEZE: false,
  PROFILE_CACHE_SECONDS: 300,
  USER_IDS: Object.freeze(['U001', 'U002', 'U003']),
  USER_DISPLAY_NAMES: Object.freeze({
    U001: 'ももたん', U002: 'みおたん', U003: 'りおたん'
  }),
  SHEETS: Object.freeze({
    GROUPS: '01_Groups', MEMBERS: '02_Members', GUESTS: '03_Guests',
    GROUP_MEMBERS: '04_GroupMembers', PROFILES: '05_Profiles', SONGS: '06_Songs', SONG_CREDITS: '07_SongCredits',
    RELEASES: '12_Releases',
    LYRICS_PARTS: '08_LyricsParts', IMAGES: '09_Images', PERFORMANCE_METRICS: '10_PerformanceMetrics',
    PROFILE_SETTINGS: 'ProfileSettings', USERS: 'Users', ID_REGISTRY: 'IDRegistry',
    KARAOKE_ROOMS: 'KARAOKE_Rooms', KARAOKE_RESULTS: 'KARAOKE_ShuffleResults', KARAOKE_FAVORITES: 'KARAOKE_FavoriteSets',
    CARD_COLLECTIONS: 'CardCollections',
    POKER_ROOMS: 'PokerRooms', POKER_PLAYERS: 'PokerPlayers',
    POKER_VOTES: 'PokerVotes', POKER_HIGHLIGHTS: 'PokerHighlights',
    QUIZ_ROOMS: 'QuizRooms', QUIZ_QUESTIONS: 'QuizQuestions',
    QUIZ_RESULTS: 'QuizRoomResults', QUIZ_SCORES: 'QuizScores',
    COVER_PROJECTS: 'COVER_Projects', COVER_ASSIGNMENTS: 'COVER_Assignments',
    COVER_SOURCE_SNAPSHOTS: 'COVER_SourceSnapshots', COVER_PROJECT_MEMBERS: 'COVER_ProjectMembers'
  })
});

// ---- グループの種類（01_Groups の行で判定）----
// G…＝メイングループ、U…＝ユニット。BMSG ALLSTARS（U8）はユニットをまとめる例外で、メインと同じ扱い
function universeGroupId_(row) { return String(row && row.GroupID || '').trim(); }
function universeIsActiveGroup_(row) { return String(row && row.RecordStatus || 'ACTIVE') !== 'ARCHIVED'; }
function universeIsAllstarsGroup_(row) { return universeGroupId_(row) === UNIVERSE_CONFIG.GROUP_IDS.ALLSTARS; }
function universeIsMainGroup_(row) { return /^G/i.test(universeGroupId_(row)); }
function universeIsUnitGroup_(row) { return /^U/i.test(universeGroupId_(row)) && !universeIsAllstarsGroup_(row); }
// 選ぶ画面に出すグループ（G と BMSG ALLSTARS）
function universeIsListedGroup_(row) { return universeIsMainGroup_(row) || universeIsAllstarsGroup_(row); }
