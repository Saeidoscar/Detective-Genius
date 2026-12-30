# The Grand Archives — universe design specification

> **Every detective has a story. Every story conceals a secret.**

**Status:** **design only.** No shop, payment, entitlement, asset, runtime or rule change accompanies this
document. Nothing here is shippable content: the famous names are an internal inspiration and licensing
wishlist, **not** a roster.
**Base:** `main` at `9d61e9d`.
**Relationship to the game:** Detective Genius is the game; The Grand Archives is the universe around it.
Cosmetics change presentation, never deduction. **No cosmetic may reveal, hint at, or correlate with a
secret role.**

**Labelling used throughout:** **[OWNER]** = given in the mission brief; **[PROPOSED]** = invented here as
design detail; **[RIGHTS]** = licensing status, default **unknown — research required**.

---

## 1. Design pillars

1. **Detectives are characters, not avatars.** A portrait carries a voice, a suit, a title and a room —
   never a stat advantage.
2. **The universe is decor; the game is the game.** Every asset is role-neutral by construction (§2.4).
3. **Two ways to be valuable:** solve (skill) and collect (taste). Neither buys an edge.
4. **Rights first.** Nothing ships without a provenance line; the default state is unknown, never "fine".
5. **Cheap to grow.** Modular 2D, shared derivatives, one master portrait per character.

---

## 2. Character system

### 2.1 Six attributes **[OWNER]**

| Attribute | Reads as | In multiplayer |
|---|---|---|
| Deduction | pattern from fragments | cosmetic |
| Observation | detail others miss | cosmetic |
| Psychology | reading people | cosmetic |
| Deception | keeping a face | cosmetic |
| Composure | pressure tolerance | cosmetic |
| Charisma | holding a room | cosmetic |

**These are fictional design values, not intelligence measurements.** They appear on a card as flavour; they
must never be presented as a ranking of real people, and the UI copy must say "a story, not a score"
(one string per locale, in the same voice as the rest of the corpus).

**Possible future use:** an AI opponent's *style* could be seeded from these numbers (never its knowledge —
see `GAME_EVOLUTION_SPEC.md` §2.6). **[PROPOSED]**

### 2.2 Rarity bands **[OWNER]**

| Band | Rating | Feel | Share of a 150 roster (target) |
|---|---|---|---|
| Common | 50–64 | the constable, the clerk, the witness | ~30% |
| Uncommon | 65–74 | the sharp local investigator | ~26% |
| Rare | 75–84 | a name with a case behind it | ~22% |
| Epic | 85–91 | a legend of one city | ~14% |
| Legendary | 92–97 | the archive's own myths | ~6% |
| Mythic | 98–100 | the two or three who define the game | ~2% |

Rarity is a **collecting** axis. It must not correlate with role, table size, or match rewards.

### 2.3 Suits **[OWNER]**

| Suit | Reading | Primary means | Secondary means |
|---|---|---|---|
| ♠ Spades | logic | the mind that builds the case | the analyst, the cryptographer |
| ♥ Hearts | empathy | the one people confess to | the profiler, the nurse |
| ♣ Clubs | persistence | the one who does not stop | the archivist, the beat cop |
| ♦ Diamonds | strategy | the one who sees the table | the negotiator, the fixer |

Every character has a **primary** suit and an optional **secondary** (a mixed reading). **Jokers stand
outside the suits** — a Joker archetype has no suit at all, which is itself a clue the player is meant to
notice and never trust. **[PROPOSED]**

### 2.4 Role neutrality (hard requirement) **[OWNER + PROPOSED]**

- A portrait, frame, title, room, desk, sound or animation **must never** reveal, hint at, or statistically
  correlate with the secret role. There is no "Joker portrait" and no "detective-only" cosmetic.
- Joker *archetypes* exist as narrative characters in the Archives; equipping one is allowed and reveals
  nothing. This is deliberate: a game that punishes an aesthetic choice teaches players to read cosmetics
  instead of people.
- In multiplayer, no cosmetic is hidden-until-reveal either: hiding one would itself be a signal.
- **Test obligation:** a projection walk at every phase asserting no cosmetic field varies with `role`
  (mirrors the existing role-sanitisation tests, `DetectiveGameEngine.kt:980`).

---

## 3. Original roster — 29 working titles

All names are **working titles** (`[RIGHTS]` unknown), and every biography, palette and silhouette below is
**[PROPOSED]** by this document unless marked otherwise. Ratings are fictional.

### 3.1 The six anchors **[OWNER]**

| Character | Suit | Rating | Title | Palette | Silhouette / hook |
|---|---|---|---|---|---|
| **Oscar Blackwood** | ♠ | 98 | The Last Consulting Detective | graphite, oxblood, brass | tall, long coat, one glove; speaks in complete sentences and stops |
| **Madame Celeste Voss** | ♦ | 96 | The Etiquette of Ruin | deep plum, champagne, jet | seated portrait, fan of cards; knows what you did at dinner |
| **Darius Mehr** | ♥ | 95 | The Persian Archive | saffron, indigo, cream | reading lamp, half-moon glasses; quotes a poet before a verdict |
| **Felix Quinn** | ♣ | 90 | The Accidental Prodigy | moss, rust, paper | ink-stained cuffs; solves it while apologising |
| **The Crimson Duchess** | — (Joker) | 99 | She Rearranges the Truth | crimson, black, gold leaf | veiled profile, playing-card crown |
| **Mr. Nobody** | — (Joker) | 100 | A Contradictory Identity | smoke grey, chalk, mirror | no face in the frame; two shadows |

### 3.2 Twenty-three further originals **[OWNER names, PROPOSED detail]**

| Character | Suit (1/2) | Band | Working title | One-line hook |
|---|---|---|---|---|
| Evelyn Ashcroft | ♥/♣ | Legendary | The Kind Voice | the interviewer nobody lies to twice |
| Sebastian Vale | ♦/♠ | Epic | The House Advantage | runs the table from the quietest chair |
| Victor Holloway | ♣ | Epic | The Long Ledger | has read every file twice |
| Clara Whitmore | ♠ | Epic | The Clockwork Mind | reconstructs a room from a photograph |
| Arthur Graves | ♣/♥ | Rare | The Patient Earth | a gravedigger's calm in an interrogation |
| Eleanor Finch | ♥ | Rare | The Confession Booth | hears what people meant to hide |
| Theodore Crane | ♠/♦ | Epic | The Curator | knows which detail is load-bearing |
| Nadia Saffron | ♦/♥ | Legendary | The Scent of a Lie | reads a room like a menu |
| August Frost | ♠ | Epic | The Cold Case | solves what everyone else filed |
| Lucien Beaumont | ♦ | Rare | The Envoy | diplomacy as a weapon |
| Iris Monroe | ♥/♠ | Rare | The Last Interview | the journalist who never prints the lie |
| Julian Cross | ♣ | Rare | The Long Walk | sweats a suspect into honesty |
| Elias Locke | ♠/♣ | Epic | The Archivist's Key | remembers the document you burned |
| Helena Ward | ♥/♣ | Rare | The Ward Sister | the ward remembers everything |
| Atlas Reed | ♣ | Rare | The Harbour Light | coastal patience, salt and rope |
| Violet Hush | — (Joker) | Legendary | The Quiet Room | a Joker archetype who never raises her voice |
| White Bishop | — (Joker) | Epic | The Diagonal Move | plays a game nobody else can see |
| The Laughing Baron | — (Joker) | Epic | The Invitation | makes the table laugh, then explains why |
| Paper King | — (Joker) | Legendary | The Folded Crown | a kingdom that exists on one sheet |
| The Seventh Witness | — (Joker) | Rare | The Missing Testimony | always one more witness than the file |
| Lady Paradox | — (Joker) | Epic | The Contradiction | two true statements that cannot both be true |
| Black Jack | — (Joker) | Rare | The Dealer's Choice | a Joker archetype of sudden rules |
| Mr. Nobody's Understudy | — (Joker) | Uncommon | The Second Cast | a Joker archetype that keeps being mistaken for the first |

**Collecting hooks [PROPOSED]:** each original has (a) a portrait, (b) one collectible *title* unlocked by a
non-competitive deed (see §8), (c) one room prop, (d) one piece of case-file ephemera. No character is
locked behind a win rate.

---

## 4. The 150-entry inspiration catalogue

**Read this as a wishlist, not a roster.** These are characters from fiction and history that define the
genre; the catalogue exists to keep the *vocabulary* of the universe coherent (which era, which suit, which
band a future original should sit beside). Three rules:

1. **[RIGHTS]** default is **unknown — research required**. Nothing here may be illustrated, named in-game,
   or sold until a provenance line says otherwise.
2. **Historical figures are separate from contemporary fiction** and are marked. Real people are described
   only as historical investigators; no likeness, no dramatised crime, no invented quote.
3. **No likenesses, costumes, logos or protected adaptations** — a character's *idea* may inspire an
   original; their *look* may not.

Legend for the rights column: `—` unknown / research required · `PD?` likely public domain in some
jurisdictions (pre-1930 publication; **verify per territory**) · `©` in copyright, licence required.

### 4.1 Victorian Society (14)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 1 | Sherlock Holmes | ♠ | Mythic | PD? |
| 2 | John Watson | ♥ | Epic | PD? |
| 3 | Mycroft Holmes | ♠ | Legendary | PD? |
| 4 | C. Auguste Dupin | ♠ | Legendary | PD? |
| 5 | Father Brown | ♥ | Epic | PD? |
| 6 | Irene Adler | ♦ | Legendary | PD? |
| 7 | Professor Moriarty | ♠ | Mythic | PD? |
| 8 | Inspector Lestrade | ♣ | Rare | PD? |
| 9 | Sergeant Cuff | ♣ | Rare | PD? |
| 10 | Lady Audley | ♦ | Epic | PD? |
| 11 | Marian Halcombe | ♠ | Epic | PD? |
| 12 | Count Fosco | ♦ | Legendary | PD? |
| 13 | Martin Hewitt | ♣ | Uncommon | PD? |
| 14 | Eugene Valmont | ♦ | Rare | PD? |

### 4.2 Golden Age Society (14)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 15 | Hercule Poirot | ♠ | Mythic | © |
| 16 | Miss Marple | ♥ | Legendary | © |
| 17 | Captain Hastings | ♥ | Rare | © |
| 18 | Lord Peter Wimsey | ♦ | Legendary | © |
| 19 | Harriet Vane | ♠ | Epic | © |
| 20 | Ellery Queen | ♠ | Epic | © |
| 21 | Nero Wolfe | ♠ | Legendary | © |
| 22 | Archie Goodwin | ♦ | Epic | © |
| 23 | Philo Vance | ♦ | Epic | PD? |
| 24 | Albert Campion | ♦ | Rare | © |
| 25 | Roderick Alleyn | ♣ | Epic | © |
| 26 | Dr Gideon Fell | ♠ | Epic | © |
| 27 | Sir Henry Merrivale | ♦ | Rare | © |
| 28 | Alan Grant | ♣ | Rare | © |

### 4.3 Noir Brotherhood (14)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 29 | Sam Spade | ♦ | Legendary | © |
| 30 | Philip Marlowe | ♣ | Legendary | © |
| 31 | Nick Charles | ♦ | Epic | © |
| 32 | Nora Charles | ♥ | Epic | © |
| 33 | The Continental Op | ♣ | Epic | © |
| 34 | Mike Hammer | ♣ | Rare | © |
| 35 | Lew Archer | ♥ | Epic | © |
| 36 | Bernie Gunther | ♦ | Epic | © |
| 37 | Jake Gittes | ♦ | Epic | © |
| 38 | Easy Rawlins | ♥ | Legendary | © |
| 39 | Harry Bosch | ♣ | Legendary | © |
| 40 | Matthew Scudder | ♥ | Epic | © |
| 41 | Dave Robicheaux | ♥ | Epic | © |
| 42 | Cormoran Strike | ♣ | Epic | © |

### 4.4 Television Legends (14)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 43 | Columbo | ♣ | Mythic | © |
| 44 | Adrian Monk | ♠ | Legendary | © |
| 45 | Jessica Fletcher | ♥ | Legendary | © |
| 46 | Patrick Jane | ♦ | Legendary | © |
| 47 | Jonathan Creek | ♠ | Epic | © |
| 48 | Vera Stanhope | ♣ | Epic | © |
| 49 | Endeavour Morse | ♠ | Legendary | © |
| 50 | Tom Barnaby | ♥ | Rare | © |
| 51 | Sarah Lund | ♣ | Epic | © |
| 52 | Saga Norén | ♠ | Epic | © |
| 53 | Kurt Wallander | ♥ | Epic | © |
| 54 | Mikael Blomkvist | ♦ | Rare | © |
| 55 | Lisbeth Salander | ♠ | Legendary | © |
| 56 | Gil Grissom | ♠ | Epic | © |

### 4.5 Nine-Nine Precinct (10)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 57 | Jake Peralta | ♦ | Legendary | © |
| 58 | Raymond Holt | ♠ | Legendary | © |
| 59 | Amy Santiago | ♣ | Epic | © |
| 60 | Rosa Diaz | ♣ | Epic | © |
| 61 | Terry Jeffords | ♥ | Epic | © |
| 62 | Charles Boyle | ♥ | Rare | © |
| 63 | Gina Linetti | ♦ | Epic | © |
| 64 | Doug Judy | ♦ | Rare | © |
| 65 | Adrian Pimento | ♦ | Uncommon | © |
| 66 | Kevin Cozner | ♠ | Rare | © |

### 4.6 Dark Investigators (12)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 67 | Rustin Cohle | ♠ | Legendary | © |
| 68 | Martin Hart | ♣ | Epic | © |
| 69 | Dale Cooper | ♥ | Legendary | © |
| 70 | Clarice Starling | ♥ | Legendary | © |
| 71 | Will Graham | ♠ | Epic | © |
| 72 | Hannibal Lecter | ♦ | Mythic | © |
| 73 | Dexter Morgan | ♠ | Epic | © |
| 74 | Carrie Mathison | ♦ | Epic | © |
| 75 | Sarah Linden | ♣ | Rare | © |
| 76 | Stephen Holder | ♥ | Rare | © |
| 77 | Robin Griffin | ♥ | Rare | © |
| 78 | John Luther | ♦ | Legendary | © |

### 4.7 Eastern Archives (14)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 79 | Judge Dee (Di Renjie) | ♠ | Legendary | PD? |
| 80 | Bao Zheng | ♠ | Legendary | PD? |
| 81 | Byomkesh Bakshi | ♠ | Epic | © |
| 82 | Feluda (Prodosh Mitter) | ♠ | Epic | © |
| 83 | Conan Edogawa | ♠ | Legendary | © |
| 84 | Kogoro Akechi | ♠ | Epic | PD? |
| 85 | Kindaichi Hajime | ♦ | Epic | © |
| 86 | L | ♠ | Legendary | © |
| 87 | Near | ♠ | Epic | © |
| 88 | Mello | ♦ | Rare | © |
| 89 | The Fiend with Twenty Faces | ♦ | Legendary | PD? |
| 90 | Vish Puri | ♣ | Rare | © |
| 91 | Ali Imran (Jasoosi Duniya) | ♦ | Epic | © |
| 92 | Kogoro Mouri | ♣ | Uncommon | © |

### 4.8 Animated Minds (14)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 93 | Velma Dinkley | ♠ | Legendary | © |
| 94 | Fred Jones | ♣ | Rare | © |
| 95 | Daphne Blake | ♦ | Rare | © |
| 96 | Shaggy Rogers | ♥ | Rare | © |
| 97 | Scooby-Doo | ♥ | Epic | © |
| 98 | Basil of Baker Street | ♠ | Epic | © |
| 99 | Dick Tracy | ♣ | Legendary | © |
| 100 | Inspector Gadget | ♣ | Rare | © |
| 101 | Batman | ♦ | Legendary | © |
| 102 | Professor Layton | ♠ | Epic | © |
| 103 | Carmen Sandiego | ♦ | Legendary | © |
| 104 | Tintin | ♣ | Legendary | © |
| 105 | Francis Blake | ♠ | Rare | © |
| 106 | Philip Mortimer | ♠ | Rare | © |

### 4.9 Interactive Investigators (10)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 107 | Kim Kitsuragi | ♠ | Legendary | © |
| 108 | Harrier Du Bois | ♥ | Epic | © |
| 109 | Cole Phelps | ♣ | Epic | © |
| 110 | York Morgan | ♦ | Rare | © |
| 111 | Sam (Sam & Max) | ♦ | Rare | © |
| 112 | Max (Sam & Max) | ♦ | Uncommon | © |
| 113 | Nancy Drew | ♣ | Legendary | © |
| 114 | Charles Reed | ♥ | Uncommon | © |
| 115 | Takayuki Yagami | ♣ | Epic | © |
| 116 | Phoenix Wright | ♦ | Legendary | © |

### 4.10 Historical Investigators (14) — **real people, treated as history**

| # | Name | Suit | Band | Rights |
|---|---|---|---|---|
| 117 | Eugène Vidocq | ♦ | Epic | historical |
| 118 | Kate Warne | ♦ | Epic | historical |
| 119 | Edmond Locard | ♠ | Legendary | historical |
| 120 | Frances Glessner Lee | ♣ | Legendary | historical |
| 121 | Nellie Bly | ♥ | Epic | historical |
| 122 | Allan Pinkerton | ♣ | Epic | historical |
| 123 | Joseph Bell | ♠ | Epic | historical |
| 124 | Alphonse Bertillon | ♣ | Rare | historical |
| 125 | Henry Faulds | ♠ | Rare | historical |
| 126 | John Snow | ♠ | Epic | historical |
| 127 | Maud West | ♦ | Rare | historical |
| 128 | Isabella Goodwin | ♥ | Rare | historical |
| 129 | Mary Shanley | ♣ | Rare | historical |
| 130 | Bernard Spilsbury | ♠ | Epic | historical |

### 4.11 Science of Investigation (10)

| # | Character | Suit | Band | Rights |
|---|---|---|---|---|
| 131 | Kay Scarpetta | ♠ | Legendary | © |
| 132 | Quincy | ♥ | Epic | © |
| 133 | Abby Sciuto | ♦ | Epic | © |
| 134 | Ducky Mallard | ♥ | Epic | © |
| 135 | Horatio Caine | ♠ | Rare | © |
| 136 | Cal Lightman | ♦ | Epic | © |
| 137 | Temperance Brennan | ♠ | Epic | © |
| 138 | Lincoln Rhyme | ♠ | Legendary | © |
| 139 | Amelia Sachs | ♣ | Epic | © |
| 140 | Camille Saroyan | ♥ | Rare | © |

### 4.12 Joker Syndicate (10)

| # | Character | Band | Rights |
|---|---|---|---|
| 141 | Arsène Lupin | Legendary | PD? |
| 142 | Fantômas | Legendary | PD? |
| 143 | Catwoman | Epic | © |
| 144 | The Riddler | Epic | © |
| 145 | The Penguin | Rare | © |
| 146 | The Joker (DC) | Mythic | © |
| 147 | Light Yagami | Legendary | © |
| 148 | Tom Ripley | Epic | © |
| 149 | Amy Dunne | Epic | © |
| 150 | Keyser Söze | Legendary | © |

**Rights triage before any art [RECOMMENDED]:** the 150 fall into three buckets — historical (14), likely
public domain in some territories (19, verify per country), and in copyright (117, licence or replace with an
original). The founding edition (§10) needs **none** of them.

---

## 5. World Atlas — 40 working titles

Each world changes **presentation only**: palette, architecture, stationery, ambience, achievement names.
Never a rule, never a clue. Working titles; rename before commercial use. **[OWNER list, PROPOSED detail]**

| # | World | Premise in one line | Palette | Signature object |
|---|---|---|---|---|
| 1 | Gaslight Society | gaslit squares, hansom cabs, a fog that keeps secrets | soot, gaslight amber, wet stone | the street lamp |
| 2 | Grey Cell Club | a gentlemen's club where the library is the crime scene | dove grey, walnut, claret | the leather armchair |
| 3 | Midnight Boulevard | rain on neon, an office above a diner | midnight blue, neon rose, chrome | the venetian blind |
| 4 | Precinct 99 | a bullpen that solves cases by arguing | municipal green, mustard, whiteboard | the coffee pot |
| 5 | Last Carriage | a night train that cannot stop | brass, maroon, frost | the dining-car table |
| 6 | Quiet Village | everyone knows everyone; one does not | sage, thatch, river clay | the noticeboard |
| 7 | Tehran Confidential | a courtyard house, a samovar, a dossier in two scripts | turquoise, saffron, brick | the samovar |
| 8 | Neon Witness | a city that films itself | cyan, magenta, black glass | the security monitor |
| 9 | House of Ravens | a family seat with more portraits than heirs | ink, bone, faded gilt | the portrait wall |
| 10 | Velvet Masquerade | a ball where names are the currency | velvet, wine, powder | the invitation card |
| 11 | Grand Budapest Case | a great hotel, a stolen painting, impeccable service | rose, cream, brass | the room key |
| 12 | Northern Silence | snow that records everything | white, slate, blue hour | the snowshoe print |
| 13 | Imperial Magistrate | a provincial court with a long memory | lacquer, cinnabar, jade | the magistrate's seal |
| 14 | Calcutta Papers | a print house, a monsoon, three editions | sepia, monsoon grey, indigo | the printing press |
| 15 | Kyoto Enigma | a tea house, a missing hour | moss, paper white, persimmon | the tea bowl |
| 16 | Last Telegram | a war room waiting for a message | olive, tungsten, carbon | the telegram slip |
| 17 | Iron Curtain | a border town where files move at night | concrete, rust, forest | the filing cabinet |
| 18 | Embassy Affair | one room, six passports, no allies | ivory, deep green, gold | the diplomatic pouch |
| 19 | Midnight Opera | a theatre where the understudy lies | burgundy, black, candle | the prompt book |
| 20 | Forgotten Museum | a storage room with a locked crate | dust, ochre, glass | the crate |
| 21 | Desert Dossier | a dig site, a caravan, a missing map | sand, cobalt, sun-bleach | the survey map |
| 22 | Nile Affair | a riverboat with a guest list | lapis, linen, brass | the cabin key |
| 23 | Blackwater Estate | a drained lake and what it kept | peat, iron, moss | the waterline mark |
| 24 | Twin Pines | two towns, one road, two versions | pine, diner red, fog | the road sign |
| 25 | Astral Bureau | a department that charts coincidences | navy, star white, brass | the orrery |
| 26 | Clockwork Inspector | a workshop of automata with a witness | brass, soot, oil blue | the automaton hand |
| 27 | Last Observatory | a mountain, a lens, a missing night | indigo, silver, frost | the telescope |
| 28 | Deepwater Case | a rig, a radio, a countdown | steel, foam, warning amber | the radio set |
| 29 | Lunar Precinct | a colony where air is a witness | regolith grey, suit white, Earth blue | the airlock log |
| 30 | Crimson Court | a palace where the verdict is theatre | crimson, marble, gold | the judge's bench |
| 31 | Forbidden Library | a catalogue that fights back | ink, vellum, candle | the card catalogue |
| 32 | Oxford Society | quads, port, and an argument about everything | honey stone, ivy, claret | the bicycle |
| 33 | Broken Typewriter | a rented room and a manuscript | paper, ribbon black, lamp | the typewriter |
| 34 | Speakeasy | a basement where everybody has an alibi | amber, smoke, brass | the hidden door |
| 35 | Casino of Mirrors | a house that reflects every claim | mirror, emerald, gold | the chip tray |
| 36 | Island of Secrets | one boat a week, one liar a minute | turquoise, sand, storm grey | the tide table |
| 37 | Silent Hospital | night shift, locked ward, no visitors | clinical white, teal, red | the duty roster |
| 38 | Digital Ghost | logs, servers, a person who never existed | terminal green, slate, black | the server rack |
| 39 | Paper Kingdom | a bureaucracy that decides what happened | manila, stamp red, pencil | the rubber stamp |
| 40 | Joker's Palace | the house always wins; this one smiles | black, crimson, playing-card gold | the deck |

### 5.1 Required deliverables per world **[PROPOSED]**

Every world ships the same eleven artefacts, because a lobby without them looks unfinished:

1. **Story premise** — two sentences, one of them a lie.
2. **Palette tokens** — 6 colours, contrast-checked in both themes.
3. **Architecture** — lobby backdrop, desk surface, window view.
4. **Lobby** — host-selected shared room; 3 variants (quiet, busy, night).
5. **Private office** — personal, mixable, never shown to other players without consent.
6. **Desk** — evidence surface, with a high-contrast default.
7. **Evidence stationery** — paper, envelope, wax seal, hand, frame.
8. **Ambient audio direction** — one loop, ≤ 60 s, ≤ 40 KB compressed; a silence default.
9. **Character archetypes** — 4 originals whose palette lives in this world.
10. **Achievement names** — 5 per world, in the house voice, both languages.
11. **Reuse plan** — which props inherit from the three starter worlds (§5.2).

**Accessibility, per world:** ≥ 4.5:1 text contrast; no meaning carried by hue alone; motion ≤ 400 ms;
Persian numerals where numbers appear; RTL layouts specified, not mirrored by accident.

### 5.2 The three starter worlds **[PROPOSED]**

| World | Why it starts | Reuse |
|---|---|---|
| **Gaslight Society** | the genre's home; sells the fantasy instantly | desk, lamp, chair, shelf, clock, rug |
| **Midnight Boulevard** | the second-most recognisable visual language | window/weather, blind, desk, chair, lamp |
| **Quiet Village** | the cheapest to build (daylight, few props) and the warmest | architecture, noticeboard, plant, desk |

A fourth candidate — **Tehran Confidential** — is recommended as the *first* world after the starter set,
because it anchors the Persian half of the universe in a place rather than a translation.

---

## 6. Modular assets and the living office

**Mixable slots [OWNER]:** architecture · desk · chair · lamp · window/weather · rug · shelf · clock ·
fireplace · cabinet · art · plant · drink · musical object · pet · evidence board · ambient audio.

Rules **[PROPOSED]**:

- The **lobby** is host-selected and shared; the **office** is personal; the **desk** is functional and
  independently mixable. The three never share a slot name, so a host's choice cannot overwrite a player's.
- **Living office:** trophies, certificates, archived cases, newspapers, a shelf that fills with the books
  you finished, collectibles that arrive with dates. It is a *record*, so it must be accurate.
- **Other players' privacy:** another player's office is visible only if they made it visible; visitor mode
  shows a curated view, never their case history, notes, or seat names.
- **Evidence board** is a display surface for evidence the player already holds; it must not become a second
  projection (see `DESK_AND_HANDWRITING_SPEC.md`).

---

## 7. Evidence customization (integrity rules)

| Slot | Allowed | Forbidden |
|---|---|---|
| Paper | texture, tone, ruling | anything that changes legibility of text |
| Envelope | colour, seal, string, wax | an author's name before the rules release it |
| Wax seal | motif, colour | role-shaped motifs on unreleased evidence |
| Handwriting | the player's own hand (today's cosmetic) | per-author hands on evidence until D-9 says otherwise |
| Signature | text + style, as today | a signature on a card the player did not write |
| Portrait frame | frame, mat, plaque | a plaque naming a role |
| Pins / notes | player annotations | annotations that render into another player's view |
| Reveal animation | ≤ 400 ms, reduced-motion fallback | anything that delays reading |

**One rule over all of them:** a decorative skin may change how evidence *looks*, never what it *means* or
*who it is from*.

---

## 8. Illustration pipeline

### 5 schools **[OWNER]**

| School | Look | Best for |
|---|---|---|
| **Engraved Archives** | copperplate line, sepia, hatching | Victorian, Golden Age, Historical |
| **Golden Poster** | Art Deco geometry, limited palette | clubs, hotels, casinos, opera |
| **Shadow Press** | noir ink, hard shadow, one accent | boulevard, precinct, embassy |
| **Illustrated Precinct** | expressive line, warm comedy | Nine-Nine, animated, village |
| **House of Mirrors** | surreal playing-card collage | Joker archetypes, Astral, Palace |

### Derivatives of one master portrait **[PROPOSED]**

full portrait (2:3) · avatar (1:1) · archive card (3:4, safe-zone crop) · silhouette (flat, one colour) ·
4 reaction frames · victory art · elimination art · signature animation (≤ 12 frames) · profile background
(16:9) · audio sting (≤ 2 s).

### Brief and QA requirements

- **Brief format:** role-neutral pose, no props that imply a role, 12% safe margin, layered PSD with named
  groups (`silhouette`, `ink`, `colour`, `fx`), transparent background.
- **AI prompt templates** may be recorded in the brief for internal exploration, **but no generated asset is
  shipped without a human pass and a provenance line**; no paid image API is authorised by this document.
- **Export:** WebP + PNG fallback, 1x/2x/3x, ≤ 60 KB per derivative at 2x, manifest with content hashes.
- **Localisation:** every asset's alt text exists in both locales; no text baked into art unless the art is
  locale-specific.
- **Rights:** every file carries `rights.status` (`unknown` | `research-required` | `licensed` | `cleared`)
  and `rights.evidence` (a URL or a contract reference). Default `unknown` blocks release.
- **Performance:** lazy-loaded per world; offline fallback to the silhouette; a memory budget measured
  against the existing launch gate (`149.1 / 152 KB` — assets never enter the launch chunk).

---

## 9. Economy and progression

### 9.1 Crowns **[OWNER + PROPOSED]**

Crowns are a **cosmetic-only** currency: earnable by playing, purchasable in a future release. **No paid
advantage of any kind** — no extra guesses, no exclusive evidence, no better AI, no role preference, no
"time-saver" that changes a match.

| Item | Illustrative price (Crowns) |
|---|---|
| Font | 100 |
| Signature | 150 |
| Envelope | 200 |
| Evidence card | 250 |
| Soundtrack | 300 |
| Desk | 500 |
| Office | 1000 |
| Lobby | 1500 |
| Complete collection | 2500 |

Prices are **[PROPOSED]** placeholders; nothing is purchasable.

### 9.2 Earned, not bought

Achievements (cosmetic rewards only): first game · perfect win · lone wolf · diplomat · committee chairman ·
Joker hunter · phantom · puppet master · last detective · founding detective. The last three of those depend
on undecided features (committees, exchange) and are conditional on those being approved.

**Anti-patterns explicitly out of bounds:** loot boxes, timed scarcity, "energy", streak punishment, paying
to skip deduction, paid role preference.

### 9.3 Ledger design (before any store exists)

```
catalog(version, sku, kind, price, rights, i18n_keys)
grant(id, account_id, sku, source, idempotency_key, granted_at, revoked_at)
wallet(account_id, balance, updated_at)   -- or a ledger of entries, preferred
```

- **Idempotent grants:** one `idempotency_key` per grant; replaying a receipt cannot duplicate an item.
- **Refunds/revocation:** a revoked grant hides the cosmetic but never deletes the record.
- **Offline reconciliation:** the client shows entitlements from the last known server state and marks them
  provisional until the server confirms.
- **Server authority:** the client never computes a balance; it renders one.
- **Versioned catalog:** a catalog version is pinned per app release so two clients on different builds can
  disagree about prices without corrupting a wallet.

### 9.4 Catalog schema (design only, not a runtime file)

```json
{
  "catalogVersion": 1,
  "items": [
    {
      "sku": "desk.gaslight.01",
      "kind": "desk",
      "price": 500,
      "rights": { "status": "cleared", "evidence": "contract-2027-001" },
      "i18n": { "name": "grand_archives.desk.gaslight.name", "desc": "grand_archives.desk.gaslight.desc" },
      "assets": { "preview": "webp/…", "full": "webp/…", "sha256": "…" }
    }
  ]
}
```

Validation an importer must enforce: unique `sku`; every `i18n` key present in **both** locales; every
`rights.status` not `unknown`; every asset hash resolvable; every price in the allowed set.

### 9.5 Free progression model (assumptions labelled)

**[PROPOSED, unverified]** A player earns ~40–70 Crowns per completed case and ~150 per week of regular play;
a first cosmetic therefore costs ~2 cases, a desk ~10. These are design assumptions, not measurements, and
they exist so the *shape* (cosmetics reachable by playing) can be argued about. Any real numbers need
telemetry the project does not have and privacy review it has not done.

---

## 10. Roadmap

| Milestone | Characters | Worlds | What it proves |
|---|---|---|---|
| **Founding edition** | **12 originals, all cleared** | 3 (Gaslight, Boulevard, Village) | the universe reads as one product |
| | 24 | 6 | a second art school works |
| | 40 | 12 | modular props carry a world |
| | 80 | 24 | living offices are worth visiting |
| | 150 | 40 | the catalogue is the product |

**Effort, as ranges not promises [PROPOSED]:** one character master + 10 derivatives ≈ 3–5 artist-days;
one world ≈ 8–12 artist-days (3 lobby variants, office, desk, stationery, audio); a founding edition of 12
characters + 3 worlds ≈ **70–110 artist-days**, excluding engineering, localisation and QA.

**Reuse matrix:** props belong to a *school*, not a world — Gaslight and Oxford share 60% of their prop set;
Boulevard and Embassy share 45%; the Village's set is the smallest and is reused by two later worlds.

**Dependencies:** clearance per character; a Persian-first art review (the universe must not read as a
translation); an asset pipeline with hashes; the lazy-loading boundary (§8); and an owner decision on D-9
before any evidence-customisation art is drawn.

---

## 11. Physical and cross-platform vision

- **Tabletop edition:** physical dossiers, sealed envelopes, a QR cosmetic unlock per box, and the same
  rules. The digital game and the box must be playable from one rulebook.
- **Live show:** ten detective offices around a shared library; a neutral **Chief Inspector** who may release
  predetermined public clues if play stalls. The Chief Inspector is a **facilitator**, not a playable role.
- **Shared core:** one rules engine across mobile, desktop, tabletop and (later) consoles. The engine is
  already platform-neutral Kotlin compiled to JS/Wasm — the constraint is content, not code.
- **No new platform build is authorised** by this document, and no physical service is implemented.

---

## 12. Risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| **IP / likeness** | 117 of 150 catalogue entries are in copyright; some are actor likenesses | ship only originals in the founding edition; per-item rights line; no likeness, costume or logo reproduction |
| **Harmful stereotype** | an "Eastern" or "Noir" world can flatten people into decoration | cultural review per world; Persian-first review; characters written as professionals, not costumes |
| **Attribute ratings read as claims** | six numbers can look like a judgement of a real person | copy states they are fiction; historical figures are described as history, never scored on intelligence |
| **Cosmetics as role tells** | the fastest way to break a deduction game | role-neutrality rule + a projection test (§2.4) |
| **Monetisation drift** | a cosmetic shop tends toward advantage | ledger design + the explicit out-of-bounds list (§9.2) |
| **Content avalanche** | 150 characters is a subscription, not a launch | founding edition of 12; reuse matrix; lazy assets |
| **Rights laundering by generation** | AI art can reproduce a protected look | human pass + provenance line + a no-ship-without-rights rule |

---

## 13. Open decisions (owner)

1. **Founding edition cast** — which 12 originals, and in which three worlds.
2. **Tehran Confidential first?** — recommended as world four, but it is a statement about the universe's
   centre, so it is the owner's call.
3. **Ratings visible or hidden?** — visible flavour vs. an invisible design axis. Recommended: visible, with
   the "a story, not a score" line.
4. **Accounts for the archive** — is a living office device-local or account-scoped? (This is D-10's cousin,
   and it decides whether a collection survives a phone.)
5. **Crowns at all?** — a universe can ship without a currency. If it ships, §9 is the only shape that keeps
   the game intact.
