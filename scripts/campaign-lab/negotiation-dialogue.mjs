// Wording. Every line below is authored by hand for this lab, labelled as such, and
// kept away from the classifier: the model decides *what move this is*, the policy
// decides *what to do*, and this file only says it out loud. A template that could
// change an outcome would be a second, unaudited policy.
//
// Rules the templates obey, checked in the tests:
//   * no line names another seat's role, dossier, or hidden information;
//   * no line claims a copy has moved before the referee released it;
//   * no line is reused twice in a row by the same seat (the harness asserts this);
//   * Persian is conversational and RTL-safe — no Latin punctuation glued to words.
import { labels } from './negotiation-data.mjs'

export const authoredLabel = 'authored-for-dg-train-02'

/** Personality bucket: only two, because two is enough to vary tone honestly. */
const bucket = (profile) => (profile.traits.caution >= 0.5 ? 'cautious' : 'bold')

const en = {
  propose: {
    open: [
      'Straight trade: one copy each. Mine for yours.',
      'Both of us put a copy on the table — that is the whole offer.',
      'I will share mine if you share yours. Same round, same rules.',
    ],
    agreed: ['We agreed. One copy each, nothing else moves.'],
    closed: ['The window for that trade has closed.'],
    cautious: ['Careful version: one copy each, and I keep the original.'],
    bold: ['Simple swap, no games. One copy each.'],
  },
  clarify: {
    open: [
      'Before I say yes: one copy each, and neither of us forwards it?',
      'What exactly are you offering, and what comes back to me?',
      'Say the terms out loud — who keeps what after this.',
    ],
    agreed: ['Just confirming: neither of us forwards it.'],
    closed: ['Nothing to clarify now.'],
    cautious: ['I want the terms in words before anything moves.'],
    bold: ['Terms, quickly: one copy each, no forwarding.'],
  },
  decline: {
    open: ['No. My original stays with me.', 'Not this time. Ask me about something else.'],
    agreed: [],
    closed: ['Then we are done here.'],
    cautious: ['I would rather not. Nothing personal.'],
    bold: ['Not happening. Move on.'],
  },
  wait: {
    open: ['I can wait a round. The offer stands until then.', 'Take your time; I am not in a hurry.'],
    agreed: ['Ready when you are.'],
    closed: ['Waiting gets us nowhere, but fine.'],
    cautious: ['I will wait one round and think.'],
    bold: ['Clock is yours. I will be here.'],
  },
  accept: {
    open: ['Agreed — one copy each, originals stay put.'],
    agreed: ['Then it is settled.'],
    closed: [],
    cautious: ['Agreed, on those exact terms.'],
    bold: ['Done. Send it over.'],
  },
  pressure: {
    open: [
      'This round or not at all — I want an answer now.',
      'You have until the end of this round, then I stop asking.',
    ],
    agreed: ['We agreed, so there is nothing left to hurry.'],
    closed: ['The clock ran out on that one.'],
    cautious: ['I will not push twice: decide this round.'],
    bold: ['Now or never. Your call.'],
  },
  claim: {
    open: [
      'For the record: my file says the door was locked at nine.',
      'I was there, and I am telling you what I saw.',
    ],
    agreed: ['Settled — and my notes stay as they are.'],
    closed: ['What I saw does not change because the deal did.'],
    cautious: ['I only state what my own notes show.'],
    bold: ['I saw it. That is all I am saying.'],
  },
  unknown: {
    open: ['Say that again — I did not catch the move.'],
    agreed: [],
    closed: [],
    cautious: ['I am not sure what you are asking. Say it plainly.'],
    bold: ['What was that?'],
  },
}

const fa = {
  propose: {
    open: [
      'تبادل ساده: هر کدوم یه نسخه. نسخهٔ من برای تو، نسخهٔ تو برای من.',
      'هر دو یه نسخه بذاریم روی میز؛ همین و بس.',
      'من نسخه‌م رو می‌دم، تو هم بده. همون دور، همون شرط.',
    ],
    agreed: ['قرارمون همینه: هر کدوم یه نسخه، بیشتر از این چیزی جابه‌جا نمی‌شه.'],
    closed: ['اون معامله دیگه روی میز نیست.'],
    cautious: ['با احتیاط: هر کدوم یه نسخه، اصلش پیش خودم می‌مونه.'],
    bold: ['بی‌دردسر: هر کدوم یه نسخه.'],
  },
  clarify: {
    open: [
      'قبل از بله گفتن: هر کدوم یه نسخه، و هیچ‌کدوم جلوتر نمی‌فرسته؟',
      'دقیقاً چی پیشنهاد می‌دی و چی برمی‌گرده به من؟',
      'شرط‌ها رو بگو — بعدش هر کدوم چی داریم.',
    ],
    agreed: ['فقط مطمئن شم: هیچ‌کدوم جلوتر نمی‌فرسته.'],
    closed: ['الان چیزی برای روشن کردن نمونده.'],
    cautious: ['می‌خوام شرط‌ها رو با کلمه بشنوم، قبل از هر کاری.'],
    bold: ['شرط‌ها، سریع: هر کدوم یه نسخه، بدون فرستادن.'],
  },
  decline: {
    open: ['نه. اصلش پیش خودم می‌مونه.', 'این بار نه؛ یه چیز دیگه بپرس.'],
    agreed: [],
    closed: ['پس کار ما همین‌جا تمومه.'],
    cautious: ['ترجیح می‌دم نه. چیز شخصی نیست.'],
    bold: ['نمی‌شه. برو سراغ کارت.'],
  },
  wait: {
    open: ['یه دور صبر می‌کنم؛ پیشنهاد تا اون موقع روی میزه.', 'عجله‌ای ندارم، وقت داری.'],
    agreed: ['هر وقت آماده بودی.'],
    closed: ['صبر کردن فایده نداره، ولی باشه.'],
    cautious: ['یه دور صبر می‌کنم و فکر می‌کنم.'],
    bold: ['ساعت با تو. من همین‌جام.'],
  },
  accept: {
    open: ['قبول — هر کدوم یه نسخه، اصل‌ها سر جاشون.'],
    agreed: ['پس تمومه.'],
    closed: [],
    cautious: ['قبول، با همین شرط‌ها.'],
    bold: ['باشه. بفرست.'],
  },
  pressure: {
    open: [
      'همین دور یا هیچ‌وقت — جواب می‌خوام.',
      'تا آخر این دور وقت داری، بعدش دیگه نمی‌پرسم.',
    ],
    agreed: ['قرارمون شد، دیگه عجله‌ای نمونده.'],
    closed: ['وقت اون یکی تموم شد.'],
    cautious: ['دو بار اصرار نمی‌کنم: همین دور تصمیم بگیر.'],
    bold: ['حالا یا هیچ‌وقت. خودت تصمیم بگیر.'],
  },
  claim: {
    open: [
      'برای ثبت: توی سند من نوشته در ساعت نه قفل بود.',
      'من اونجا بودم و دارم می‌گم چی دیدم.',
    ],
    agreed: ['تمومه — و یادداشت‌های من همون می‌مونه.'],
    closed: ['چیزی که دیدم با عوض شدن معامله عوض نمی‌شه.'],
    cautious: ['من فقط چیزی رو می‌گم که توی یادداشت خودمه.'],
    bold: ['خودم دیدم. همین.'],
  },
  unknown: {
    open: ['یه بار دیگه بگو — حرکتت رو نگرفتم.'],
    agreed: [],
    closed: [],
    cautious: ['مطمئن نیستم چی می‌خوای. روشن بگو.'],
    bold: ['چی گفتی؟'],
  },
}

const books = { en, fa }

// The policy's action names and the classifier's intent names are deliberately not
// the same vocabulary — `propose` is an action, `proposal` is an intent — so the
// wording layer maps one to the other instead of pretending they are interchangeable.
const actionAlias = Object.freeze({ propose: 'proposal', clarify: 'clarification', decline: 'refusal' })

/**
 * Render one line. `intent` comes from the classifier (or 'unknown' when it abstains),
 * `state` from the referee, and the last line this seat said is passed in so the
 * harness can prove there are no immediate repeats.
 */
export function line({ profile, intent, agreement = 'open', lastLine = null, random = () => 0.5 }) {
  const book = books[profile.lang === 'fa' ? 'fa' : 'en']
  const key = labels.includes(intent) ? intent : (actionAlias[intent] ?? intent)
  const entry = book[intent] ?? book[key] ?? book.unknown
  const byState = entry[agreement] ?? []
  const fallback = entry[agreement === 'agreed' ? 'agreed' : 'open'] ?? []
  const pool = [...new Set([...byState, ...(entry[bucket(profile)] ?? []), ...fallback])]
    .filter((text) => text && text !== lastLine)
  if (pool.length === 0) {
    const generic = books[profile.lang === 'fa' ? 'fa' : 'en'].unknown.open.filter((text) => text !== lastLine)
    return generic[Math.floor(random() * generic.length)] ?? 'Pass.'
  }
  return pool[Math.floor(random() * pool.length)]
}

/** For the tests: every template, so a check can run over the whole book. */
export function allTemplates() {
  return Object.entries(books).flatMap(([lang, book]) => Object.entries(book).flatMap(([intent, byState]) => (
    Object.entries(byState).flatMap(([state, lines]) => lines.map((text) => ({ lang, intent, state, text })))
  )))
}
