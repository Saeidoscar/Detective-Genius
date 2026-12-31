// Dialogue context for the campaign interviews.
//
// A speaking bot may only use what the listening party is allowed to know. Everything
// here is built from a view plus an explicit disclosure ledger, and every sentence the
// bot produces carries the opaque reference of the clause that supports it. Opaque refs
// are session-local counters: nothing parses an id to decide authorship.
export const places = [
  ['the station','ایستگاه'],['the theatre','سالن تئاتر'],['the pier','اسکله'],['the bakery','نانوایی'],
  ['the courthouse','دادگاه'],['the hotel','هتل'],['the park','پارک'],['the pharmacy','داروخانه'],
  ['the gallery','گالری'],['the café','کافه'],['the library','کتابخانه'],['the bridge','پل'],
  ['the market','بازار'],['the museum','موزه'],['the bank','بانک'],['the cinema','سینما'],
  ['the clock tower','برج ساعت'],['the square','میدان'],['the harbour','بندر'],['the school','مدرسه'],
] as const
export const objects = [
  ['a torn ticket','بلیت پاره'],['a silver ring','انگشتر نقره'],['a red scarf','شال قرمز'],['a brass key','کلید برنجی'],
  ['a wet coat','پالتوی خیس'],['a dusty camera','دوربین خاک‌گرفته'],['a blue pen','خودکار آبی'],['a family photo','عکس خانوادگی'],
  ['a torn map','نقشهٔ پاره'],['a folded note','یادداشت تاشده'],['a broken watch','ساعت شکسته'],['a gold coin','سکهٔ طلا'],
] as const

const words = (list: readonly (readonly [string, string])[]) => list.map(([en, fa]) => `${en.replace(/^the |^a /, '')}|${fa}`).join('|')
export const PLACE_RE = new RegExp(`${words(places)}|exit|door|street|corner|roof|office|platform|hall|کوچه|خیابان|دفتر|سالن|آشپزخانه|خروجی|در\\b`, 'i')
export const OBJECT_RE = new RegExp(`${words(objects)}|letter|envelope|bag|umbrella|hat|book|glass|نامه|پاکت|کیف|چتر|کلاه|کتاب|لیوان`, 'i')

export type Ref = string
export type DetailKind = 'time' | 'place' | 'object' | 'number' | 'person' | 'denial' | 'other'
export type Relation = 'testimony' | 'original' | 'shared' | 'public'
export type Pair = {question: string; answer: string}
export type Clause = {quote: string; kind: DetailKind; relation: Relation; source: Ref; certain: boolean}
export type Context = {allowed: Clause[]; withheld: Clause[]; listenerHeard: Clause[]; sharesFile: boolean}
export type Lead = {id: Ref; clause: Clause; question: string}
export type Persona = 'cautious' | 'direct' | 'skeptical'

const DENIAL = /\b(no|not|never|nothing|nobody|none|didn'?t|wasn'?t|weren'?t|couldn'?t|can'?t|won'?t)\b|(^|[\s،.:؛])(نه|نیست|نبود|نمی|هیچ|نکردم|ندیدم)(?=[\s،.:؛]|$)/i
const TIME = /\b(\d{1,2}(:\d{2})?|midnight|noon|morning|evening|night|dawn|dusk|early|late|before|after|already|still|yet)\b|(نیمه‌شب|ظهر|صبح|عصر|شب|ساعت|قبل|بعد|دیر|زود|هنوز|وقتی)/i
const NUM = /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b|(یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده)(\s|$)/
const WHO = /\b(guard|waiter|clerk|porter|driver|conductor|manager|neighbour|neighbor|doctor|nurse|child|boy|girl)\b|(نگهبان|گارسون|کارمند|باربر|راننده|مدیر|همسایه|دکتر|پرستار|بچه|پسر|دختر)/i

/** Cut pairs into clauses. Quotes are exact substrings; a one-word answer is not quoted. */
export function clauses(pairs: readonly Pair[], relation: Relation, sourcePrefix: string): Clause[] {
  const out: Clause[] = []
  pairs.forEach((pair, index) => {
    const source = `${sourcePrefix}-${index}`
    for (const raw of String(pair.answer ?? '').split(/(?<=[.!?؟])\s+|\n+/)) {
      const quote = raw.trim()
      if (quote.split(/\s+/).filter(Boolean).length < 2) continue
      const kind: DetailKind = DENIAL.test(quote) ? 'denial'
        : TIME.test(quote) ? 'time'
          : WHO.test(quote) ? 'person'
            : PLACE_RE.test(quote) ? 'place'
              : OBJECT_RE.test(quote) ? 'object'
                : NUM.test(quote) ? 'number' : 'other'
      out.push({quote, kind, relation, source, certain: kind !== 'other'})
    }
  })
  return out
}

/** Short, concrete, not a denial: the only shape a speaker will volunteer. */
export const hintable = (clause: Clause): boolean => {
  const words = clause.quote.split(/\s+/).filter(Boolean).length
  return clause.certain && clause.kind !== 'denial' && words >= 3 && words <= 18
}

export type Ledger = Record<string, number>
export const budgetKey = (speaker: Ref, listener: Ref) => `${speaker}>${listener}`

/** Build what `speaker` may say to `listener`, given the persisted hint ledger. */
export function buildContext(input: {
  speaker: Ref; listener: Ref
  testimony: readonly Pair[]; original: readonly Pair[]; shared: readonly Pair[]
  listenerHeard: readonly Clause[]
  hints: Ledger; consentGiven: boolean; limit?: number
}): Context {
  const limit = input.limit ?? 1
  const used = input.hints[budgetKey(input.speaker, input.listener)] ?? 0
  const visible = [...clauses(input.testimony, 'testimony', `t-${input.listener}`), ...clauses(input.shared, 'shared', `s-${input.listener}`)]
  const original = clauses(input.original, 'original', `o-${input.listener}`)
  const volunteer = input.consentGiven || used >= limit ? [] : visible.filter(hintable).slice(0, 1)
  return {
    allowed: visible,
    withheld: input.consentGiven ? [] : [...visible.filter((clause) => !volunteer.includes(clause)), ...original],
    listenerHeard: [...input.listenerHeard],
    sharesFile: input.consentGiven || input.shared.length > 0,
  }
}

// prompt, kind word — English then Persian, per detail kind
const PROMPT: Record<DetailKind, [string, string, string, string]> = {
  time: ['About the timing', 'دربارهٔ زمان', 'a time', 'یک زمان'],
  place: ['Where exactly?', 'دقیقاً کجا؟', 'a place', 'یک مکان'],
  object: ['What did you see?', 'چی دیدی؟', 'an object', 'یک شیء'],
  person: ['Who did you see?', 'کی رو دیدی؟', 'a person', 'آدم'],
  number: ['How many?', 'چند تا؟', 'a number', 'یک عدد'],
  denial: ['What did you not see?', 'چی ندیدی؟', 'a denial', 'رد کردن'],
  other: ['What stood out?', 'چی عجیب بود؟', 'a detail', 'جزئیات'],
}

/** One lead per distinct concrete detail, so a follow-up always refers to something said. */
export function leadsFor(context: Context, fa: boolean): Lead[] {
  const seen = new Set<DetailKind>()
  const leads: Lead[] = []
  for (const clause of context.allowed) {
    if (clause.relation !== 'testimony' || !clause.certain || clause.kind === 'denial' || seen.has(clause.kind)) continue
    seen.add(clause.kind)
    leads.push({id: clause.source, clause, question: PROMPT[clause.kind][fa ? 1 : 0]!})
  }
  return leads.slice(0, 3)
}

export const personaOf = (index: number): Persona => (['cautious', 'direct', 'skeptical'] as const)[Math.abs(index) % 3]!

type Key = 'stood-out' | 'why' | 'compare' | 'exchange' | 'hold'
// Authored, not learned. Each persona keeps its own voice in both languages.
const BOOK: Record<Persona, Record<Key, [string, string]>> = {
  cautious: {
    'stood-out': ['My sheet says: {quote} Nothing more.', 'پرونده‌م می‌گه: {quote} نه بیشتر.'],
    why: ['Because my sheet says: {quote}', 'چون پرونده‌م می‌گه: {quote}'],
    compare: ['We both named {kind}. Worth a look, not a verdict.', 'هر دومون {kind} گفتیم؛ ارزش نگاه، نه حکم.'],
    exchange: ['I would rather swap files than guess.', 'ترجیح می‌دم پرونده عوض کنیم تا حدس بزنم.'],
    hold: ['There is more in my sheet, but not yet.', 'بیشترش هست، ولی فعلاً نه.'],
  },
  direct: {
    'stood-out': ['Here it is: {quote}', 'همین: {quote}'],
    why: ['It is written in my sheet: {quote}', 'توی پرونده‌م نوشته: {quote}'],
    compare: ['We both have {kind}. Compare them yourself.', 'هر دومون {kind} داریم. خودت مقایسه کن.'],
    exchange: ['Swap with me and you will have my exact wording.', 'تبادل کن، عین جمله‌م رو می‌بینی.'],
    hold: ['The rest stays with me.', 'بقیه‌ش پیش خودم.'],
  },
  skeptical: {
    'stood-out': ['{quote} — or so I remember it.', '{quote} — یا حداقل این‌طور یادمه.'],
    why: ['I could be wrong. My note says {quote}', 'شاید اشتباه باشم. یادداشتم می‌گه: {quote}'],
    compare: ['We both said {kind}. A lead, or one rumour twice.', 'هر دومون {kind} گفتیم؛ شاید سرنخ، شاید شایعه.'],
    exchange: ['Files first. Then we argue about them.', 'اول پرونده‌ها؛ بعد بحث معنی.'],
    hold: ['Not until we trade.', 'تا تبادل نکنیم، نه.'],
  },
}

/** Render one line. `quote` is always an exact substring of the answer it came from. */
export function say(persona: Persona, key: Key, fa: boolean, clause?: Clause): string {
  const [en, faText] = BOOK[persona][key] ?? BOOK[persona].hold
  return (fa ? faText : en)
    .replace('{quote}', clause?.quote ?? '')
    .replace('{kind}', clause ? PROMPT[clause.kind][fa ? 3 : 2] : '')
    .replace(/([.؟!])\1+/g, '$1')
}
