import { MIN, SEC } from '../utils/time';
import rawCatalog from './itemsCatalog.json';

export const CDN_ICON_PREFIX =
  'https://assets.playnccdn.com/gamedata/powerbook/l2m/icon/Icon_128/Item/';

export const GRADE_META = {
  unique: { label: '유일', labelEn: 'Unique', color: '#F472B6', bg: '#2F1026', rank: 7 },
  mythic: { label: '신화', labelEn: 'Mythic', color: '#EAB308', bg: '#2B220B', rank: 6 },
  legend: { label: '전설', labelEn: 'Legend', color: '#A855F7', bg: '#221330', rank: 5 },
  heroic: { label: '영웅', labelEn: 'Heroic', color: '#EF4444', bg: '#2B1215', rank: 4 },
  rare: { label: '희귀', labelEn: 'Rare', color: '#3B82F6', bg: '#101D33', rank: 3 },
  uncommon: { label: '고급', labelEn: 'Uncommon', color: '#22C55E', bg: '#0E261A', rank: 2 },
  common: { label: '일반', labelEn: 'Common', color: '#94A3B8', bg: '#1E2430', rank: 1 }
};

export const LINEAGE_WORLD_GROUPS = [
  {
    id: 'origin',
    labelKo: '오리진',
    labelEn: 'Origin',
    worlds: [
      '바츠',
      '지그하르트',
      '카인',
      '리오나',
      '에리카',
      '거스틴',
      '디온',
      '기란',
      '아리아',
      '드비안느',
      '테온',
      '프란츠',
      '카스티엔',
      '아이린',
      '오필리아',
      '안타라스',
      '바이움',
      '발라카스',
      '린드비오르'
    ]
  },
  {
    id: 'reserve',
    labelKo: '리저브',
    labelEn: 'Reserve',
    worlds: ['에덴', '엘모아덴', '사이하']
  },
  {
    id: 'new',
    labelKo: '신규서버',
    labelEn: 'New Server',
    worlds: ['라울', '데스나이트']
  }
];

export const LINEAGE_WORLDS = LINEAGE_WORLD_GROUPS.flatMap((g) => g.worlds);

export function getWorldGroupId(worldName) {
  const found = LINEAGE_WORLD_GROUPS.find((g) => g.worlds.includes(worldName));
  return found ? found.id : 'origin';
}

export const SERVER_EMBLEMS = [
  { id: 'house', labelKo: '본진', labelEn: 'Main' },
  { id: 'sword', labelKo: '쟁', labelEn: 'PvP' },
  { id: 'pirate', labelKo: '해적', labelEn: 'Pirate' },
  { id: 'castle', labelKo: '성', labelEn: 'Castle' },
  { id: 'rice', labelKo: '농사', labelEn: 'Farm' }
];

export const ITEM_CATALOG = rawCatalog;

const byNameMap = new Map();
for (const item of ITEM_CATALOG) {
  const key = item.n.toLowerCase();
  if (!byNameMap.has(key)) byNameMap.set(key, item);
}

export function findItemByName(name) {
  if (!name || !name.trim()) return null;
  return byNameMap.get(name.trim().toLowerCase()) || null;
}

function isLocalServerHost() {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  if (protocol === 'file:') return false;
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('100.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  );
}

export function getItemIconUrls(item) {
  if (!item) return { primary: '', fallback: '' };
  const cdnUrl = item.cdn
    ? item.cdn.startsWith('http')
      ? item.cdn
      : `${CDN_ICON_PREFIX}${item.cdn}`
    : '';
  const localUrl = item.ic ? `/item-icons/${item.ic}` : '';

  if (!isLocalServerHost()) {
    return { primary: cdnUrl, fallback: '' };
  }
  return { primary: localUrl || cdnUrl, fallback: cdnUrl };
}

export function searchItems(query, limit = 20) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    return ITEM_CATALOG.slice(0, limit);
  }

  const tier1 = []; // startsWith name
  const tier2 = []; // includes name
  const tier3 = []; // chosung match

  for (let i = 0; i < ITEM_CATALOG.length; i += 1) {
    const it = ITEM_CATALOG[i];
    const lowerName = it.n.toLowerCase();
    if (lowerName.startsWith(q)) {
      tier1.push(it);
    } else if (lowerName.includes(q)) {
      tier2.push(it);
    } else if (it.c && it.c.includes(q)) {
      tier3.push(it);
    }
    if (tier1.length >= limit && tier1.length + tier2.length >= limit * 2) {
      // Early cap still keeps all top-grade prefix matches since catalog is sorted by grade desc
      if (tier1.length >= limit) break;
    }
  }

  return [...tier1, ...tier2, ...tier3].slice(0, limit);
}

// 아덴 월드 본토 7개 영지 (글루디오·디온·기란·오렌·아덴·인나드릴·고다드) 보스 58종
// 리니지2M 공식 젠 주기 정리 반영 (글루디오 4~12h, 디온 3~12h, 기란 6~12h, 오렌 8~24h, 아덴/인나드릴/고다드 8~24h)
// [id, region, name, grade, prob(%), initialDelayMin, respawnMin]
const ADEN_WORLD_BOSS_PRESETS = [
  // 글루디오 영지 (6)
  ['b_basila', '글루디오 / 황무지 남부', '바실라', 'rare', 50, 0, 240],
  ['b_chertuba', '글루디오 / 체르투바의 막사', '체르투바', 'rare', 50, 0, 360],
  ['b_tromba', '글루디오 / 피의 늪지대', '트롬바', 'rare', 50, 0, 420],
  ['b_kelsus', '글루디오 / 절망의 폐허', '켈소스', 'rare', 50, 360, 600],
  ['b_savan', '글루디오 / 개미굴 2층', '사반', 'heroic', 100, 360, 720],
  ['b_queen_ant', '글루디오 / 개미굴 3층', '여왕개미', 'legend', 33, 360, 360],

  // 디온 영지 (13)
  ['b_felis', '디온 / 비하이브', '펠리스', 'rare', 50, 0, 180],
  ['b_enkura', '디온 / 디온 목초지', '엔쿠라', 'rare', 50, 0, 360],
  ['b_tempest', '디온 / 시체 처리소', '사령 템페스트', 'heroic', 50, 0, 360],
  ['b_stan', '디온 / 거인의 흔적', '스탄', 'heroic', 100, 0, 420],
  ['b_timitris', '디온 / 플로란 개간지', '티미트리스', 'heroic', 100, 0, 480],
  ['b_mut_kruma', '디온 / 크루마 습지', '돌연변이 크루마', 'heroic', 100, 0, 480],
  ['b_cor_kruma', '디온 / 크루마 탑 3층', '오염된 크루마', 'heroic', 100, 0, 480],
  ['b_gareth', '디온 / 타노르 협곡', '가레스', 'heroic', 50, 0, 540],
  ['b_sarka', '디온 / 델루 리자드맨 서식지', '사르카', 'heroic', 100, 0, 600],
  ['b_talakin', '디온 / 반란군 아지트', '탈라킨', 'heroic', 100, 0, 600],
  ['b_katan', '디온 / 크루마 탑 6층', '카탄', 'heroic', 100, 360, 600],
  ['b_pan_dryad', '디온 / 디온 구릉지', '판 드라이드', 'heroic', 100, 0, 720],
  ['b_core', '디온 / 크루마 탑 7층', '코어 수스켑터', 'legend', 33, 600, 720],

  // 기란 영지 (7)
  ['b_breka', '기란 / 브래카 소굴', '브래카', 'rare', 50, 0, 360],
  ['b_pan_narod', '기란 / 고르곤의 화원', '판 나로드', 'rare', 50, 0, 360],
  ['b_medusa', '기란 / 메두사의 정원', '메두사', 'heroic', 100, 0, 480],
  ['b_matura', '기란 / 약탈자의 야영지', '마투라', 'heroic', 50, 0, 480],
  ['b_behemoth', '기란 / 용의 계곡 북부', '베히모스', 'heroic', 100, 0, 540],
  ['b_black_lily', '기란 / 죽음의 회랑', '블랙 릴리', 'legend', 100, 360, 720],
  ['b_dragon_beast', '기란 / 안타라스의 동굴 6층', '드래곤 비스트', 'legend', 33, 600, 720],

  // 오렌 영지 (8)
  ['b_balbo', '오렌 / 산적 산채', '발보', 'legend', 50, 0, 480],
  ['b_selu', '오렌 / 티막 오크 전초기지', '셀루', 'legend', 50, 0, 480],
  ['b_repiro', '오렌 / 포자 확산지', '레피로', 'legend', 50, 0, 480],
  ['b_timiniel', '오렌 / 티미니엘의 보금자리', '티미니엘', 'legend', 100, 0, 480],
  ['b_talkin', '오렌 / 레토 리자드맨 부락', '탈킨', 'heroic', 50, 0, 480],
  ['b_korun', '오렌 / 상아탑 2층', '코룬', 'legend', 100, 360, 720],
  ['b_samuel', '오렌 / 상아탑 3층', '사무엘', 'heroic', 100, 360, 720],
  ['b_orfen', '오렌 / 포자의 바다', '오르펜', 'legend', 33, 840, 1440],

  // 아덴 영지 (10)
  ['b_hisilrome', '아덴 / 격전의 평원', '히실로메', 'heroic', 50, 360, 480],
  ['b_flint', '아덴 / 국립 묘지', '플린트', 'heroic', 50, 360, 480],
  ['b_cabrio', '아덴 / 국립 묘지', '카브리오', 'heroic', 50, 600, 720],
  ['b_oblivion_mirror', '아덴 / 거울의 숲', '망각의 거울', 'heroic', 100, 360, 720],
  ['b_landor', '아덴 / 망각의 평원', '란도르', 'heroic', 100, 360, 720],
  ['b_glaki', '아덴 / 고요한 분지', '글라키', 'heroic', 100, 600, 720],
  ['b_andras', '아덴 / 학살의 대지', '안드라스', 'heroic', 50, 600, 720],
  ['b_thanatos', '아덴 / 과거의 전장', '타나토스', 'heroic', 50, 600, 720],
  ['b_harp', '아덴 / 실렌의 봉인', '하프', 'legend', 50, 600, 720],
  ['b_olks', '아덴 / 올크스의 신탁소', '올크스', 'legend', 33, 840, 1440],

  // 인나드릴 영지 (8)
  ['b_naias', '인나드릴 / 고요함의 갈대밭', '나이아스', 'heroic', 50, 360, 900],
  ['b_balak', '인나드릴 / 침식의 숲', '발락', 'heroic', 50, 600, 720],
  ['b_ipos', '인나드릴 / 인나드릴 영지', '이포스', 'heroic', 50, 600, 720],
  ['b_malphas', '인나드릴 / 인나드릴 영지', '말파스', 'heroic', 50, 600, 720],
  ['b_tisiphone', '인나드릴 / 인나드릴 영지', '티시포네', 'heroic', 50, 600, 720],
  ['b_cyrax', '인나드릴 / 인나드릴 영지', '사이락스', 'legend', 50, 720, 1440],
  ['b_modeus', '인나드릴 / 영원의 골짜기', '모데우스', 'legend', 50, 840, 1440],
  ['b_raha', '인나드릴 / 인나드릴 영지', '라하', 'legend', 33, 840, 1440],

  // 고다드 영지 (6)
  ['b_hekaton', '고다드 / 케트라 오크 훈련소', '헤카톤', 'heroic', 50, 360, 1440],
  ['b_shadis', '고다드 / 예언의 제단', '샤디스', 'heroic', 50, 600, 1440],
  ['b_baron', '고다드 / 제후의 참배지', '바론', 'legend', 50, 840, 1440],
  ['b_ukonbasara', '고다드 / 제후의 참배지', '우콘바사라', 'legend', 50, 840, 1440],
  ['b_peri_el', '고다드 / 고다드 영지', '페리 엘', 'legend', 50, 600, 1440],
  ['b_astra', '고다드 / 고다드 영지', '아스트라', 'legend', 50, 840, 1440]
];

// 월드 던전 · 아레나 던전 · 마스터 던전 · 용족 레이드 보스 (본토 제외, 37종)
const WORLD_BOSS_PRESETS = [
  // 베오라의 유적 (5)
  ['wb_sila', '베오라 / 바람의 제단', '실라', 'heroic', 100, 180, 360],
  ['wb_ukanba', '베오라 / 물의 제단', '우칸바', 'heroic', 100, 180, 360],
  ['wb_normus', '베오라 / 대지의 제단', '노르무스', 'heroic', 100, 180, 360],
  ['wb_muf', '베오라 / 어둠의 제단', '무프', 'heroic', 100, 180, 360],
  ['wb_celihoden', '베오라 / 셀리호든의 봉인', '셀리호든', 'legend', 100, 360, 720],

  // 오만의 탑 (12)
  ['wb_ramdal', '오만의 탑 1층', '람달', 'heroic', 100, 180, 480],
  ['wb_mardil', '오만의 탑 2층', '마르딜', 'heroic', 100, 180, 480],
  ['wb_kernon', '오만의 탑 3층', '케르논', 'heroic', 100, 180, 480],
  ['wb_tarim', '오만의 탑 4층', '타림', 'heroic', 100, 240, 600],
  ['wb_hallate', '오만의 탑 5층', '할라트', 'heroic', 100, 240, 600],
  ['wb_bella', '오만의 탑 6층', '벨라', 'heroic', 100, 240, 600],
  ['wb_anaxa', '오만의 탑 6층', '창조된 아낙사', 'heroic', 100, 300, 720],
  ['wb_shuriel', '오만의 탑 7층', '슈리엘', 'heroic', 100, 360, 720],
  ['wb_galaxia', '오만의 탑 8층', '갈락시아', 'heroic', 100, 360, 720],
  ['wb_veritas', '오만의 탑 9층', '베리타스', 'heroic', 100, 360, 720],
  ['wb_lilith', '오만의 탑 10층', '릴리스', 'legend', 100, 600, 1440],
  ['wb_baium', '오만의 탑 정상', '바이움', 'legend', 100, 840, 1440],

  // 신념의 탑 (2)
  ['wb_memphis', '신념의 탑 2층', '맴피스', 'legend', 100, 480, 1440],
  ['wb_techel', '신념의 탑 3층', '테첼', 'legend', 100, 600, 1440],

  // 아레나 · 마스터 던전 (14)
  ['wb_zepar', '제파르의 전당', '제파르', 'legend', 100, 600, 1440],
  ['wb_kustor', '고대의 섬', '쿠스토르', 'legend', 100, 600, 1440],
  ['wb_harnak', '고대의 섬', '하르나크', 'legend', 100, 600, 1440],
  ['wb_zaken', '악마의 섬', '자켄', 'legend', 100, 600, 1440],
  ['wb_baltazar', '악마의 섬', '발타자르', 'heroic', 100, 360, 720],
  ['wb_tauti', '그레시아 / 지휘통제소', '타우티', 'legend', 100, 720, 1440],
  ['wb_kededu', '불타는 계곡 3구역', '케두두', 'heroic', 100, 360, 720],
  ['wb_ignis', '불타는 계곡 4구역', '이그니스', 'heroic', 100, 360, 720],
  ['wb_maluk', '아레나 던전', '말룩', 'legend', 100, 600, 1440],
  ['wb_phoenix', '아레나 던전', '피닉스', 'legend', 100, 600, 1440],
  ['wb_tyrant', '종말의 고원', '타이런트', 'legend', 100, 720, 1440],
  ['wb_hypex', '하이페리온 성지', '하이펙스', 'legend', 100, 720, 1440],
  ['wb_baluki', '작열의 요람', '발루키', 'legend', 100, 720, 1440],
  ['wb_vastator', '불멸의 왕도', '바스타토르', 'legend', 100, 840, 1440],

  // 용족 레이드 (신화 4종)
  ['wb_antharas', '안타라스의 둥지', '안타라스', 'mythic', 100, 840, 1440],
  ['wb_fafurion', '파푸리온의 둥지', '파푸리온', 'mythic', 100, 840, 1440],
  ['wb_valakas', '발라카스의 둥지', '발라카스', 'mythic', 100, 840, 1440],
  ['wb_lindvior', '린드비오르의 둥지', '린드비오르', 'mythic', 100, 840, 1440]
];

export function createInitialBosses(now = Date.now()) {
  // Base calculation from today's 05:00 server open time
  const openBase = new Date(now);
  openBase.setHours(5, 0, 0, 0);
  let openMs = openBase.getTime();
  if (openMs > now) {
    openMs -= 24 * 60 * MIN;
  }

  const buildRow = ([id, region, name, grade, prob, initialDelayMin, respawnMin], isWorldBoss) => {
    const respawnMs = respawnMin * MIN;
    let nextSpawnAt = openMs + initialDelayMin * MIN;
    let lastCutAt = openMs;
    while (nextSpawnAt <= now) {
      lastCutAt = nextSpawnAt;
      nextSpawnAt += respawnMs;
    }

    return {
      id,
      region,
      name,
      prob,
      grade,
      isWorldBoss,
      category: isWorldBoss ? 'world' : 'mainland',
      initialDelayMin,
      respawnMin,
      lastCutAt,
      nextSpawnAt,
      actionLocked: false,
      missCount: 0,
      expanded: false,
      alerted: {},
      items: []
    };
  };

  return [
    ...ADEN_WORLD_BOSS_PRESETS.map((row) => buildRow(row, false)),
    ...WORLD_BOSS_PRESETS.map((row) => buildRow(row, true))
  ];
}

export function createInitialSettlements(now = Date.now()) {
  const H = 3600 * 1000;
  const rows = [
    ['s1', 3, '자켄', 100, 'true_awakened', 'legend', '아스타로트', 34000, '김전사, 박궁수, 이법사, 한기사, 송마법 / 혈맹 2파티 거래소 판매 완료', false],
    ['s2', 75, '드래곤 비스트', 33, 'awakened', 'legend', '발라카스 커터', 14500, '김전사, 최힐러, 정단검, 오오브, 윤창병 / 정산 대기', false],
    ['s3', 14, '카브리오', 50, 'normal', 'heroic', '자켄의 망토', 6800, '박궁수, 이법사, 강이도, 서석궁 / 야간조 균등 분배', true],
    ['s4', 20, '여왕개미', 33, 'normal', 'legend', '여왕개미의 날개', 21000, '조대검, 임단검, 배지팡이 / 전원 참여 우편 정산 완료', true],
    ['s5', 26, '오르펜', 33, 'awakened', 'legend', '오르펜의 혼', 4200, '김전사, 박궁수, 최힐러 / 혈맹 1파티 분배 완료', true],
    ['s6', 31, '코어 수스켑터', 33, 'normal', 'legend', '코어 수스켑터의 혼', 3900, '이법사, 한기사, 정단검 / 크루마 7층 토벌', true],
    ['s7', 37, '올크스', 33, 'true_awakened', 'legend', '올크스의 혼', 5100, '김전사, 송마법, 윤창병 / 신탁소 합동', true],
    ['s8', 42, '블랙 릴리', 100, 'normal', 'legend', '블랙 릴리의 혼', 2800, '박궁수, 강이도, 서석궁 / 죽음의 회랑', true],
    ['s9', 48, '베히모스', 100, 'normal', 'heroic', '베히모스의 혼', 1650, '조대검, 임단검 / 용의 계곡 북부', true],
    ['s10', 54, '메두사', 100, 'normal', 'heroic', '메두사의 혼', 1200, '김전사, 최힐러 / 메두사의 정원', true],
    ['s11', 61, '발보', 50, 'awakened', 'legend', '발보의 혼', 2900, '박궁수, 이법사, 한기사 / 산적 산채', true],
    ['s12', 68, '셀루', 50, 'normal', 'legend', '셀루의 혼', 2600, '송마법, 오오브, 윤창병 / 티막 오크 전초기지', true],
    ['s13', 74, '레피로', 50, 'normal', 'legend', '레피로의 혼', 2400, '김전사, 정단검 / 포자 확산지', true],
    ['s14', 80, '티미니엘', 100, 'normal', 'legend', '티미니엘의 혼', 3100, '박궁수, 최힐러, 강이도 / 티미니엘의 보금자리', true],
    ['s15', 86, '코룬', 100, 'normal', 'legend', '코룬의 혼', 3300, '이법사, 서석궁, 배지팡이 / 상아탑 2층', true],
    ['s16', 92, '하프', 50, 'awakened', 'legend', '하프의 혼', 3700, '김전사, 한기사, 조대검 / 실렌의 봉인', true],
    ['s17', 99, '히실로메', 50, 'normal', 'heroic', '히실로메의 혼', 1900, '박궁수, 임단검 / 격전의 평원', true],
    ['s18', 105, '란도르', 100, 'normal', 'heroic', '란도르의 혼', 1750, '이법사, 정단검, 오오브 / 망각의 평원', true],
    ['s19', 112, '글라키', 100, 'normal', 'heroic', '글라키의 혼', 2100, '최힐러, 윤창병 / 고요한 분지', true],
    ['s20', 118, '안드라스', 50, 'normal', 'heroic', '안드라스의 혼', 2200, '김전사, 송마법, 강이도 / 학살의 대지', true],
    ['s21', 124, '타나토스', 50, 'normal', 'heroic', '타나토스의 혼', 2350, '박궁수, 한기사 / 과거의 전장', true],
    ['s22', 130, '나이아스', 50, 'normal', 'heroic', '나이아스의 혼', 2500, '이법사, 서석궁, 조대검 / 고요함의 갈대밭', true],
    ['s23', 137, '모데우스', 50, 'awakened', 'legend', '모데우스의 혼', 4400, '김전사, 최힐러, 배지팡이 / 영원의 골짜기', true],
    ['s24', 143, '바론', 50, 'normal', 'legend', '바론의 혼', 5800, '박궁수, 임단검, 정단검, 한기사 / 제후의 참배지', true]
  ];

  return rows.map(([id, hrsAgo, bossName, prob, bossStage, grade, itemName, amount, memo, settled]) => ({
    id,
    killTime: now - hrsAgo * H,
    bossName,
    prob,
    bossStage,
    grade,
    itemName,
    amount,
    memo,
    settled,
    bids:
      id === 's1'
        ? [
            {
              id: 'bid_init_1',
              ownerId: 'u2',
              bidderName: '김전사',
              price: 31000,
              createdAt: now - 2 * H - 15 * MIN
            },
            {
              id: 'bid_init_2',
              ownerId: 'u_me',
              bidderName: '내캐릭',
              price: 33500,
              createdAt: now - 1 * H - 42 * MIN
            }
          ]
        : id === 's2'
          ? [
              {
                id: 'bid_init_3',
                ownerId: 'u2',
                bidderName: '김전사',
                price: 14500,
                createdAt: now - 73 * H - 20 * MIN
              },
              {
                id: 'bid_init_4',
                ownerId: 'u5',
                bidderName: '최힐러',
                price: 14500,
                createdAt: now - 72 * H - 55 * MIN
              }
            ]
          : []
  }));
}
