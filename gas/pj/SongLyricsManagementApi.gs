// Originally imported from kotori118/BMSG-PJ SongLyricsManagementApi.gs (2026-11-21). This repository is now the source: edit this file directly.
/** SETTINGS > 管理 > 楽曲・歌詞管理
 * Reads stay in BMSG-PJ. All Song / Lyrics / Guest writes are delegated to the
 * version-pinned BMSG-DB library for locking, validation and IDRegistry allocation.
 */
const SLM_FORMS_ = Object.freeze(['シングル','アルバム','デジタルリリース','その他']);

function getSongLyricsManagementBootstrap(userId) {
  slmRequireUser_(userId);
  const songs = readUniverseSongs_(true).map(slmSongModel_).filter(function(song){return song.songId&&song.title;});
  const groups = readCoreSheetObjects_(UNIVERSE_CONFIG.SHEETS.GROUPS);
  const members = readCoreSheetObjects_(UNIVERSE_CONFIG.SHEETS.MEMBERS);
  const guests = readCoreSheetObjects_(UNIVERSE_CONFIG.SHEETS.GUESTS);
  const artists=groups.map(function(row){return {value:slmId_(row.GroupID),label:String(row.GroupName||''),archived:row.RecordStatus==='ARCHIVED'};})
    .concat(members.map(function(row){return {value:slmId_(row.MemberID),label:String(row.DisplayName||''),archived:row.RecordStatus==='ARCHIVED'};}))
    .filter(function(row){return row.value&&row.label&&!row.archived;});
  songs.sort(slmSongSort_);
  return {
    artists:artists,
    releases:slmReleases_(songs),
    releaseForms:['シングル','アルバム','デジタルリリース'],
    existingArtists:Array.from(new Set(songs.map(function(song){return song.artist;}).filter(Boolean))).sort(function(a,b){return a.localeCompare(b,'ja');}),
    songs:songs,
    singerOptions:slmSingerOptions_(members,guests),
    forms:SLM_FORMS_.slice(),
    partAnalysisTypes:['6人','ユニット','コラボ'],
    roles:[{value:'MAIN',label:'MAIN'},{value:'UP',label:'UP'},{value:'DOWN',label:'DOWN'},{value:'SUB',label:'SUB'}]
  };
}

function parseSongLyricsManagement(payload) {
  payload = payload || {};
  slmRequireUser_(payload.userId);
  const result = parseSongLyricsForUniverse(payload);
  const ignored = slmIgnoredGuestCandidateMap_(payload.ignoredGuestCandidates);
  result.unknownGuests = (result.unknownGuests || []).filter(function(name){return !ignored[slmGuestCandidateKey_(name)];});
  result.canRegister = result.unknownGuests.length === 0 && !(result.errors || []).length;
  return result;
}

function registerSongLyricsGuest(payload) {
  payload = payload || {};
  slmRequireUser_(payload.userId);
  try { return registerSongLyricsGuestForUniverse(payload); }
  finally { invalidateCoreReadCache_(); }
}

function saveNewSongLyricsManagement(payload) {
  payload = payload || {};
  slmRequireUser_(payload.userId);
  try { return saveNewSongLyricsForUniverse(payload); }
  finally { clearUniverseSongMutationCaches_(); }
}

function getSongLyricsManagementSong(userId, songId) {
  slmRequireUser_(userId);
  const id=slmId_(songId);
  if(!id)throw new Error('曲を選択してください。');
  const songRow=readUniverseSongs_(true).find(function(row){return slmId_(row.SongID)===id;});
  if(!songRow)throw new Error('曲が見つかりません。');
  const credits=readCoreSheetObjects_(UNIVERSE_CONFIG.SHEETS.SONG_CREDITS).find(function(row){return slmId_(row.SongID)===id;})||{};
  const singerMap=buildLyricsSingerMap_();
  const parts=isUniversePersonalSong_(songRow)?[]:readCoreSheetObjects_(UNIVERSE_CONFIG.SHEETS.LYRICS_PARTS)
    .filter(function(row){return slmId_(row.SongID)===id;})
    .sort(function(a,b){return Number(a.PartOrder)-Number(b.PartOrder);})
    .map(function(row,index){
      const raw=String(row.Singer||'');
      return {partOrder:index+1,singer:raw,singers:slmAssignmentsFromRaw_(raw,singerMap),lyrics:String(row.Lyrics||'')};
    });
  return {
    song:slmSongModel_(songRow),
    credits:{lyricists:String(credits.Lyricists||''),composers:String(credits.Composers||''),choreographers:String(credits.Choreographers||'')},
    parts:parts
  };
}

function saveSongLyricsManagementInfo(payload) {
  payload=payload||{};slmRequireUser_(payload.userId);
  try{return saveSongInfoForUniverse(payload);}finally{clearUniverseSongMutationCaches_();}
}
function saveSongLyricsManagementCredits(payload) {
  payload=payload||{};slmRequireUser_(payload.userId);
  try{return saveSongCreditsForUniverse(payload);}finally{clearUniverseSongMutationCaches_();}
}
function saveSongLyricsManagementLyrics(payload) {
  payload=payload||{};slmRequireUser_(payload.userId);
  try{return saveSongPartsForUniverse(payload);}finally{clearUniverseSongMutationCaches_();}
}

// CDの一覧（12_Releases）。曲の数は 06_Songs の CDTitle が同じ名前の曲を数える
function slmReleases_(songs){
  const counts=Object.create(null);
  songs.forEach(function(song){const key=song.cdTitle;if(key)counts[key]=(counts[key]||0)+1;});
  return readCoreSheetObjects_(UNIVERSE_CONFIG.SHEETS.RELEASES).map(function(row){
    const date=slmDateText_(row.ReleaseDate),title=String(row.CDTitle||'').trim();
    return {cdTitle:title,form:String(row.Form||'').trim(),releaseDate:date.text,timeValue:date.time,songCount:counts[title]||0};
  }).filter(function(item){return item.cdTitle;}).sort(function(a,b){return (a.timeValue||0)-(b.timeValue||0)||a.cdTitle.localeCompare(b.cdTitle,'ja');});
}
function slmDateText_(raw){
  if(raw instanceof Date&&!isNaN(raw.getTime()))return {text:Utilities.formatDate(raw,'Asia/Tokyo','yyyy-MM-dd'),time:raw.getTime()};
  if(String(raw||'').trim()){const d=new Date(raw);if(!isNaN(d.getTime()))return {text:Utilities.formatDate(d,'Asia/Tokyo','yyyy-MM-dd'),time:d.getTime()};return {text:String(raw).trim(),time:0};}
  return {text:'',time:0};
}
function saveSongLyricsManagementRelease(payload) {
  payload=payload||{};slmRequireUser_(payload.userId);
  try{return saveReleaseForUniverse(payload);}finally{clearUniverseSongMutationCaches_();}
}
function deleteSongLyricsManagementRelease(payload) {
  payload=payload||{};slmRequireUser_(payload.userId);
  try{return deleteReleaseForUniverse(payload);}finally{clearUniverseSongMutationCaches_();}
}

function slmRequireUser_(userId){if(UNIVERSE_CONFIG.USER_IDS.indexOf(String(userId||'').trim())<0)throw new Error('利用ユーザーを選択してください。');}
function slmId_(value){return value==null?'':String(value).trim().replace(/\.0+$/,'');}
function slmGuestCandidateKey_(value){const text=String(value==null?'':value).trim();return typeof text.normalize==='function'?text.normalize('NFKC'):text;}
function slmIgnoredGuestCandidateMap_(values){const out=Object.create(null);(Array.isArray(values)?values:[]).forEach(function(value){const key=slmGuestCandidateKey_(value);if(key)out[key]=true;});return out;}
function slmSingerOptions_(members,guests){
  const out=[];
  members.forEach(function(row){const id=slmId_(row.MemberID),name=String(row.DisplayName||'').trim();if(id&&name)out.push({id:id,name:name,type:'MEMBER'});});
  guests.forEach(function(row){const id=slmId_(row.GuestID),name=String(row.DisplayName||'').trim();if(id&&name)out.push({id:id,name:name,type:'GUEST'});});
  out.push({id:'99',name:'ALL',type:'SPECIAL'},{id:'109',name:'その他',type:'SPECIAL'});return out;
}
function slmSongModel_(row){
  const raw=row.ReleaseDate;let releaseDate='',timeValue=0;
  if(raw instanceof Date&&!isNaN(raw.getTime())){releaseDate=Utilities.formatDate(raw,'Asia/Tokyo','yyyy-MM-dd');timeValue=raw.getTime();}
  else if(String(raw||'').trim()){const d=new Date(raw);if(!isNaN(d.getTime())){releaseDate=Utilities.formatDate(d,'Asia/Tokyo','yyyy-MM-dd');timeValue=d.getTime();}else releaseDate=String(raw).trim();}
  const artistId=slmId_(row.ArtistID);
  return {artistId:artistId,storedArtist:artistId,personal:isUniversePersonalSong_(row),songId:slmId_(row.SongID),title:String(row.Title||'').trim(),artist:String(row.Artist||'').trim(),releaseDate:releaseDate,form:String(row.Form||'').trim(),cdTitle:String(row.CDTitle||'').trim(),partAnalysis:String(row.PartAnalysis||'').trim(),isTitleTrack:row.IsTitleTrack===true||String(row.IsTitleTrack||'').toUpperCase()==='TRUE',timeValue:timeValue};
}
function slmSongSort_(a,b){return (b.timeValue||0)-(a.timeValue||0)||(Number(b.songId)||0)-(Number(a.songId)||0)||a.title.localeCompare(b.title,'ja');}
function slmAssignmentsFromRaw_(raw,singerMap){
  return String(raw||'').split(',').map(function(token){
    token=token.trim();if(!token)return null;
    const m=token.match(/_(up|down|sub)$/i);const role=m?m[1].toUpperCase():'MAIN';const id=m?token.slice(0,-m[0].length):token;const item=singerMap[id]||{name:id};
    return {id:id,name:item.name||id,role:role};
  }).filter(Boolean);
}
