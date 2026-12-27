// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and fixes, image captions the pages' own code
// adds. Client tools receive these as props (uiStringsFor); they never
// import site config. {name} style placeholders are filled by formatMessage.

export type UiStrings = {
  skipToContent: string;
  navLabel: string;
  signIn: string;
  deckA: string;
  deckB: string;
  deckHintA: string;
  deckHintB: string;
  chooseFile: string;
  mixLabel: string;
  offsetLabel: string;
  liveHint: string;
  startNotReady: string;
  startReady: string;
  startWorking: string;
  progressLabel: string;
  stages: { decode: string; readA: string; readB: string; sync: string };
  factsLine: string;
  tempoLabel: string;
  balanceLabel: string;
  offsetReadout: string;
  keyLabel: string;
  play: string;
  pause: string;
  seekLabel: string;
  waveLabel: string;
  encoding: string;
  download: string;
  downloadNote: string;
  wavLabel: string;
  wavBusyLabel: string;
  exampleLabel: string;
  exampleLinkA: string;
  exampleLinkB: string;
  exampleLicence: string;
  exampleVia: string;
  exampleLoading: string;
  exampleFail: string;
  exampleIdle: string;
  exampleDone: string;
  startOver: string;
  errors: {
    needA: string;
    needB: string;
    badFile: string;
    tooLong: string;
    decode: string;
  };
  errorTitles: { bad_file: string; too_long: string; decode: string };
  boothAlt: string;
  boothCaption: string;
  bedroomAlt: string;
  bedroomCaption: string;
  mixGraphCaption: string;
  closingLine: string;
  floorAlt: string;
  floorCaption: string;
  mixFlowAlt: string;
  mixFlowCaption: string;
  formatsTableCaption: string;
  compareCaption: string;
  freePathCaption: string;
  filesLocalAlt: string;
  filesLocalCaption: string;
  contactEmail: string;
  contactMessage: string;
  contactSend: string;
  contactSending: string;
  contactOk: string;
  contactFail: string;
  pricesRecorded: string;
  upsellLimitTitle: string;
  upsellLimitBody: string;
  upsellWaitTitle: string;
  upsellWaitBody: string;
  upsellCta: string;
};

const en: UiStrings = {
  skipToContent: "Skip to content",
  navLabel: "Main",
  signIn: "Sign in",
  deckA: "Song A",
  deckB: "Song B",
  deckHintA: "The song that leads the mix",
  deckHintB: "The song that layers on top",
  chooseFile: "Choose file",
  mixLabel: "Mix balance — Song A's share",
  offsetLabel: "Offset — nudges Song B later",
  liveHint: "Both sliders follow the mix live while it plays — no re-render wait.",
  startNotReady: "Add both songs to start",
  startReady: "Make my mashup",
  startWorking: "Mixing…",
  progressLabel: "Mixing progress",
  stages: {
    decode: "Reading both songs…",
    readA: "Reading Song A — tempo and key…",
    readB: "Reading Song B — tempo and key…",
    sync: "Matching the tempos and lining up the beats…",
  },
  factsLine: "Song {song} · {bpm} BPM · {key}",
  tempoLabel: "Mashup tempo",
  balanceLabel: "Balance",
  offsetReadout: "Offset",
  keyLabel: "Key",
  play: "Play",
  pause: "Pause",
  seekLabel: "Seek in the mashup",
  waveLabel: "Song B above the line, Song A below, across the mashup's timeline",
  encoding: "Encoding your MP3… {pct}%",
  download: "Download MP3",
  downloadNote: "Encoded in your browser — no sign-up.",
  wavLabel: "Download WAV",
  wavBusyLabel: "Rendering WAV…",
  exampleLabel: "Try an example mix (about 12 MB)",
  exampleLinkA: "“Ambient Flight (Electro Vocal Mix)” by Zeropage",
  exampleLinkB: "“Quand je serai grand (Instrumental)” by Löhstana David",
  exampleLicence: "CC BY 3.0",
  exampleVia: "via Jamendo",
  exampleLoading: "Loading the example songs…",
  exampleFail: "The example songs could not load — check your connection and try again.",
  exampleIdle: "Press the sample: two free-licence songs load into the decks above and mix there — the sample's tempo, key and length show here.",
  exampleDone: "Sample mixed: {bpm} BPM · {key} · {time} — play and download it in the tool above.",
  startOver: "Start over",
  errors: {
    needA: "Choose Song A first — that deck is still empty.",
    needB: "Choose Song B first — that deck is still empty.",
    badFile: "That file didn't open as audio. MP3, WAV, M4A, OGG or FLAC all work.",
    tooLong: "This song runs past the {minutes}-minute cap — trim it or split it first.",
    decode: "The browser couldn't decode {name}. Try a different file.",
  },
  errorTitles: {
    bad_file: "A file did not open as audio",
    too_long: "A song runs past the free 6-minute cap",
    decode: "The browser could not decode a song",
  },
  boothAlt: "A hand adjusting the knobs on a DJ mixer under warm club lighting",
  boothCaption: "Beat-matching by hand — the work this tool does for you here.",
  bedroomAlt: "A producer working on a track with headphones on in a home studio, in daylight",
  bedroomCaption: "Two local files, one browser: the free mix runs entirely on this machine and uploads nothing — only Pro's paid stem separation sends a file out, to the cloud separation provider for the processing run only.",
  mixGraphCaption: "The mix the tool actually wires: Song A at full band, Song B high-passed at 150 Hz and resampled to Song A's tempo, summed through one equal-power balance and encoded to MP3.",
  closingLine: "Two songs in, one mashup out — every mix still runs free in your browser.",
  floorAlt: "A dance floor at night under moving lights",
  floorCaption: "Where the blend ends up: two songs, one floor.",
  mixFlowAlt: "The route two songs take through the tool: loaded, analysed for tempo and key, blended and previewed, then saved as MP3",
  mixFlowCaption: "What the tool does with your two songs, in one pass.",
  formatsTableCaption: "Formats and limits at a glance: the facts the page above states, in one table.",
  compareCaption: "Desktop mixing software and this tool, side by side.",
  freePathCaption: "The free path in numbers — what you give, what you get, what you never create.",
  filesLocalAlt: "The route your songs take: from your device into your browser, out to your downloads folder — with no server anywhere on the path",
  filesLocalCaption: "Your songs never leave this loop: the browser does the work and hands you the file.",
  contactEmail: "Your email",
  contactMessage: "Your message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactOk: "Thanks — your message is in. A reply goes to your email within a few days.",
  contactFail: "That didn't go through (error {code}). Try again in a moment.",
  pricesRecorded: "Prices recorded ",
  upsellLimitTitle: "The free cap stopped this mix",
  upsellLimitBody: "Each song is capped at 6 minutes on the free plan. Pro is planned to lift the cap — see what it will include.",
  upsellWaitTitle: "Still mixing…",
  upsellWaitBody: "Your mix runs free however long it takes. Pro, planned for later, adds longer songs and lossless WAV.",
  upsellCta: "See the plans",
};

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    values[key] !== undefined ? String(values[key]) : match,
  );
}

export function formatNumber(value: number, language = "en"): string {
  return new Intl.NumberFormat(language || "en").format(value);
}

export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}

const translations: Record<string, UiStrings> = { en };

export function uiStringsFor(language?: string): UiStrings {
  const code = (language ?? "en").toLowerCase().split(/[-_]/)[0];
  return translations[code] ?? translations.en;
}
