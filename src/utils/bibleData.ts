import type {
  BibleSettings,
  BibleThemeId,
  BibleTranslationCode,
} from '../types/presentation';

export interface BibleBookMeta {
  id: number; // 1..66 standard canonical order
  name: string;
  abbrev: string;
  testament: 'AT' | 'NT';
  chapters: number;
  aliases: string[];
}

export interface BibleTranslationOption {
  code: BibleTranslationCode;
  shortLabel: string;
  fullName: string;
  note: string;
}

export interface BibleThemeConfig {
  id: BibleThemeId;
  label: string;
  backgroundCss: string;
  textColor: string;
  accentColor: string;
  badgeBg: string;
  badgeBorder: string;
  lowerThirdBg: string;
  lowerThirdBorder: string;
}

export const BIBLE_TRANSLATIONS: readonly BibleTranslationOption[] = [
  {
    code: 'ARA',
    shortLabel: 'ARA',
    fullName: 'Almeida Revista e Atualizada',
    note: 'Padrão clássico das igrejas',
  },
  {
    code: 'ARC09',
    shortLabel: 'ARC',
    fullName: 'Almeida Revista e Corrigida',
    note: 'Tradicional (2009)',
  },
  {
    code: 'ACF11',
    shortLabel: 'ACF',
    fullName: 'Almeida Corrigida Fiel',
    note: 'Fiel ao texto tradicional',
  },
  {
    code: 'NAA',
    shortLabel: 'NAA',
    fullName: 'Nova Almeida Atualizada',
    note: 'Almeida contemporânea (2017)',
  },
  {
    code: 'NTLH',
    shortLabel: 'NTLH',
    fullName: 'Nova Tradução na Linguagem de Hoje',
    note: 'Leitura simples e acessível',
  },
  {
    code: 'NVT',
    shortLabel: 'NVT',
    fullName: 'Nova Versão Transformadora',
    note: 'Linguagem moderna fluente',
  },
  {
    code: 'KJA',
    shortLabel: 'KJA',
    fullName: 'King James Atualizada',
    note: 'Estilo clássico atualizado',
  },
];

export const BIBLE_THEMES: Record<BibleThemeId, BibleThemeConfig> = {
  'classic-midnight': {
    id: 'classic-midnight',
    label: 'Meia-Noite Editorial',
    backgroundCss:
      'radial-gradient(ellipse at 50% 35%, #162847 0%, #0A1324 58%, #050811 100%)',
    textColor: '#F8FAFC',
    accentColor: '#60A5FA',
    badgeBg: 'rgba(37, 99, 235, 0.22)',
    badgeBorder: 'rgba(96, 165, 250, 0.48)',
    lowerThirdBg: 'rgba(8, 14, 28, 0.90)',
    lowerThirdBorder: 'rgba(96, 165, 250, 0.42)',
  },
  'warm-gold': {
    id: 'warm-gold',
    label: 'Ouro Clássico',
    backgroundCss:
      'radial-gradient(ellipse at 50% 30%, #2B1F11 0%, #140F0A 62%, #090705 100%)',
    textColor: '#FFFBEB',
    accentColor: '#FBBF24',
    badgeBg: 'rgba(245, 158, 11, 0.20)',
    badgeBorder: 'rgba(251, 191, 36, 0.50)',
    lowerThirdBg: 'rgba(18, 13, 8, 0.92)',
    lowerThirdBorder: 'rgba(251, 191, 36, 0.45)',
  },
  'minimal-slate': {
    id: 'minimal-slate',
    label: 'Grafite Sóbrio',
    backgroundCss:
      'linear-gradient(160deg, #171A21 0%, #0E1016 55%, #07080B 100%)',
    textColor: '#F1F5F9',
    accentColor: '#E2E8F0',
    badgeBg: 'rgba(255, 255, 255, 0.10)',
    badgeBorder: 'rgba(226, 232, 240, 0.35)',
    lowerThirdBg: 'rgba(12, 14, 19, 0.92)',
    lowerThirdBorder: 'rgba(226, 232, 240, 0.32)',
  },
  'inherit-global': {
    id: 'inherit-global',
    label: 'Padrão Global',
    backgroundCss: 'transparent',
    textColor: '#FFFFFF',
    accentColor: '#93C5FD',
    badgeBg: 'rgba(15, 23, 42, 0.65)',
    badgeBorder: 'rgba(147, 197, 253, 0.45)',
    lowerThirdBg: 'rgba(10, 14, 24, 0.88)',
    lowerThirdBorder: 'rgba(147, 197, 253, 0.40)',
  },
};

export const BIBLE_FONT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Lora', label: 'Lora (Editorial)' },
  { value: 'Cormorant Garamond', label: 'Cormorant Garamond (Clássica)' },
  { value: 'Montserrat', label: 'Montserrat (Moderna)' },
  { value: 'Inter', label: 'Inter (Limpa / OBS)' },
];

export function createDefaultBibleSettings(
  overrides: Partial<BibleSettings> = {},
): BibleSettings {
  return {
    translation: 'ARA',
    layout: 'fullscreen',
    theme: 'classic-midnight',
    obsBackground: 'theme',
    fontFamily: 'Lora',
    fontScale: 1,
    showTranslationBadge: true,
    showVerseNumbers: true,
    ...overrides,
  };
}

export const BIBLE_BOOKS: readonly BibleBookMeta[] = [
  // Antigo Testamento (1-39)
  { id: 1, name: 'Gênesis', abbrev: 'Gn', testament: 'AT', chapters: 50, aliases: ['gen', 'genesis'] },
  { id: 2, name: 'Êxodo', abbrev: 'Êx', testament: 'AT', chapters: 40, aliases: ['ex', 'exo', 'exodo'] },
  { id: 3, name: 'Levítico', abbrev: 'Lv', testament: 'AT', chapters: 27, aliases: ['lv', 'lev', 'levitico'] },
  { id: 4, name: 'Números', abbrev: 'Nm', testament: 'AT', chapters: 36, aliases: ['nm', 'num', 'numeros'] },
  { id: 5, name: 'Deuteronômio', abbrev: 'Dt', testament: 'AT', chapters: 34, aliases: ['dt', 'deut', 'deuteronomio'] },
  { id: 6, name: 'Josué', abbrev: 'Js', testament: 'AT', chapters: 24, aliases: ['js', 'jos', 'josue'] },
  { id: 7, name: 'Juízes', abbrev: 'Jz', testament: 'AT', chapters: 21, aliases: ['jz', 'jui', 'juizes'] },
  { id: 8, name: 'Rute', abbrev: 'Rt', testament: 'AT', chapters: 4, aliases: ['rt', 'rut', 'rute'] },
  { id: 9, name: '1 Samuel', abbrev: '1Sm', testament: 'AT', chapters: 31, aliases: ['1sm', '1sam', '1 samuel', 'i samuel'] },
  { id: 10, name: '2 Samuel', abbrev: '2Sm', testament: 'AT', chapters: 24, aliases: ['2sm', '2sam', '2 samuel', 'ii samuel'] },
  { id: 11, name: '1 Reis', abbrev: '1Rs', testament: 'AT', chapters: 22, aliases: ['1rs', '1re', '1 reis', 'i reis'] },
  { id: 12, name: '2 Reis', abbrev: '2Rs', testament: 'AT', chapters: 25, aliases: ['2rs', '2re', '2 reis', 'ii reis'] },
  { id: 13, name: '1 Crônicas', abbrev: '1Cr', testament: 'AT', chapters: 29, aliases: ['1cr', '1cron', '1 cronicas', 'i cronicas'] },
  { id: 14, name: '2 Crônicas', abbrev: '2Cr', testament: 'AT', chapters: 36, aliases: ['2cr', '2cron', '2 cronicas', 'ii cronicas'] },
  { id: 15, name: 'Esdras', abbrev: 'Ed', testament: 'AT', chapters: 10, aliases: ['ed', 'esd', 'esdras'] },
  { id: 16, name: 'Neemias', abbrev: 'Ne', testament: 'AT', chapters: 13, aliases: ['ne', 'nee', 'neemias'] },
  { id: 17, name: 'Ester', abbrev: 'Et', testament: 'AT', chapters: 10, aliases: ['et', 'est', 'ester'] },
  { id: 18, name: 'Jó', abbrev: 'Jó', testament: 'AT', chapters: 42, aliases: ['jo', 'job'] },
  { id: 19, name: 'Salmos', abbrev: 'Sl', testament: 'AT', chapters: 150, aliases: ['sl', 'sal', 'salmo', 'salmos', 'ps'] },
  { id: 20, name: 'Provérbios', abbrev: 'Pv', testament: 'AT', chapters: 31, aliases: ['pv', 'prov', 'proverbio', 'proverbios'] },
  { id: 21, name: 'Eclesiastes', abbrev: 'Ec', testament: 'AT', chapters: 12, aliases: ['ec', 'ecl', 'eclesiastes'] },
  { id: 22, name: 'Cantares', abbrev: 'Ct', testament: 'AT', chapters: 8, aliases: ['ct', 'cant', 'cantares', 'cantico', 'canticos'] },
  { id: 23, name: 'Isaías', abbrev: 'Is', testament: 'AT', chapters: 66, aliases: ['is', 'isa', 'isaias'] },
  { id: 24, name: 'Jeremias', abbrev: 'Jr', testament: 'AT', chapters: 52, aliases: ['jr', 'jer', 'jeremias'] },
  { id: 25, name: 'Lamentações', abbrev: 'Lm', testament: 'AT', chapters: 5, aliases: ['lm', 'lam', 'lamentacoes'] },
  { id: 26, name: 'Ezequiel', abbrev: 'Ez', testament: 'AT', chapters: 48, aliases: ['ez', 'eze', 'ezequiel'] },
  { id: 27, name: 'Daniel', abbrev: 'Dn', testament: 'AT', chapters: 12, aliases: ['dn', 'dan', 'daniel'] },
  { id: 28, name: 'Oseias', abbrev: 'Os', testament: 'AT', chapters: 14, aliases: ['os', 'ose', 'oseias'] },
  { id: 29, name: 'Joel', abbrev: 'Jl', testament: 'AT', chapters: 3, aliases: ['jl', 'joel'] },
  { id: 30, name: 'Amós', abbrev: 'Am', testament: 'AT', chapters: 9, aliases: ['am', 'amos'] },
  { id: 31, name: 'Obadias', abbrev: 'Ob', testament: 'AT', chapters: 1, aliases: ['ob', 'oba', 'obadias'] },
  { id: 32, name: 'Jonas', abbrev: 'Jn', testament: 'AT', chapters: 4, aliases: ['jn', 'jon', 'jonas'] },
  { id: 33, name: 'Miqueias', abbrev: 'Mq', testament: 'AT', chapters: 7, aliases: ['mq', 'miq', 'miqueias'] },
  { id: 34, name: 'Naum', abbrev: 'Na', testament: 'AT', chapters: 3, aliases: ['na', 'nau', 'naum'] },
  { id: 35, name: 'Habacuque', abbrev: 'Hc', testament: 'AT', chapters: 3, aliases: ['hc', 'hab', 'habacuque'] },
  { id: 36, name: 'Sofonias', abbrev: 'Sf', testament: 'AT', chapters: 3, aliases: ['sf', 'sof', 'sofonias'] },
  { id: 37, name: 'Ageu', abbrev: 'Ag', testament: 'AT', chapters: 2, aliases: ['ag', 'ageu'] },
  { id: 38, name: 'Zacarias', abbrev: 'Zc', testament: 'AT', chapters: 14, aliases: ['zc', 'zac', 'zacarias'] },
  { id: 39, name: 'Malaquias', abbrev: 'Ml', testament: 'AT', chapters: 4, aliases: ['ml', 'mal', 'malaquias'] },
  // Novo Testamento (40-66)
  { id: 40, name: 'Mateus', abbrev: 'Mt', testament: 'NT', chapters: 28, aliases: ['mt', 'mat', 'mateus'] },
  { id: 41, name: 'Marcos', abbrev: 'Mc', testament: 'NT', chapters: 16, aliases: ['mc', 'mar', 'marcos'] },
  { id: 42, name: 'Lucas', abbrev: 'Lc', testament: 'NT', chapters: 24, aliases: ['lc', 'luc', 'lucas'] },
  { id: 43, name: 'João', abbrev: 'Jo', testament: 'NT', chapters: 21, aliases: ['jo', 'joao', 'joo'] },
  { id: 44, name: 'Atos', abbrev: 'At', testament: 'NT', chapters: 28, aliases: ['at', 'atos', 'atos dos apostolos'] },
  { id: 45, name: 'Romanos', abbrev: 'Rm', testament: 'NT', chapters: 16, aliases: ['rm', 'rom', 'romanos'] },
  { id: 46, name: '1 Coríntios', abbrev: '1Co', testament: 'NT', chapters: 16, aliases: ['1co', '1cor', '1 corintios', 'i corintios'] },
  { id: 47, name: '2 Coríntios', abbrev: '2Co', testament: 'NT', chapters: 13, aliases: ['2co', '2cor', '2 corintios', 'ii corintios'] },
  { id: 48, name: 'Gálatas', abbrev: 'Gl', testament: 'NT', chapters: 6, aliases: ['gl', 'gal', 'galatas'] },
  { id: 49, name: 'Efésios', abbrev: 'Ef', testament: 'NT', chapters: 6, aliases: ['ef', 'efe', 'efesios'] },
  { id: 50, name: 'Filipenses', abbrev: 'Fp', testament: 'NT', chapters: 4, aliases: ['fp', 'fil', 'fl', 'filipenses'] },
  { id: 51, name: 'Colossenses', abbrev: 'Cl', testament: 'NT', chapters: 4, aliases: ['cl', 'col', 'colossenses'] },
  { id: 52, name: '1 Tessalonicenses', abbrev: '1Ts', testament: 'NT', chapters: 5, aliases: ['1ts', '1tes', '1 tessalonicenses', 'i tessalonicenses'] },
  { id: 53, name: '2 Tessalonicenses', abbrev: '2Ts', testament: 'NT', chapters: 3, aliases: ['2ts', '2tes', '2 tessalonicenses', 'ii tessalonicenses'] },
  { id: 54, name: '1 Timóteo', abbrev: '1Tm', testament: 'NT', chapters: 6, aliases: ['1tm', '1tim', '1 timoteo', 'i timoteo'] },
  { id: 55, name: '2 Timóteo', abbrev: '2Tm', testament: 'NT', chapters: 4, aliases: ['2tm', '2tim', '2 timoteo', 'ii timoteo'] },
  { id: 56, name: 'Tito', abbrev: 'Tt', testament: 'NT', chapters: 3, aliases: ['tt', 'tit', 'tito'] },
  { id: 57, name: 'Filemom', abbrev: 'Fm', testament: 'NT', chapters: 1, aliases: ['fm', 'flm', 'filemom', 'filemon'] },
  { id: 58, name: 'Hebreus', abbrev: 'Hb', testament: 'NT', chapters: 13, aliases: ['hb', 'heb', 'hebreus'] },
  { id: 59, name: 'Tiago', abbrev: 'Tg', testament: 'NT', chapters: 5, aliases: ['tg', 'tia', 'tiago'] },
  { id: 60, name: '1 Pedro', abbrev: '1Pe', testament: 'NT', chapters: 5, aliases: ['1pe', '1pd', '1 pedro', 'i pedro'] },
  { id: 61, name: '2 Pedro', abbrev: '2Pe', testament: 'NT', chapters: 3, aliases: ['2pe', '2pd', '2 pedro', 'ii pedro'] },
  { id: 62, name: '1 João', abbrev: '1Jo', testament: 'NT', chapters: 5, aliases: ['1jo', '1 joao', 'i joao'] },
  { id: 63, name: '2 João', abbrev: '2Jo', testament: 'NT', chapters: 1, aliases: ['2jo', '2 joao', 'ii joao'] },
  { id: 64, name: '3 João', abbrev: '3Jo', testament: 'NT', chapters: 1, aliases: ['3jo', '3 joao', 'iii joao'] },
  { id: 65, name: 'Judas', abbrev: 'Jd', testament: 'NT', chapters: 1, aliases: ['jd', 'jud', 'judas'] },
  { id: 66, name: 'Apocalipse', abbrev: 'Ap', testament: 'NT', chapters: 22, aliases: ['ap', 'apo', 'apoc', 'apocalipse'] },
];

export const QUICK_BIBLE_SUGGESTIONS: ReadonlyArray<{
  label: string;
  bookId: number;
  chapter: number;
  verse: number;
}> = [
  { label: 'Jo 3:16', bookId: 43, chapter: 3, verse: 16 },
  { label: 'Sl 23:1', bookId: 19, chapter: 23, verse: 1 },
  { label: 'Sl 91:1', bookId: 19, chapter: 91, verse: 1 },
  { label: 'Rm 8:28', bookId: 45, chapter: 8, verse: 28 },
  { label: 'Fp 4:13', bookId: 50, chapter: 4, verse: 13 },
  { label: 'Is 41:10', bookId: 23, chapter: 41, verse: 10 },
  { label: 'Jr 29:11', bookId: 24, chapter: 29, verse: 11 },
  { label: '1Co 13:4', bookId: 46, chapter: 13, verse: 4 },
];

/**
 * Curated offline fallback passages (Almeida) so essential worship & preaching scriptures
 * remain available instantaneously even if the venue loses internet access mid-service.
 */
export const OFFLINE_FALLBACK_CHAPTERS: Record<string, Array<{ verse: number; text: string }>> = {
  '19:23': [
    { verse: 1, text: 'O Senhor é o meu pastor; nada me faltará.' },
    { verse: 2, text: 'Ele me faz repousar em pastos verdejantes. Leva-me para junto das águas de descanso;' },
    { verse: 3, text: 'refrigera-me a alma. Guia-me pelas veredas da justiça por amor do seu nome.' },
    { verse: 4, text: 'Ainda que eu ande pelo vale da sombra da morte, não temerei mal nenhum, porque tu estás comigo; o teu bordão e o teu cajado me consolam.' },
    { verse: 5, text: 'Preparas-me uma mesa na presença dos meus adversários, unges-me a cabeça com óleo; o meu cálice transborda.' },
    { verse: 6, text: 'Bondade e misericórdia certamente me seguirão todos os dias da minha vida; e habitarei na Casa do Senhor para todo o sempre.' },
  ],
  '43:3': [
    { verse: 16, text: 'Porque Deus amou ao mundo de tal maneira que deu o seu Filho unigênito, para que todo o que nele crê não pereça, mas tenha a vida eterna.' },
    { verse: 17, text: 'Porquanto Deus enviou o seu Filho ao mundo, não para que julgasse o mundo, mas para que o mundo fosse salvo por ele.' },
  ],
  '45:8': [
    { verse: 1, text: 'Agora, pois, já nenhuma condenação há para os que estão em Cristo Jesus.' },
    { verse: 28, text: 'Sabemos que todas as coisas cooperam para o bem daqueles que amam a Deus, daqueles que são chamados segundo o seu propósito.' },
    { verse: 31, text: 'Que diremos, pois, à vista destas coisas? Se Deus é por nós, quem será contra nós?' },
    { verse: 37, text: 'Em todas estas coisas, porém, somos mais que vencedores, por meio daquele que nos amou.' },
    { verse: 38, text: 'Porque eu estou bem certo de que nem a morte, nem a vida, nem os anjos, nem os principados, nem as coisas do presente, nem do porvir, nem os poderes,' },
    { verse: 39, text: 'nem a altura, nem a profundidade, nem qualquer outra criatura poderá separar-nos do amor de Deus, que está em Cristo Jesus, nosso Senhor.' },
  ],
  '50:4': [
    { verse: 4, text: 'Alegrai-vos sempre no Senhor; outra vez digo: alegrai-vos.' },
    { verse: 6, text: 'Não andeis ansiosos de coisa alguma; em tudo, porém, sejam conhecidas, diante de Deus, as vossas petições, pela oração e pela súplica, com ações de graças.' },
    { verse: 7, text: 'E a paz de Deus, que excede todo o entendimento, guardará o vosso coração e a vossa mente em Cristo Jesus.' },
    { verse: 13, text: 'Tudo posso naquele que me fortalece.' },
  ],
  '23:41': [
    { verse: 10, text: 'Não temas, porque eu sou contigo; não te assombres, porque eu sou o teu Deus; eu te fortaleço, e te ajudo, e te sustento com a minha destra fiel.' },
  ],
  '24:29': [
    { verse: 11, text: 'Eu é que sei que pensamentos tenho a vosso respeito, diz o Senhor; pensamentos de paz e não de mal, para vos dar o fim que desejais.' },
  ],
  '19:91': [
    { verse: 1, text: 'O que habita no esconderijo do Altíssimo e descansa à sombra do Onipotente' },
    { verse: 2, text: 'diz ao Senhor: Meu refúgio e meu baluarte, Deus meu, em quem confio.' },
  ],
  '46:13': [
    { verse: 4, text: 'O amor é paciente, é benigno; o amor não arde em ciúmes, não se ufana, não se ensoberbece,' },
    { verse: 5, text: 'não se conduz inconvenientemente, não procura os seus interesses, não se exaspera, não se ressente do mal;' },
    { verse: 6, text: 'não se alegra com a injustiça, mas regozija-se com a verdade;' },
    { verse: 7, text: 'tudo sofre, tudo crê, tudo espera, tudo suporta.' },
  ],
};

export function getBibleBookById(bookId: number): BibleBookMeta | undefined {
  return BIBLE_BOOKS.find((b) => b.id === bookId);
}

export function getBibleTranslationOption(code: BibleTranslationCode): BibleTranslationOption {
  return BIBLE_TRANSLATIONS.find((t) => t.code === code) ?? BIBLE_TRANSLATIONS[0];
}
