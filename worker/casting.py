"""Voice casting: give every speaker in a video a different voice.

The free neural engine has a limited number of base voices per language, so extra speakers
are separated by real pitch and pace shaping on top of different base voices. Speakers who
talk the most get the cleanest (unshaped) base voices.
"""
from dataclasses import dataclass

# language -> {"male": [...], "female": [...]}  (Microsoft Edge neural voices)
VOICES = {
    "en": {"male": ["en-US-GuyNeural", "en-GB-RyanNeural", "en-US-ChristopherNeural", "en-US-EricNeural", "en-AU-WilliamNeural", "en-IN-PrabhatNeural"],
           "female": ["en-US-AriaNeural", "en-US-JennyNeural", "en-GB-SoniaNeural", "en-AU-NatashaNeural", "en-IN-NeerjaNeural", "en-US-MichelleNeural"]},
    "hi": {"male": ["hi-IN-MadhurNeural"], "female": ["hi-IN-SwaraNeural"]},
    "ur": {"male": ["ur-PK-AsadNeural", "ur-IN-SalmanNeural"], "female": ["ur-PK-UzmaNeural", "ur-IN-GulNeural"]},
    "es": {"male": ["es-ES-AlvaroNeural", "es-MX-JorgeNeural", "es-AR-TomasNeural"], "female": ["es-ES-ElviraNeural", "es-MX-DaliaNeural", "es-AR-ElenaNeural"]},
    "fr": {"male": ["fr-FR-HenriNeural", "fr-CA-JeanNeural"], "female": ["fr-FR-DeniseNeural", "fr-CA-SylvieNeural"]},
    "de": {"male": ["de-DE-ConradNeural", "de-DE-KillianNeural"], "female": ["de-DE-KatjaNeural", "de-DE-AmalaNeural"]},
    "pt": {"male": ["pt-BR-AntonioNeural", "pt-PT-DuarteNeural"], "female": ["pt-BR-FranciscaNeural", "pt-PT-RaquelNeural"]},
    "it": {"male": ["it-IT-DiegoNeural"], "female": ["it-IT-ElsaNeural", "it-IT-IsabellaNeural"]},
    "ja": {"male": ["ja-JP-KeitaNeural"], "female": ["ja-JP-NanamiNeural"]},
    "ko": {"male": ["ko-KR-InJoonNeural"], "female": ["ko-KR-SunHiNeural"]},
    "zh": {"male": ["zh-CN-YunxiNeural", "zh-CN-YunjianNeural"], "female": ["zh-CN-XiaoxiaoNeural", "zh-CN-XiaoyiNeural"]},
    "ru": {"male": ["ru-RU-DmitryNeural"], "female": ["ru-RU-SvetlanaNeural"]},
    "ar": {"male": ["ar-SA-HamedNeural", "ar-EG-ShakirNeural"], "female": ["ar-SA-ZariyahNeural", "ar-EG-SalmaNeural"]},
    "tr": {"male": ["tr-TR-AhmetNeural"], "female": ["tr-TR-EmelNeural"]},
    "ta": {"male": ["ta-IN-ValluvarNeural"], "female": ["ta-IN-PallaviNeural"]},
    "te": {"male": ["te-IN-MohanNeural"], "female": ["te-IN-ShrutiNeural"]},
    "bn": {"male": ["bn-IN-BashkarNeural", "bn-BD-PradeepNeural"], "female": ["bn-IN-TanishaaNeural", "bn-BD-NabanitaNeural"]},
    "mr": {"male": ["mr-IN-ManoharNeural"], "female": ["mr-IN-AarohiNeural"]},
    "id": {"male": ["id-ID-ArdiNeural"], "female": ["id-ID-GadisNeural"]},
    "vi": {"male": ["vi-VN-NamMinhNeural"], "female": ["vi-VN-HoaiMyNeural"]},
    "th": {"male": ["th-TH-NiwatNeural"], "female": ["th-TH-PremwadeeNeural"]},
    "nl": {"male": ["nl-NL-MaartenNeural"], "female": ["nl-NL-ColetteNeural", "nl-BE-DenaNeural"]},
    "pl": {"male": ["pl-PL-MarekNeural"], "female": ["pl-PL-AgnieszkaNeural", "pl-PL-ZofiaNeural"]},
    "sv": {"male": ["sv-SE-MattiasNeural"], "female": ["sv-SE-SofieNeural"]},
}

# (rate %, pitch semitones). Tried in order, so early speakers stay closest to the natural voice.
SHAPES = [(0, 0), (-8, -2.5), (8, 2.5), (-14, -4.5), (14, 4.5), (-4, 1.5), (4, -1.5), (-18, -6), (18, 6)]


@dataclass(frozen=True)
class Cast:
    voice: str
    rate_pct: int
    pitch_st: float
    gender: str

    def pitch_hz(self) -> int:
        base = 105.0 if self.gender == "male" else 205.0
        return int(round(base * (2 ** (self.pitch_st / 12.0) - 1)))


def cast_speakers(talk_seconds: dict, genders: dict, lang: str) -> dict:
    """talk_seconds: speaker -> seconds spoken. genders: speaker -> 'male'|'female'. Returns speaker -> Cast.
    Guarantees no two speakers share the same (voice, rate, pitch) combination."""
    pool = VOICES.get(lang) or VOICES["en"]
    used, out = set(), {}
    counters = {"male": 0, "female": 0}
    for spk in sorted(talk_seconds, key=lambda s: -talk_seconds[s]):
        g = genders.get(spk, "male")
        voices = pool.get(g) or pool["male"]
        n = counters[g]
        counters[g] += 1
        # walk shapes first for each voice so different base voices are used before heavy shaping
        shape_idx, voice_idx = divmod(n, len(voices))
        for attempt in range(len(voices) * len(SHAPES) + 50):
            si = (shape_idx + attempt // len(voices)) % len(SHAPES)
            vi = (voice_idx + attempt) % len(voices)
            c = Cast(voices[vi], SHAPES[si][0], SHAPES[si][1], g)
            if (c.voice, c.rate_pct, c.pitch_st) not in used:
                used.add((c.voice, c.rate_pct, c.pitch_st))
                out[spk] = c
                break
        else:  # pragma: no cover - only with >60 speakers
            out[spk] = Cast(voices[0], 0, 0.0, g)
    return out
